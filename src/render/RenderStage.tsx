import { watchGraphicsContext, contextLostMessage } from '../viewport/graphicsContext';
import { defaultFocalLength } from './cameraLens';
import { EmissionControls } from '../ui/EmissionControls';
import { SurfaceMaps } from '../ui/MaterialSurface';
import { SurfaceFinish } from '../ui/SurfaceFinish';
import { MaterialPicker } from '../ui/MaterialPicker';
import { faceMaterialBody } from '../model/faceMaterials';
import { PaintScope } from '../ui/PaintScope';
import type { PaintScope as Scope } from '../model/faceMaterials';
import {
  traceDefaults,
  traceStatusLabel,
  type TraceStatus,
  type TraceOptions,
} from './progressive';
import type { RenderSnapshot } from './snapshot';
import type { RenderJobOptions } from './traceJob';
import {
  defaultAppearance,
  findPreset,
  hasAppearanceTexture,
  materialPresets,
  textureDefaults,
  type Appearance,
  type CustomMaterial,
  type TextureAsset,
  type TexturePlacement,
} from '../model/materials';
import { patternCanvas } from './materials';
import { woodGrainRotation } from '../model/textureVariation';
import { pbrMapUrl } from '../model/pbrCatalog';
import {
  surfaceCollectionName,
  surfaceGroups,
  type SurfaceGroup,
} from '../model/surfaceCollection';
import { importTexture, withColorTexture } from '../storage/textures';
import { useEffect, useRef, useState, useMemo } from 'react';
import { ArrowLeft, Download, Maximize, MousePointer2, Paintbrush, Move } from 'lucide-react';
import type { BodyMesh } from '../cad/protocol';
import type { Body } from '../model/project';
import { CommitCheckbox } from '../ui/CommitCheckbox';
import { BodyColor } from '../ui/BodyColor';
import type { ColorPreview } from '../model/colorPreview';
import { useDownloadRender } from '../cloud/useRenderArchive';
import { downloadFile, safeFilename } from '../storage/projects';
import { createRenderScene, materialNames, type RenderSettings } from './scene';
import { LightingPanel } from './LightingPanel';
import { ImageLookControls } from './ImageLookControls';
import { SavedRenderViews } from './SavedRenderViews';
import type { RenderView } from '../model/renderViews';
import type { GpuDenoiserMode } from './animationRender';
import {
  detectLocalGpuBridge,
  runLocalGpuStillRender,
  type LocalBridgeHealth,
  type LocalBridgeProgress,
} from './localBridge';
import { GpuBridgeConnection } from './GpuBridgeConnection';

type Props = {
  compact?: boolean;
  onPaint: (
    id: string,
    face: number | undefined,
    appearance: Appearance,
    color: string,
    sampled?: boolean,
  ) => Promise<boolean>;
  onStartRender: (snapshot: RenderSnapshot, options: RenderJobOptions, name: string) => void;
  renderJobActive: boolean;
  bodies: Body[];
  meshes: BodyMesh[];
  selectedIds: string[];
  selectedPointId: string;
  selectPoint: (id: string) => void;
  settings: RenderSettings;
  views?: RenderView[];
  onViews: (views: RenderView[]) => Promise<boolean>;
  name: string;
  busy: boolean;
  error: string;
  onMaterial: (ids: string[], material: NonNullable<Body['material']>) => void;
  onColor: (ids: string[], color: string) => void;
  colorPreview?: ColorPreview;
  onPreviewColor: (ids: string[], color?: string) => void;
  onSettings: (settings: RenderSettings) => Promise<unknown>;
  onClose: () => void;
  assets?: Record<string, TextureAsset>;
  materials?: CustomMaterial[];
  onAppearance: (
    ids: string[],
    appearance: Appearance,
    color?: string,
    asset?: { id: string; asset: TextureAsset },
  ) => Promise<boolean>;
  onSaveMaterial: (name: string, appearance: Appearance, color: string) => Promise<boolean>;
};

function TextureNumber({
  value,
  min,
  max,
  label,
  onValue,
  onCommit,
}: {
  value: number;
  min: number;
  max: number;
  label: string;
  onValue: (value: number) => void;
  onCommit?: () => void;
}) {
  const display = (n: number) => String(Math.round(n * 100) / 100);
  const [text, setText] = useState(() => display(value));
  useEffect(() => setText(display(value)), [value]);
  return (
    <input
      aria-label={label}
      type="number"
      step="any"
      min={min}
      max={max}
      value={text}
      onChange={(e) => {
        const raw = e.currentTarget.value,
          n = Number(raw);
        setText(raw);
        if (raw && Number.isFinite(n) && n >= min && n <= max) onValue(n);
      }}
      onBlur={() => {
        setText(display(value));
        onCommit?.();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && onCommit) {
          e.preventDefault();
          onCommit();
        }
      }}
    />
  );
}

