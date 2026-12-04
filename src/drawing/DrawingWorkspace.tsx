import { useDrawingAnnotations } from './useDrawingAnnotations';
import { drawingScope } from '../model/drawingAnnotations';
import { drawingFrame } from '../model/drawingViews';
import { AnnotationProperties } from '../ui/AnnotationProperties';
import { annotationText, type AnnotationPatch } from '../model/annotationStyle';
import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { Download, Ruler, Trash2, X, Eye, EyeOff, ZoomIn, ZoomOut } from 'lucide-react';
import type { CadClient } from '../cad/client';
import type { BodyMesh, DrawingView, Projection } from '../cad/protocol';
import {
  isPointDimension,
  dimensionValue,
  uid,
  type Axis,
  type PointDimension,
  type Project,
  type Vec3,
} from '../model/project';
import {
  addBodyDimensions,
  addOverallDimensions,
  pointDimensionGeometry,
  pointDimensionInView,
} from '../model/dimensions';
import { formatLength } from '../model/units';
import { downloadFile, safeFilename } from '../storage/projects';
import {
  createSheet,
  paperFormats,
  projectPoint,
  recommendedScale,
  viewLabels,
  type PaperFormat,
} from './svg';
import { drawingProject, pickDrawingPoint, type DrawingPick } from './selection';
import { exportDrawingPDF } from './export';
import { exportProjectionDXF } from './dxf';
import { getCachedProjection, setCachedProjection } from './projectionCache';
import { drawingDimension, shiftDrawingDimension, type DimensionDirection } from './placement';

