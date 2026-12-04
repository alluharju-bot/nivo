import { makeBody, uid, type Body, type BodyGroup, type Project, type Vec3 } from './project';
import { defaultAppearance, type Appearance } from './materials';
import type { Motion } from './motion';

export type OpeningAxis = 'x' | 'y';

export type DoorOptions = {
  name: string;
  width: number;
  height: number;
  wallThickness: number;
  frameWidth: number;
  trimWidth: number;
  trimThickness: number;
  showTrim: boolean;
  thresholdHeight: number;
  leafThickness: number;
  leafGap: number;
  style: 'flush' | 'panel' | 'glazed';
  hingeSide: 'left' | 'right';
  swing: 'in' | 'out';
  openAngle: number;
  includeMotion: boolean;
  orientation: OpeningAxis;
  origin: Vec3;
};

export const doorDefaults: DoorOptions = {
  name: 'Väliovi 9×21',
  width: 900,
  height: 2100,
  wallThickness: 120,
  frameWidth: 42,
  trimWidth: 58,
  trimThickness: 12,
  showTrim: true,
  thresholdHeight: 18,
  leafThickness: 40,
  leafGap: 3,
  style: 'panel',
  hingeSide: 'left',
  swing: 'in',
  openAngle: 90,
  includeMotion: true,
  orientation: 'x',
  origin: [0, 0, 0],
};

export type WindowOptions = {
  name: string;
  width: number;
  height: number;
  wallThickness: number;
  frameWidth: number;
  sashWidth: number;
  trimWidth: number;
  trimThickness: number;
  showTrim: boolean;
  sillDepth: number;
  sillThickness: number;
  showSill: boolean;
  panes: 1 | 2 | 3;
  mullions: boolean;
  glassThickness: number;
  orientation: OpeningAxis;
  origin: Vec3;
};

export const windowDefaults: WindowOptions = {
  name: 'Ikkuna 12×14',
  width: 1200,
  height: 1400,
  wallThickness: 150,
  frameWidth: 56,
  sashWidth: 44,
  trimWidth: 58,
  trimThickness: 12,
  showTrim: true,
  sillDepth: 45,
  sillThickness: 24,
  showSill: true,
  panes: 2,
  mullions: false,
  glassThickness: 16,
  orientation: 'x',
  origin: [0, 0, 900],
};

export type OpeningPartRole =
  'frame' | 'trim' | 'threshold' | 'leaf' | 'handle' | 'sash' | 'sill' | 'glass';

export type OpeningPart = {
  key: string;
  name: string;
  role: OpeningPartRole;
  size: Vec3;
  origin: Vec3;
  moving?: boolean;
};

function mapAxis(
  size: Vec3,
  local: Vec3,
  origin: Vec3,
  axis: OpeningAxis,
): { size: Vec3; origin: Vec3 } {
  if (axis === 'x') {
    return {
      size,
      origin: [origin[0] + local[0], origin[1] + local[1], origin[2] + local[2]],
    };
  }
  // Rotate 90 deg around Z in local bounding box: local X (width) -> world Y, local Y (wall depth) -> world X
  return {
    size: [size[1], size[0], size[2]],
    origin: [origin[0] + local[1], origin[1] + local[0], origin[2] + local[2]],
  };
}

function roleMaterial(role: OpeningPartRole): {
  color: string;
  appearance: Appearance;
  material: Body['material'];
} {
  switch (role) {
    case 'glass':
      return { color: '#d7eef2', appearance: defaultAppearance('glass'), material: 'glass' };
    case 'handle':
      return { color: '#3b3e42', appearance: defaultAppearance('metal'), material: 'metal' };
    case 'threshold':
    case 'sill':
      return { color: '#c4a47c', appearance: defaultAppearance('oak'), material: 'wood' };
    case 'leaf':
      return { color: '#f2f0eb', appearance: defaultAppearance('paint'), material: 'paint' };
    case 'sash':
      return { color: '#f5f4f0', appearance: defaultAppearance('paint'), material: 'paint' };
    case 'trim':
      return { color: '#f7f6f2', appearance: defaultAppearance('paint'), material: 'paint' };
    case 'frame':
    default:
      return { color: '#f0eee8', appearance: defaultAppearance('paint'), material: 'paint' };
  }
}

