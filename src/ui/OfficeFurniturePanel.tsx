import { useEffect, useMemo, useState } from 'react';
import { bounds, type Project, type Vec3 } from '../model/project';
import {
  insertOfficeModel,
  loadOfficeModel,
  officeCatalog,
  setDeskHeight,
} from '../model/officeFurniture';
import { InteriorPreview } from './InteriorPreview';

const categories = ['Kaikki', ...new Set(officeCatalog.map((item) => item.category))];

export function OfficeFurniturePanel({
  project,
  busy,
  onClose,
  onCreate,
}: {
  project: Project;
  busy: boolean;
  onClose: () => void;
  onCreate: (next: ReturnType<typeof insertOfficeModel>) => Promise<boolean>;
}) {
  const [category, setCategory] = useState('Kaikki');
  const [selected, setSelected] = useState(officeCatalog[0]);
  const [origin, setOrigin] = useState<Vec3>([0, 0, 0]);
  const [height, setHeight] = useState(740);
  const [loaded, setLoaded] = useState<{ id: string; model?: Project; error?: string }>();
  const [retry, setRetry] = useState(0);
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const items =
    category === 'Kaikki'
      ? officeCatalog
      : officeCatalog.filter((item) => item.category === category);
  const source = loaded?.id === selected.id ? loaded.model : undefined;
  const adjustable = selected.id === 'standing-desk';
  const validHeight = height >= 720 && height <= 1100;
  const model = useMemo(
    () => (source && adjustable && validHeight ? setDeskHeight(source, height) : source),
    [source, adjustable, validHeight, height],
  );
  const error = loaded?.id === selected.id ? loaded.error : undefined;
  const wait = busy || submitting;

  useEffect(() => {
    const request = new AbortController();
    setSubmitError('');
    loadOfficeModel(selected, request.signal)
      .then((result) => {
        if (!request.signal.aborted) setLoaded({ id: selected.id, model: result });
      })
      .catch(() => {
        if (!request.signal.aborted)
          setLoaded({ id: selected.id, error: 'Kalustemallia ei saatu ladattua.' });
      });
    return () => request.abort();
  }, [selected, retry]);

  async function submit() {
    if (!model || wait) return;
    setSubmitting(true);
    setSubmitError('');
    try {
      if (await onCreate(insertOfficeModel(project, model, origin))) onClose();
      else setSubmitError('Kalustetta ei saatu lisättyä malliin.');
    } catch (e) {
      setSubmitError((e as Error).message);
    } finally {
      setSubmitting(false);
    }
  }
  const size = model && bounds(model.bodies);
  return (
    <>
      <div className="cabinet-layout">
        {model ? (
          <InteriorPreview bodies={model.bodies} assets={model.assets} />
        ) : (
          <div className="office-preview-status" role="status">
            {error ? (
              <>
                {error}
                <button
                  type="button"
                  className="button outlined"
                  onClick={() => {
                    setLoaded(undefined);
                    setRetry((r) => r + 1);
                  }}
                >
                  Yritä uudelleen
                </button>
              </>
            ) : (
              'Ladataan kalustetta…'
            )}
          </div>
        )}
        <fieldset className="cabinet-fields" disabled={wait}>
          <label>
            Kategoria
            <select
              value={category}
              onChange={(e) => {
                const next = e.target.value;
                setCategory(next);
                if (next !== 'Kaikki' && selected.category !== next)
                  setSelected(officeCatalog.find((item) => item.category === next)!);
              }}
            >
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <div className="interior-preset-grid" role="group" aria-label="Toimistokalusteet">
            {items.map((item) => (
              <button
                type="button"
                key={item.id}
                className="button outlined"
                aria-pressed={selected.id === item.id}
                onClick={() => setSelected(item)}
              >
                <strong>{item.name}</strong>
                <small>{item.author}</small>
              </button>
            ))}
          </div>
          <div>
            <strong>{selected.name}</strong>
            <p>{selected.description}</p>
            {size && (
              <p className="muted">
                Leveys × syvyys × korkeus
                <br />
                {size.max.map((v, i) => Math.round(v - size.min[i])).join(' × ')} mm
              </p>
            )}
          </div>
          {adjustable && (
            <label>
              Kannen korkeus (mm)
              <input
                type="number"
                min={720}
                max={1100}
                value={Number.isFinite(height) ? height : ''}
                onChange={(e) => setHeight(e.currentTarget.valueAsNumber)}
              />
              <small>720–1 100 mm</small>
            </label>
          )}
          <div className="cabinet-dimensions">
            {['X', 'Y', 'Z'].map((axis, i) => (
              <label key={axis}>
                Sijainti {axis} (mm)
                <input
                  type="number"
                  step="any"
                  value={Number.isFinite(origin[i]) ? origin[i] : ''}
                  onChange={(e) => {
                    const next: Vec3 = [...origin];
                    next[i] = e.currentTarget.valueAsNumber;
                    setOrigin(next);
                  }}
                />
              </label>
            ))}
          </div>
        </fieldset>
      </div>
      <footer>
        <p role={submitError ? 'alert' : undefined}>{submitError}</p>
        <div className="interior-dialog-actions">
          <button type="button" className="button subtle" disabled={wait} onClick={onClose}>
            Peruuta
          </button>
          <button
            type="button"
            className="button dark"
            disabled={
              wait || !model || (adjustable && !validHeight) || !origin.every(Number.isFinite)
            }
            onClick={() => void submit()}
          >
            Lisää malliin
          </button>
        </div>
      </footer>
    </>
  );
}
