#!/usr/bin/env node
/**
 * Nivo Universal Local GPU Render Bridge (v1)
 *
 * Listens ONLY on 127.0.0.1 so the browser-based Nivo CAD app (local or hosted)
 * can offload high-quality HD–4K path-traced animation rendering to the user's
 * native GPU (NVIDIA OptiX/CUDA, AMD HIP, Intel oneAPI, Apple Metal, or CPU).
 */
import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..', '..');
const workerScript = path.join(__dirname, 'render_cycles.py');
const defaultHdriPath = path.join(
  repoRoot,
  'public',
  'materials',
  'studio_small_09',
  'environment.hdr',
);

const PORT = Number(process.env.NIVO_BRIDGE_PORT || 47291);
const cliArgs = process.argv.slice(2);
const lanMode = cliArgs.includes('--lan') || process.env.NIVO_BRIDGE_LAN === '1';
const hostFlagIdx = cliArgs.indexOf('--host');
const HOST =
  (hostFlagIdx >= 0 && cliArgs[hostFlagIdx + 1]) ||
  process.env.NIVO_BRIDGE_HOST ||
  (lanMode ? '0.0.0.0' : '127.0.0.1');
const tokenFlagIdx = cliArgs.indexOf('--token');
const isLoopback = HOST === '127.0.0.1' || HOST === 'localhost' || HOST === '::1';
const AUTH_TOKEN =
  (tokenFlagIdx >= 0 && cliArgs[tokenFlagIdx + 1]) ||
  process.env.NIVO_BRIDGE_TOKEN ||
  (isLoopback ? '' : crypto.randomBytes(6).toString('hex'));
const MAX_UPLOAD_BYTES = 512 * 1024 * 1024; // 512 MiB

function getLanAddresses() {
  const result = [];
  const nets = os.networkInterfaces();
  for (const entries of Object.values(nets)) {
    if (!entries) continue;
    for (const info of entries) {
      if (info.family === 'IPv4' && !info.internal) result.push(info.address);
    }
  }
  return result;
}

function isAuthorized(req, url) {
  if (!AUTH_TOKEN) return true;
  const auth = String(req.headers.authorization || '');
  const bearer = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  const queryToken = url.searchParams.get('token') || '';
  const supplied = bearer || queryToken;
  if (!supplied || supplied.length !== AUTH_TOKEN.length) return false;
  return crypto.timingSafeEqual(Buffer.from(supplied), Buffer.from(AUTH_TOKEN));
}

/** Locate Blender automatically on Windows, macOS, or Linux (or NIVO_BLENDER_PATH). */
function findBlenderExecutable() {
  if (process.env.NIVO_BLENDER_PATH && fs.existsSync(process.env.NIVO_BLENDER_PATH)) {
    return process.env.NIVO_BLENDER_PATH;
  }
  const candidates = [];
  if (process.platform === 'win32') {
    const roots = [
      path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Blender Foundation'),
      path.join(
        process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)',
        'Blender Foundation',
      ),
      path.join(os.homedir(), 'AppData', 'Local', 'Programs', 'Blender Foundation'),
    ];
    for (const root of roots) {
      if (!fs.existsSync(root)) continue;
      for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const exe = path.join(root, entry.name, 'blender.exe');
        if (fs.existsSync(exe)) candidates.push({ name: entry.name, exe });
      }
    }
    // Prefer newest Blender version (e.g. Blender 5.0 > Blender 4.3)
    candidates.sort((a, b) => b.name.localeCompare(a.name, undefined, { numeric: true }));
    if (candidates.length) return candidates[0].exe;
    return 'blender';
  }
  if (process.platform === 'darwin') {
    const macApp = '/Applications/Blender.app/Contents/MacOS/Blender';
    if (fs.existsSync(macApp)) return macApp;
  }
  return 'blender';
}