/** Parametric door + frame + casing + handle + optional glass insert plan. All dimensions in mm. */
export function doorPlan(o: DoorOptions): {
  parts: OpeningPart[];
  hingePivot: Vec3;
  hingeAngle: number;
} {
  const {
    width: w,
    height: h,
    wallThickness: d,
    frameWidth: fw,
    leafThickness: lt,
    leafGap: g,
  } = o;
  if (!o.name.trim() || o.name.trim().length > 120)
    throw new Error('Anna ovelle nimi (1–120 merkkiä).');
  if (
    ![
      w,
      h,
      d,
      fw,
      o.trimWidth,
      o.trimThickness,
      o.thresholdHeight,
      lt,
      g,
      o.openAngle,
      ...o.origin,
    ].every(Number.isFinite)
  )
    throw new Error('Tarkista oven mitat.');
  const innerW = w - 2 * fw;
  const innerH = h - fw - o.thresholdHeight;
  const leafW = innerW - 2 * g;
  const leafH = innerH - 2 * g;
  if (w < 300 || h < 800 || d < 30 || fw < 15 || leafW < 150 || leafH < 400) {
    throw new Error('Oven karmien sisään täytyy jäädä riittävä aukko ovilehdelle.');
  }

  const parts: OpeningPart[] = [];
  const add = (
    key: string,
    name: string,
    role: OpeningPartRole,
    size: Vec3,
    local: Vec3,
    moving = false,
  ) => {
    if (size.some((v) => v < 0.5)) return;
    const mapped = mapAxis(size, local, o.origin, o.orientation);
    parts.push({ key, name, role, size: mapped.size, origin: mapped.origin, moving });
  };

  // 1. Frame (left jamb, right jamb, head)
  add('frame-left', 'Karmi vasen', 'frame', [fw, d, h], [0, 0, 0]);
  add('frame-right', 'Karmi oikea', 'frame', [fw, d, h], [w - fw, 0, 0]);
  add('frame-top', 'Karmi ylä', 'frame', [w - 2 * fw, d, fw], [fw, 0, h - fw]);
  if (o.thresholdHeight >= 2) {
    add('threshold', 'Kynnys', 'threshold', [w - 2 * fw, d, o.thresholdHeight], [fw, 0, 0]);
  }

  // 2. Casings / trim on both sides of the wall
  if (o.showTrim && o.trimWidth >= 10 && o.trimThickness >= 2) {
    const tw = o.trimWidth;
    const tt = o.trimThickness;
    const overlap = Math.min(fw - 8, 18);
    const leftX = overlap - tw;
    const rightX = w - overlap;
    const topW = w + 2 * (tw - overlap);
    const sideH = h - overlap;
    for (const [sideKey, sideLabel, yPos] of [
      ['front', 'etu', -tt],
      ['back', 'taka', d],
    ] as const) {
      add(
        `trim-${sideKey}-l`,
        `Peitelista ${sideLabel} vasen`,
        'trim',
        [tw, tt, sideH],
        [leftX, yPos, 0],
      );
      add(
        `trim-${sideKey}-r`,
        `Peitelista ${sideLabel} oikea`,
        'trim',
        [tw, tt, sideH],
        [rightX, yPos, 0],
      );
      add(
        `trim-${sideKey}-t`,
        `Peitelista ${sideLabel} ylä`,
        'trim',
        [topW, tt, tw],
        [leftX, yPos, sideH],
      );
    }
  }

  // 3. Door leaf (flush / panel / glazed)
  const leafX = fw + g;
  const leafZ = o.thresholdHeight + g;
  const leafY = o.swing === 'in' ? d - lt - 4 : 4;

  if (o.style === 'glazed' && leafW >= 320 && leafH >= 900) {
    const stile = Math.min(110, Math.max(70, Math.round(leafW * 0.14)));
    const botRail = Math.min(320, Math.round(leafH * 0.22));
    const topRail = stile;
    const glassW = leafW - 2 * stile;
    const glassH = leafH - botRail - topRail;
    add('leaf-l', 'Ovilehti vasen pysty', 'leaf', [stile, lt, leafH], [leafX, leafY, leafZ], true);
    add(
      'leaf-r',
      'Ovilehti oikea pysty',
      'leaf',
      [stile, lt, leafH],
      [leafX + leafW - stile, leafY, leafZ],
      true,
    );
    add(
      'leaf-bot',
      'Ovilehti alapuu',
      'leaf',
      [glassW, lt, botRail],
      [leafX + stile, leafY, leafZ],
      true,
    );
    add(
      'leaf-top',
      'Ovilehti yläpuu',
      'leaf',
      [glassW, lt, topRail],
      [leafX + stile, leafY, leafZ + leafH - topRail],
      true,
    );
    const gt = Math.min(16, lt * 0.4);
    add(
      'leaf-glass',
      'Ovilasi',
      'glass',
      [glassW, gt, glassH],
      [leafX + stile, leafY + (lt - gt) / 2, leafZ + botRail],
      true,
    );
  } else {
    add('leaf-main', 'Ovilehti', 'leaf', [leafW, lt, leafH], [leafX, leafY, leafZ], true);
    if (o.style === 'panel' && leafW >= 400 && leafH >= 1200) {
      // Subtle raised decorative panel trim on both sides of the door leaf
      const margin = Math.min(100, leafW * 0.14);
      const pw = leafW - 2 * margin;
      const lowerH = Math.round((leafH - 3 * margin) * 0.36);
      const upperH = Math.round((leafH - 3 * margin) * 0.54);
      const pd = 6;
      for (const [sk, py] of [
        ['f', leafY - pd],
        ['b', leafY + lt],
      ] as const) {
        add(
          `panel-${sk}-1`,
          'Peilikoriste ala',
          'trim',
          [pw, pd, lowerH],
          [leafX + margin, py, leafZ + margin],
          true,
        );
        add(
          `panel-${sk}-2`,
          'Peilikoriste ylä',
          'trim',
          [pw, pd, upperH],
          [leafX + margin, py, leafZ + margin * 1.8 + lowerH],
          true,
        );
      }
    }
  }

  // 4. Door handle (both sides + spindle)
  const handleZ = Math.min(leafZ + leafH - 120, Math.max(leafZ + 120, 1000));
  const handleOffset = 58;
  const handleX = o.hingeSide === 'left' ? leafX + leafW - handleOffset : leafX + handleOffset;
  const leverDir = o.hingeSide === 'left' ? -1 : 1;
  const leverLen = 115;
  const leverX = leverDir < 0 ? handleX - leverLen : handleX;
  const esc = 44;
  add(
    'handle-rose-f',
    'Kahvan kilpi etu',
    'handle',
    [esc, 8, esc],
    [handleX - esc / 2, leafY - 8, handleZ - esc / 2],
    true,
  );
  add(
    'handle-rose-b',
    'Kahvan kilpi taka',
    'handle',
    [esc, 8, esc],
    [handleX - esc / 2, leafY + lt, handleZ - esc / 2],
    true,
  );
  add(
    'handle-neck-f',
    'Kahvan kara etu',
    'handle',
    [16, 44, 16],
    [handleX - 8, leafY - 52, handleZ - 8],
    true,
  );
  add(
    'handle-neck-b',
    'Kahvan kara taka',
    'handle',
    [16, 44, 16],
    [handleX - 8, leafY + lt + 8, handleZ - 8],
    true,
  );
  add(
    'handle-lever-f',
    'Ovenkahva etu',
    'handle',
    [leverLen, 16, 18],
    [leverX, leafY - 58, handleZ - 9],
    true,
  );
  add(
    'handle-lever-b',
    'Ovenkahva taka',
    'handle',
    [leverLen, 16, 18],
    [leverX, leafY + lt + 42, handleZ - 9],
    true,
  );

  // Hinge pivot in world coordinates
  const localPivot: Vec3 = [
    o.hingeSide === 'left' ? leafX : leafX + leafW,
    o.swing === 'in' ? leafY + lt : leafY,
    leafZ,
  ];
  const mappedPivot = mapAxis([1, 1, 1], localPivot, o.origin, o.orientation).origin;
  const sign =
    (o.hingeSide === 'left' ? 1 : -1) *
    (o.swing === 'in' ? 1 : -1) *
    (o.orientation === 'x' ? 1 : -1);
  const hingeAngle = sign * Math.max(15, Math.min(175, Math.abs(o.openAngle)));

  return { parts, hingePivot: mappedPivot, hingeAngle };
}

