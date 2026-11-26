import { useEffect, useMemo, useRef, useState } from 'react';
import type { AnimationWorkspaceState } from './AnimationWorkspace';
import type { RenderSnapshot, SnapshotMode } from '../render/snapshot';
import {
  animationRenderPlan,
  animationRenderPosition,
  animationResolutions,
  classifyAnimationFrames,
  poseAnimationFrame,
  type AnimationRenderEngine,
} from '../render/animationRender';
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
import { downloadFile, safeFilename } from '../storage/projects';

const qualityPresets = [
  {
    name: 'Turbo-animaatio',
    samples: 64,
    motionSamples: 16,
    bounces: 4,
    renderScale: 0.75,
    filterGlossy: 0.5,
  },
  {
    name: 'Nopea animaatio',
    samples: 64,
    motionSamples: 32,
    bounces: 4,
    renderScale: 1,
    filterGlossy: 0.35,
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
] as const;

const renderScales = [
  { value: 1, label: '100 % · natiivi' },
  { value: 0.75, label: '75 % · ~1,8× nopeampi' },
  { value: 0.5, label: '50 % · ~4× nopeampi' },
] as const;

export function AnimationExportPanel({
  state: s,
  name,
  capture,
  onBusy,
  onAspect,
  onPreview,
}: {
  state: AnimationWorkspaceState;
  name: string;
  capture: (mode?: SnapshotMode) => Promise<RenderSnapshot>;
  onBusy: (busy: boolean) => void;
  onAspect: (aspect: number) => void;
  onPreview: (canvas: HTMLCanvasElement, preview: RenderFramePreview & { time: number }) => void;
}) {
  const [engine, setEngine] = useState<AnimationRenderEngine>('trace');
  const [resolution, setResolution] = useState(1),
    [fps, setFPS] = useState(30);
  const [samples, setSamples] = useState(64),
    [motionSamples, setMotionSamples] = useState(16),
    [denoise, setDenoise] = useState(true);
  const [bounces, setBounces] = useState(4);
  const [renderScale, setRenderScale] = useState(0.75);
  const [filterGlossy, setFilterGlossy] = useState(0.5);
  const [supersample, setSupersample] = useState<1 | 1.5 | 2>(1);
  const [temporal, setTemporal] = useState(true);
  const [start, setStart] = useState(0),
    [end, setEnd] = useState(s.clip?.duration ?? 1);
  const [format, setFormat] = useState<AnimationOutputFormat>('mp4');
  const [running, setRunning] = useState(false),
    [message, setMessage] = useState('');
  const [progress, setProgress] = useState<RenderJobProgress>();
  const [completed, setCompleted] = useState(0),
    [average, setAverage] = useState(0);
  const [total, setTotal] = useState(0),
    [elapsed, setElapsed] = useState(0),
    [finalizing, setFinalizing] = useState(false);
  const started = useRef(0);
  const controller = useRef<AbortController | undefined>(undefined);
  const mounted = useRef(true);
  const canPickDirectory =
    typeof window !== 'undefined' && 'showDirectoryPicker' in (window as unknown as object);
  const keys = s.clip?.camera?.keys ?? [];

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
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
    started.current = performance.now();
    setRunning(true);
    setMessage('Valitaan tallennuspaikkaa');
    setCompleted(0);
    setAverage(0);
    setProgress(undefined);
    setElapsed(0);
    setFinalizing(false);
    setTotal(test ? 1 : Math.max(0, Math.ceil((end - start) * fps)));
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
      };
      const plan = animationRenderPlan(settings, s.clip.duration);
      setTotal(test ? 1 : plan.frames);
      if (s.dirty)
        throw new Error(
          'Tallenna objektien keskeneräiset asentomuutokset avainruuduksi ennen renderöintiä.',
        );
      // A private clip/data snapshot makes every frame independent of elapsed wall time.
      const data = structuredClone(s.data),
        clip = structuredClone(s.clip);
      if (!clip.camera?.keys.length) throw new Error('Lisää kamerareitille vähintään yksi scene.');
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
      const testTime = s.currentTime();
      let previous = performance.now(),
        measured = 0,
        measuredFrames = 0;
      const saveCallback = async (canvas: HTMLCanvasElement, index: number) => {
        abort.signal.throwIfAborted();
        if (test)
          downloadFile(
            await canvasPNG(canvas),
            `${safeFilename(name)}-${testTime.toFixed(2)}s.png`,
            'image/png',
          );
        else await output!.add(canvas, index);
        const now = performance.now();
        // Exclude the first rendered frame's startup from the per-frame estimate.
        if (measuredFrames > 0) measured += (now - previous) / 1000;
        measuredFrames++;
        previous = now;
        if (mounted.current) {
          setCompleted((prev) => Math.max(prev + 1, (skipFrames?.size ?? 0) + measuredFrames));
          if (measuredFrames > 1) setAverage(measured / (measuredFrames - 1));
        }
      };
      const poseCallback = (index: number) =>
        poseAnimationFrame(owned, data, clip, test ? testTime : plan.time(index));
      const previewCallback = (canvas: HTMLCanvasElement, preview: RenderFramePreview) =>
        onPreview(canvas, { ...preview, time: test ? testTime : plan.time(preview.frame) });
      const progressCallback = (p: RenderJobProgress) => {
        if (mounted.current) {
          setProgress(p);
          setMessage('');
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
          },
          abort.signal,
          progressCallback,
          test ? 1 : plan.frames,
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
            frameTargetSamples:
              classification && motionSamples !== samples
                ? (index) => (classification.kinds[index] === 'moving' ? motionSamples : samples)
                : undefined,
          },
          abort.signal,
          progressCallback,
          test ? 1 : plan.frames,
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
      await output?.finish();
      output = undefined;
      abort.signal.throwIfAborted();
      if (mounted.current)
        setMessage(
          test
            ? 'Testruutu tallennettu valitulla resoluutiolla ja laadulla.'
            : 'Animaatio renderöity ja tallennettu.',
        );
    } catch (e) {
      await output?.cancel().catch(() => {});
      if (mounted.current)
        setMessage(
          abort.signal.aborted || (e as Error).name === 'AbortError'
            ? format === 'png'
              ? 'Renderöinti keskeytetty. PNG-kuvasarjan valmiit ruudut säilyvät ja työtä voi jatkaa.'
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
  const position = animationRenderPosition(completed, total, progress);
  const duration = (seconds: number) =>
    `${Math.floor(seconds / 60)} min ${Math.floor(seconds % 60)} s`;
  const activePreset = denoise
    ? qualityPresets.findIndex(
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
        <summary>Renderöi animaatio · HD–4K</summary>
        <fieldset disabled={running} hidden={running} className="animation-export-settings">
          <label>
            Renderöintitapa
            <select
              aria-label="Animaation renderöintitapa"
              value={engine}
              onChange={(e) => setEngine(e.target.value as AnimationRenderEngine)}
            >
              <option value="trace">Säteenseuranta · fotorealistinen</option>
              <option value="pbr">Nopea PBR · sekunteja</option>
            </select>
          </label>
          {engine === 'trace' ? (
            <label>
              Laatu
              <select
                aria-label="Animaation laatu"
                value={activePreset}
                onChange={(e) => {
                  const preset = qualityPresets[Number(e.target.value)];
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
                {qualityPresets.map((p, i) => (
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
            Kuvataajuus
            <select
              aria-label="Animaation kuvataajuus"
              value={fps}
              onChange={(e) => setFPS(Number(e.target.value))}
            >
              {[24, 25, 30, 60].map((n) => (
                <option key={n} value={n}>
                  {n} fps
                </option>
              ))}
            </select>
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
          {engine === 'trace' && (
            <>
              <label>
                Näytteet (pysähdys)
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
              <label title="Liikkuvat ruudut käyttävät tätä näytemäärää; pysähdysruudut lasketaan täydellä näytemäärällä, koska ne toistuvat useita kertoja.">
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
              <label title="Laskee säteenseurannan valaistuksen alemmalla tarkkuudella ja palauttaa puunsyyt sekä reunat täysresoluutioisista ohjauskuvista.">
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
              <label>
                Valon kimmokkeet
                <select
                  aria-label="Animaation valon kimmokkeet"
                  value={bounces}
                  onChange={(e) => setBounces(Number(e.target.value))}
                >
                  {[2, 4, 8, 16].map((n) => (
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
                Kohinanpoisto
              </label>
              <label
                className="camera-checkbox"
                title="Vakauttaa kameraliikkeen hajavalaistusta. Lasi ja heijastukset säilyvät nykyisestä kuvasta. Liikkuvat objektit nollaavat historian."
              >
                <input
                  type="checkbox"
                  checked={temporal}
                  disabled={!denoise}
                  onChange={(e) => setTemporal(e.target.checked)}
                />{' '}
                Vakauta valaistus liikkeessä
              </label>
            </>
          )}
          <div className="camera-actions">
            <button onClick={() => void run(true)}>Testrenderöi nykyinen ruutu</button>
            {format === 'png' && canPickDirectory && (
              <button
                onClick={() => void run(false, true)}
                title="Valitse aiemmin aloitettu PNG-vientikansio ja jatka puuttuvista ruuduista"
              >
                Jatka PNG-kansiota
              </button>
            )}
            <button className="button dark" onClick={() => void run(false)}>
              Renderöi animaatio
            </button>
          </div>
        </fieldset>
        {!running && previewSummary && (
          <p className="muted">
            {previewSummary.exact
              ? `${previewSummary.frames} ruutua: ${previewSummary.moving} liikkuvaa · ${previewSummary.still} pysähdystä · ${previewSummary.reused} kopioitavaa (uudelleenkäyttö ilman uudelleenlaskentaa).`
              : `${previewSummary.frames} ruutua valitulla aikavälillä.`}
          </p>
        )}
        {!running && (
          <p className="muted">
            {engine === 'pbr'
              ? 'Nopea PBR-vienti käyttää näytönohjaimen reaaliaikaista materiaali- ja varjorenderöintiä. Koko kierros valmistuu yleensä sekunneissa ja sopii reitin tarkistukseen sekä esittelyihin.'
              : 'Turbo-säteenseuranta yhdistää 75 % valaistusskaalan (täysresoluutioinen albedon ja reunojen palautus), kevyemmät liikeruudut ja suuremmat GPU-erät. Aloita testruudusta ja pidä välilehti näkyvissä.'}
          </p>
        )}
        {format === 'png' && !running && (
          <p className="muted">
            Valitse tallennuskansio. Keskeytyksen jälkeen voit jatkaa puuttuvista ruuduista Jatka
            PNG-kansiota -painikkeella.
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
              {completed} / {total} ruutua tallennettu · {duration(elapsed)}
            </span>
            {running && (
              <button onClick={() => controller.current?.abort()}>Keskeytä renderöinti</button>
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
            {running &&
              !finalizing &&
              ((progress?.diagnostics?.reusedFrames ?? 0) > 0
                ? ' · pysähdyksen valmis kuva käytetään uudelleen'
                : average > 0
                  ? ` · suuntaa-antava arvio jäljellä ${duration(Math.ceil(Math.max(0, total - position) * average))}`
                  : total > 1
                    ? ' · aika-arvio tarkentuu kahden valmistuneen ruudun jälkeen'
                    : ' · ensimmäinen ruutu sisältää myös alkuvalmistelun')}
          </p>
          {progress?.diagnostics && !running && (
            <button
              className="animation-render-diagnostics"
              onClick={() =>
                downloadFile(
                  JSON.stringify(progress.diagnostics, null, 2),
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