/** Run Blender --probe once to inspect version and best GPU backend/device. */
function probeBlender(blenderExe) {
  return new Promise((resolve) => {
    const child = spawn(
      blenderExe,
      ['--background', '--factory-startup', '--python', workerScript, '--', '--probe'],
      { windowsHide: true },
    );
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      child.kill();
      resolve({ ok: false, error: 'Blender-tunnistus aikakatkaistiin.' });
    }, 20000);

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString('utf8');
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString('utf8');
    });
    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({
        ok: false,
        error: `Blenderiä ei löytynyt (${blenderExe}): ${err.message}`,
      });
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      const line = stdout
        .split(/\r?\n/)
        .map((l) => l.trim())
        .find((l) => l.startsWith('NIVO_PROBE:'));
      if (!line) {
        resolve({
          ok: false,
          error: `Blender-tunnistus epäonnistui (koodi ${code}). ${stderr.slice(0, 300)}`,
        });
        return;
      }
      try {
        const info = JSON.parse(line.slice('NIVO_PROBE:'.length));
        resolve({
          ok: true,
          version: 3,
          capabilities: [
            'glb-cache',
            'arch-glass',
            'agx-contrast',
            'bloom',
            'fast-gi',
            'motion-blur',
            'dof',
            'led-area-lights',
            'micro-bevel',
            'nishita-sky',
            'optix-denoise',
            'vertical-shift',
            'still-render',
          ],
          authRequired: Boolean(AUTH_TOKEN),
          lanMode: !isLoopback,
          blenderPath: blenderExe,
          blenderVersion: info.blenderVersion,
          backend: info.backend,
          device: info.device,
          devices: info.devices,
          hdriAvailable: fs.existsSync(defaultHdriPath),
        });
      } catch (err) {
        resolve({ ok: false, error: `Virheellinen Blender-vastaus: ${err.message}` });
      }
    });
  });
}

let healthInfo = { ok: false, error: 'Tunnistetaan näytönohjainta...' };
/** @type {Map<string, any>} */
const jobs = new Map();
let activeJobId = null;

/** Small disk-backed LRU cache for exported scene GLBs so repeated test renders
 * and animation runs skip the ~12 s / 50 MB GLB re-export and upload. */
const sceneCacheDir = path.join(os.tmpdir(), `nivo-gpu-cache-${process.pid}`);
const MAX_CACHED_SCENES = 3;
/** @type {Map<string, { filePath: string, size: number, usedAt: number }>} */
const sceneCache = new Map();
const SCENE_HASH_RE = /^[a-zA-Z0-9_-]{8,128}$/;

async function storeCachedScene(hash, glbBuffer) {
  if (!SCENE_HASH_RE.test(hash) || glbBuffer.length === 0) return null;
  await fsp.mkdir(sceneCacheDir, { recursive: true });
  const filePath = path.join(sceneCacheDir, `${hash}.glb`);
  await fsp.writeFile(filePath, glbBuffer);
  sceneCache.set(hash, { filePath, size: glbBuffer.length, usedAt: Date.now() });
  while (sceneCache.size > MAX_CACHED_SCENES) {
    let oldestKey = null;
    let oldestTime = Infinity;
    for (const [k, v] of sceneCache) {
      if (v.usedAt < oldestTime) {
        oldestTime = v.usedAt;
        oldestKey = k;
      }
    }
    if (!oldestKey) break;
    const evicted = sceneCache.get(oldestKey);
    sceneCache.delete(oldestKey);
    if (evicted) await fsp.rm(evicted.filePath, { force: true }).catch(() => {});
  }
  return filePath;
}

function getCachedScene(hash) {
  if (!hash || !SCENE_HASH_RE.test(hash)) return null;
  const entry = sceneCache.get(hash);
  if (!entry || !fs.existsSync(entry.filePath)) {
    sceneCache.delete(hash);
    return null;
  }
  entry.usedAt = Date.now();
  return entry;
}

function setCorsHeaders(req, res) {
  const origin = req.headers.origin || '*';
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Private-Network', 'true');
  res.setHeader('Vary', 'Origin');
}