/** Parametric window + frame + sashes + glass + sill + optional mullions plan. All dimensions in mm. */
export function windowPlan(o: WindowOptions): OpeningPart[] {
  const { width: w, height: h, wallThickness: d, frameWidth: fw, sashWidth: sw, panes } = o;
  if (!o.name.trim() || o.name.trim().length > 120)
    throw new Error('Anna ikkunalle nimi (1–120 merkkiä).');
  if (
    ![
      w,
      h,
      d,
      fw,
      sw,
      o.trimWidth,
      o.trimThickness,
      o.sillDepth,
      o.sillThickness,
      o.glassThickness,
      ...o.origin,
    ].every(Number.isFinite)
  )
    throw new Error('Tarkista ikkunan mitat.');

  const innerW = w - 2 * fw;
  const innerH = h - 2 * fw;
  const postW = panes > 1 ? Math.round(fw * 0.85) : 0;
  const paneW = (innerW - (panes - 1) * postW) / panes;
  if (w < 300 || h < 300 || d < 40 || paneW - 2 * sw < 60 || innerH - 2 * sw < 60) {
    throw new Error('Ikkunan puitteiden sisään täytyy jäädä riittävästi lasipintaa.');
  }

  const parts: OpeningPart[] = [];
  const add = (key: string, name: string, role: OpeningPartRole, size: Vec3, local: Vec3) => {
    if (size.some((v) => v < 0.5)) return;
    const mapped = mapAxis(size, local, o.origin, o.orientation);
    parts.push({ key, name, role, size: mapped.size, origin: mapped.origin });
  };

  // 1. Outer frame
  add('frame-l', 'Ikkunakarmi vasen', 'frame', [fw, d, h], [0, 0, 0]);
  add('frame-r', 'Ikkunakarmi oikea', 'frame', [fw, d, h], [w - fw, 0, 0]);
  add('frame-b', 'Ikkunakarmi ala', 'frame', [innerW, d, fw], [fw, 0, 0]);
  add('frame-t', 'Ikkunakarmi ylä', 'frame', [innerW, d, fw], [fw, 0, h - fw]);

  // 2. Trim / casings
  if (o.showTrim && o.trimWidth >= 10 && o.trimThickness >= 2) {
    const tw = o.trimWidth;
    const tt = o.trimThickness;
    const overlap = Math.min(fw - 10, 20);
    const leftX = overlap - tw;
    const rightX = w - overlap;
    const topW = w + 2 * (tw - overlap);
    const sideH = h - 2 * overlap;
    for (const [sideKey, sideLabel, yPos] of [
      ['front', 'etu', -tt],
      ['back', 'taka', d],
    ] as const) {
      add(
        `trim-${sideKey}-l`,
        `Peitelista ${sideLabel} vasen`,
        'trim',
        [tw, tt, sideH],
        [leftX, yPos, overlap],
      );
      add(
        `trim-${sideKey}-r`,
        `Peitelista ${sideLabel} oikea`,
        'trim',
        [tw, tt, sideH],
        [rightX, yPos, overlap],
      );
      add(
        `trim-${sideKey}-t`,
        `Peitelista ${sideLabel} ylä`,
        'trim',
        [topW, tt, tw],
        [leftX, yPos, h - overlap],
      );
      if (!(o.showSill && sideKey === 'back')) {
        add(
          `trim-${sideKey}-b`,
          `Peitelista ${sideLabel} ala`,
          'trim',
          [topW, tt, tw],
          [leftX, yPos, overlap - tw],
        );
      }
    }
  }

  // 3. Interior windowsill
  if (o.showSill && o.sillDepth >= 10 && o.sillThickness >= 6) {
    const ext = 35;
    add(
      'sill',
      'Ikkunalauta',
      'sill',
      [w + 2 * ext, d * 0.45 + o.sillDepth, o.sillThickness],
      [-ext, d * 0.55, -o.sillThickness + 4],
    );
  }

  // 4. Vertical mullions between panes + individual sashes + glass panes
  const sashDepth = Math.min(d - 16, Math.max(42, d * 0.45));
  const sashY = (d - sashDepth) / 2;
  const gt = Math.min(sashDepth - 8, Math.max(4, o.glassThickness));
  const glassY = (d - gt) / 2;

  for (let p = 0; p < panes; p++) {
    const px = fw + p * (paneW + postW);
    if (p > 0) {
      add(`post-${p}`, `Välipuu ${p}`, 'frame', [postW, d - 6, innerH], [px - postW, 3, fw]);
    }
    // Sash rails & stiles
    add(`sash-${p}-l`, `Puite ${p + 1} vasen`, 'sash', [sw, sashDepth, innerH], [px, sashY, fw]);
    add(
      `sash-${p}-r`,
      `Puite ${p + 1} oikea`,
      'sash',
      [sw, sashDepth, innerH],
      [px + paneW - sw, sashY, fw],
    );
    add(
      `sash-${p}-b`,
      `Puite ${p + 1} ala`,
      'sash',
      [paneW - 2 * sw, sashDepth, sw],
      [px + sw, sashY, fw],
    );
    add(
      `sash-${p}-t`,
      `Puite ${p + 1} ylä`,
      'sash',
      [paneW - 2 * sw, sashDepth, sw],
      [px + sw, sashY, fw + innerH - sw],
    );
    // Glass pane
    const gw = paneW - 2 * sw;
    const gh = innerH - 2 * sw;
    add(`glass-${p}`, `Lasi ${p + 1}`, 'glass', [gw, gt, gh], [px + sw, glassY, fw + sw]);

    // Optional decorative cross mullions (ristikko)
    if (o.mullions && gw >= 160 && gh >= 160) {
      const bar = 18;
      const barD = Math.min(sashDepth * 0.55, gt + 10);
      const barY = (d - barD) / 2;
      add(
        `mullion-v-${p}`,
        `Ristikko pysty ${p + 1}`,
        'sash',
        [bar, barD, gh],
        [px + sw + gw / 2 - bar / 2, barY, fw + sw],
      );
      add(
        `mullion-h-${p}`,
        `Ristikko vaaka ${p + 1}`,
        'sash',
        [gw, barD, bar],
        [px + sw, barY, fw + sw + gh / 2 - bar / 2],
      );
    }
  }

  return parts;
}

