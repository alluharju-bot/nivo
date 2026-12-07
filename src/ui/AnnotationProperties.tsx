import { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, Trash2 } from 'lucide-react';
import { formatLength } from '../model/units';
import type { AnnotationColorField, AnnotationPatch } from '../model/annotationStyle';
import { MarkupColor } from './MarkupColor';

export function AnnotationProperties({
  annotation,
  value,
  busy,
  onChange,
  onPreviewColor,
  onDelete,
  focusKey = 0,
  rotatable = false,
  modelAppearance = false,
}: {
  annotation: { id: string } & AnnotationPatch;
  value: number | null;
  busy: boolean;
  onChange: (patch: AnnotationPatch) => void;
  onPreviewColor?: (field: AnnotationColorField, color?: string) => void;
  onDelete: () => void;
  focusKey?: number;
  rotatable?: boolean;
  modelAppearance?: boolean;
}) {
  const [text, setText] = useState(annotation.label ?? '');
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => setText(annotation.label ?? ''), [annotation.id, annotation.label]);
  useEffect(() => {
    if (focusKey) {
      input.current?.focus();
      input.current?.select();
    }
  }, [focusKey]);
  const commit = () => {
    const label = text.trim() || undefined;
    if (label !== (annotation.label || undefined)) onChange({ label });
  };
  return (
    <section className="annotation-properties" aria-label="Merkinnän asetukset">
      <label>
        Merkinnän teksti
        <input
          ref={input}
          aria-label="Merkinnän teksti"
          value={text}
          maxLength={160}
          disabled={busy}
          placeholder="Automaattinen mitta"
          onChange={(e) => setText(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              e.stopPropagation();
              commit();
            }
            if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              setText(annotation.label ?? '');
            }
          }}
        />
      </label>
      <p className="muted">
        {'{mitta}'} näyttää päivittyvän mittaluvun. Tyhjä kenttä palauttaa automaattisen tekstin.
      </p>
      <small>
        Todellinen mitta: {value === null ? 'Viite puuttuu' : `${formatLength(value)} mm`}. Teksti
        ei muuta geometriaa.
      </small>
      {rotatable && (
        <label>
          Mittatekstin kierto (°)
          <input
            key={`${annotation.id}:${annotation.labelRotation ?? 0}`}
            type="number"
            aria-label="Mittatekstin kierto"
            min={-360}
            max={360}
            step="any"
            defaultValue={annotation.labelRotation ?? 0}
            disabled={busy}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                e.currentTarget.value = String(annotation.labelRotation ?? 0);
                e.currentTarget.blur();
              }
              if (e.key === 'Enter') {
                e.preventDefault();
                e.stopPropagation();
                e.currentTarget.blur();
              }
            }}
            onBlur={(e) => {
              const labelRotation = Number(e.target.value);
              if (!Number.isFinite(labelRotation) || Math.abs(labelRotation) > 360) {
                e.target.value = String(annotation.labelRotation ?? 0);
                return;
              }
              if (labelRotation !== (annotation.labelRotation ?? 0)) onChange({ labelRotation });
            }}
          />
          <span className="muted">0° pitää tekstin vaakasuorassa myös näkymää käännettäessä.</span>
        </label>
      )}
      {modelAppearance && (
        <fieldset className="note-style-fields" disabled={busy}>
          <legend>Viivan ja numerolaatikon ulkoasu</legend>
          <label>
            Viivan väri
            <MarkupColor
              key={`${rotatable}:${annotation.id}:line`}
              label="Viivan väri"
              value={annotation.lineColor ?? (rotatable ? '#375c64' : '#487b91')}
              disabled={busy}
              onPreview={(color) => onPreviewColor?.('lineColor', color)}
              onCommit={(lineColor) => onChange({ lineColor })}
            />
          </label>
          <label>
            Viivatyyli
            <select
              aria-label="Viivatyyli"
              value={annotation.lineStyle ?? ''}
              onChange={(e) =>
                onChange({
                  lineStyle: (e.target.value || undefined) as AnnotationPatch['lineStyle'],
                })
              }
            >
              <option value="">Oletus</option>
              <option value="solid">Yhtenäinen</option>
              <option value="dashed">Katkoviiva</option>
              <option value="dotted">Pisteviiva</option>
            </select>
          </label>
          <label>
            Numerolaatikon väri
            <MarkupColor
              key={`${rotatable}:${annotation.id}:label`}
              label="Numerolaatikon väri"
              value={annotation.labelColor ?? (rotatable ? '#fbfcf5' : '#fbfdfb')}
              disabled={busy}
              onPreview={(color) => onPreviewColor?.('labelColor', color)}
              onCommit={(labelColor) => onChange({ labelColor })}
            />
          </label>
          <label>
            Numerolaatikon muoto
            <select
              aria-label="Numerolaatikon muoto"
              value={annotation.labelShape ?? 'rounded'}
              onChange={(e) =>
                onChange({ labelShape: e.target.value as AnnotationPatch['labelShape'] })
              }
            >
              <option value="rounded">Pyöristetty</option>
              <option value="square">Suorakulmio</option>
              <option value="pill">Kapseli</option>
            </select>
          </label>
          <button
            type="button"
            disabled={
              !annotation.lineColor &&
              !annotation.labelColor &&
              !annotation.lineStyle &&
              !annotation.labelShape
            }
            onClick={() =>
              onChange({
                lineColor: undefined,
                labelColor: undefined,
                lineStyle: undefined,
                labelShape: undefined,
              })
            }
          >
            Palauta oletusulkoasu
          </button>
        </fieldset>
      )}
      <div className="annotation-buttons">
        <button
          disabled={busy}
          onPointerDown={(e) => e.preventDefault()}
          onClick={() => onChange({ label: text.trim() || undefined, hidden: !annotation.hidden })}
        >
          {annotation.hidden ? <Eye size={15} /> : <EyeOff size={15} />}
          {annotation.hidden ? 'Näytä merkintä' : 'Piilota merkintä'}
        </button>
        <button disabled={busy} onPointerDown={(e) => e.preventDefault()} onClick={onDelete}>
          <Trash2 size={15} /> Poista merkintä
        </button>
      </div>
    </section>
  );
}
