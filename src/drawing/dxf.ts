import type { Projection } from '../cad/protocol';

type Segment = [number, number, number, number];

/** Parse SVG path commands (M/L/H/V/C/Q/Z, absolute & relative) into 2D line segments in mm.
 * Flips SVG Y-down to CAD Y-up so AutoCAD / CNC / Fusion receive exact upright 1:1 mm geometry. */
export function svgPathToSegments(d: string, curveSteps = 12): Segment[] {
  const tokens = d.match(/[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g);
  if (!tokens) return [];

  const segments: Segment[] = [];
  let i = 0;
  let cmd = '';
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;

  const nextNum = () => (i < tokens.length ? Number(tokens[i++]) : 0);
  const isCmd = (t: string) => /^[a-zA-Z]$/.test(t);
  const pushLine = (x1: number, y1: number, x2: number, y2: number) => {
    if (Math.hypot(x2 - x1, y2 - y1) > 1e-6) {
      segments.push([x1, -y1, x2, -y2]);
    }
  };

  while (i < tokens.length) {
    if (isCmd(tokens[i])) {
      cmd = tokens[i++];
    } else if (!cmd) {
      i++;
      continue;
    }

    switch (cmd) {
      case 'M':
      case 'm': {
        const nx = nextNum();
        const ny = nextNum();
        cx = cmd === 'm' ? cx + nx : nx;
        cy = cmd === 'm' ? cy + ny : ny;
        sx = cx;
        sy = cy;
        cmd = cmd === 'm' ? 'l' : 'L';
        break;
      }
      case 'L':
      case 'l': {
        const nx = nextNum();
        const ny = nextNum();
        const tx = cmd === 'l' ? cx + nx : nx;
        const ty = cmd === 'l' ? cy + ny : ny;
        pushLine(cx, cy, tx, ty);
        cx = tx;
        cy = ty;
        break;
      }
      case 'H':
      case 'h': {
        const nx = nextNum();
        const tx = cmd === 'h' ? cx + nx : nx;
        pushLine(cx, cy, tx, cy);
        cx = tx;
        break;
      }
      case 'V':
      case 'v': {
        const ny = nextNum();
        const ty = cmd === 'v' ? cy + ny : ny;
        pushLine(cx, cy, cx, ty);
        cy = ty;
        break;
      }
      case 'C':
      case 'c': {
        const rel = cmd === 'c';
        const x1 = (rel ? cx : 0) + nextNum();
        const y1 = (rel ? cy : 0) + nextNum();
        const x2 = (rel ? cx : 0) + nextNum();
        const y2 = (rel ? cy : 0) + nextNum();
        const x3 = (rel ? cx : 0) + nextNum();
        const y3 = (rel ? cy : 0) + nextNum();
        let px = cx;
        let py = cy;
        for (let s = 1; s <= curveSteps; s++) {
          const t = s / curveSteps;
          const mt = 1 - t;
          const qx =
            mt * mt * mt * cx + 3 * mt * mt * t * x1 + 3 * mt * t * t * x2 + t * t * t * x3;
          const qy =
            mt * mt * mt * cy + 3 * mt * mt * t * y1 + 3 * mt * t * t * y2 + t * t * t * y3;
          pushLine(px, py, qx, qy);
          px = qx;
          py = qy;
        }
        cx = x3;
        cy = y3;
        break;
      }
      case 'Q':
      case 'q': {
        const rel = cmd === 'q';
        const x1 = (rel ? cx : 0) + nextNum();
        const y1 = (rel ? cy : 0) + nextNum();
        const x2 = (rel ? cx : 0) + nextNum();
        const y2 = (rel ? cy : 0) + nextNum();
        let px = cx;
        let py = cy;
        for (let s = 1; s <= curveSteps; s++) {
          const t = s / curveSteps;
          const mt = 1 - t;
          const qx = mt * mt * cx + 2 * mt * t * x1 + t * t * x2;
          const qy = mt * mt * cy + 2 * mt * t * y1 + t * t * y2;
          pushLine(px, py, qx, qy);
          px = qx;
          py = qy;
        }
        cx = x2;
        cy = y2;
        break;
      }
      case 'Z':
      case 'z': {
        pushLine(cx, cy, sx, sy);
        cx = sx;
        cy = sy;
        cmd = '';
        break;
      }
      default: {
        // Skip unsupported arc/smooth parameters cleanly if ever emitted
        if (i < tokens.length && !isCmd(tokens[i])) i++;
        else cmd = '';
        break;
      }
    }
  }
  return segments;
}

const fmt = (v: number) => Number(v.toFixed(4)).toString();

/** Export a Nivo 2D CAD projection to standard AutoCAD R12 DXF (1:1 mm) for CNC / CAD software. */
export function exportProjectionDXF(
  projection: Projection,
  options: { includeHidden?: boolean; layerPrefix?: string } = {},
): string {
  const { includeHidden = false, layerPrefix = '' } = options;
  const visibleLayer = `${layerPrefix}VISIBLE`;
  const hiddenLayer = `${layerPrefix}HIDDEN`;
  const lines: string[] = [
    '0',
    'SECTION',
    '2',
    'HEADER',
    '9',
    '$ACADVER',
    '1',
    'AC1009',
    '9',
    '$INSUNITS',
    '70',
    '4', // Millimetres
    '0',
    'ENDSEC',
    '0',
    'SECTION',
    '2',
    'TABLES',
    '0',
    'TABLE',
    '2',
    'LTYPE',
    '70',
    '2',
    '0',
    'LTYPE',
    '2',
    'CONTINUOUS',
    '70',
    '0',
    '3',
    'Solid line',
    '72',
    '65',
    '73',
    '0',
    '40',
    '0.0',
    '0',
    'LTYPE',
    '2',
    'DASHED',
    '70',
    '0',
    '3',
    'Dashed __ __ __',
    '72',
    '65',
    '73',
    '2',
    '40',
    '6.0',
    '49',
    '4.0',
    '49',
    '-2.0',
    '0',
    'ENDTAB',
    '0',
    'TABLE',
    '2',
    'LAYER',
    '70',
    '2',
    '0',
    'LAYER',
    '2',
    visibleLayer,
    '70',
    '0',
    '62',
    '7',
    '6',
    'CONTINUOUS',
    '0',
    'LAYER',
    '2',
    hiddenLayer,
    '70',
    '0',
    '62',
    '8',
    '6',
    'DASHED',
    '0',
    'ENDTAB',
    '0',
    'ENDSEC',
    '0',
    'SECTION',
    '2',
    'ENTITIES',
  ];

  const emitLayer = (paths: string[], layer: string) => {
    for (const d of paths) {
      for (const [x1, y1, x2, y2] of svgPathToSegments(d)) {
        lines.push(
          '0',
          'LINE',
          '8',
          layer,
          '10',
          fmt(x1),
          '20',
          fmt(y1),
          '30',
          '0',
          '11',
          fmt(x2),
          '21',
          fmt(y2),
          '31',
          '0',
        );
      }
    }
  };

  emitLayer(projection.visible, visibleLayer);
  if (includeHidden) emitLayer(projection.hidden, hiddenLayer);

  lines.push('0', 'ENDSEC', '0', 'EOF', '');
  return lines.join('\r\n');
}