/** Exact cutting prism to punch a clean opening through a wall body matching a door or window. */
export function openingCutterBody(
  options: Pick<
    DoorOptions | WindowOptions,
    'width' | 'height' | 'wallThickness' | 'orientation' | 'origin'
  >,
): Body {
  const pad = 20;
  const mapped = mapAxis(
    [options.width, options.wallThickness + 2 * pad, options.height],
    [0, -pad, 0],
    options.origin,
    options.orientation,
  );
  return {
    ...makeBody(...mapped.size, mapped.origin, 'Aukkoleikkuri'),
    purpose: 'construction',
  };
}

export function openingBodies(
  parts: OpeningPart[],
  groupId: string,
  preview = false,
): { bodies: Body[]; movingIds: string[]; anchorId?: string } {
  const movingIds: string[] = [];
  let anchorId: string | undefined;
  const bodies: Body[] = parts.map((p) => {
    const mat = roleMaterial(p.role);
    const id = preview ? `opening-${p.key}` : uid();
    if (p.moving) movingIds.push(id);
    if (!anchorId && p.role === 'frame') anchorId = id;
    return {
      ...makeBody(...p.size, p.origin, p.name),
      id,
      groupId,
      parametricRole: p.role,
      purpose: 'component' as const,
      color: mat.color,
      material: mat.material,
      appearance: mat.appearance,
    };
  });
  return { bodies, movingIds, anchorId };
}

