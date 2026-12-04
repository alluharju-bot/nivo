import { useEffect, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import type { BodyGroup } from '../model/project';

type Props = {
  group: BodyGroup;
  busy: boolean;
  onUpdate: (groupId: string, patch: Record<string, unknown>) => Promise<boolean>;
};

const kindLabels: Record<NonNullable<BodyGroup['parametric']>['kind'], string> = {
  cabinet: 'Dynaaminen levyrunko',
  door: 'Dynaaminen ovipaketti',
  window: 'Dynaaminen ikkunapaketti',
  interior: 'Dynaaminen sisustuselementti',
};

export function DynamicComponentPanel({ group, busy, onUpdate }: Props) {
  const spec = group.parametric;
  const [draft, setDraft] = useState<Record<string, unknown>>(() => ({ ...(spec?.params ?? {}) }));
  const [error, setError] = useState('');

  useEffect(() => {
    setDraft({ ...(group.parametric?.params ?? {}) });
    setError('');
  }, [group.id, group.parametric]);

  if (!spec) return null;

  const num = (key: string, label: string, min = 1, max = 50000, step = 10) => (
    <label key={key}>
      {label}
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        disabled={busy}
        value={Number(draft[key] ?? 0)}
        onChange={(e) => {
          const val = Number(e.target.value);
          if (Number.isFinite(val)) setDraft((old) => ({ ...old, [key]: val }));
        }}
      />
    </label>
  );

  const apply = async () => {
    setError('');
    try {
      await onUpdate(group.id, draft);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <section className="dynamic-component-panel" aria-label="Dynaaminen komponentti">
      <div className="panel-title">
        <span>
          <SlidersHorizontal size={14} /> {kindLabels[spec.kind]}
        </span>
      </div>
      <p className="muted">
        Muuta kokonaismittoja — levyjen ja karmien paksuudet sekä materiaalit säilyvät.
      </p>
      <div className="size-grid">
        {num('width', 'Leveys (mm)', 10, 20000)}
        {spec.kind === 'door' || spec.kind === 'window'
          ? num('wallThickness', 'Seinän paksuus (mm)', 30, 1000)
          : num('depth', 'Syvyys (mm)', 10, 20000)}
        {num('height', 'Korkeus (mm)', 4, 20000)}
      </div>

      {spec.kind === 'cabinet' && (
        <div className="size-grid">
          {num('thickness', 'Levynpaksuus (mm)', 4, 80, 1)}
          {num('shelves', 'Hyllyt (kpl)', 0, 20, 1)}
          <label>
            Ovet
            <select
              disabled={busy}
              value={String(draft.doors ?? 'none')}
              onChange={(e) => setDraft((old) => ({ ...old, doors: e.target.value }))}
            >
              <option value="none">Ei ovia</option>
              <option value="single">1 ovi</option>
              <option value="double">Pariovi</option>
            </select>
          </label>
        </div>
      )}

      {spec.kind === 'door' && (
        <div className="size-grid">
          {num('frameWidth', 'Karmi (mm)', 18, 150, 2)}
          <label>
            Ovityyli
            <select
              disabled={busy}
              value={String(draft.style ?? 'panel')}
              onChange={(e) => setDraft((old) => ({ ...old, style: e.target.value }))}
            >
              <option value="flush">Sileä</option>
              <option value="panel">Peiliovi</option>
              <option value="glazed">Lasiaukko</option>
            </select>
          </label>
          <label>
            Kätisyys
            <select
              disabled={busy}
              value={String(draft.hingeSide ?? 'left')}
              onChange={(e) => setDraft((old) => ({ ...old, hingeSide: e.target.value }))}
            >
              <option value="left">Vasen</option>
              <option value="right">Oikea</option>
            </select>
          </label>
        </div>
      )}

      {spec.kind === 'window' && (
        <div className="size-grid">
          {num('frameWidth', 'Karmi (mm)', 24, 150, 2)}
          <label>
            Ruudut
            <select
              disabled={busy}
              value={Number(draft.panes ?? 2)}
              onChange={(e) => setDraft((old) => ({ ...old, panes: Number(e.target.value) }))}
            >
              <option value={1}>1-ruutuinen</option>
              <option value={2}>2-ruutuinen</option>
              <option value={3}>3-ruutuinen</option>
            </select>
          </label>
          <label className="checkbox-label">
            <input
              type="checkbox"
              disabled={busy}
              checked={Boolean(draft.mullions)}
              onChange={(e) => setDraft((old) => ({ ...old, mullions: e.target.checked }))}
            />
            Ristikko
          </label>
        </div>
      )}

      {error && (
        <p className="render-error" role="alert">
          {error}
        </p>
      )}
      <button
        type="button"
        className="button dark full"
        disabled={busy}
        onClick={() => void apply()}
      >
        Päivitä dynaamiset mitat
      </button>
    </section>
  );
}
