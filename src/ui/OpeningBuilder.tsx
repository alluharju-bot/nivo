import { useEffect, useMemo, useRef, useState } from 'react';
import { BoxGeometry } from 'three';
import { DoorOpen, Grid2X2, Maximize, X } from 'lucide-react';
import {
  doorDefaults,
  doorPlan,
  openingBodies,
  windowDefaults,
  windowPlan,
  type DoorOptions,
  type WindowOptions,
} from '../model/openings';
import { bodyLocked } from '../model/groups';
import { bounds, featureIsSolid, type Body, type Project } from '../model/project';
import type { BodyMesh } from '../cad/protocol';
import { formatLength, parseLength } from '../model/units';
import { createRenderScene, renderDefaults } from '../render/scene';

function previewMeshes(bodies: Body[]): BodyMesh[] {
  return bodies.map((body) => {
    const f = body.feature;
    const geometry = new BoxGeometry(f.width, f.depth, f.height);
    geometry.translate(
      ...(body.origin.map((v, i) => v + [f.width, f.depth, f.height][i] / 2) as [
        number,
        number,
        number,
      ]),
    );
    const mesh: BodyMesh = {
      id: body.id,
      vertices: Array.from(geometry.attributes.position.array),
      normals: Array.from(geometry.attributes.normal.array),
      triangles: Array.from(geometry.index!.array),
      volume: f.width * f.depth * f.height,
      edges: [],
      faces: [],
      verticesCAD: [],
      midpointsCAD: [],
      edgesCAD: [],
      boundaries: [],
    };
    geometry.dispose();
    return mesh;
  });
}

function OpeningPreview({ bodies }: { bodies: Body[] }) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<ReturnType<typeof createRenderScene>>(undefined);
  const meshes = useMemo(() => previewMeshes(bodies), [bodies]);
  const boundsKey = JSON.stringify(bounds(bodies));
  const latest = useRef({
    bodies,
    meshes,
    settings: renderDefaults,
    onPick: () => {},
    onTexture: () => {},
  });
  latest.current = { ...latest.current, bodies, meshes };

  useEffect(() => {
    try {
      api.current = createRenderScene(host.current!, () => latest.current);
      api.current.sync();
    } catch {}
    return () => {
      api.current?.dispose();
      api.current = undefined;
    };
  }, []);
  useEffect(() => {
    api.current?.sync();
  }, [meshes]);
  useEffect(() => {
    api.current?.fit();
  }, [boundsKey]);

  return (
    <div className="cabinet-preview">
      <div ref={host} className="cabinet-canvas" />
      <button type="button" className="button outlined" onClick={() => api.current?.fit()}>
        <Maximize size={16} /> Sovita näkymään
      </button>
      <p>Vedä kiertääksesi · esikatselu ei muuta mallia</p>
    </div>
  );
}

function inferWallPlacement(wall: Body | undefined, kind: 'door' | 'window') {
  if (!wall) return null;
  const b = bounds([wall]);
  const dx = b.max[0] - b.min[0];
  const dy = b.max[1] - b.min[1];
  const dz = b.max[2] - b.min[2];
  const orientation: 'x' | 'y' = dx >= dy ? 'x' : 'y';
  const wallThickness = Math.max(40, Math.round(Math.min(dx, dy)));
  const span = Math.max(dx, dy);
  const defaultW =
    kind === 'door'
      ? Math.min(900, Math.max(500, Math.round(span - 200)))
      : Math.min(1200, Math.max(500, Math.round(span - 300)));
  const defaultH =
    kind === 'door'
      ? Math.min(2100, Math.max(1000, Math.round(dz - 100)))
      : Math.min(1400, Math.max(500, Math.round(dz - 1000)));
  const sillZ =
    kind === 'door'
      ? b.min[2]
      : b.min[2] + Math.min(900, Math.max(100, Math.round((dz - defaultH) * 0.55)));
  const origin: [number, number, number] =
    orientation === 'x'
      ? [Math.round(b.min[0] + (dx - defaultW) / 2), b.min[1], sillZ]
      : [b.min[0], Math.round(b.min[1] + (dy - defaultW) / 2), sillZ];
  return { orientation, wallThickness, width: defaultW, height: defaultH, origin };
}

type Props = {
  project: Project;
  source?: Body;
  busy: boolean;
  onClose: () => void;
  onCreateDoor: (options: DoorOptions, cutWallId?: string) => Promise<boolean>;
  onCreateWindow: (options: WindowOptions, cutWallId?: string) => Promise<boolean>;
};