export function DrawingWorkspace({
  project,
  initialView = 'front',
  initialTarget,
  onSection,
  onSheets,
  cad,
  meshes,
  selectedIds,
  selectedGroupId,
  busy,
  onCommit,
}: {
  project: Project;
  initialView?: DrawingView;
  initialTarget?: string;
  onSection?: (id: string) => void;
  onSheets?: () => void;
  cad: CadClient;
  meshes: BodyMesh[];
  selectedIds: string[];
  selectedGroupId?: string;
  busy: boolean;
  onCommit: (project: Project, message: string) => Promise<boolean>;
}) {
  const [target, setTarget] = useState(
    initialTarget ??
      (selectedGroupId ? `group:${selectedGroupId}` : selectedIds.length ? 'selection' : 'all'),
  );
  const [view, setView] = useState<DrawingView>(initialView);
  const [paperFormat, setPaperFormat] = useState<PaperFormat>('a4-landscape');
  const [zoom, setZoom] = useState(1);
  const [chainMeasure, setChainMeasure] = useState(false);
  const [manualScale, setManualScale] = useState<number>();
  const [hidden, setHidden] = useState(false);
  const [projection, setProjection] = useState<Projection>();
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState(false);
  const [measuring, setMeasuring] = useState(false);
  const [picks, setPicks] = useState<DrawingPick[]>([]);
  const [hover, setHover] = useState<DrawingPick>();
  const [cursor, setCursor] = useState<[number, number]>();
  const [selectedDimension, setSelectedDimension] = useState<string>();
  const [annotationFocus, setAnnotationFocus] = useState(0);
  const selectedAnnotation = project.dimensions.find((d) => d.id === selectedDimension);
  const patchAnnotation = (id: string, patch: AnnotationPatch) => {
    if (busy) return;
    void onCommit(
      {
        ...project,
        dimensions: project.dimensions.map((d) => (d.id === id ? { ...d, ...patch } : d)),
      },
      patch.labelRotation !== undefined
        ? 'Mittatekstin kierto muutettu.'
        : patch.hidden === undefined
          ? 'Merkinnän teksti muutettu.'
          : patch.hidden
            ? 'Dimensio piilotettu.'
            : 'Dimensio palautettu näkyviin.',
    );
  };
  const [direction, setDirection] = useState<DimensionDirection>('auto');
  const [dragPreview, setDragPreview] = useState<PointDimension>();
  const dragRef = useRef<{
    source: PointDimension;
    x: number;
    y: number;
    ratio: number;
    pointerId: number;
    moved: boolean;
  }>(undefined);
  const endDrag = () => {
    dragRef.current = undefined;
    setDragPreview(undefined);
  };
  const paper = useRef<HTMLDivElement>(null);
  const scoped = useMemo(
    () => drawingProject(project, target, selectedIds),
    [project, target, selectedIds],
  );
  const shownMeshes = useMemo(
    () => meshes.filter((m) => scoped.bodies.some((b) => b.id === m.id)),
    [meshes, scoped.bodies],
  );
  const paperSpec = paperFormats[paperFormat];
  const scale = manualScale ?? recommendedScale(scoped, view, paperFormat);
  useEffect(() => {
    if (
      (target.startsWith('group:') && !project.groups.some((g) => `group:${g.id}` === target)) ||
      (target.startsWith('body:') && !project.bodies.some((b) => `body:${b.id}` === target))
    )
      setTarget('all');
  }, [project, target]);
  // Dimensions and sheet options must not rebuild the CAD projection.
  const projectionKey = useMemo(
    () => JSON.stringify(scoped.bodies.map((b) => [b.id, b.feature, b.origin])),
    [scoped.bodies],
  );
  useEffect(() => {
    let active = true;
    setError('');
    setPicks([]);
    setHover(undefined);
    setCursor(undefined);
    if (!scoped.bodies.length) {
      setProjection(undefined);
      return;
    }
    const cacheKey = `${view}|${projectionKey}`;
    const cached = getCachedProjection(cacheKey);
    if (cached) {
      setProjection(cached);
      return;
    }
    setProjection(undefined);
    void cad
      .project(scoped.bodies, view)
      .then((p) => {
        setCachedProjection(cacheKey, p);
        if (active) setProjection(p);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [projectionKey, cad, view]);
  const sheet = useMemo(
    () =>
      projection
        ? createSheet(scoped, projection, view, scale, hidden, undefined, paperFormat)
        : undefined,
    [projection, scoped, view, scale, hidden, paperFormat],
  );
  const notes = useDrawingAnnotations({
    project,
    page: { kind: 'view', view, scope: drawingScope(target, selectedIds) },
    busy,
    onCommit,
    measuring,
    dimensionTool: (
      <button
        className={`button ${measuring ? 'dark' : 'subtle'}`}
        disabled={busy || !sheet}
        aria-pressed={measuring}
        onClick={() => {
          setMeasuring(!measuring);
          reset();
        }}
      >
        <Ruler size={16} />
        {measuring ? 'Lopeta mitoitus' : 'Lisää mitta'}
      </button>
    ),
    onActivate: () => {
      setMeasuring(false);
      setPicks([]);
      setSelectedDimension(undefined);
    },
  });
  const horizontal: Axis = drawingFrame(view).horizontal,
    vertical: Axis = drawingFrame(view).vertical;
  const viewDimensions = scoped.dimensions.filter((d) => {
    const value = dimensionValue(project, d);
    if (value === null) return true;
    return (
      value > 1e-6 &&
      (isPointDimension(d)
        ? pointDimensionInView(project.bodies, d, view)
        : d.axis === horizontal || d.axis === vertical)
    );
  });
  const draft = useMemo(
    () => (cursor ? drawingDimension(picks, cursor, view, direction) : undefined),
    [picks, cursor, view, direction],
  );
  const reset = () => {
    setSelectedDimension(undefined);
    setPicks([]);
    setHover(undefined);
    setCursor(undefined);
    endDrag();
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input,select,textarea,[role=dialog]')) return;
      if (e.key === 'Escape' && dragRef.current) {
        e.preventDefault();
        e.stopImmediatePropagation();
        endDrag();
        return;
      }
      if (e.key === 'Escape' && measuring) {
        e.preventDefault();
        e.stopImmediatePropagation();
        reset();
        setMeasuring(false);
      }
      if (e.key === 'Enter' && draft) {
        e.preventDefault();
        e.stopImmediatePropagation();
        void accept();
      }
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [draft, measuring, project, busy]);
  const accept = async (candidate = draft) => {
    if (!candidate || busy || pointDimensionGeometry(project.bodies, candidate).value < 0.01)
      return;
    if (!pointDimensionInView(project.bodies, candidate, view)) {
      setError(
        'Pistevälimitta vaatii samassa näkymätasossa olevat pisteet. Valitse vaaka- tai pystymitta.',
      );
      return;
    }
    setError('');
    if (
      await onCommit(
        { ...project, dimensions: [...project.dimensions, { ...candidate, id: uid() }] },
        'Mittaviiva lisätty.',
      )
    ) {
      if (chainMeasure && picks.length === 2) {
        const lastPick = picks[1];
        setSelectedDimension(undefined);
        setPicks([lastPick]);
        setHover(undefined);
        endDrag();
      } else {
        reset();
      }
    }
  };
  const pointer = (e: PointerEvent) => {
    if (!sheet) return;
    const svg = paper.current?.querySelector('svg');
    if (!svg) return;
    const rect = svg.getBoundingClientRect(),
      px = rect.width / paperSpec.width;
    const point: [number, number] = [
      ((e.clientX - rect.left) / px - sheet.transform.x) * scale,
      ((e.clientY - rect.top) / px - sheet.transform.y) * scale,
    ];
    return { point, pick: pickDrawingPoint(shownMeshes, view, point, (12 / px) * scale) };
  };
  const addOverall = async (axes: Axis[]) => {
    if (!scoped.bodies.length) return;
    const ids = scoped.bodies.map((b) => b.id);
    const next = target.startsWith('group:')
      ? addOverallDimensions(project, { kind: 'group', groupId: target.slice(6) }, axes)
      : ids.length === 1
        ? addBodyDimensions(project, ids, axes)
        : addOverallDimensions(project, { kind: 'parts', ids }, axes);
    if (next.dimensions.length !== project.dimensions.length)
      await onCommit(
        next,
        'Kohteen kokonaismitat lisätty. Mitat seuraavat kohteen nykyisiä rajoja.',
      );
  };
  const removeDimension = async (id: string) => {
    if (
      await onCommit(
        { ...project, dimensions: project.dimensions.filter((d) => d.id !== id) },
        'Mitta poistettu.',
      )
    )
      setSelectedDimension(undefined);
  };
  const sheetPoint = (point: Vec3) => {
    const p = projectPoint(point, view);
    return [p[0] / scale + sheet!.transform.x, p[1] / scale + sheet!.transform.y];
  };
  const activePreview = dragPreview ?? draft;
  const preview =
    activePreview && sheet ? pointDimensionGeometry(project.bodies, activePreview) : undefined;
  useEffect(() => {
    paper.current?.querySelectorAll<SVGGElement>('[data-dimension]').forEach((el) => {
      const id = el.getAttribute('data-dimension');
      el.classList.toggle('is-selected', id === selectedDimension);
      el.classList.toggle('is-dragging', id === dragPreview?.id);
    });
  }, [selectedDimension, sheet, dragPreview?.id]);
  return (
    <section className="drawing-studio" aria-label="Mittakuvan työtila">
      <div className="drawing-sheet-column">
        <div className="drawing-view-tabs" aria-label="Mittakuvan näkymä">
          {project.sections?.map((s) => (
            <button key={s.id} onClick={() => onSection?.(s.id)}>
              Leikkaus {s.name}
            </button>
          ))}
          {(Object.entries(viewLabels).slice(0, 3) as [DrawingView, string][]).map(([id, name]) => (
            <button
              key={id}
              aria-pressed={view === id}
              onClick={() => {
                setView(id);
                reset();
              }}
            >
              {name}
            </button>
          ))}
          <label className="drawing-direction">
            Suunta
            <select
              aria-label="Projektion suunta"
              value={view}
              onChange={(e) => {
                setView(e.target.value as DrawingView);
                reset();
              }}
            >
              {Object.entries(viewLabels).map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <button onClick={onSheets}>Luo mitta-arkki</button>
          <div className="drawing-zoom-bar" aria-label="Arkin zoomaus">
            <button
              type="button"
              aria-label="Loitonna arkkia"
              onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
            >
              <ZoomOut size={14} />
            </button>
            <button type="button" aria-label="Palauta 100 % zoom" onClick={() => setZoom(1)}>
              <span>{Math.round(zoom * 100)} %</span>
            </button>
            <button
              type="button"
              aria-label="Lähennä arkkia"
              onClick={() => setZoom((z) => Math.min(4, Number((z + 0.25).toFixed(2))))}
            >
              <ZoomIn size={14} />
            </button>
          </div>
          <span>
            {paperSpec.shortLabel} · {manualScale ? '' : 'Sovitettu · '}1:{scale}
          </span>
        </div>
        {notes.toolbar}
        <p className="drawing-step" role="status">
          {measuring
            ? picks.length === 0
              ? '1. Poimi ensimmäinen piste piirroksesta.'
              : picks.length === 1
                ? '2. Poimi toinen piste.'
                : '3. Vie mittaviiva sivulle ja napsauta. Enter hyväksyy, Esc peruu.'
            : 'Suora projektio · mallin tähän suuntaan näkyvät mitat ja huomiot ovat mukana. Vedä mittaviivaa siirtääksesi sitä.'}
        </p>
        <div className="drawing-area" data-testid="drawing-area">
          {error && <p role="alert">{error}</p>}
          {!scoped.bodies.length ? (
            <p>Valitse kohteeksi osa tai ryhmä.</p>
          ) : !sheet ? (
            <p>Muodostetaan mittakuvaa…</p>
          ) : (
            <>
              {!sheet.fits && (
                <p role="alert" className="drawing-warning">
                  Malli ja mitat eivät mahdu arkille.{' '}
                  <button onClick={() => setManualScale(undefined)}>Sovita arkille</button>
                </p>
              )}
              {sheet.orphanCount > 0 && (
                <p role="alert" className="drawing-warning">
                  {sheet.orphanCount} mittaviitettä puuttuu. Poista rikkoutunut mitta luettelosta.
                </p>
              )}
              <div
                {...notes.events}
                ref={paper}
                className={`drawing-paper ${measuring ? 'is-measuring' : ''}`}
                style={
                  zoom !== 1 ? { width: `${Math.round(zoom * 100)}%`, maxWidth: 'none' } : undefined
                }
                onWheel={(e) => {
                  if (!e.ctrlKey && !e.metaKey) return;
                  e.preventDefault();
                  setZoom((z) =>
                    Math.max(
                      0.5,
                      Math.min(4, Number((z + (e.deltaY < 0 ? 0.2 : -0.2)).toFixed(2))),
                    ),
                  );
                }}
                onPointerMove={(e) => {
                  const drag = dragRef.current;
                  if (drag && drag.pointerId === e.pointerId) {
                    const dx = e.clientX - drag.x,
                      dy = e.clientY - drag.y;
                    if (Math.hypot(dx, dy) > 3) drag.moved = true;
                    if (drag.moved)
                      setDragPreview(
                        shiftDrawingDimension(
                          drag.source,
                          [dx * drag.ratio, dy * drag.ratio],
                          view,
                        ),
                      );
                    return;
                  }
                  if (!measuring) return;
                  const p = pointer(e);
                  if (p) {
                    setCursor(p.point);
                    setHover(p.pick);
                  }
                }}
                onPointerLeave={() => setHover(undefined)}
                onDoubleClick={(e) => {
                  if (measuring || busy) return;
                  const id = (e.target as Element)
                    .closest('[data-dimension]')
                    ?.getAttribute('data-dimension');
                  if (id) {
                    setSelectedDimension(id);
                    setAnnotationFocus((n) => n + 1);
                  }
                }}
                onPointerDown={(e) => {
                  if (e.button !== 0 || busy) return;
                  if (!measuring) {
                    const id =
                      (e.target as Element)
                        .closest('[data-dimension]')
                        ?.getAttribute('data-dimension') ?? undefined;
                    setAnnotationFocus(0);
                    setSelectedDimension(id);
                    const dimension = project.dimensions.find((d) => d.id === id);
                    const svg = paper.current?.querySelector('svg');
                    if (
                      dimension &&
                      isPointDimension(dimension) &&
                      svg &&
                      pointDimensionInView(project.bodies, dimension, view)
                    ) {
                      e.preventDefault();
                      e.currentTarget.setPointerCapture(e.pointerId);
                      dragRef.current = {
                        source: dimension,
                        x: e.clientX,
                        y: e.clientY,
                        ratio: (scale * paperSpec.width) / svg.getBoundingClientRect().width,
                        pointerId: e.pointerId,
                        moved: false,
                      };
                    }
                    return;
                  }
                  e.preventDefault();
                  if (picks.length === 2) {
                    const p = pointer(e);
                    if (p) void accept(drawingDimension(picks, p.point, view, direction));
                    return;
                  }
                  const p = pointer(e);
                  if (
                    p?.pick &&
                    (!picks.length ||
                      Math.hypot(...p.pick.point.map((n, i) => n - picks[0].point[i])) > 0.01)
                  ) {
                    setPicks([...picks, p.pick]);
                    setCursor(p.point);
                  }
                }}
                onPointerUp={(e) => {
                  const drag = dragRef.current;
                  if (!drag || drag.pointerId !== e.pointerId) return;
                  const next = shiftDrawingDimension(
                    drag.source,
                    [(e.clientX - drag.x) * drag.ratio, (e.clientY - drag.y) * drag.ratio],
                    view,
                  );
                  endDrag();
                  if (drag.moved && !busy)
                    void onCommit(
                      {
                        ...project,
                        dimensions: project.dimensions.map((d) => (d.id === next.id ? next : d)),
                      },
                      'Mittaviivan sijainti päivitetty.',
                    );
                }}
                onPointerCancel={endDrag}
                onLostPointerCapture={endDrag}
              >
                <div dangerouslySetInnerHTML={{ __html: notes.decorate(sheet).svg }} />
                {(measuring || dragPreview) && (
                  <svg className="drawing-pick-overlay" viewBox="0 0 297 210" aria-hidden="true">
                    {preview && (
                      <g fill="none" stroke="#49735b" strokeWidth="0.4">
                        <polyline
                          points={[preview.start, preview.a, preview.b, preview.end]
                            .map((p) => sheetPoint(p).join(','))
                            .join(' ')}
                        />
                        <text
                          x={(sheetPoint(preview.a)[0] + sheetPoint(preview.b)[0]) / 2}
                          y={(sheetPoint(preview.a)[1] + sheetPoint(preview.b)[1]) / 2 - 2}
                          fill="#31523e"
                          stroke="none"
                          fontSize="3.2"
                          textAnchor="middle"
                        >
                          {formatLength(preview.value)} mm
                        </text>
                      </g>
                    )}
                    {[...picks, ...(hover && picks.length < 2 ? [hover] : [])].map((pick, i) => {
                      const p = sheetPoint(pick.point);
                      return (
                        <circle
                          key={i}
                          cx={p[0]}
                          cy={p[1]}
                          r="1.2"
                          stroke="#31523e"
                          strokeWidth="0.4"
                          fill="white"
                        />
                      );
                    })}
                  </svg>
                )}
              </div>
              {measuring && hover && picks.length < 2 && (
                <span className="drawing-snap" data-testid="drawing-snap">
                  {hover.label}
                </span>
              )}
            </>
          )}
        </div>
      </div>
      <aside className="drawing-controls" aria-label="Mittakuvan toiminnot">
        {notes.controls}
        <label>
          Kohde
          <select
            aria-label="Mittakuvan kohde"
            value={target}
            onChange={(e) => {
              setTarget(e.target.value);
              reset();
            }}
          >
            <option value="all">Kaikki näkyvät osat</option>
            {!!selectedIds.length && (
              <option value="selection">Mallin valinta ({selectedIds.length})</option>
            )}
            {!!project.groups.length && (
              <optgroup label="Ryhmät">
                {project.groups.map((g) => (
                  <option key={g.id} value={`group:${g.id}`}>
                    {g.name}
                  </option>
                ))}
              </optgroup>
            )}
            <optgroup label="Osat">
              {project.bodies
                .filter((b) => b.purpose !== 'construction')
                .map((b) => (
                  <option key={b.id} value={`body:${b.id}`}>
                    {b.name}
                  </option>
                ))}
            </optgroup>
          </select>
        </label>
        {measuring && (
          <label>
            Mitan suunta
            <select
              aria-label="Mitan suunta"
              value={direction}
              onChange={(e) => setDirection(e.target.value as DimensionDirection)}
            >
              <option value="auto">Automaattinen</option>
              <option value="horizontal">Vaaka</option>
              <option value="vertical">Pysty</option>
              <option value="distance">Pisteväli</option>
            </select>
          </label>
        )}
        <button
          className="button outlined full"
          disabled={busy || !sheet}
          onClick={() => void addOverall([horizontal, vertical])}
        >
          Lisää kokonaismitat
        </button>
        {selectedAnnotation && (
          <AnnotationProperties
            annotation={selectedAnnotation}
            rotatable
            value={dimensionValue(project, selectedAnnotation)}
            busy={busy}
            focusKey={annotationFocus}
            onChange={(patch) => patchAnnotation(selectedAnnotation.id, patch)}
            onDelete={() => void removeDimension(selectedAnnotation.id)}
          />
        )}
        <details className="drawing-options-disclosure">
          <summary>Yksittäinen kokonaismitta</summary>
          <div className="dimension-buttons">
            <button
              className="button outlined"
              disabled={busy || !sheet}
              onClick={() => void addOverall([horizontal])}
            >
              {horizontal === 'y' ? 'Syvyys' : 'Leveys'}
            </button>
            <button
              className="button outlined"
              disabled={busy || !sheet}
              onClick={() => void addOverall([vertical])}
            >
              {vertical === 'y' ? 'Syvyys' : 'Korkeus'}
            </button>
          </div>
        </details>
        {project.settings.measurementsHidden && (
          <button
            className="annotation-visibility-notice"
            disabled={busy}
            onClick={() =>
              void onCommit(
                { ...project, settings: { ...project.settings, measurementsHidden: false } },
                'Mittamerkinnät palautettu näkyviin.',
              )
            }
          >
            Kaikki merkinnät on piilotettu · Näytä merkinnät
          </button>
        )}
        <div className="dimension-list">
          {viewDimensions.map((d) => (
            <div
              key={d.id}
              className={`${dimensionValue(project, d) === null ? 'broken' : ''} ${selectedDimension === d.id ? 'selected' : ''} ${d.hidden ? 'is-hidden' : ''}`}
              data-testid={`drawing-dimension-row-${d.id}`}
            >
              <button
                onClick={() => {
                  setAnnotationFocus(0);
                  setSelectedDimension(d.id);
                }}
              >
                <Ruler size={14} />
                <span>
                  {dimensionValue(project, d) === null
                    ? 'Viite puuttuu'
                    : annotationText(
                        d,
                        dimensionValue(project, d)!,
                        `${formatLength(dimensionValue(project, d)!)} mm`,
                      )}
                  <small>
                    {d.axis === 'distance' ? 'Pisteväli' : `${d.axis.toUpperCase()}-suunta`}
                  </small>
                </span>
              </button>
              <button
                className="icon-button"
                aria-label={d.hidden ? 'Näytä dimensio' : 'Piilota dimensio'}
                disabled={busy}
                onClick={() => patchAnnotation(d.id, { hidden: !d.hidden })}
              >
                {d.hidden ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
              <button
                className="icon-button"
                aria-label="Poista mitta"
                disabled={busy}
                onClick={() => void removeDimension(d.id)}
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
          {!viewDimensions.length && (
            <p className="muted">
              Ei vielä mittoja. Aloita kokonaismitoista tai poimi kaksi pistettä.
            </p>
          )}
        </div>
        <details className="drawing-options-disclosure">
          <summary>Arkin asetukset</summary>
          <label>
            Arkkikoko
            <select
              aria-label="Arkkikoko"
              value={paperFormat}
              onChange={(e) => setPaperFormat(e.target.value as PaperFormat)}
            >
              {(
                Object.entries(paperFormats) as [PaperFormat, (typeof paperFormats)[PaperFormat]][]
              ).map(([id, spec]) => (
                <option key={id} value={id}>
                  {spec.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Mittakaava
            <select
              aria-label="Mittakaava"
              value={manualScale ?? 'auto'}
              onChange={(e) =>
                setManualScale(e.target.value === 'auto' ? undefined : Number(e.target.value))
              }
            >
              <option value="auto">Automaattinen sovitus</option>
              {[1, 2, 5, 10, 20, 50, 100, 500, 1000].map((s) => (
                <option key={s} value={s}>
                  1:{s}
                </option>
              ))}
            </select>
          </label>
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={chainMeasure}
              onChange={(e) => setChainMeasure(e.target.checked)}
            />
            Ketjumitta (jatkaa automaattisesti edellisestä pisteestä)
          </label>
          <label className="checkbox-label">
            <input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} />
            Näytä piiloviivat
          </label>
          <p className="muted">{paperSpec.label} · millimetrit · Ctrl+rulla zoomaa</p>
        </details>
        <div className="drawing-export">
          <button
            className="button dark full"
            disabled={
              busy || exporting || !sheet?.fits || !!sheet?.orphanCount || !notes.exportable
            }
            onClick={() => {
              if (!sheet) return;
              setExporting(true);
              setError('');
              void exportDrawingPDF(notes.decorate(sheet, true), `${project.name}-${view}`)
                .catch((e) => setError(e.message))
                .finally(() => setExporting(false));
            }}
          >
            <Download size={16} />
            {exporting ? 'Luodaan PDF…' : 'Vie PDF'}
          </button>
          <button
            className="button subtle full"
            disabled={busy || !sheet?.fits || !!sheet?.orphanCount || !notes.exportable}
            onClick={() =>
              sheet &&
              downloadFile(
                notes.decorate(sheet, true).svg,
                `${safeFilename(project.name)}-${view}.svg`,
                'image/svg+xml',
              )
            }
          >
            Vie SVG-mittakuva
          </button>
          <button
            className="button outlined full"
            disabled={busy || !projection}
            onClick={() =>
              projection &&
              downloadFile(
                exportProjectionDXF(projection, { includeHidden: hidden }),
                `${safeFilename(project.name)}-${view}.dxf`,
                'application/dxf',
              )
            }
          >
            Vie DXF (1:1 mm · CNC/CAD)
          </button>
          <p className="muted">Tulosta PDF 100 % koossa · DXF on aina 1:1 millimetreinä.</p>
        </div>
      </aside>
    </section>
  );
}
