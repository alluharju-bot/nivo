import { describe, expect, it } from 'vitest';
import { exportProjectionDXF, svgPathToSegments } from './dxf';

describe('2D drawing DXF R12 export', () => {
  it('parses SVG M/L/H/V/C/Z path commands into 1:1 mm CAD Y-up segments', () => {
    const segs = svgPathToSegments('M 0 0 L 600 0 V 720 H 0 Z');
    expect(segs).toHaveLength(4);
    expect(segs[0]).toEqual([0, -0, 600, -0]);
    expect(segs[1]).toEqual([600, -0, 600, -720]);
    expect(segs[2]).toEqual([600, -720, 0, -720]);
    expect(segs[3]).toEqual([0, -720, 0, -0]);

    const curved = svgPathToSegments('M 0 0 C 0 100 100 100 100 0', 8);
    expect(curved).toHaveLength(8);
  });

  it('produces valid AutoCAD R12 DXF with VISIBLE and optional HIDDEN layers in millimetres', () => {
    const dxf = exportProjectionDXF(
      {
        visible: ['M 0 0 L 1000 0 L 1000 500 L 0 500 Z'],
        hidden: ['M 500 0 L 500 500'],
        viewBox: [0, 0, 1000, 500],
      },
      { includeHidden: true },
    );
    expect(dxf).toContain('AC1009');
    expect(dxf).toContain('$INSUNITS');
    expect(dxf).toContain('VISIBLE');
    expect(dxf).toContain('HIDDEN');
    expect(dxf).toContain('DASHED');
    expect(dxf).toContain('LINE');
    expect(dxf).toContain('EOF');
    const lineCount = dxf.split('\r\n').filter((l) => l === 'LINE').length;
    expect(lineCount).toBe(5);
  });
});