export function insertDoor(project: Project, options: DoorOptions) {
  const { parts, hingePivot, hingeAngle } = doorPlan(options);
  const group: BodyGroup = {
    id: uid(),
    name: options.name.trim(),
    kind: 'assembly',
    hidden: false,
    locked: false,
    parametric: {
      kind: 'door',
      params: { ...options },
    },
  };
  const { bodies, movingIds, anchorId } = openingBodies(parts, group.id);
  const motions: Motion[] = [...(project.motions ?? [])];
  if (options.includeMotion && movingIds.length && anchorId) {
    motions.push({
      id: uid(),
      name: `${options.name.trim()} · avaus`,
      kind: 'hinge',
      anchorId,
      movingIds,
      pivot: hingePivot,
      axis: [0, 0, 1],
      amount: hingeAngle,
      duration: 1.2,
      easing: 'smooth',
    });
  }
  return {
    group,
    bodies,
    project: {
      ...project,
      groups: [...project.groups, group],
      bodies: [...project.bodies, ...bodies],
      motions,
    },
  };
}

export function insertWindow(project: Project, options: WindowOptions) {
  const parts = windowPlan(options);
  const group: BodyGroup = {
    id: uid(),
    name: options.name.trim(),
    kind: 'assembly',
    hidden: false,
    locked: false,
    parametric: {
      kind: 'window',
      params: { ...options },
    },
  };
  const { bodies } = openingBodies(parts, group.id);
  return {
    group,
    bodies,
    project: {
      ...project,
      groups: [...project.groups, group],
      bodies: [...project.bodies, ...bodies],
    },
  };
}