export function OpeningBuilder({
  project,
  source,
  busy,
  onClose,
  onCreateDoor,
  onCreateWindow,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const eligibleWall =
    source && featureIsSolid(source.feature) && !bodyLocked(source, project.groups)
      ? source
      : undefined;
  const [kind, setKind] = useState<'door' | 'window'>('door');
  const [cutWall, setCutWall] = useState(Boolean(eligibleWall));
  const [door, setDoor] = useState<DoorOptions>(() => {
    const inferred = inferWallPlacement(eligibleWall, 'door');
    return inferred ? { ...doorDefaults, ...inferred } : { ...doorDefaults };
  });
  const [win, setWin] = useState<WindowOptions>(() => {
    const inferred = inferWallPlacement(eligibleWall, 'window');
    return inferred ? { ...windowDefaults, ...inferred } : { ...windowDefaults };
  });
  const [submitError, setSubmitError] = useState('');

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  const preview = useMemo(() => {
    try {
      if (kind === 'door') {
        const plan = doorPlan(door);
        return { bodies: openingBodies(plan.parts, 'preview', true).bodies, error: '' };
      }
      const parts = windowPlan(win);
      return { bodies: openingBodies(parts, 'preview', true).bodies, error: '' };
    } catch (e) {
      return { bodies: [] as Body[], error: (e as Error).message };
    }
  }, [kind, door, win]);

  const numField = (label: string, value: number, onChange: (v: number) => void) => (
    <label>
      {label}
      <input
        type="number"
        step="10"
        value={Math.round(value)}
        onChange={(e) => {
          const parsed = parseLength(e.target.value);
          if (parsed !== undefined) onChange(parsed);
        }}
      />
    </label>
  );

  const submit = async () => {
    setSubmitError('');
    try {
      const targetWallId = cutWall && eligibleWall ? eligibleWall.id : undefined;
      const ok =
        kind === 'door'
          ? await onCreateDoor(door, targetWallId)
          : await onCreateWindow(win, targetWallId);
      if (ok) onClose();
    } catch (e) {
      setSubmitError((e as Error).message);
    }
  };

  return (
    <dialog
      ref={dialog}
      className="cabinet-dialog"
      aria-label="Ovi- ja ikkunakarmipaketti"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
    >
      <div className="cabinet-header">
        <div>
          <h2>Ovi- ja ikkunapaketti</h2>
          <p className="muted">
            Karmi, peitelistat, ovilehti / lasiruudut ja valinnainen seinäaukon leikkaus.
          </p>
        </div>
        <button type="button" className="icon-button" aria-label="Sulje" onClick={onClose}>
          <X size={18} />
        </button>
      </div>
      <div className="cabinet-body">
        <OpeningPreview bodies={preview.bodies} />
        <div className="cabinet-form">
          <div className="trace-buttons" role="tablist" aria-label="Aukkopaketin tyyppi">
            <button
              type="button"
              className="button outlined"
              aria-pressed={kind === 'door'}
              onClick={() => setKind('door')}
            >
              <DoorOpen size={16} /> Ovi
            </button>
            <button
              type="button"
              className="button outlined"
              aria-pressed={kind === 'window'}
              onClick={() => setKind('window')}
            >
              <Grid2X2 size={16} /> Ikkuna
            </button>
          </div>

          {eligibleWall && (
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={cutWall}
                onChange={(e) => setCutWall(e.target.checked)}
              />
              Leikkaa aukko valittuun seinään ({eligibleWall.name})
            </label>
          )}

          {kind === 'door' ? (
            <>
              <label>
                Nimi
                <input
                  value={door.name}
                  onChange={(e) => setDoor({ ...door, name: e.target.value })}
                />
              </label>
              <div className="cabinet-grid">
                {numField('Aukon leveys (mm)', door.width, (width) => setDoor({ ...door, width }))}
                {numField('Aukon korkeus (mm)', door.height, (height) =>
                  setDoor({ ...door, height }),
                )}
                {numField('Seinän paksuus (mm)', door.wallThickness, (wallThickness) =>
                  setDoor({ ...door, wallThickness }),
                )}
                {numField('Karmileveys (mm)', door.frameWidth, (frameWidth) =>
                  setDoor({ ...door, frameWidth }),
                )}
                {numField('Kynnyskorkeus (mm)', door.thresholdHeight, (thresholdHeight) =>
                  setDoor({ ...door, thresholdHeight }),
                )}
                {numField('Ovilehden paksuus (mm)', door.leafThickness, (leafThickness) =>
                  setDoor({ ...door, leafThickness }),
                )}
              </div>
              <div className="cabinet-grid">
                <label>
                  Ovityyli
                  <select
                    value={door.style}
                    onChange={(e) =>
                      setDoor({ ...door, style: e.target.value as DoorOptions['style'] })
                    }
                  >
                    <option value="flush">Sileä laakaovi</option>
                    <option value="panel">Peiliovi</option>
                    <option value="glazed">Lasiaukko-ovi</option>
                  </select>
                </label>
                <label>
                  Saranapuoli
                  <select
                    value={door.hingeSide}
                    onChange={(e) =>
                      setDoor({ ...door, hingeSide: e.target.value as DoorOptions['hingeSide'] })
                    }
                  >
                    <option value="left">Vasen</option>
                    <option value="right">Oikea</option>
                  </select>
                </label>
                <label>
                  Avautumissuunta
                  <select
                    value={door.swing}
                    onChange={(e) =>
                      setDoor({ ...door, swing: e.target.value as DoorOptions['swing'] })
                    }
                  >
                    <option value="in">Sisäänpäin (+Y)</option>
                    <option value="out">Ulospäin (−Y)</option>
                  </select>
                </label>
                <label>
                  Seinän suunta
                  <select
                    value={door.orientation}
                    onChange={(e) =>
                      setDoor({
                        ...door,
                        orientation: e.target.value as DoorOptions['orientation'],
                      })
                    }
                  >
                    <option value="x">X-suuntainen seinä</option>
                    <option value="y">Y-suuntainen seinä</option>
                  </select>
                </label>
              </div>
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={door.showTrim}
                  onChange={(e) => setDoor({ ...door, showTrim: e.target.checked })}
                />
                Peitelistat molemmille puolille
              </label>
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={door.includeMotion}
                  onChange={(e) => setDoor({ ...door, includeMotion: e.target.checked })}
                />
                Liitä valmis sarana-animaatio (avautuu Animaatio-tilassa)
              </label>
              <div className="cabinet-grid">
                {numField('Sijainti X (mm)', door.origin[0], (x) =>
                  setDoor({ ...door, origin: [x, door.origin[1], door.origin[2]] }),
                )}
                {numField('Sijainti Y (mm)', door.origin[1], (y) =>
                  setDoor({ ...door, origin: [door.origin[0], y, door.origin[2]] }),
                )}
                {numField('Sijainti Z (mm)', door.origin[2], (z) =>
                  setDoor({ ...door, origin: [door.origin[0], door.origin[1], z] }),
                )}
              </div>
            </>
          ) : (
            <>
              <label>
                Nimi
                <input
                  value={win.name}
                  onChange={(e) => setWin({ ...win, name: e.target.value })}
                />
              </label>
              <div className="cabinet-grid">
                {numField('Aukon leveys (mm)', win.width, (width) => setWin({ ...win, width }))}
                {numField('Aukon korkeus (mm)', win.height, (height) => setWin({ ...win, height }))}
                {numField('Seinän paksuus (mm)', win.wallThickness, (wallThickness) =>
                  setWin({ ...win, wallThickness }),
                )}
                {numField('Karmileveys (mm)', win.frameWidth, (frameWidth) =>
                  setWin({ ...win, frameWidth }),
                )}
                {numField('Puitteen leveys (mm)', win.sashWidth, (sashWidth) =>
                  setWin({ ...win, sashWidth }),
                )}
                <label>
                  Ruutujen määrä
                  <select
                    value={win.panes}
                    onChange={(e) => setWin({ ...win, panes: Number(e.target.value) as 1 | 2 | 3 })}
                  >
                    <option value={1}>1-ruutuinen</option>
                    <option value={2}>2-ruutuinen</option>
                    <option value={3}>3-ruutuinen</option>
                  </select>
                </label>
              </div>
              <label>
                Seinän suunta
                <select
                  value={win.orientation}
                  onChange={(e) =>
                    setWin({ ...win, orientation: e.target.value as WindowOptions['orientation'] })
                  }
                >
                  <option value="x">X-suuntainen seinä</option>
                  <option value="y">Y-suuntainen seinä</option>
                </select>
              </label>
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={win.mullions}
                  onChange={(e) => setWin({ ...win, mullions: e.target.checked })}
                />
                Koristeristikko ruutuihin
              </label>
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={win.showTrim}
                  onChange={(e) => setWin({ ...win, showTrim: e.target.checked })}
                />
                Peitelistat molemmille puolille
              </label>
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={win.showSill}
                  onChange={(e) => setWin({ ...win, showSill: e.target.checked })}
                />
                Sisäpuolen ikkunalauta
              </label>
              <div className="cabinet-grid">
                {numField('Sijainti X (mm)', win.origin[0], (x) =>
                  setWin({ ...win, origin: [x, win.origin[1], win.origin[2]] }),
                )}
                {numField('Sijainti Y (mm)', win.origin[1], (y) =>
                  setWin({ ...win, origin: [win.origin[0], y, win.origin[2]] }),
                )}
                {numField('Alareuna Z (mm)', win.origin[2], (z) =>
                  setWin({ ...win, origin: [win.origin[0], win.origin[1], z] }),
                )}
              </div>
            </>
          )}

          <p className="muted">
            Osia: {preview.bodies.length} kpl · Aukko:{' '}
            {formatLength(kind === 'door' ? door.width : win.width)} ×{' '}
            {formatLength(kind === 'door' ? door.height : win.height)}
          </p>
          {(preview.error || submitError) && (
            <p className="render-error" role="alert">
              {preview.error || submitError}
            </p>
          )}
          <div className="cabinet-actions">
            <button type="button" className="button subtle" disabled={busy} onClick={onClose}>
              Peruuta
            </button>
            <button
              type="button"
              className="button dark"
              disabled={busy || Boolean(preview.error)}
              onClick={() => void submit()}
            >
              {kind === 'door' ? 'Lisää ovipaketti' : 'Lisää ikkunapaketti'}
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
