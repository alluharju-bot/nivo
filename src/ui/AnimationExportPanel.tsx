import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { Project } from '../model/project';
import type { AnimationWorkspaceState } from './AnimationWorkspace';
import type { RenderSnapshot, SnapshotMode } from '../render/snapshot';
import {
  animationRenderPlan,
  animationRenderPosition,
  animationResolutions,
  classifyAnimationFrames,
  poseAnimationFrame,
  type AnimationRenderEngine,
  type GpuDenoiserMode,
} from '../render/animationRender';
import { GpuBridgeConnection } from '../render/GpuBridgeConnection';
import {
  chooseAnimationDestination,
  chooseResumePngDirectory,
  createAnimationOutput,
  inspectResumePngDirectory,
  type AnimationOutputFormat,
} from '../render/animationOutput';
import {
  canvasPNG,
  renderFrames,
  yieldRenderUI,
  type RenderJobProgress,
  type RenderFramePreview,
} from '../render/traceJob';
import { renderRasterFrames } from '../render/rasterJob';
import { prepareWithin } from '../render/tracePreparation';
import { createEtaTracker, formatDuration, frameSampleWeights } from '../render/eta';
import {
  detectLocalGpuBridge,
  runLocalGpuRender,
  type LocalBridgeHealth,
} from '../render/localBridge';
import { downloadFile, safeFilename } from '../storage/projects';

import { RenderArchiveContext, useDownloadRender } from '../cloud/useRenderArchive';

const gpuQualityPresets = [
  { name: 'Esikatselu (GPU)', samples: 32, bounces: 6 },
  { name: 'Asiakaslaatu · nopea', samples: 64, bounces: 8 },
  { name: 'Asiakaslaatu · tarkka', samples: 128, bounces: 8 },
  { name: 'Huippulaatu', samples: 256, bounces: 12 },
] as const;

const traceQualityPresets = [
  {
    name: 'Nopea animaatio',
    samples: 64,
    motionSamples: 64,
    bounces: 4,
    renderScale: 1,
    filterGlossy: 0.25,
  },
  {
    name: 'Tasapainoinen',
    samples: 256,
    motionSamples: 256,
    bounces: 8,
    renderScale: 1,
    filterGlossy: 0,
  },
  {
    name: 'Tarkka',
    samples: 1024,
    motionSamples: 1024,
    bounces: 16,
    renderScale: 1,
    filterGlossy: 0,
  },
  {
    name: 'Turbo (luonnos)',
    samples: 64,
    motionSamples: 16,
    bounces: 4,
    renderScale: 0.75,
    filterGlossy: 0.5,
  },
] as const;

function clipSummary(frames: number, fps: number) {
  return `Video valmis · ${frames} ruutua · ${(frames / fps).toLocaleString('fi-FI', { maximumFractionDigits: 2 })} s`;
}
const renderScales = [
  { value: 1, label: '100 % · natiivi' },
  { value: 0.75, label: '75 % · ~1,8× nopeampi' },
  { value: 0.5, label: '50 % · ~4× nopeampi' },
] as const;

