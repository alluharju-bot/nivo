import {
  labelInk,
  labelRadius,
  type AnnotationColorField,
  type AnnotationPatch,
} from '../model/annotationStyle';
import { highlightDash } from '../model/highlightStyle';

/** CSS overrides live on this SVG group so a camera redraw retains an open picker's preview. */
export function previewDimensionColor(
  container: HTMLElement,
  id: string,
  field: AnnotationColorField,
  color?: string,
) {
  const group = container.querySelector<SVGGElement>(
    `.model-dimensions [data-dimension="${CSS.escape(id)}"]`,
  );
  if (!group) return;
  if (field === 'lineColor') {
    group.classList.toggle('preview-line-color', !!color);
    group.style.setProperty('--preview-line', color ?? '');
  } else {
    group.classList.toggle('preview-label-color', !!color);
    group.style.setProperty('--preview-label', color ?? '');
    group.style.setProperty('--preview-ink', color ? labelInk(color) : '');
  }
}

/** Inline overrides keep custom colours visible while selection still adds weight and an outline. */
export function applyDimensionAppearance(
  annotation: AnnotationPatch,
  line: SVGPathElement,
  extension: SVGPathElement,
  box: SVGRectElement,
  text: SVGTextElement,
  height: number,
) {
  const dash = annotation.lineStyle ? (highlightDash(annotation.lineStyle) ?? 'none') : '';
  for (const path of [line, extension]) {
    path.style.stroke = annotation.lineColor ?? '';
    path.style.strokeDasharray = dash;
  }
  box.style.fill = annotation.labelColor ?? '';
  text.style.fill = annotation.labelColor ? labelInk(annotation.labelColor) : '';
  box.setAttribute('rx', String(labelRadius(annotation.labelShape, height)));
}
