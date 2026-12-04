import { useEffect, useMemo, useRef, useState } from 'react';
import { BoxGeometry } from 'three';
import { Maximize, Sofa, X } from 'lucide-react';
import {
  interiorBodies,
  interiorCatalog,
  interiorPlan,
  type InteriorCategory,
  type InteriorOptions,
} from '../model/interiorElements';
import { bounds, type Body, type Project } from '../model/project';
import type { BodyMesh } from '../cad/protocol';
import { parseLength } from '../model/units';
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

function InteriorPreview({ bodies }: { bodies: Body[] }) {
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
      <p>Kevyt parametrinen kokoonpano · muokattavissa myös jälkikäteen</p>
    </div>
  );
}

const categories: ('Kaikki' | InteriorCategory)[] = [
  'Kaikki',
  'Olohuone',
  'Ruokailu',
  'Makuuhuone',
  'Valaistus',
  'Keittiö & kylpy',
  'Sisustus',
];

type Props = {
  project: Project;
  busy: boolean;
  onClose: () => void;
  onCreate: (options: InteriorOptions) => Promise<boolean>;
};

export function InteriorLibraryDialog({ project, busy, onClose, onCreate }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [category, setCategory] = useState<'Kaikki' | InteriorCategory>('Kaikki');
  const [options, setOptions] = useState<InteriorOptions>(() => ({
    ...interiorCatalog[0].defaults,
    orientation: 'x',
    origin: [0, 0, 0],
  }));
  const [submitError, setSubmitError] = useState('');

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  const filtered = useMemo(
    () =>
      category === 'Kaikki'
        ? interiorCatalog
        : interiorCatalog.filter((item) => item.category === category),
    [category],
  );

  const preview = useMemo(() => {
    try {
      const parts = interiorPlan(options);
      return { bodies: interiorBodies(parts, 'preview', true), error: '' };
    } catch (e) {
      return { bodies: [] as Body[], error: (e as Error).message };
    }
  }, [options]);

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
      const ok = await onCreate(options);
      if (ok) onClose();
    } catch (e) {
      setSubmitError((e as Error).message);
    }
  };

  return (
    <dialog
      ref={dialog}
      className="cabinet-dialog"
      aria-label="Sisustuselementtikirjasto"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
    >
      <div className="cabinet-header">
        <div>
          <h2>
            <Sofa size={18} /> Sisustuselementit
          </h2>
          <p className="muted">
            Kevyet kalusteet, valaisimet ja sisustuselementit — toimivat suoraan RTX-renderissä ja
            dynaamisina komponentteina.
          </p>
        </div>
        <button type="button" className="icon-button" aria-label="Sulje" onClick={onClose}>
          <X size={18} />
        </button>
      </div>
      <div className="cabinet-body">
        <InteriorPreview bodies={preview.bodies} />
        <div className="cabinet-form">
          <label>
            Kategoria
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as 'Kaikki' | InteriorCategory)}
            >
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <div className="interior-preset-grid" role="listbox" aria-label="Sisustuselementit">
            {filtered.map((item) => (
              <button
                key={item.kind}
                type="button"
                className="button outlined"
                aria-pressed={options.kind === item.kind}
                onClick={() =>
                  setOptions({
                    ...item.defaults,
                    orientation: options.orientation,
                    origin: options.origin,
                  })
                }
              >
                <strong>{item.name}</strong>
                <small>{item.description}</small>
              </button>
            ))}
          </div>
          <label>
            Nimi
            <input
              value={options.name}
              onChange={(e) => setOptions({ ...options, name: e.target.value })}
            />
          </label>
          <div className="cabinet-grid">
            {numField('Leveys (mm)', options.width, (width) => setOptions({ ...options, width }))}
            {numField('Syvyys (mm)', options.depth, (depth) => setOptions({ ...options, depth }))}
            {numField('Korkeus (mm)', options.height, (height) =>
              setOptions({ ...options, height }),
            )}
            <label>
              Suunta
              <select
                value={options.orientation}
                onChange={(e) =>
                  setOptions({ ...options, orientation: e.target.value as 'x' | 'y' })
                }
              >
                <option value="x">X-suunta</option>
                <option value="y">Y-suunta (90°)</option>
              </select>
            </label>
          </div>
          <div className="cabinet-grid">
            {numField('Sijainti X (mm)', options.origin[0], (x) =>
              setOptions({ ...options, origin: [x, options.origin[1], options.origin[2]] }),
            )}
            {numField('Sijainti Y (mm)', options.origin[1], (y) =>
              setOptions({ ...options, origin: [options.origin[0], y, options.origin[2]] }),
            )}
            {numField('Sijainti Z (mm)', options.origin[2], (z) =>
              setOptions({ ...options, origin: [options.origin[0], options.origin[1], z] }),
            )}
          </div>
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
              Lisää malliin ({preview.bodies.length} osaa)
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