function sendJson(req, res, status, payload) {
  setCorsHeaders(req, res);
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function broadcastEvent(job, payload) {
  job.lastEvent = payload;
  const line = `data: ${JSON.stringify(payload)}\n\n`;
  for (const client of job.clients) {
    try {
      client.write(line);
    } catch {
      job.clients.delete(client);
    }
  }
}

async function cleanupJob(job) {
  if (!job || job.cleaned) return;
  job.cleaned = true;
  for (const client of job.clients) {
    try {
      client.end();
    } catch {}
  }
  job.clients.clear();
  if (job.dir) {
    await fsp.rm(job.dir, { recursive: true, force: true }).catch(() => {});
  }
}

/** Read framed binary payload: [4B uint32BE jsonLen][json UTF-8][raw GLB bytes]. */
function readBinaryBody(req, limitBytes) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > limitBytes) {
        reject(new Error('Renderöintipaketti ylittää 512 Mt rajan.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function startBlenderJob(job) {
  job.startedAt = Date.now();
  broadcastEvent(job, {
    stage: 'preparing',
    message: `Käynnistetään ${healthInfo.device} (${healthInfo.backend})`,
    frame: 0,
    totalFrames: job.totalFrames,
    computedFrames: 0,
    reusedFrames: 0,
    elapsedSeconds: 0,
  });

  const child = spawn(
    healthInfo.blenderPath,
    ['--background', '--factory-startup', '--python', workerScript, '--', '--job', job.dir],
    { windowsHide: true },
  );
  job.child = child;
  let stdoutBuf = '';
  let stderrTail = '';

  child.stdout.on('data', (chunk) => {
    stdoutBuf += chunk.toString('utf8');
    const lines = stdoutBuf.split(/\r?\n/);
    stdoutBuf = lines.pop() ?? '';
    for (const raw of lines) {
      const line = raw.trim();
      if (line.startsWith('NIVO_PROGRESS:')) {
        try {
          const data = JSON.parse(line.slice('NIVO_PROGRESS:'.length));
          if (data.previewUpdated) job.previewVersion++;
          broadcastEvent(job, {
            ...data,
            previewVersion: job.previewVersion,
            elapsedSeconds: (Date.now() - job.startedAt) / 1000,
          });
        } catch {}
      } else if (line.startsWith('NIVO_DONE:')) {
        try {
          const data = JSON.parse(line.slice('NIVO_DONE:'.length));
          job.resultPath = data.resultPath;
          job.resultMime = data.mime;
          job.resultFilename = data.filename;
          job.done = true;
          if (activeJobId === job.id) activeJobId = null;
          job.previewVersion++;
          broadcastEvent(job, {
            stage: 'done',
            message: 'Renderöinti valmis.',
            frame: job.totalFrames,
            totalFrames: job.totalFrames,
            computedFrames: data.computedFrames ?? job.totalFrames,
            reusedFrames: data.reusedFrames ?? 0,
            remainingSeconds: 0,
            elapsedSeconds: (Date.now() - job.startedAt) / 1000,
            previewVersion: job.previewVersion,
            resultReady: true,
            diagnostics: data.diagnostics,
          });
        } catch {}
      } else if (line.startsWith('NIVO_ERROR:')) {
        job.errorMessage = line.slice('NIVO_ERROR:'.length).trim();
      }
    }
  });

  child.stderr.on('data', (chunk) => {
    stderrTail = (stderrTail + chunk.toString('utf8')).slice(-2000);
  });

  child.on('close', (code) => {
    job.child = null;
    if (activeJobId === job.id) activeJobId = null;
    if (job.cancelled) {
      broadcastEvent(job, {
        stage: 'cancelled',
        message: 'Renderöinti keskeytetty.',
        elapsedSeconds: (Date.now() - job.startedAt) / 1000,
      });
      setTimeout(() => void cleanupJob(job), 5000);
      return;
    }
    if (!job.done) {
      const detail = job.errorMessage || stderrTail.trim() || `Blender päättyi koodilla ${code}.`;
      broadcastEvent(job, {
        stage: 'error',
        error: detail,
        message: detail,
        elapsedSeconds: (Date.now() - job.startedAt) / 1000,
      });
      setTimeout(() => void cleanupJob(job), 30000);
    } else {
      // Keep result downloadable for 20 minutes after completion.
      job.cleanupTimer = setTimeout(
        () => {
          jobs.delete(job.id);
          void cleanupJob(job);
        },
        20 * 60 * 1000,
      );
    }
  });
}

const server = http.createServer(async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const url = new URL(req.url || '/', `http://${HOST}:${PORT}`);

  if (!isAuthorized(req, url)) {
    sendJson(req, res, 401, {
      error: 'Virheellinen tai puuttuva parituskoodi (token).',
      authRequired: true,
    });
    return;
  }

  if (req.method === 'GET' && url.pathname === '/health') {
    sendJson(req, res, 200, { ...healthInfo, busy: activeJobId !== null });
    return;
  }

  const sceneMatch = /^\/scenes\/([a-zA-Z0-9_-]{8,128})$/.exec(url.pathname);
  if (req.method === 'GET' && sceneMatch) {
    const entry = getCachedScene(sceneMatch[1]);
    sendJson(req, res, 200, entry ? { cached: true, size: entry.size } : { cached: false });
    return;
  }

  if (req.method === 'POST' && url.pathname === '/jobs') {
    console.log(`[Nivo GPU-kiihdytin] Uusi työ saapui (${req.headers['content-length'] || '?'} B)`);
    if (!healthInfo.ok) {
      sendJson(req, res, 503, { error: healthInfo.error || 'GPU-kiihdytin ei ole valmis.' });
      return;
    }
    if (activeJobId) {
      sendJson(req, res, 409, { error: 'Toinen GPU-renderöinti on jo käynnissä.' });
      return;
    }
    try {
      const body = await readBinaryBody(req, MAX_UPLOAD_BYTES);
      if (body.length < 8) throw new Error('Tyhjä renderöintipaketti.');
      const jsonLen = body.readUInt32BE(0);
      if (jsonLen < 2 || 4 + jsonLen > body.length)
        throw new Error('Virheellinen paketin otsikko.');
      const jobSpec = JSON.parse(body.subarray(4, 4 + jsonLen).toString('utf8'));
      const glbBuffer = body.subarray(4 + jsonLen);

      let glbPath = null;
      if (glbBuffer.length === 0) {
        const cached = getCachedScene(jobSpec.sceneHash);
        if (!cached) {
          sendJson(req, res, 409, { error: 'GLB_CACHE_MISS' });
          return;
        }
        glbPath = cached.filePath;
        console.log(
          `[Nivo GPU-kiihdytin] GLB-välimuistiosuma (${jobSpec.sceneHash.slice(0, 12)} · ${(cached.size / (1024 * 1024)).toFixed(1)} Mt)`,
        );
      }

      const id = crypto.randomUUID();
      const dir = await fsp.mkdtemp(path.join(os.tmpdir(), `nivo-gpu-${id.slice(0, 8)}-`));
      if (!jobSpec.hdriPath && fs.existsSync(defaultHdriPath)) {
        jobSpec.hdriPath = defaultHdriPath;
      }
      jobSpec.preferredBackend = healthInfo.backend;
      if (glbPath) {
        jobSpec.glbPath = glbPath;
      } else if (jobSpec.sceneHash && SCENE_HASH_RE.test(jobSpec.sceneHash)) {
        jobSpec.glbPath = await storeCachedScene(jobSpec.sceneHash, glbBuffer);
      } else {
        await fsp.writeFile(path.join(dir, 'scene.glb'), glbBuffer);
      }
      await fsp.writeFile(path.join(dir, 'job.json'), JSON.stringify(jobSpec, null, 2));

      const job = {
        id,
        dir,
        totalFrames: Array.isArray(jobSpec.frames) ? jobSpec.frames.length : 1,
        clients: new Set(),
        previewVersion: 0,
        done: false,
        cancelled: false,
        cleaned: false,
        lastEvent: null,
      };
      jobs.set(id, job);
      activeJobId = id;
      void startBlenderJob(job);
      sendJson(req, res, 202, {
        id,
        backend: healthInfo.backend,
        device: healthInfo.device,
        totalFrames: job.totalFrames,
      });
    } catch (err) {
      sendJson(req, res, 400, { error: err.message });
    }
    return;
  }

  const match = /^\/jobs\/([0-9a-f-]+)\/(events|preview|cancel|result)$/.exec(url.pathname);
  if (match) {
    const [, id, action] = match;
    const job = jobs.get(id);
    if (!job) {
      sendJson(req, res, 404, { error: 'Renderöintityötä ei löytynyt.' });
      return;
    }

    if (req.method === 'GET' && action === 'events') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
      });
      job.clients.add(res);
      if (job.lastEvent) res.write(`data: ${JSON.stringify(job.lastEvent)}\n\n`);
      req.on('close', () => job.clients.delete(res));
      return;
    }

    if (req.method === 'GET' && action === 'preview') {
      const previewPath = path.join(job.dir, 'preview.jpg');
      if (!fs.existsSync(previewPath)) {
        res.writeHead(404);
        res.end();
        return;
      }
      res.writeHead(200, {
        'Content-Type': 'image/jpeg',
        'Cache-Control': 'no-store',
      });
      fs.createReadStream(previewPath).pipe(res);
      return;
    }

    if (req.method === 'POST' && action === 'cancel') {
      job.cancelled = true;
      if (job.child) {
        try {
          job.child.kill('SIGTERM');
          setTimeout(() => {
            try {
              job.child?.kill('SIGKILL');
            } catch {}
          }, 1500);
        } catch {}
      }
      sendJson(req, res, 200, { ok: true, cancelled: true });
      return;
    }

    if (req.method === 'GET' && action === 'result') {
      if (!job.done || !job.resultPath || !fs.existsSync(job.resultPath)) {
        sendJson(req, res, 404, { error: 'Lopputulos ei ole vielä valmis.' });
        return;
      }
      const stat = await fsp.stat(job.resultPath);
      res.writeHead(200, {
        'Content-Type': job.resultMime || 'application/octet-stream',
        'Content-Length': stat.size,
        'Content-Disposition': `attachment; filename="${job.resultFilename || 'animation.mp4'}"`,
        'Cache-Control': 'no-store',
      });
      fs.createReadStream(job.resultPath).pipe(res);
      return;
    }
  }

  sendJson(req, res, 404, { error: 'Tuntematon polku.' });
});