export function RenderStage(props: Props) {
  const downloadRender = useDownloadRender();
  const { bodies, meshes, settings, selectedIds, busy, compact } = props;
  const [mobileSettingsOpen, setMobileSettingsOpen] = useState(false);
  const [target, setTarget] = useState(
    selectedIds.some((id) => bodies.some((b) => b.id === id)) ? 'selection' : 'all',
  );
  const [lightingDraft, setLightingDraft] = useState<RenderSettings>();
  const lightingDraftRef = useRef<RenderSettings>(undefined);
  const lightingCommitRef = useRef<RenderSettings>(undefined);
  const effectiveSettings = lightingDraft ?? settings;
  const previewLighting = (next: RenderSettings) => {
    lightingDraftRef.current = next;
    setLightingDraft(next);
  };
  const commitLighting = async (next = lightingDraftRef.current) => {
    if (busy || !next || lightingCommitRef.current === next) return;
    lightingCommitRef.current = next;
    previewLighting(next);
    try {
      if (JSON.stringify(next) !== JSON.stringify(settings))
        return (await props.onSettings(next)) !== false;
      return true;
    } finally {
      if (lightingDraftRef.current === next) {
        lightingDraftRef.current = undefined;
        setLightingDraft(undefined);
      }
      lightingCommitRef.current = undefined;
    }
  };
  const [width, setWidth] = useState(2400);
  const [jobSamples, setJobSamples] = useState(64);
  const [exportMode, setExportMode] = useState<'quick' | 'path' | 'gpu'>('quick');
  const [exporting, setExporting] = useState(false);
  const [gpuBridge, setGpuBridge] = useState<LocalBridgeHealth>();
  const [gpuSamples, setGpuSamples] = useState(128);
  const [gpuDenoiser, setGpuDenoiser] = useState<GpuDenoiserMode>('oidn-accurate');
  const [gpuMicroBevel, setGpuMicroBevel] = useState(true);
  const [gpuPhysicalSky, setGpuPhysicalSky] = useState(true);
  const [gpuVerticalShift, setGpuVerticalShift] = useState(false);
  const [gpuBloom, setGpuBloom] = useState(true);
  const [gpuFastGi, setGpuFastGi] = useState(false);
  const [gpuDof, setGpuDof] = useState(false);
  const [gpuRunning, setGpuRunning] = useState(false);
  const [gpuProgress, setGpuProgress] = useState<LocalBridgeProgress>();
  const [gpuDiagnostics, setGpuDiagnostics] = useState<Record<string, unknown>>();
  const gpuAbort = useRef<AbortController | undefined>(undefined);
  const mounted = useRef(true);
  const [error, setError] = useState('');
  const [graphicsError, setGraphicsError] = useState('');
  const [generation, retryGraphics] = useState(0);
  const recoveredView =
    useRef<ReturnType<ReturnType<typeof createRenderScene>['cameraView']>>(undefined);
  const [renderTab, setRenderTab] = useState<'material' | 'lighting' | 'image'>('material');
  const [traceOptions, setTraceOptions] = useState<TraceOptions>(traceDefaults);
  const [trace, setTrace] = useState<TraceStatus>({ state: 'off', samples: 0 });
  const [tool, setTool] = useState<'select' | 'texture' | 'paint'>('select');
  const [paintScope, setPaintScope] = useState<Scope>('body');
  const [paintPick, setPaintPick] = useState(false);
  const [sampledBrush, setSampledBrush] = useState(false);
  const [brush, setBrush] = useState({
    appearance: defaultAppearance('oak'),
    color: findPreset('oak').color,
  });
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState(surfaceCollectionName);
  const [surfaceGroup, setSurfaceGroup] = useState<SurfaceGroup | ''>('Puut');
  const [textureDraft, setTextureDraft] = useState<{
    id: string;
    appearance: Appearance;
  }>();
  const textureSource = useRef<string>('');
  const draftRef = useRef(textureDraft);
  draftRef.current = textureDraft;
  const committing = useRef(false);
  const [materialName, setMaterialName] = useState('');
  const imageInput = useRef<HTMLInputElement>(null);
  const panelScroll = useRef<HTMLDivElement>(null);
  const changeTexture = (texture: TexturePlacement) => {
    const old = draftRef.current;
    if (!old) return;
    const next = { ...old, appearance: { ...old.appearance, texture } };
    draftRef.current = next;
    setTextureDraft(next);
  };
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<ReturnType<typeof createRenderScene>>(undefined);
  const latest = useRef<Parameters<typeof createRenderScene>[1] extends () => infer P ? P : never>({
    bodies,
    meshes,
    settings,
    onPick: setTarget,
    onTexture: changeTexture,
    onTraceStatus: setTrace,
  });
  latest.current = {
    bodies,
    meshes,
    settings: effectiveSettings,
    pointEditing:
      !busy &&
      !gpuRunning &&
      tool === 'select' &&
      renderTab !== 'image' &&
      effectiveSettings.pointLights?.length
        ? {
            points: effectiveSettings.pointLights,
            bodies,
            selectedId:
              effectiveSettings.pointLights.find((p) => p.id === props.selectedPointId)?.id ??
              effectiveSettings.pointLights[0].id,
            select: (id) => {
              props.selectPoint(id);
              setRenderTab('lighting');
            },
            commit: (id, position) => {
              const next = lightingDraftRef.current ?? effectiveSettings;
              void commitLighting({
                ...next,
                pointLights: next.pointLights?.map((p) => (p.id === id ? { ...p, position } : p)),
              });
            },
          }
        : undefined,
    onPick: (id, face) => {
      if (busy) return;
      if (tool === 'paint') {
        if (paintPick) {
          const body = bodies.find((b) => b.id === id);
          if (!body) return;
          const source = faceMaterialBody(body, face);
          setSampledBrush(true);
          setBrush({
            appearance: structuredClone(source.appearance ?? defaultAppearance(source.material)),
            color: source.color,
          });
          setPaintPick(false);
          setError('');
          return;
        }
        if (bodies.find((b) => b.id === id)?.locked) {
          setError('Osa on Hold-lukittu. Vapauta lukitus mallissa ennen maalaamista.');
          return;
        }
        setError('');
        if (paintScope === 'face' && face === undefined) return;
        void props.onPaint(
          id,
          paintScope === 'face' ? face : undefined,
          brush.appearance,
          brush.color,
          sampledBrush,
        );
      } else void selectTarget(id);
    },
    assets: props.assets,
    selectedIds: target === 'all' ? [] : target === 'selection' ? selectedIds : [target],
    editingTexture: busy ? undefined : textureDraft,
    materialTool: tool,
    onTextureCommit: () => void acceptTexture(),
    onTexture: changeTexture,
    onTraceStatus: setTrace,
  };
  useEffect(() => {
    let unwatch: (() => void) | undefined;
    try {
      setGraphicsError('');
      api.current = createRenderScene(host.current!, () => latest.current);
      api.current.sync();
      api.current.trace.configure(traceOptions);
      if (recoveredView.current)
        api.current.restoreCameraView({ ...recoveredView.current, id: 'recovered', name: '' });
      const canvas = host.current!.querySelector('canvas')!;
      unwatch = watchGraphicsContext(
        canvas,
        () => {
          api.current?.trace.stop();
          setGraphicsError(contextLostMessage);
        },
        () => retryGraphics((n) => n + 1),
      );
      // Render mode starts with the live raster view, then refines at rest.
      // After a GPU reset leave refinement off until the user opts in again.
      if (!generation && !props.renderJobActive && bodies.length) void api.current.trace.start();
    } catch (e) {
      console.error('Nivo: renderöintinäkymän alustus epäonnistui', e);
      api.current?.dispose();
      api.current = undefined;
      setGraphicsError(e instanceof Error ? e.message : 'Renderöintinäkymän alustus epäonnistui.');
    }
    return () => {
      unwatch?.();
      recoveredView.current = api.current?.cameraView();
      api.current?.dispose();
      api.current = undefined;
    };
  }, [generation]);
  const checkGpuBridge = async (timeoutMs?: number) => {
    const info = await detectLocalGpuBridge(undefined, timeoutMs);
    if (mounted.current) setGpuBridge(info);
    return info;
  };
  useEffect(() => {
    mounted.current = true;
    const raf = window.requestAnimationFrame(() => void checkGpuBridge(3000));
    return () => {
      mounted.current = false;
      window.cancelAnimationFrame(raf);
      gpuAbort.current?.abort();
    };
  }, []);
  useEffect(() => {
    api.current?.sync();
    api.current?.color(props.colorPreview);
  }, [bodies, meshes, props.assets]);
  useEffect(() => {
    api.current?.color(props.colorPreview);
  }, [props.colorPreview]);
  useEffect(() => {
    api.current?.settings();
  }, [settings, lightingDraft]);
  useEffect(
    () => api.current?.pointHandles(),
    [props.selectedPointId, renderTab, tool, busy, gpuRunning],
  );
  useEffect(() => {
    if (
      target !== 'all' &&
      !bodies.some((b) => (target === 'selection' ? selectedIds.includes(b.id) : b.id === target))
    )
      setTarget('all');
  }, [bodies, target, selectedIds]);
  const cancelTexture = () => {
    setTool('select');
    draftRef.current = undefined;
    setTextureDraft(undefined);
    api.current?.sync();
  };
  const acceptTexture = async () => {
    const draft = draftRef.current;
    if (!draft) return true;
    const body = bodies.find((b) => b.id === draft.id);
    if (
      JSON.stringify(body?.appearance ?? defaultAppearance(body?.material)) ===
      JSON.stringify(draft.appearance)
    )
      return true;
    if (busy || committing.current) return false;
    committing.current = true;
    try {
      return await props.onAppearance([draft.id], draft.appearance);
    } finally {
      committing.current = false;
    }
  };
  const selectTarget = async (id: string) => {
    if (await acceptTexture()) setTarget(id);
  };
  const chooseTool = async (next: typeof tool) => {
    if (!(await acceptTexture())) return;
    setSampledBrush(false);
    if (next === 'paint') setBrush({ appearance: structuredClone(appearance), color });
    setPaintPick(false);
    setTool(next);
    setRenderTab('material');
    if (panelScroll.current) panelScroll.current.scrollTop = 0;
  };
  // A tool outlives its selected surface, committed gestures and material changes.
  useEffect(() => {
    const candidates = bodies.filter(
      (b) =>
        target === 'all' || (target === 'selection' ? selectedIds.includes(b.id) : b.id === target),
    );
    const body = candidates.length === 1 ? candidates[0] : undefined;
    const a = body?.appearance ?? defaultAppearance(body?.material);
    const editable = tool === 'texture' && body && !body.locked && hasAppearanceTexture(a);
    const source = JSON.stringify(body);
    if (!editable) {
      draftRef.current = undefined;
      setTextureDraft(undefined);
      textureSource.current = '';
    } else if (draftRef.current?.id !== body.id || textureSource.current !== source) {
      textureSource.current = source;
      const next = { id: body.id, appearance: structuredClone(a) };
      draftRef.current = next;
      setTextureDraft(next);
    }
  }, [tool, target, bodies, selectedIds]);
  useEffect(() => {
    if (textureDraft) api.current?.appearance([textureDraft.id], textureDraft.appearance);
    api.current?.selection();
  }, [textureDraft, target, selectedIds, tool, busy]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && lightingDraftRef.current && !lightingCommitRef.current) {
        e.preventDefault();
        e.stopImmediatePropagation();
        lightingDraftRef.current = undefined;
        setLightingDraft(undefined);
        return;
      }
      if (tool === 'select') return;
      if (
        tool === 'paint' &&
        e.key.toLowerCase() === 'i' &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !(e.target as HTMLElement).closest('input, textarea, select, [contenteditable]')
      ) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (!e.repeat) setPaintPick((value) => !value);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (paintPick) setPaintPick(false);
        else cancelTexture();
      } else if (e.key === 'Enter' && textureDraft) {
        e.preventDefault();
        e.stopImmediatePropagation();
        void acceptTexture();
      }
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [textureDraft, busy, tool, paintPick]);
  const targets = bodies.filter(
    (b) =>
      target === 'all' || (target === 'selection' ? selectedIds.includes(b.id) : b.id === target),
  );
  const ids = targets.map((b) => b.id);
  const material =
    tool === 'paint'
      ? brush.appearance.preset
      : (targets[0]?.appearance?.preset ?? targets[0]?.material ?? 'matte');
  const mixed =
    tool !== 'paint' &&
    targets.some((b) => (b.appearance?.preset ?? b.material ?? 'matte') !== material);
  const color = tool === 'paint' ? brush.color : (targets[0]?.color ?? '#d8c8a7');
  const appearance =
    tool === 'paint'
      ? brush.appearance
      : (targets[0]?.appearance ?? defaultAppearance(targets[0]?.material));
  const applyAppearance = (value: Appearance, nextColor = color) => {
    if (tool === 'paint') {
      setBrush({ appearance: value, color: nextColor });
      return Promise.resolve(true);
    }
    return props.onAppearance(ids, value, nextColor);
  };
  const preset = findPreset(appearance.preset);
  const choosePreset = async (id: string) => {
    setSampledBrush(false);
    if (!(await acceptTexture())) return;
    if (id.startsWith('custom:')) {
      const saved = props.materials?.find((m) => m.id === id.slice(7));
      if (saved) applyAppearance(saved.appearance, saved.color);
    } else if (materialPresets.some((p) => p.id === id)) {
      const p = findPreset(id);
      applyAppearance(defaultAppearance(id), p.color);
      setCategory(p.category);
      if (p.collectionGroup) setSurfaceGroup(p.collectionGroup);
    } else if (tool === 'paint') setBrush({ appearance: defaultAppearance(id), color });
    else props.onMaterial(ids, id as NonNullable<Body['material']>);
  };
  const thumbnailCache = useRef(new Map<string, string>());
  const thumbnails = useMemo(
    () =>
      materialPresets
        .filter((p) =>
          search.trim()
            ? `${p.name} ${p.category} ${p.collectionGroup ?? ''}`
                .toLocaleLowerCase('fi')
                .includes(search.trim().toLocaleLowerCase('fi'))
            : p.category === category &&
              (category !== surfaceCollectionName ||
                !surfaceGroup ||
                p.collectionGroup === surfaceGroup),
        )
        .map((p) => {
          if (p.pattern && !thumbnailCache.current.has(p.id))
            thumbnailCache.current.set(p.id, patternCanvas(p).toDataURL());
          return {
            ...p,
            image: p.pbr ? pbrMapUrl(p.pbr, 'color') : thumbnailCache.current.get(p.id),
          };
        }),
    [category, search, surfaceGroup],
  );
  const upload = async (file?: File) => {
    if (!file) return;
    try {
      const imported = await importTexture(file);
      await props.onAppearance(
        ids,
        withColorTexture(appearance, imported.id, imported.asset),
        '#ffffff',
        imported,
      );
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const exportImage = async () => {
    if (!api.current) return;
    setExporting(true);
    setError('');
    try {
      const blob = await api.current.exportPNG(width);
      downloadRender(blob, `${safeFilename(props.name)}.png`, 'image/png');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setExporting(false);
    }
  };
  const saveProgressiveImage = async () => {
    if (!api.current || exporting) return;
    setExporting(true);
    setError('');
    try {
      const blob = await api.current.trace.exportPNG();
      downloadRender(blob, `${safeFilename(props.name)}-render.png`, 'image/png');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setExporting(false);
    }
  };
  const startImageRender = async (samples: number) => {
    if (!api.current || exporting || props.renderJobActive) return;
    setExporting(true);
    setError('');
    try {
      api.current.trace.release();
      const snapshot = await api.current.capture();
      props.onStartRender(snapshot, { width, samples, denoise: traceOptions.denoise }, props.name);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setExporting(false);
    }
  };
  const startGpuStillRender = async (batchViews?: RenderView[]) => {
    if (!api.current || gpuRunning || exporting || !bodies.length) return;
    const live = await checkGpuBridge();
    if (!live?.ok) {
      setError(live.error || 'Tarkista GPU-yhteys ja yritä uudelleen.');
      return;
    }
    const views =
      batchViews && batchViews.length
        ? batchViews.map((v) => ({
            name: v.name,
            position: v.position,
            target: v.target,
            focalLength: v.focalLength,
          }))
        : [
            {
              name: props.name,
              ...api.current.cameraView(),
            },
          ];
    const rect = host.current?.getBoundingClientRect();
    const aspect = rect && rect.width > 0 && rect.height > 0 ? rect.width / rect.height : 16 / 9;
    const height = Math.max(64, Math.min(4096, Math.round(width / aspect / 2) * 2));
    const abort = new AbortController();
    gpuAbort.current = abort;
    setGpuRunning(true);
    setGpuProgress({ stage: 'preparing', message: 'Valmistellaan GPU-renderöintiä' });
    setGpuDiagnostics(undefined);
    setError('');
    try {
      const result = await runLocalGpuStillRender(
        {
          bodies,
          meshes,
          assets: props.assets,
          settings: effectiveSettings,
          views,
          width,
          height,
          samples: gpuSamples,
          bounces: 8,
          denoise: true,
          denoiser: gpuDenoiser,
          bloom: gpuBloom,
          fastGi: gpuFastGi,
          dof: gpuDof,
          bevelMm: gpuMicroBevel ? 1.0 : 0,
          physicalSky: gpuPhysicalSky,
          verticalShift: gpuVerticalShift,
          name: safeFilename(props.name),
        },
        abort.signal,
        (p) => {
          if (mounted.current) setGpuProgress(p);
        },
      );
      abort.signal.throwIfAborted();
      downloadRender(result.blob, result.filename, result.mime);
      if (mounted.current) {
        setGpuDiagnostics(result.diagnostics);
        setGpuProgress({
          stage: 'done',
          message:
            views.length > 1
              ? `${views.length} kuvakulmaa renderöity GPU:lla ja ladattu.`
              : 'Tarkka GPU-kuva renderöity ja ladattu.',
        });
      }
    } catch (e) {
      if (mounted.current) {
        const msg =
          abort.signal.aborted || (e as Error).name === 'AbortError'
            ? 'GPU-renderöinti keskeytettiin.'
            : (e as Error).message;
        setError(msg);
        setGpuProgress(undefined);
      }
    } finally {
      gpuAbort.current = undefined;
      if (mounted.current) setGpuRunning(false);
    }
  };
  return (
    <section className="render-workspace" aria-label="Renderöinti">
      <div className="render-view">
        <div ref={host} className="render-host" />
        {graphicsError && (
          <div className="viewport-error" role="alert">
            <p>{graphicsError}</p>
            <button className="button outlined" onClick={() => retryGraphics((n) => n + 1)}>
              Yritä 3D-näkymää uudelleen
            </button>
          </div>
        )}
        <div className="render-toolbar">
          {compact && (
            <button
              className="button subtle"
              aria-expanded={mobileSettingsOpen}
              onClick={() => setMobileSettingsOpen(!mobileSettingsOpen)}
            >
              {mobileSettingsOpen ? 'Sulje säädöt' : 'Pinnat ja valot'}
            </button>
          )}
          <button
            className="button subtle"
            onClick={async () => {
              if (await acceptTexture()) {
                await commitLighting();
                props.onClose();
              }
            }}
          >
            <ArrowLeft size={16} />
            Takaisin malliin
          </button>
          <button
            className="button subtle"
            onClick={() => api.current?.fit()}
            disabled={!bodies.length}
          >
            <Maximize size={16} />
            Sovita malli
          </button>
        </div>
        {!bodies.length && (
          <div className="render-empty">Ei näkyviä malliosia. Näytä osat kappalelistasta.</div>
        )}
        {['rendering', 'paused', 'complete', 'loading'].includes(trace.state) && (
          <div className="trace-badge" role="status">
            {traceStatusLabel(trace)}
          </div>
        )}
        <p className="render-caption">
          {tool === 'texture'
            ? 'Tekstuuri: vedä kuviota tai säätimiä · klikkaa toista osaa vaihtaaksesi kohdetta · Esc lopettaa'
            : tool === 'paint'
              ? paintPick
                ? 'Pipetti: napsauta pintaa · Esc peruuttaa'
                : `Maalaa ${paintScope === 'face' ? 'pintaa' : 'osaa'} · I poimii materiaalin · oikea painike kiertää · Esc lopettaa`
              : renderTab === 'lighting' && effectiveSettings.pointLights?.length
                ? 'Vedä valosymbolia · X, Y tai Z lukitsee akselin vedon aikana · Esc peruu'
                : 'Vedä kiertääksesi · rulla zoomaa · klikkaa osaa valitaksesi sen materiaalin'}
        </p>
      </div>
      <aside
        className="render-panel"
        aria-label="Renderöinnin asetukset"
        hidden={compact && !mobileSettingsOpen}
      >
        <div className="render-panel-header">
          <h2>Esityskuva</h2>
          <div className="render-material-tools" role="toolbar" aria-label="Pintatyökalut">
            <button
              aria-label="Valitse pinta"
              title="Valitse pinta"
              aria-pressed={tool === 'select'}
              disabled={busy}
              onClick={() => void chooseTool('select')}
            >
              <MousePointer2 size={16} />
              Valitse
            </button>
            <button
              aria-label="Muokkaa tekstuuria"
              title="Siirrä, kierrä ja skaalaa kuviota"
              aria-pressed={tool === 'texture'}
              disabled={busy}
              onClick={() => void chooseTool('texture')}
            >
              <Move size={16} />
              Tekstuuri
            </button>
            <button
              aria-label="Maalaa"
              title="Maalaa materiaali osia klikkaamalla"
              aria-pressed={tool === 'paint'}
              disabled={busy}
              onClick={() => void chooseTool('paint')}
            >
              <Paintbrush size={16} />
              Maalaa
            </button>
          </div>
          <div className="render-tabs" aria-label="Esityskuvan toiminnot">
            {(
              [
                ['material', 'Materiaali'],
                ['lighting', 'Valaistus'],
                ['image', 'Kuva'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                aria-pressed={renderTab === id}
                onClick={async () => {
                  if (id !== 'material') {
                    if (!(await acceptTexture())) return;
                    setTool('select');
                  }
                  setRenderTab(id);
                  if (panelScroll.current) panelScroll.current.scrollTop = 0;
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <label hidden={renderTab !== 'material' || tool === 'paint'}>
            Käsiteltävät osat
            <select
              aria-label="Materiaalin kohde"
              value={target}
              disabled={busy}
              onChange={(e) => void selectTarget(e.target.value)}
            >
              <option value="all">Kaikki näkyvät osat ({bodies.length})</option>
              {selectedIds.some((id) => bodies.some((b) => b.id === id)) && (
                <option value="selection">
                  Mallin valinta ({bodies.filter((b) => selectedIds.includes(b.id)).length})
                </option>
              )}
              {bodies.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="render-panel-scroll" ref={panelScroll}>
          <div className="render-tab-content" hidden={renderTab !== 'material'}>
            {tool !== 'paint' && targets.some((b) => b.locked) && (
              <p className="muted" role="status">
                Valinnassa on Hold-lukittu osa. Vapauta lukitus mallissa ennen materiaalin
                muokkaamista.
              </p>
            )}
            {tool === 'texture' && !textureDraft && (
              <p className="muted" role="status">
                Klikkaa yhtä teksturoitua osaa. Voit myös valita osan ja lisätä sille materiaalin
                alla.
              </p>
            )}
            {tool === 'paint' && (
              <>
                <PaintScope value={paintScope} onChange={setPaintScope} />
                <MaterialPicker
                  active={paintPick}
                  onClick={() => setPaintPick((value) => !value)}
                />
                <p className="muted" role="status">
                  {paintPick
                    ? 'Napsauta pintaa poimiaksesi sen materiaalin.'
                    : paintScope === 'face'
                      ? 'Napsauta maalattavaa pintaa.'
                      : 'Napsauta maalattavaa osaa.'}{' '}
                  Esc lopettaa maalaamisen.
                </p>
              </>
            )}
            <fieldset
              className="render-material-fields"
              disabled={tool !== 'paint' && targets.some((b) => b.locked)}
            >
              <label>
                Materiaali
                <select
                  aria-label="Materiaali"
                  disabled={busy || !ids.length}
                  value={mixed ? '' : material}
                  onChange={(e) => choosePreset(e.target.value)}
                >
                  {mixed && (
                    <option value="" disabled>
                      Useita materiaaleja
                    </option>
                  )}
                  {[...new Set(materialPresets.map((p) => p.category))].map((category) => (
                    <optgroup key={category} label={category}>
                      {materialPresets
                        .filter((p) => p.category === category)
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                    </optgroup>
                  ))}
                  {!!props.materials?.length && (
                    <optgroup label="Projektin materiaalit">
                      {props.materials.map((m) => (
                        <option key={m.id} value={`custom:${m.id}`}>
                          {m.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {Object.entries(materialNames).map(([id, name]) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              {!textureDraft && (
                <>
                  <label>
                    Etsi materiaalia
                    <input
                      type="search"
                      aria-label="Etsi materiaalia"
                      placeholder="Esim. betoni, laatta tai pähkinä"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                  </label>
                  <label>
                    Materiaaliryhmä
                    <select
                      aria-label="Materiaaliryhmä"
                      value={category}
                      onChange={(e) => {
                        setCategory(e.target.value);
                        setSearch('');
                      }}
                    >
                      {[...new Set(materialPresets.map((p) => p.category))].map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                  </label>
                  {category === surfaceCollectionName && !search.trim() && (
                    <label>
                      Pinta
                      <select
                        aria-label="Pintakokoelman pinnat"
                        value={surfaceGroup}
                        onChange={(e) => setSurfaceGroup(e.target.value as SurfaceGroup | '')}
                      >
                        <option value="">Kaikki pinnat</option>
                        {surfaceGroups.map((group) => (
                          <option key={group}>{group}</option>
                        ))}
                      </select>
                    </label>
                  )}
                  <div className="material-swatches">
                    {thumbnails.map((p) => (
                      <button
                        key={p.id}
                        title={p.name}
                        aria-label={p.name}
                        aria-pressed={material === p.id}
                        disabled={busy || !ids.length}
                        onClick={() => choosePreset(p.id)}
                      >
                        <span
                          style={{
                            backgroundColor: p.color,
                            backgroundImage: p.image ? `url(${p.image})` : undefined,
                            backgroundBlendMode: 'multiply',
                          }}
                        />
                        {p.name}
                      </button>
                    ))}
                  </div>
                </>
              )}
              {!textureDraft && (
                <BodyColor
                  key={`${tool}:${target}:${ids.join(',')}`}
                  onPreview={
                    tool === 'paint' ? undefined : (color) => props.onPreviewColor(ids, color)
                  }
                  color={color}
                  mixed={tool !== 'paint' && targets.some((b) => b.color !== color)}
                  busy={busy || !ids.length || !!textureDraft}
                  onChange={(value) =>
                    tool === 'paint'
                      ? setBrush({ ...brush, color: value })
                      : props.onColor(ids, value)
                  }
                />
              )}
              {!textureDraft && (
                <>
                  {hasAppearanceTexture(appearance) && (
                    <p className="muted">
                      Väri sävyttää tekstuuria. Valkoinen näyttää kuvan alkuperäiset värit.
                    </p>
                  )}
                  <SurfaceFinish
                    appearance={appearance}
                    busy={busy || !ids.length}
                    onChange={applyAppearance}
                  />
                  <details>
                    <summary>Pinnan lisäsäädöt</summary>
                    <div className="surface-properties">
                      {(['roughness', 'metalness', 'transmission', 'clearcoat'] as const).map(
                        (key) => (
                          <label key={key}>
                            {
                              {
                                roughness: 'Karheus',
                                metalness: 'Metallisuus',
                                transmission: 'Läpäisevyys',
                                clearcoat: 'Pinnoite',
                              }[key]
                            }
                            <input
                              key={`${ids.join()}:${appearance[key]}:${preset.id}`}
                              aria-label={
                                {
                                  roughness: 'Karheus',
                                  metalness: 'Metallisuus',
                                  transmission: 'Läpäisevyys',
                                  clearcoat: 'Pinnoite',
                                }[key]
                              }
                              type="number"
                              min="0"
                              max="1"
                              step="0.05"
                              disabled={busy || !ids.length}
                              defaultValue={appearance[key] ?? preset[key] ?? 0}
                              onBlur={(e) => {
                                const n = Number(e.target.value);
                                if (
                                  Number.isFinite(n) &&
                                  n >= 0 &&
                                  n <= 1 &&
                                  n !== (appearance[key] ?? preset[key] ?? 0)
                                )
                                  applyAppearance({
                                    ...appearance,
                                    [key]: n,
                                  });
                              }}
                            />
                          </label>
                        ),
                      )}
                    </div>
                  </details>
                  <input
                    ref={imageInput}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    hidden
                    onChange={(e) => {
                      void upload(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                  <button
                    className="button outlined full"
                    disabled={busy || !ids.length || tool === 'paint'}
                    onClick={() => imageInput.current?.click()}
                  >
                    Lisää kuva
                  </button>
                  {appearance.assetId && (
                    <p className="muted">
                      {props.assets?.[appearance.assetId]?.name ?? 'Kuva puuttuu'}
                    </p>
                  )}
                  <details>
                    <summary>Tallenna oma materiaali</summary>
                    <label>
                      Nimi
                      <input
                        aria-label="Oman materiaalin nimi"
                        value={materialName}
                        maxLength={80}
                        onChange={(e) => setMaterialName(e.target.value)}
                      />
                    </label>
                    <button
                      className="button outlined full"
                      disabled={busy || !ids.length || !materialName.trim()}
                      onClick={() =>
                        void props
                          .onSaveMaterial(materialName.trim(), appearance, color)
                          .then((ok) => {
                            if (ok) setMaterialName('');
                          })
                      }
                    >
                      Tallenna materiaali projektiin
                    </button>
                  </details>
                </>
              )}
              {textureDraft && (
                <section className="texture-editor" aria-label="Tekstuurin sijoittelu">
                  <h3>Tekstuurin sijoittelu</h3>
                  <p>
                    Vedä kuviota tai kahvoja: ↗ koko, ↻ kierto. Veto tallentuu heti; Enter hyväksyy
                    luvut. Oikea painike kiertää kameraa.
                  </p>
                  {(preset.grainAxis ||
                    ['oak', 'pine', 'birch', 'walnut'].includes(preset.pattern ?? '')) &&
                    !appearance.assetId && (
                      <button
                        className="button outlined full"
                        disabled={busy}
                        onClick={() => {
                          const body = bodies.find((b) => b.id === textureDraft.id)!;
                          const next = {
                            ...textureDraft.appearance,
                            texture: {
                              ...textureDraft.appearance.texture,
                              rotation: woodGrainRotation(
                                body,
                                meshes.find((m) => m.id === body.id),
                              ),
                            },
                          };
                          void props.onAppearance([body.id], next);
                        }}
                      >
                        Suuntaa puunsyyt pituussuuntaan
                      </button>
                    )}
                  <div className="texture-fields">
                    {(['width', 'height', 'offsetX', 'offsetY', 'rotation'] as const).map((key) => (
                      <label key={key}>
                        {
                          {
                            width: 'Leveys (mm)',
                            height: 'Korkeus (mm)',
                            offsetX: 'Siirtymä U (mm)',
                            offsetY: 'Siirtymä V (mm)',
                            rotation: 'Kierto (°)',
                          }[key]
                        }
                        <TextureNumber
                          label={
                            {
                              width: 'Kuvion leveys',
                              height: 'Kuvion korkeus',
                              offsetX: 'Siirtymä U',
                              offsetY: 'Siirtymä V',
                              rotation: 'Tekstuurin kierto',
                            }[key]
                          }
                          value={textureDraft.appearance.texture[key]}
                          min={
                            key === 'width' || key === 'height'
                              ? 0.1
                              : key === 'rotation'
                                ? -360000
                                : -100000
                          }
                          max={key === 'rotation' ? 360000 : 100000}
                          onValue={(n) => {
                            const old = textureDraft.appearance.texture,
                              next = { ...old, [key]: n };
                            if (old.lockAspect && key === 'width')
                              next.height = (old.height * n) / old.width;
                            if (old.lockAspect && key === 'height')
                              next.width = (old.width * n) / old.height;
                            if (
                              next.width < 0.1 ||
                              next.width > 100000 ||
                              next.height < 0.1 ||
                              next.height > 100000
                            )
                              return;
                            changeTexture(next);
                          }}
                        />
                      </label>
                    ))}
                  </div>
                  <label className="render-check">
                    <input
                      type="checkbox"
                      checked={textureDraft.appearance.texture.lockAspect}
                      onChange={(e) =>
                        changeTexture({
                          ...textureDraft.appearance.texture,
                          lockAspect: e.target.checked,
                        })
                      }
                    />
                    Lukitse kuvasuhde
                  </label>
                  <button
                    className="button outlined full"
                    onClick={() => {
                      const asset = textureDraft.appearance.assetId
                        ? props.assets?.[textureDraft.appearance.assetId]
                        : undefined;
                      changeTexture({
                        ...(asset
                          ? textureDefaults
                          : defaultAppearance(textureDraft.appearance.preset).texture),
                        height: asset
                          ? (textureDefaults.width * asset.height) / asset.width
                          : defaultAppearance(textureDraft.appearance.preset).texture.height,
                      });
                    }}
                  >
                    Palauta sijoittelu
                  </button>
                  <button
                    className="button dark full"
                    disabled={busy}
                    onClick={() => void acceptTexture()}
                  >
                    Hyväksy tekstuuri · Enter
                  </button>
                  <button
                    className="button outlined full"
                    title="Peruu keskeneräiset numeroarvot; tallennetut hiirivedot säilyvät"
                    onClick={cancelTexture}
                  >
                    Lopeta tekstuurityökalu · Esc
                  </button>
                </section>
              )}
              {!textureDraft && tool !== 'paint' && (
                <SurfaceMaps
                  appearance={appearance}
                  assets={props.assets}
                  busy={busy || !ids.length}
                  onChange={(value, color, asset) => props.onAppearance(ids, value, color, asset)}
                />
              )}
              <details className="emission-controls">
                <summary>Osa valonlähteenä</summary>
                <EmissionControls
                  appearance={appearance}
                  color={color}
                  busy={busy || !ids.length || !!textureDraft}
                  onChange={(value) => applyAppearance(value)}
                />
              </details>
            </fieldset>
          </div>
          <div className="render-tab-content" hidden={renderTab !== 'lighting'}>
            <LightingPanel
              selectedPointId={props.selectedPointId}
              selectPoint={props.selectPoint}
              bodies={bodies}
              settings={effectiveSettings}
              busy={busy}
              onPreview={previewLighting}
              onCommit={(next) => void commitLighting(next)}
            />
          </div>
          <div className="render-tab-content" hidden={renderTab !== 'image'}>
            <SavedRenderViews
              views={props.views ?? []}
              busy={busy}
              onViews={props.onViews}
              onCapture={() => api.current?.cameraView()}
              onRestore={async (view) => {
                if (await commitLighting({ ...effectiveSettings, focalLength: view.focalLength }))
                  api.current?.restoreCameraView(view);
              }}
            />
            <section className="trace-controls" aria-label="Renderkameran objektiivi">
              <label className="lighting-range">
                <span>
                  Polttoväli{' '}
                  <output>{effectiveSettings.focalLength ?? defaultFocalLength} mm</output>
                </span>
                <input
                  type="range"
                  aria-label="Polttoväli"
                  min="12"
                  max="200"
                  step="1"
                  disabled={busy}
                  value={effectiveSettings.focalLength ?? defaultFocalLength}
                  onChange={(e) =>
                    previewLighting({ ...effectiveSettings, focalLength: Number(e.target.value) })
                  }
                  onPointerUp={() => void commitLighting()}
                  onKeyUp={() => void commitLighting()}
                  onBlur={() => void commitLighting()}
                />
              </label>
              <label>
                Polttoväli (mm)
                <TextureNumber
                  label="Polttoväli millimetreinä"
                  min={12}
                  max={200}
                  value={effectiveSettings.focalLength ?? defaultFocalLength}
                  onValue={(focalLength) => previewLighting({ ...effectiveSettings, focalLength })}
                  onCommit={() => void commitLighting()}
                />
              </label>
              <div
                className="trace-buttons lens-presets"
                role="group"
                aria-label="Polttovälin pikavalinnat"
              >
                {[24, 35, 50, 85].map((focalLength) => (
                  <button
                    key={focalLength}
                    className="button outlined"
                    disabled={busy}
                    aria-pressed={
                      (effectiveSettings.focalLength ?? defaultFocalLength) === focalLength
                    }
                    onClick={() => void commitLighting({ ...effectiveSettings, focalLength })}
                  >
                    {focalLength} mm
                  </button>
                ))}
              </div>
              <small>35 mm kennokoon vastaavuus. Pieni arvo näyttää laajemman kuvakulman.</small>
            </section>
            <ImageLookControls
              settings={effectiveSettings}
              busy={busy}
              onPreview={previewLighting}
              onCommit={(next) => void commitLighting(next)}
            />
            <section className="trace-controls" aria-label="Tarkentuva renderöinti">
              <div className="trace-buttons">
                <button
                  className="button outlined"
                  aria-pressed={trace.state === 'off' || trace.state === 'error'}
                  onClick={() => api.current?.trace.stop()}
                >
                  Nopea
                </button>
                <button
                  className="button outlined"
                  disabled={
                    trace.state === 'loading' ||
                    !bodies.length ||
                    !!textureDraft ||
                    props.renderJobActive
                  }
                  aria-pressed={['loading', 'rendering', 'paused', 'complete'].includes(
                    trace.state,
                  )}
                  onClick={() => void api.current?.trace.start()}
                >
                  Tarkentuva
                </button>
              </div>
              <div className="trace-options" hidden={trace.state === 'off'}>
                <p className="muted">Tarkkuus kasvaa automaattisesti kameran pysähdyttyä.</p>
                <label>
                  Tarkennuksen tavoite
                  <select
                    aria-label="Tarkennuksen tavoite"
                    value={traceOptions.maxSamples}
                    onChange={(e) => {
                      const next = { ...traceOptions, maxSamples: Number(e.target.value) };
                      setTraceOptions(next);
                      api.current?.trace.configure(next);
                    }}
                  >
                    <option value={8}>8 näytettä</option>
                    <option value={64}>64 näytettä</option>
                    <option value={256}>256 näytettä</option>
                    <option value={1024}>1 024 näytettä</option>
                    <option value={4096}>4 096 näytettä · sisätilat</option>
                    <option value={0}>Jatkuva</option>
                  </select>
                </label>
                <label className="checkbox-label">
                  <CommitCheckbox
                    label="Kohinan pehmennys"
                    checked={traceOptions.denoise !== false}
                    onChange={async (denoise) => {
                      const next = { ...traceOptions, denoise };
                      setTraceOptions(next);
                      api.current?.trace.configure(next);
                    }}
                  />
                  Kohinan pehmennys
                </label>
              </div>
              {trace.state !== 'off' && (
                <>
                  <p role="status" data-testid="trace-status">
                    {traceStatusLabel(trace)}
                  </p>
                  {trace.state === 'loading' && (
                    <p className="muted">
                      Näytetään vielä nopea esikatselu. Tarkennus käynnistyy automaattisesti
                      valmistelun jälkeen; ensimmäinen käynnistys voi kestää hetken.
                    </p>
                  )}
                  {['rendering', 'paused', 'complete'].includes(trace.state) && (
                    <>
                      <button
                        className="button subtle"
                        onClick={() =>
                          trace.state === 'complete'
                            ? api.current?.trace.restart()
                            : api.current?.trace.pause(trace.state !== 'paused')
                        }
                      >
                        {trace.state === 'complete'
                          ? 'Aloita tarkennus uudelleen'
                          : trace.state === 'paused'
                            ? 'Jatka renderöintiä'
                            : 'Tauota renderöinti'}
                      </button>
                      <button
                        className="button dark full"
                        disabled={
                          busy ||
                          exporting ||
                          !bodies.length ||
                          !!textureDraft ||
                          props.renderJobActive ||
                          trace.samples < 1
                        }
                        onClick={() => void saveProgressiveImage()}
                      >
                        Tallenna tarkentuva kuva PNG
                      </button>
                      <p className="muted">
                        Tallentaa jo lasketun kuvan näkymän tarkkuudella. Tarkennus ja kertyneet
                        näytteet säilyvät. Suuremman kuvan voit laskea erikseen alla.
                      </p>
                    </>
                  )}
                  <details>
                    <summary>Renderöinnin vianmääritys</summary>
                    <p className="muted">
                      Lataa käynnistysajat ja näytönohjaimen tiedot ongelman selvittämistä varten.
                      Raportti ei sisällä mallia eikä lähetä tietoja automaattisesti.
                    </p>
                    <button
                      className="button subtle"
                      onClick={() => {
                        const report = api.current?.trace.diagnostics();
                        if (report)
                          downloadFile(
                            JSON.stringify(report, null, 2),
                            'nivo-renderin-tiedot.json',
                            'application/json',
                          );
                      }}
                    >
                      Lataa renderin tiedot
                    </button>
                  </details>
                </>
              )}
            </section>
            <label>
              Kuvan leveys
              <select
                aria-label="Kuvan leveys"
                value={width}
                disabled={exporting || gpuRunning}
                onChange={(e) => setWidth(Number(e.target.value))}
              >
                <option value={800}>800 px</option>
                <option value={1600}>1 600 px</option>
                <option value={2400}>2 400 px</option>
                <option value={3840}>3 840 px · 4K</option>
              </select>
            </label>
            <label>
              Kuvan laskenta
              <select
                aria-label="Kuvan laskenta"
                value={exportMode}
                disabled={gpuRunning}
                onChange={(e) => {
                  const next = e.target.value as 'quick' | 'path' | 'gpu';
                  setExportMode(next);
                  if (next === 'gpu') void checkGpuBridge();
                }}
              >
                <option value="quick">Nopea esikatselu</option>
                <option value="path">Tarkka · selain (WebGL)</option>
                <option value="gpu">
                  {gpuBridge?.ok
                    ? `Paikallinen GPU · ${gpuBridge.backend} (4K · suositus)`
                    : 'Paikallinen GPU-kiihdytin (Cycles RTX)'}
                </option>
              </select>
            </label>
            {exportMode === 'gpu' ? (
              <section className="trace-controls" aria-label="GPU-kuvarenderöinti">
                <label>
                  Näytteitä / pikseli (GPU)
                  <select
                    aria-label="GPU-kuvan näytemäärä"
                    value={gpuSamples}
                    disabled={gpuRunning}
                    onChange={(e) => setGpuSamples(Number(e.target.value))}
                  >
                    <option value={32}>32 · Esikatselu (sekunteja)</option>
                    <option value={64}>64 · Nopea asiakaskuva</option>
                    <option value={128}>128 · Tarkka asiakaskuva</option>
                    <option value={256}>256 · Huippulaatu</option>
                    <option value={512}>512 · Vaativa sisätila</option>
                  </select>
                </label>
                <label>
                  Kohinanpoistaja (GPU)
                  <select
                    aria-label="GPU-still-kohinanpoistaja"
                    value={gpuDenoiser}
                    disabled={gpuRunning}
                    onChange={(e) => setGpuDenoiser(e.target.value as GpuDenoiserMode)}
                  >
                    <option value="oidn-accurate">OIDN · tarkka (suositus)</option>
                    <option value="oidn-fast">OIDN · nopea</option>
                    {(!gpuBridge?.ok || gpuBridge.backend === 'OPTIX') && (
                      <option value="optix">OptiX · RTX Tensor (nopein)</option>
                    )}
                  </select>
                </label>
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={gpuMicroBevel}
                    disabled={gpuRunning}
                    onChange={(e) => setGpuMicroBevel(e.target.checked)}
                  />
                  Pehmeät reunavalot (Micro-Bevel)
                </label>
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={gpuPhysicalSky}
                    disabled={gpuRunning}
                    onChange={(e) => setGpuPhysicalSky(e.target.checked)}
                  />
                  Fysikaalinen taivas (Nishita)
                </label>
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={gpuVerticalShift}
                    disabled={gpuRunning}
                    onChange={(e) => setGpuVerticalShift(e.target.checked)}
                  />
                  Suorista pystylinjat (2-pisteperspektiivi)
                </label>
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={gpuBloom}
                    disabled={gpuRunning}
                    onChange={(e) => setGpuBloom(e.target.checked)}
                  />
                  Valohehku (Bloom)
                </label>
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={gpuFastGi}
                    disabled={gpuRunning}
                    onChange={(e) => setGpuFastGi(e.target.checked)}
                  />
                  Nopea GI (Fast GI)
                </label>
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={gpuDof}
                    disabled={gpuRunning}
                    onChange={(e) => setGpuDof(e.target.checked)}
                  />
                  Syväterävyys (Depth of Field)
                </label>
                {!gpuBridge?.ok && (
                  <button
                    type="button"
                    className="button outlined full"
                    disabled={gpuRunning}
                    onClick={() => void checkGpuBridge()}
                  >
                    Tarkista GPU-yhteys
                  </button>
                )}
                <button
                  className="button dark full"
                  disabled={
                    busy ||
                    exporting ||
                    gpuRunning ||
                    !bodies.length ||
                    !!textureDraft ||
                    !gpuBridge?.ok
                  }
                  onClick={() => void startGpuStillRender()}
                >
                  {gpuRunning ? 'Renderöidään GPU:lla…' : 'Laske tarkka kuva (GPU)'}
                </button>
                {(props.views?.length ?? 0) >= 2 && (
                  <button
                    className="button outlined full"
                    disabled={
                      busy ||
                      exporting ||
                      gpuRunning ||
                      !bodies.length ||
                      !!textureDraft ||
                      !gpuBridge?.ok
                    }
                    onClick={() => void startGpuStillRender(props.views)}
                  >
                    Renderöi kaikki kuvakulmat ({props.views!.length} kpl · ZIP)
                  </button>
                )}
                {gpuRunning && (
                  <button
                    type="button"
                    className="button subtle full"
                    onClick={() => gpuAbort.current?.abort()}
                  >
                    Keskeytä GPU-renderöinti
                  </button>
                )}
                {gpuProgress?.message && (
                  <p role="status" className="muted">
                    {gpuProgress.message}
                  </p>
                )}
                {gpuDiagnostics && !gpuRunning && (
                  <button
                    type="button"
                    className="button subtle full"
                    onClick={() =>
                      downloadFile(
                        JSON.stringify(gpuDiagnostics, null, 2),
                        'nivo-gpu-still-diagnostics.json',
                        'application/json',
                      )
                    }
                  >
                    Lataa suorituskykyraportti
                  </button>
                )}
                <p className="muted">
                  {gpuBridge?.ok
                    ? `GPU valmis: ${gpuBridge.device} (${gpuBridge.backend}, Blender ${gpuBridge.blenderVersion}). Analyyttiset LED-valot, Micro-Bevel, arkkitehtilasi ja mallin välimuisti aktiivisina.`
                    : gpuBridge?.error || 'Tarkistetaan GPU-yhteyttä…'}
                </p>
                <GpuBridgeConnection
                  bridge={gpuBridge}
                  disabled={gpuRunning}
                  onRecheck={checkGpuBridge}
                />
              </section>
            ) : exportMode === 'path' ? (
              <>
                <label>
                  Näytteitä / pikseli
                  <select
                    aria-label="Kuvan näytemäärä"
                    value={jobSamples}
                    onChange={(e) => setJobSamples(Number(e.target.value))}
                  >
                    <option value={8}>8 · Valon kokeilu</option>
                    <option value={64}>64 · Luonnos</option>
                    <option value={256}>256 · Esityskuva</option>
                    <option value={1024}>1 024 · Viimeistelty</option>
                    <option value={4096}>4 096 · Sisätilan valaistus</option>
                  </select>
                </label>
                <button
                  className="button dark full"
                  disabled={
                    busy || exporting || !bodies.length || !!textureDraft || props.renderJobActive
                  }
                  onClick={() => void startImageRender(jobSamples)}
                >
                  {exporting
                    ? 'Valmistellaan kuvaa…'
                    : props.renderJobActive
                      ? 'Kuvan laskenta käynnissä…'
                      : 'Laske tarkka kuva'}
                </button>
                <p className="muted">
                  Voit jatkaa mallintamista laskennan aikana. Kuva käyttää tämänhetkistä mallia ja
                  kameraa. Useampi näyte vähentää kohinaa. Välilehden sulkeminen tai päivittäminen
                  lopettaa työn.
                </p>
              </>
            ) : (
              <button
                className="button primary full"
                disabled={busy || exporting || !bodies.length}
                onClick={() => {
                  api.current?.trace.stop();
                  void exportImage();
                }}
              >
                <Download size={16} />
                {exporting ? 'Tallennetaan kuvaa…' : 'Tallenna PNG'}
              </button>
            )}
            <p className="render-note">
              Kuva seuraa nykyistä kuvakulmaa. Rakennusmuodot, apuviivat ja valintakorostukset
              jäävät pois.
            </p>
          </div>
          {(error || props.error) && (
            <p role="alert" className="render-error">
              {error || props.error}
            </p>
          )}
        </div>
      </aside>
    </section>
  );
}
