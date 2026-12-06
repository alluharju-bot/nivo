import { useEffect, useMemo, useRef, useState } from 'react';
import { Sofa, X } from 'lucide-react';
import {
  insertInteriorElement,
  interiorBodies,
  interiorCatalog,
  interiorPlan,
  type InteriorCategory,
  type InteriorOptions,
} from '../model/interiorElements';
import { type Body, type Project } from '../model/project';
import { InteriorPreview } from './InteriorPreview';
import { OfficeFurniturePanel } from './OfficeFurniturePanel';

const categories: ('Kaikki' | InteriorCategory)[] = [
  'Kaikki',
  'Olohuone',
  'Ruokailu',
  'Makuuhuone',
  'Valaistus',
  'Keittiö & kylpy',
  'Sisustus',
  'Työhuone',
];

type Props = {
  project: Project;
  busy: boolean;
  onClose: () => void;
  onCreate: (next: ReturnType<typeof insertInteriorElement>) => Promise<boolean>;
};

export function InteriorLibraryDialog({ project, busy, onClose, onCreate }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [office, setOffice] = useState(false);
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
        step="any"
        value={Number.isFinite(value) ? value : ''}
        onChange={(e) => onChange(e.currentTarget.valueAsNumber)}
      />
    </label>
  );

  const submit = async () => {
    setSubmitError('');
    try {
      const ok = await onCreate(insertInteriorElement(project, options));
      if (ok) onClose();
      else setSubmitError('Esineen lisääminen epäonnistui. Tarkista mitat ja yritä uudelleen.');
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
      <header>
        <div>
          <h2>
            <Sofa size={18} /> Sisustuselementit
          </h2>
        </div>
        <button
          type="button"
          className="icon-button"
          aria-label="Sulje"
          disabled={busy}
          onClick={onClose}
        >
          <X size={18} />
        </button>
      </header>
      <nav className="interior-collections" aria-label="Sisustuskokoelma">
        <button
          type="button"
          className="button outlined"
          aria-pressed={!office}
          disabled={busy}
          onClick={() => setOffice(false)}
        >
          Yleiskirjasto
        </button>
        <button
          type="button"
          className="button outlined"
          aria-pressed={office}
          disabled={busy}
          onClick={() => setOffice(true)}
        >
          Toimisto ja neuvottelu
        </button>
      </nav>
      {office ? (
        <OfficeFurniturePanel project={project} busy={busy} onClose={onClose} onCreate={onCreate} />
      ) : (
        <>
          <div className="cabinet-layout">
            <InteriorPreview bodies={preview.bodies} />
            <fieldset className="cabinet-fields" disabled={busy}>
              <label>
                Kategoria
                <select
                  value={category}
                  onChange={(e) => {
                    const next = e.target.value as typeof category;
                    setCategory(next);
                    if (
                      next !== 'Kaikki' &&
                      !interiorCatalog.some(
                        (item) => item.kind === options.kind && item.category === next,
                      )
                    ) {
                      const first = interiorCatalog.find((item) => item.category === next)!;
                      setOptions({ ...options, ...first.defaults });
                    }
                  }}
                >
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
              <div className="interior-preset-grid" role="group" aria-label="Sisustuselementit">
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
                  maxLength={120}
                  onChange={(e) => setOptions({ ...options, name: e.target.value })}
                />
              </label>
              <div className="cabinet-dimensions">
                {numField('Leveys (mm)', options.width, (width) =>
                  setOptions({ ...options, width }),
                )}
                {numField('Syvyys (mm)', options.depth, (depth) =>
                  setOptions({ ...options, depth }),
                )}
                {numField('Korkeus (mm)', options.height, (height) =>
                  setOptions({ ...options, height }),
                )}
              </div>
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
              <div className="cabinet-dimensions">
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
            </fieldset>
          </div>
          <footer>
            <p role={preview.error || submitError ? 'alert' : undefined}>
              {preview.error || submitError}
            </p>
            <div className="interior-dialog-actions">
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
          </footer>
        </>
      )}
    </dialog>
  );
}