async function main() {
  const blenderExe = findBlenderExecutable();
  console.log(`[Nivo GPU-kiihdytin] Etsitään Blenderiä: ${blenderExe}`);
  healthInfo = await probeBlender(blenderExe);
  if (healthInfo.ok) {
    console.log(
      `[Nivo GPU-kiihdytin] Valmis: Blender ${healthInfo.blenderVersion} · ${healthInfo.device} (${healthInfo.backend})`,
    );
  } else {
    console.warn(`[Nivo GPU-kiihdytin] Varoitus: ${healthInfo.error}`);
  }
  server.listen(PORT, HOST, () => {
    console.log(`[Nivo GPU-kiihdytin] Kuuntelee osoitteessa http://${HOST}:${PORT}`);
    if (!isLoopback) {
      const ips = getLanAddresses();
      for (const ip of ips) {
        console.log(`[Nivo GPU-kiihdytin] LAN/Mobiili-osoite: http://${ip}:${PORT}`);
      }
      if (AUTH_TOKEN) {
        console.log(`[Nivo GPU-kiihdytin] Parituskoodi (token): ${AUTH_TOKEN}`);
      }
    }
  });
}

process.on('SIGINT', async () => {
  for (const job of jobs.values()) {
    try {
      job.child?.kill('SIGKILL');
    } catch {}
    await cleanupJob(job);
  }
  await fsp.rm(sceneCacheDir, { recursive: true, force: true }).catch(() => {});
  process.exit(0);
});

void main();