export function AnimationExportPanel({
  state: s,
  project,
  name,
  capture,
  onBusy,
  onAspect,
  onPreview,
}: {
  state: AnimationWorkspaceState;
  project: Project;
  name: string;
  capture: (mode?: SnapshotMode) => Promise<RenderSnapshot>;
  onBusy: (busy: boolean) => void;
  onAspect: (aspect: number) => void;
  onPreview: (canvas: HTMLCanvasElement, preview: RenderFramePreview & { time: number }) => void;
}) {
  const archive = useContext(RenderArchiveContext);
  const downloadRender = useDownloadRender();
  const finishRequested = useRef(false);
  const gpuFinish = useRef<(() => Promise<void>) | undefined>(undefined);
  const [finishing, setFinishing] = useState(false);
  const [finishError, setFinishError] = useState('');
  const [movie, setMovie] = useState<Blob>();
  const [movieUrl, setMovieUrl] = useState('');
  useEffect(() => {
    if (!movie) {
      setMovieUrl('');
      return;
    }
    const url = URL.createObjectURL(movie);
    setMovieUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [movie]);
  const [bridge, setBridge] = useState<LocalBridgeHealth>();
  const [engine, setEngine] = useState<AnimationRenderEngine>('trace');
  const [resolution, setResolution] = useState(1);
  const [fpsInput, setFpsInput] = useState('30');
  const fps = /^\d*(?:[.,]\d*)?$/.test(fpsInput.trim())
    ? Number(fpsInput.trim().replace(',', '.'))
    : NaN;
  const [samples, setSamples] = useState(64),
    [motionSamples, setMotionSamples] = useState(64),
    [denoise, setDenoise] = useState(true);
  const [bounces, setBounces] = useState(4);
  const [renderScale, setRenderScale] = useState(1);
  const [filterGlossy, setFilterGlossy] = useState(0.25);
  const [supersample, setSupersample] = useState<1 | 1.5 | 2>(1);
  const [temporal, setTemporal] = useState(true);
  const [gpuBloom, setGpuBloom] = useState(true);
  const [gpuFastGi, setGpuFastGi] = useState(false);
  const [gpuMotionBlur, setGpuMotionBlur] = useState(false);
  const [gpuDof, setGpuDof] = useState(false);
  const [gpuDenoiser, setGpuDenoiser] = useState<GpuDenoiserMode>('oidn-accurate');
  const [gpuMicroBevel, setGpuMicroBevel] = useState(true);
  const [gpuPhysicalSky, setGpuPhysicalSky] = useState(true);
  const [gpuVerticalShift, setGpuVerticalShift] = useState(false);
  const [start, setStart] = useState(0),
    [end, setEnd] = useState(s.clip?.duration ?? 1);
  const [format, setFormat] = useState<AnimationOutputFormat>('mp4');
  const [running, setRunning] = useState(false),
    [message, setMessage] = useState('');
  const [progress, setProgress] = useState<RenderJobProgress>();
  const [gpuDiagnostics, setGpuDiagnostics] = useState<Record<string, unknown>>();
  const [completed, setCompleted] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState<number>();
  const [total, setTotal] = useState(0),
    [elapsed, setElapsed] = useState(0),
    [finalizing, setFinalizing] = useState(false);
  const started = useRef(0);
  const controller = useRef<AbortController | undefined>(undefined);
  const mounted = useRef(true);
  const userPickedEngine = useRef(false);
  const canPickDirectory =
    typeof window !== 'undefined' && 'showDirectoryPicker' in (window as unknown as object);
  const keys = s.clip?.camera?.keys ?? [];

  const checkBridge = async (autoSelect = false) => {
    const info = await detectLocalGpuBridge(undefined, autoSelect ? 3000 : undefined);
    if (!mounted.current) return;
    setBridge(info);
    if (autoSelect && info?.ok && !userPickedEngine.current) {
      setEngine('gpu');
      setSamples(64);
      setBounces(8);
      setDenoise(true);
    }
  };

  useEffect(() => {
    mounted.current = true;
    // Defer initial probe by one frame so heavy initial WebGL scene setup on mount
    // cannot starve the localhost fetch timeout.
    const raf = window.requestAnimationFrame(() => void checkBridge(true));
    return () => {
      mounted.current = false;
      window.cancelAnimationFrame(raf);
      controller.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(
      () => setElapsed((performance.now() - started.current) / 1000),
      1000,
    );
    return () => window.clearInterval(timer);
  }, [running]);

  const previewSummary = useMemo(() => {
    if (running || !s.data || !s.clip || !keys.length) return undefined;
    try {
      const plan = animationRenderPlan(
        {
          engine,
          ...animationResolutions[resolution],
          fps,
          start,
          end,
          samples,
          motionSamples,
          denoise,
          bounces,
          temporal,
          renderScale,
          filterGlossy,
          supersample,
        },
        s.clip.duration,
      );
      if (plan.frames > 3600)
        return { frames: plan.frames, moving: 0, still: 0, reused: 0, exact: false };
      return {
        frames: plan.frames,
        ...classifyAnimationFrames(s.data, s.clip, plan),
        exact: true,
      };
    } catch {
      return undefined;
    }
  }, [
    running,
    s.data,
    s.clip,
    keys.length,
    engine,
    resolution,
    fps,
    start,
    end,
    samples,
    motionSamples,
    denoise,
    bounces,
    temporal,
    renderScale,
    filterGlossy,
    supersample,
  ]);

  const run = async (test: boolean, resumePng = false) => {
    if (controller.current || !s.data || !s.clip) return;
    let snapshot: RenderSnapshot | undefined;
    let output: Awaited<ReturnType<typeof createAnimationOutput>> | undefined;
    const abort = new AbortController();
    controller.current = abort;
    gpuFinish.current = undefined;
    finishRequested.current = false;
    setFinishing(false);
    setFinishError('');
    setMovie(undefined);
    started.current = performance.now();
    setRunning(true);
    setMessage('Valitaan tallennuspaikkaa');
    setCompleted(0);
    setRemainingSeconds(undefined);
    setProgress(undefined);
    setGpuDiagnostics(undefined);
    setElapsed(0);
    setFinalizing(false);
    setTotal(0);
    onBusy(true);
    s.pause();
    try {
      const settings = {
        engine,
        ...animationResolutions[resolution],
        fps,
        start,
        end,
        samples,
        motionSamples,
        denoise,
        bounces,
        temporal: temporal && denoise,
        renderScale: denoise ? renderScale : 1,
        filterGlossy,
        supersample,
        bloom: gpuBloom,
        fastGi: gpuFastGi,
        motionBlur: gpuMotionBlur,
        dof: gpuDof,
        denoiser: gpuDenoiser,
        bevelMm: gpuMicroBevel ? 1.0 : 0,
        physicalSky: gpuPhysicalSky,
        verticalShift: gpuVerticalShift,
      };
      const plan = animationRenderPlan(settings, s.clip.duration);
      const totalFrames = test ? 1 : plan.frames;
      setTotal(totalFrames);
      if (s.dirty)
        throw new Error(
          'Tallenna objektien keskeneräiset asentomuutokset avainruuduksi ennen renderöintiä.',
        );
      // A private clip/data snapshot makes every frame independent of elapsed wall time.
      const data = structuredClone(s.data),
        clip = structuredClone(s.clip);
      if (!clip.camera?.keys.length) throw new Error('Lisää kamerareitille vähintään yksi scene.');
      const testTime = s.currentTime();

      if (engine === 'gpu') {
        const liveBridge = await detectLocalGpuBridge();
        if (mounted.current) setBridge(liveBridge);
        if (!liveBridge?.ok)
          throw new Error(liveBridge.error || 'Tarkista GPU-yhteys ja yritä uudelleen.');
        const result = await runLocalGpuRender(
          project,
          s.meshes,
          data,
          clip,
          settings,
          plan,
          format,
          safeFilename(name),
          abort.signal,
          (p) => {
            if (!mounted.current) return;
            const doneFrames = p.frame ?? 0;
            if (p.frame !== undefined) setCompleted(doneFrames);
            setFinalizing(p.stage === 'encoding');
            setMessage(p.message || '');
            if (typeof p.remainingSeconds === 'number' && Number.isFinite(p.remainingSeconds)) {
              setRemainingSeconds(p.remainingSeconds);
            }
            setProgress({
              phase:
                p.stage === 'preparing'
                  ? 'preparing'
                  : p.stage === 'encoding' || p.stage === 'done'
                    ? 'saving'
                    : 'rendering',
              samples: p.stage === 'done' ? settings.samples : 0,
              target: settings.samples,
              elapsed: p.elapsedSeconds ?? (performance.now() - started.current) / 1000,
              width: settings.width,
              height: settings.height,
              frame: Math.min(totalFrames - 1, doneFrames),
              frames: totalFrames,
              detail: p.message,
            });
          },
          (canvas, frameIndex) =>
            onPreview(canvas, {
              frame: frameIndex,
              samples: settings.samples,
              complete: true,
              time: test ? testTime : plan.time(frameIndex),
            }),
          test ? testTime : undefined,
          undefined,
          (finish) => {
            gpuFinish.current = finish;
          },
        );
        abort.signal.throwIfAborted();
        downloadRender(result.blob, result.filename, result.mime);
        if (mounted.current && result.mime === 'video/mp4') setMovie(result.blob);
        if (mounted.current) {
          const written = result.framesWritten ?? totalFrames;
          setCompleted(written);
          setRemainingSeconds(0);
          if (result.diagnostics) setGpuDiagnostics(result.diagnostics);
          setMessage(
            test
              ? 'GPU-testruutu renderöity ja ladattu.'
              : written < totalFrames
                ? clipSummary(written, settings.fps)
                : 'Animaatio renderöity paikallisella GPU:lla ja ladattu.',
          );
        }
        return;
      }

      const classification = test ? undefined : classifyAnimationFrames(data, clip, plan);
      let skipFrames: Set<number> | undefined;
      if (!test) {
        // Keep the native file picker in the click's activation, before yielding.
        const destination = resumePng
          ? await chooseResumePngDirectory(name)
          : await chooseAnimationDestination(format, name);
        abort.signal.throwIfAborted();
        if (resumePng && destination.directory) {
          setMessage('Tarkistetaan valmiita PNG-ruutuja');
          const inspected = await inspectResumePngDirectory(destination.directory);
          const validExisting = new Set(
            [...inspected.existingFrames].filter((index) => index >= 0 && index < plan.frames),
          );
          if (validExisting.size >= plan.frames) {
            setCompleted(plan.frames);
            setMessage('Kaikki aikavälin PNG-ruudut ovat jo valmiina valitussa kansiossa.');
            return;
          }
          skipFrames = validExisting;
          setCompleted(validExisting.size);
        }
        setMessage(
          format === 'mp4' ? 'Valmistellaan videotallennusta' : 'Valmistellaan kuvien tallennusta',
        );
        await yieldRenderUI(abort.signal);
        output = await createAnimationOutput(
          format,
          destination,
          settings,
          { data, clipId: clip.id },
          skipFrames?.size ?? 0,
          (blob, filename) => {
            archive?.(blob, filename);
            if (mounted.current && blob.type === 'video/mp4') setMovie(blob);
          },
        );
      }
      abort.signal.throwIfAborted();
      setMessage('Ladataan näkymän materiaaleja ja valaistusta');
      await yieldRenderUI(abort.signal);
      const snapshotMode: SnapshotMode = engine === 'pbr' ? 'raster' : 'trace';
      const owned = await prepareWithin<RenderSnapshot>(
        capture(snapshotMode).then((value) => {
          // capture may finish after cancellation; its owned resources must not leak.
          if (abort.signal.aborted) {
            value.dispose();
            abort.signal.throwIfAborted();
          }
          return value;
        }),
        abort.signal,
      );
      owned.aspect = settings.width / settings.height;
      snapshot = owned;

      const weights = frameSampleWeights(
        classification?.kinds,
        totalFrames,
        engine === 'pbr' ? 1 : samples,
        engine === 'pbr' ? 1 : motionSamples,
        skipFrames,
      );
      const eta = createEtaTracker({ frameWeights: weights });
      let frameBegin = performance.now();
      let computedCount = 0;
      let savedCount = skipFrames?.size ?? 0;

      const saveCallback = async (canvas: HTMLCanvasElement, index: number) => {
        abort.signal.throwIfAborted();
        if (test)
          downloadRender(
            await canvasPNG(canvas),
            `${safeFilename(name)}-${testTime.toFixed(2)}s.png`,
            'image/png',
          );
        else await output!.add(canvas, index);
        const now = performance.now();
        const isReused = classification?.kinds[index] === 'reused';
        if (!isReused) {
          eta.record(index, (now - frameBegin) / 1000, computedCount > 0);
          computedCount++;
        }
        frameBegin = now;
        savedCount++;
        if (mounted.current) {
          setCompleted(savedCount);
          const rem = eta.remaining(savedCount, index + 1, 0);
          if (rem !== undefined) setRemainingSeconds(rem);
        }
      };
      const poseCallback = (index: number) =>
        poseAnimationFrame(owned, data, clip, test ? testTime : plan.time(index));
      const previewCallback = (canvas: HTMLCanvasElement, preview: RenderFramePreview) =>
        onPreview(canvas, { ...preview, time: test ? testTime : plan.time(preview.frame) });
      const progressCallback = (p: RenderJobProgress) => {
        if (!mounted.current) return;
        setProgress(p);
        setMessage('');
        if (eta.hasEstimate && p.frame !== undefined) {
          const rem = eta.remaining(savedCount, p.frame, p.samples);
          if (rem !== undefined) setRemainingSeconds(rem);
        }
      };

      if (engine === 'pbr') {
        await renderRasterFrames(
          owned,
          {
            width: settings.width,
            reuseStillFrames: true,
            supersample: settings.supersample,
            skipFrames,
            shouldFinish: () => finishRequested.current,
          },
          abort.signal,
          progressCallback,
          totalFrames,
          poseCallback,
          saveCallback,
          previewCallback,
        );
      } else {
        const temporalWeight = settings.temporal && motionSamples <= 32 ? 0.78 : 0.6;
        await renderFrames(
          owned,
          {
            ...settings,
            reuseStillFrames: true,
            filterGlossyFactor: settings.filterGlossy,
            temporalWeight,
            skipFrames,
            shouldFinish: () => finishRequested.current,
            frameTargetSamples:
              classification && motionSamples !== samples
                ? (index) => (classification.kinds[index] === 'moving' ? motionSamples : samples)
                : undefined,
          },
          abort.signal,
          progressCallback,
          totalFrames,
          poseCallback,
          saveCallback,
          previewCallback,
        );
      }
      abort.signal.throwIfAborted();
      setFinalizing(true);
      setMessage(
        format === 'mp4' && !test ? 'Viimeistellään MP4-videota' : 'Viimeistellään kuvatallennusta',
      );
      await yieldRenderUI(abort.signal);
      await output?.finish(savedCount === totalFrames);
      output = undefined;
      abort.signal.throwIfAborted();
      if (mounted.current) {
        setRemainingSeconds(0);
        setMessage(
          test
            ? 'Testruutu tallennettu valitulla resoluutiolla ja laadulla.'
            : savedCount < totalFrames
              ? format === 'mp4'
                ? clipSummary(savedCount, fps)
                : `${savedCount} ruutua tallennettu PNG-kuvasarjaan.`
              : 'Animaatio renderöity ja tallennettu.',
        );
      }
    } catch (e) {
      await output?.cancel().catch(() => {});
      if (mounted.current)
        setMessage(
          abort.signal.aborted || (e as Error).name === 'AbortError'
            ? format === 'png'
              ? 'Renderöinti keskeytetty. PNG-kuvasarjan valmiit ruudut säilyvät.'
              : 'Renderöinti keskeytetty. Keskeneräinen MP4 ei ole valmis video.'
            : (e as Error).message,
        );
    } finally {
      abort.abort();
      snapshot?.dispose();
      controller.current = undefined;
      if (mounted.current) {
        setElapsed((performance.now() - started.current) / 1000);
        setRunning(false);
        onBusy(false);
      }
    }
  };
  const finishHere = async () => {
    if (!controller.current || finishRequested.current) return;
    finishRequested.current = true;
    setFinishing(true);
    setFinishError('');
    try {
      await gpuFinish.current?.();
    } catch {
      finishRequested.current = false;
      setFinishing(false);
      if (mounted.current) setFinishError('Viimeistelypyyntö ei mennyt perille. Yritä uudelleen.');
    }
  };
  const position = animationRenderPosition(completed, total, progress);
  const activeGpuPreset = denoise
    ? gpuQualityPresets.findIndex((p) => p.samples === samples && p.bounces === bounces)
    : -1;
  const activeTracePreset = denoise
    ? traceQualityPresets.findIndex(
        (p) =>
          p.samples === samples &&
          p.motionSamples === motionSamples &&
          p.bounces === bounces &&
          p.renderScale === renderScale &&
          p.filterGlossy === filterGlossy,
      )
    : -1;
  return (
    <>
      <details className="animation-export-panel">
        <summary>
          Renderöi animaatio · HD–4K
          {bridge?.ok ? ` · GPU valmis (${bridge.backend})` : ''}
        </summary>
        <fieldset disabled={running} hidden={running} className="animation-export-settings">
          <label>
            Renderöintitapa
            <select
              aria-label="Animaation renderöintitapa"
              value={engine}
              onChange={(e) => {
                const next = e.target.value as AnimationRenderEngine;
                userPickedEngine.current = true;
                setEngine(next);
                if (next === 'gpu') {
                  setSamples(64);
                  setBounces(8);
                  setDenoise(true);
                  void checkBridge(false);
                }
              }}
            >
              <option value="gpu">
                {bridge?.ok
                  ? `Paikallinen GPU · ${bridge.backend} (suositus)`
                  : 'Paikallinen GPU-kiihdytin (Cycles)'}
              </option>
              <option value="trace">Säteenseuranta · selain (WebGL)</option>
              <option value="pbr">Nopea PBR · selain (luonnos)</option>
            </select>
          </label>
          {engine === 'gpu' ? (
            <label>
              Laatu (GPU)
              <select
                aria-label="Animaation laatu"
                value={activeGpuPreset}
                onChange={(e) => {
                  const preset = gpuQualityPresets[Number(e.target.value)];
                  if (preset) {
                    setSamples(preset.samples);
                    setBounces(preset.bounces);
                    setDenoise(true);
                  }
                }}
              >
                {gpuQualityPresets.map((p, i) => (
                  <option key={p.name} value={i}>
                    {p.name} · {p.samples} näytettä
                  </option>
                ))}
                <option value={-1}>Omat asetukset</option>
              </select>
            </label>
          ) : engine === 'trace' ? (
            <label>
              Laatu
              <select
                aria-label="Animaation laatu"
                value={activeTracePreset}
                onChange={(e) => {
                  const preset = traceQualityPresets[Number(e.target.value)];
                  if (preset) {
                    setSamples(preset.samples);
                    setMotionSamples(preset.motionSamples);
                    setBounces(preset.bounces);
                    setRenderScale(preset.renderScale);
                    setFilterGlossy(preset.filterGlossy);
                    setDenoise(true);
                    setTemporal(true);
                  }
                }}
              >
                {traceQualityPresets.map((p, i) => (
                  <option key={p.name} value={i}>
                    {p.name} ·{' '}
                    {p.motionSamples !== p.samples
                      ? `${p.motionSamples}/${p.samples} näytettä`
                      : `${p.samples} näytettä`}
                  </option>
                ))}
                <option value={-1}>Omat asetukset</option>
              </select>
            </label>
          ) : (
            <label>
              Reunanpehmennys
              <select
                aria-label="PBR-reunanpehmennys"
                value={supersample}
                onChange={(e) => setSupersample(Number(e.target.value) as 1 | 1.5 | 2)}
              >
                <option value={1}>1× · vakaa MSAA (suositus)</option>
                <option value={1.5}>1,5× · terävä</option>
                <option value={2}>2× · huippulaatu</option>
              </select>
            </label>
          )}
          <label>
            Resoluutio
            <select
              aria-label="Animaation resoluutio"
              value={resolution}
              onChange={(e) => {
                const index = Number(e.target.value);
                setResolution(index);
                const r = animationResolutions[index];
                onAspect(r.width / r.height);
              }}
            >
              {animationResolutions.map((r, i) => (
                <option key={r.name} value={i}>
                  {r.name} · {r.width} × {r.height}
                </option>
              ))}
            </select>
          </label>
          <label>
            Kuvataajuus · fps
            <input
              aria-label="Animaation kuvataajuus"
              inputMode="decimal"
              list="animation-frame-rates"
              value={fpsInput}
              onChange={(e) => setFpsInput(e.target.value)}
            />
            <datalist id="animation-frame-rates">
              {[10, 24, 25, 30, 60].map((n) => (
                <option key={n} value={n} />
              ))}
            </datalist>
          </label>
          <label>
            Alku · s
            <input
              aria-label="Renderöinnin alku"
              type="number"
              min={0}
              step="0.1"
              value={start}
              onChange={(e) => setStart(Number(e.target.value))}
            />
          </label>
          <label>
            Loppu · s
            <input
              aria-label="Renderöinnin loppu"
              type="number"
              min={0}
              max={s.clip?.duration}
              step="0.1"
              value={end}
              onChange={(e) => setEnd(Number(e.target.value))}
            />
          </label>
          <label>
            Tiedosto
            <select
              aria-label="Animaation tiedostomuoto"
              value={format}
              onChange={(e) => setFormat(e.target.value as AnimationOutputFormat)}
            >
              <option value="mp4">MP4 · korkea laatu</option>
              <option value="png">PNG-kuvasarja · häviötön</option>
            </select>
          </label>
          {keys.length >= 2 && (
            <label>
              Scene-väli
              <select
                aria-label="Valitse scene-väli"
                value=""
                onChange={(e) => {
                  const index = Number(e.target.value);
                  if (index === -1 && s.clip) {
                    setStart(0);
                    setEnd(s.clip.duration);
                  } else if (keys[index]) {
                    const current = keys[index];
                    const next = keys[index + 1];
                    setStart(current.time);
                    setEnd(
                      next
                        ? next.time + next.hold
                        : Math.min(
                            s.clip?.duration ?? current.time + current.hold,
                            current.time + Math.max(current.hold, 0.5),
                          ),
                    );
                  }
                }}
              >
                <option value="">Valitse osuus…</option>
                <option value={-1}>Koko klippi (0 – {s.clip?.duration.toFixed(1)} s)</option>
                {keys.slice(0, -1).map((k, i) => (
                  <option key={k.id} value={i}>
                    {k.name} → {keys[i + 1].name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {(engine === 'gpu' || engine === 'trace') && (
            <>
              <label>
                {engine === 'trace' ? 'Näytteet (pysähdys)' : 'Näytteitä / ruutu'}
                <input
                  aria-label="Animaation näytemäärä"
                  type="number"
                  min={1}
                  max={65536}
                  step={1}
                  value={samples}
                  onChange={(e) => setSamples(Number(e.target.value))}
                />
              </label>
              {engine === 'trace' && (
                <>
                  <label title="Liikkuvat ruudut käyttävät tätä näytemäärää; pysähdysruudut lasketaan täydellä näytemäärällä.">
                    Näytteet (liike)
                    <input
                      aria-label="Animaation liikkeen näytemäärä"
                      type="number"
                      min={1}
                      max={65536}
                      step={1}
                      value={motionSamples}
                      onChange={(e) => setMotionSamples(Number(e.target.value))}
                    />
                  </label>
                  <label title="Laskee valaistuksen alemmalla tarkkuudella ja palauttaa puunsyyt täysresoluutioisista ohjauskuvista.">
                    Valaistuksen tarkkuus
                    <select
                      aria-label="Valaistuksen tarkkuus"
                      value={renderScale}
                      disabled={!denoise}
                      onChange={(e) => setRenderScale(Number(e.target.value))}
                    >
                      {renderScales.map((item) => (
                        <option key={item.value} value={item.value}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </>
              )}
              <label>
                Valon kimmokkeet
                <select
                  aria-label="Animaation valon kimmokkeet"
                  value={bounces}
                  onChange={(e) => setBounces(Number(e.target.value))}
                >
                  {[4, 6, 8, 12, 16].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
              <label className="camera-checkbox">
                <input
                  type="checkbox"
                  checked={denoise}
                  onChange={(e) => setDenoise(e.target.checked)}
                />{' '}
                {engine === 'gpu' ? 'AI-kohinanpoisto' : 'Kohinanpoisto'}
              </label>
              {engine === 'gpu' && (
                <>
                  {denoise && (
                    <label title="OIDN tarkka säilyttää puunsyyt ja yksityiskohdat parhaiten; OptiX käyttää RTX Tensor -ytimiä ja on nopein.">
                      Kohinanpoistaja (GPU)
                      <select
                        aria-label="GPU-kohinanpoistaja"
                        value={gpuDenoiser}
                        onChange={(e) => setGpuDenoiser(e.target.value as GpuDenoiserMode)}
                      >
                        <option value="oidn-accurate">OIDN · tarkka (suositus)</option>
                        <option value="oidn-fast">OIDN · nopea</option>
                        {(!bridge?.ok || bridge.backend === 'OPTIX') && (
                          <option value="optix">OptiX · RTX Tensor (nopein)</option>
                        )}
                      </select>
                    </label>
                  )}
                  <label
                    className="camera-checkbox"
                    title="Lisää CAD-reunoihin hienovaraisen 1 mm reunavalopyöristyksen (Cycles Bevel) ilman geometrian muokkausta."
                  >
                    <input
                      type="checkbox"
                      checked={gpuMicroBevel}
                      onChange={(e) => setGpuMicroBevel(e.target.checked)}
                    />{' '}
                    Pehmeät reunavalot (Micro-Bevel)
                  </label>
                  <label
                    className="camera-checkbox"
                    title="Käyttää fysikaalista Nishita-taivasta studion HDRI:n sijaan, kun Aurinko on käytössä."
                  >
                    <input
                      type="checkbox"
                      checked={gpuPhysicalSky}
                      onChange={(e) => setGpuPhysicalSky(e.target.checked)}
                    />{' '}
                    Fysikaalinen taivas (Nishita)
                  </label>
                  <label
                    className="camera-checkbox"
                    title="Pitää rakennuksen ja kalusteiden pystylinjat suorina (2-pisteperspektiivi), vaikka kamera olisi kallistettu."
                  >
                    <input
                      type="checkbox"
                      checked={gpuVerticalShift}
                      onChange={(e) => setGpuVerticalShift(e.target.checked)}
                    />{' '}
                    Suorista pystylinjat (2-pisteperspektiivi)
                  </label>
                  <label
                    className="camera-checkbox"
                    title="Lisää hienovaraisen pehmeän valohehkun LED-listoille ja kirkkaille valonlähteille."
                  >
                    <input
                      type="checkbox"
                      checked={gpuBloom}
                      onChange={(e) => setGpuBloom(e.target.checked)}
                    />{' '}
                    Valohehku (Bloom)
                  </label>
                  <label
                    className="camera-checkbox"
                    title="Ensimmäiset kimmokkeet fysikaalisesti ja syvemmät nurkkakimmokkeet nopeutettuna (~1,5× nopeampi sisätiloissa)."
                  >
                    <input
                      type="checkbox"
                      checked={gpuFastGi}
                      onChange={(e) => setGpuFastGi(e.target.checked)}
                    />{' '}
                    Nopea GI (Fast GI)
                  </label>
                  <label
                    className="camera-checkbox"
                    title="Lisää elokuvamaisen kameran ja liikkuvien osien liike-epäterävyyden (erityisen sulava 24 fps -videoissa)."
                  >
                    <input
                      type="checkbox"
                      checked={gpuMotionBlur}
                      onChange={(e) => setGpuMotionBlur(e.target.checked)}
                    />{' '}
                    Liike-epäterävyys (Motion Blur)
                  </label>
                  <label
                    className="camera-checkbox"
                    title="Tarkentaa kuvan kameran kohdepisteeseen ja pehmentää hienovaraisesti taustaa (f/4)."
                  >
                    <input
                      type="checkbox"
                      checked={gpuDof}
                      onChange={(e) => setGpuDof(e.target.checked)}
                    />{' '}
                    Syväterävyys (Depth of Field)
                  </label>
                </>
              )}
              {engine === 'trace' && (
                <label
                  className="camera-checkbox"
                  title="Vakauttaa kameraliikkeen hajavalaistusta. Lasi ja heijastukset säilyvät nykyisestä kuvasta."
                >
                  <input
                    type="checkbox"
                    checked={temporal}
                    disabled={!denoise}
                    onChange={(e) => setTemporal(e.target.checked)}
                  />{' '}
                  Vakauta valaistus liikkeessä
                </label>
              )}
            </>
          )}
          <div className="camera-actions">
            {engine === 'gpu' && !bridge?.ok && (
              <button type="button" onClick={() => void checkBridge(false)}>
                Tarkista GPU-yhteys
              </button>
            )}
            <button onClick={() => void run(true)}>Testrenderöi nykyinen ruutu</button>
            {engine !== 'gpu' && format === 'png' && canPickDirectory && (
              <button
                onClick={() => void run(false, true)}
                title="Valitse aiemmin aloitettu PNG-vientikansio ja jatka puuttuvista ruuduista"
              >
                Jatka PNG-kansiota
              </button>
            )}
            <button
              className="button dark"
              disabled={engine === 'gpu' && !bridge?.ok}
              onClick={() => void run(false)}
            >
              Renderöi animaatio
            </button>
          </div>
        </fieldset>
        {!running && engine === 'gpu' && (
          <>
            <p className="muted">
              {bridge?.ok
                ? `Paikallinen GPU-kiihdytin valmis: ${bridge.device} (${bridge.backend}, Blender ${bridge.blenderVersion}). Analyyttiset LED-valot, arkkitehtilasi, Micro-Bevel, AgX-kontrasti ja mallin välimuisti aktiivisina.`
                : bridge?.error || 'Tarkistetaan GPU-yhteyttä…'}
            </p>
            {bridge?.ok && !bridge.canFinish && (
              <p>
                Päivitä ja käynnistä GPU-kiihdytin uudelleen, jotta voit viimeistellä videon kesken
                renderöinnin.
              </p>
            )}
            <GpuBridgeConnection
              bridge={bridge}
              disabled={running}
              onRecheck={() => checkBridge(false)}
            />
          </>
        )}
        {!running && previewSummary && (
          <p className="muted">
            {previewSummary.exact
              ? `${previewSummary.frames} ruutua: ${previewSummary.moving} liikkuvaa · ${previewSummary.still} pysähdystä · ${previewSummary.reused} kopioitavaa (ei lasketa uudelleen).`
              : `${previewSummary.frames} ruutua valitulla aikavälillä.`}
          </p>
        )}
        {!running && engine !== 'gpu' && (
          <p className="muted">
            {engine === 'pbr'
              ? 'Nopea PBR-vienti sopii kamerareitin ja ajoituksen pikavarmistukseen sekunneissa.'
              : 'Selaimen WebGL-säteenseuranta toimii ilman taustapalvelua. Suurissa sisätiloissa paikallinen GPU-kiihdytin on huomattavasti nopeampi ja puhtaampi.'}
          </p>
        )}
      </details>
      {(running || message) && (
        <section
          className="animation-export-progress"
          aria-label="Animaation renderöinnin tila"
          aria-busy={running}
        >
          <div className="animation-export-heading">
            <strong>
              {running
                ? finalizing
                  ? 'Viimeistellään tallennusta'
                  : `Renderöidään ruutua ${Math.min(total, (progress?.frame ?? 0) + 1)} / ${total}`
                : 'Renderöintityön tila'}
            </strong>
            <span>
              {completed} / {total} ruutua · kulunut {formatDuration(elapsed)}
              {running && !finishing && !finalizing && remainingSeconds !== undefined
                ? ` · jäljellä n. ${formatDuration(remainingSeconds)}`
                : ''}
            </span>
            {running && total > 1 && (engine !== 'gpu' || gpuFinish.current) && (
              <button
                disabled={finishing || finalizing || completed < 1 || completed >= total}
                onClick={() => void finishHere()}
              >
                {finishing
                  ? 'Viimeistellään…'
                  : format === 'png' && engine !== 'gpu'
                    ? 'Viimeistele kuvasarja tähän'
                    : 'Viimeistele tähän'}
              </button>
            )}
            {running && !finalizing && (
              <button onClick={() => controller.current?.abort()}>Peruuta renderöinti</button>
            )}
          </div>
          <progress
            aria-label="Animaation kokonaisedistyminen"
            max={Math.max(1, total)}
            value={position}
          />
          {running && !finalizing && engine === 'trace' && (
            <div className="animation-export-samples">
              <span>
                {progress?.samples ?? 0} / {progress?.target ?? samples} näytettä tässä ruudussa
              </span>
              <progress
                aria-label="Nykyisen ruudun näytteet"
                max={progress?.target ?? samples}
                value={progress?.samples ?? 0}
              />
            </div>
          )}
          <p role="status">
            {message || progress?.detail || 'Valmistellaan renderöintiä'}
            {running && !finalizing && remainingSeconds === undefined && total > 1
              ? ' · aika-arvio lasketaan ensimmäisten ruutujen jälkeen'
              : ''}
          </p>
          {finishError && <p role="alert">{finishError}</p>}
          {!running && movieUrl && (
            <video
              aria-label="Valmis animaatio"
              controls
              playsInline
              preload="metadata"
              src={movieUrl}
              style={{ width: '100%' }}
            />
          )}
          {(progress?.diagnostics || gpuDiagnostics) && !running && (
            <button
              className="animation-render-diagnostics"
              onClick={() =>
                downloadFile(
                  JSON.stringify(gpuDiagnostics ?? progress?.diagnostics, null, 2),
                  'nivo-animation-render-diagnostics.json',
                  'application/json',
                )
              }
            >
              Lataa suorituskykyraportti
            </button>
          )}
        </section>
      )}
    </>
  );
}
