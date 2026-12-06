import { makeBody, uid, type Body, type BodyGroup, type Project, type Vec3 } from './project';
import { defaultAppearance, type Appearance } from './materials';
import { decorPlan, decorPresets, isDecorKind, type DecorKind } from './interiorDecor';

export type InteriorKind =
  | DecorKind
  | 'sofa'
  | 'dining-table'
  | 'chair'
  | 'bed'
  | 'pendant-lamp'
  | 'floor-lamp'
  | 'sink-faucet'
  | 'potted-plant'
  | 'framed-art'
  | 'rug';

export type InteriorCategory =
  | 'Olohuone'
  | 'Ruokailu'
  | 'Makuuhuone'
  | 'Valaistus'
  | 'Keittiö & kylpy'
  | 'Sisustus'
  | 'Työhuone';

export type InteriorOptions = {
  kind: InteriorKind;
  name: string;
  width: number;
  depth: number;
  height: number;
  orientation: 'x' | 'y';
  origin: Vec3;
};

export type InteriorPreset = {
  kind: InteriorKind;
  name: string;
  category: InteriorCategory;
  description: string;
  defaults: Omit<InteriorOptions, 'origin' | 'orientation'>;
};

export const interiorCatalog: readonly InteriorPreset[] = [
  {
    kind: 'sofa',
    name: 'Sohva · 3-istuttava',
    category: 'Olohuone',
    description: 'Kevyt moderni kangassohva tyynyillä ja tammijaloilla',
    defaults: { kind: 'sofa', name: 'Sohva', width: 2200, depth: 920, height: 780 },
  },
  {
    kind: 'dining-table',
    name: 'Ruokapöytä',
    category: 'Ruokailu',
    description: 'Tammikantinen ruokapöytä kapeilla jaloilla',
    defaults: { kind: 'dining-table', name: 'Ruokapöytä', width: 1800, depth: 900, height: 750 },
  },
  {
    kind: 'chair',
    name: 'Ruokatuoli',
    category: 'Ruokailu',
    description: 'Kevyt puu-/verhoiltu tuoli',
    defaults: { kind: 'chair', name: 'Tuoli', width: 460, depth: 490, height: 810 },
  },
  {
    kind: 'bed',
    name: 'Parisänky',
    category: 'Makuuhuone',
    description: 'Runko, pääty, patja ja tyynyt',
    defaults: { kind: 'bed', name: 'Sänky', width: 1680, depth: 2120, height: 1050 },
  },
  {
    kind: 'pendant-lamp',
    name: 'Riippuvalaisin (LED)',
    category: 'Valaistus',
    description: 'Kattokiinnitys, johto, varjostin ja oikea valonlähde',
    defaults: { kind: 'pendant-lamp', name: 'Riippuvalaisin', width: 380, depth: 380, height: 950 },
  },
  {
    kind: 'floor-lamp',
    name: 'Lattiavalaisin (LED)',
    category: 'Valaistus',
    description: 'Jalusta, varsi, kangasvarjostin ja lämmin valonlähde',
    defaults: { kind: 'floor-lamp', name: 'Lattiavalaisin', width: 380, depth: 380, height: 1550 },
  },
  {
    kind: 'sink-faucet',
    name: 'Allas & hana',
    category: 'Keittiö & kylpy',
    description: 'Upotettava tiski-/pesuallas ja korkea kaarihana',
    defaults: { kind: 'sink-faucet', name: 'Allas & hana', width: 560, depth: 460, height: 340 },
  },
  {
    kind: 'potted-plant',
    name: 'Ruukkukasvi',
    category: 'Sisustus',
    description: 'Keraaminen ruukku, multa ja kerrostettu lehvästö',
    defaults: { kind: 'potted-plant', name: 'Huonekasvi', width: 420, depth: 420, height: 1150 },
  },
  {
    kind: 'framed-art',
    name: 'Taulu kehyksillä',
    category: 'Sisustus',
    description: 'Seinätaulu tammikehyksellä ja paspartuurilla',
    defaults: { kind: 'framed-art', name: 'Taulu', width: 700, depth: 34, height: 950 },
  },
  {
    kind: 'rug',
    name: 'Matto',
    category: 'Sisustus',
    description: 'Matalanukkainen sisustusmatto huoneen ryhmittelyyn',
    defaults: { kind: 'rug', name: 'Matto', width: 2300, depth: 1600, height: 14 },
  },
  ...decorPresets,
];

export type InteriorPartRole =
  | 'wood'
  | 'fabric'
  | 'cushion'
  | 'metal'
  | 'ceramic'
  | 'soil'
  | 'foliage'
  | 'shade'
  | 'light'
  | 'canvas'
  | 'rug'
  | 'coffee'
  | 'screen'
  | 'paper';

export type InteriorPart = {
  key: string;
  styleKey?: string;
  color?: string;
  mesh?: Extract<Body['feature'], { type: 'mesh' }>;
  name: string;
  role: InteriorPartRole;
  size: Vec3;
  origin: Vec3;
};

function mapAxis(
  size: Vec3,
  local: Vec3,
  origin: Vec3,
  axis: 'x' | 'y',
): { size: Vec3; origin: Vec3 } {
  if (axis === 'x') {
    return { size, origin: [origin[0] + local[0], origin[1] + local[1], origin[2] + local[2]] };
  }
  return {
    size: [size[1], size[0], size[2]],
    origin: [origin[0] + local[1], origin[1] + local[0], origin[2] + local[2]],
  };
}

function interiorRoleMaterial(role: InteriorPartRole): {
  color: string;
  material: Body['material'];
  appearance: Appearance;
} {
  switch (role) {
    case 'wood':
      return { color: '#c4a47c', material: 'wood', appearance: defaultAppearance('oak') };
    case 'fabric':
      return { color: '#cfc8be', material: 'matte', appearance: defaultAppearance('matte') };
    case 'cushion':
      return { color: '#dcd6cd', material: 'matte', appearance: defaultAppearance('matte') };
    case 'metal':
      return { color: '#2f3237', material: 'metal', appearance: defaultAppearance('metal') };
    case 'ceramic':
      return { color: '#e6e2da', material: 'paint', appearance: defaultAppearance('paint') };
    case 'soil':
      return { color: '#4d3b2c', material: 'matte', appearance: defaultAppearance('matte') };
    case 'coffee':
      return {
        color: '#492c20',
        material: 'paint',
        appearance: { ...defaultAppearance('paint'), roughness: 0.21 },
      };
    case 'screen':
      return {
        color: '#233440',
        material: 'paint',
        appearance: { ...defaultAppearance('paint'), roughness: 0.29 },
      };
    case 'paper':
      return { color: '#efe8d8', material: 'matte', appearance: defaultAppearance('matte') };
    case 'foliage':
      return { color: '#4a6b48', material: 'matte', appearance: defaultAppearance('matte') };
    case 'shade':
      return { color: '#ede7dc', material: 'matte', appearance: defaultAppearance('matte') };
    case 'canvas':
      return { color: '#d7cfc2', material: 'matte', appearance: defaultAppearance('matte') };
    case 'rug':
      return { color: '#c6bfb4', material: 'matte', appearance: defaultAppearance('matte') };
    case 'light': {
      const app = defaultAppearance('matte');
      app.emission = {
        enabled: true,
        type: 'surface',
        color: '#ffe8c2',
        intensity: 14,
        direction: '-z',
        angle: 90,
      };
      return { color: '#fff3dc', material: 'matte', appearance: app };
    }
  }
}

export function interiorPlan(o: InteriorOptions): InteriorPart[] {
  const { width: w, depth: d, height: h } = o;
  if (!o.name.trim()) throw new Error('Anna sisustuselementille nimi.');
  if (
    ![w, d, h, ...o.origin].every((v) => Number.isFinite(v) && Math.abs(v) <= 100_000) ||
    w < 10 ||
    d < 10 ||
    h < 4
  ) {
    throw new Error('Tarkista sisustuselementin mitat.');
  }
  if (isDecorKind(o.kind)) return decorPlan(o.kind, o);
  const parts: InteriorPart[] = [];
  const add = (key: string, name: string, role: InteriorPartRole, size: Vec3, local: Vec3) => {
    if (size.some((v) => v < 1)) return;
    const mapped = mapAxis(size, local, o.origin, o.orientation);
    parts.push({ key, name, role, size: mapped.size, origin: mapped.origin });
  };

  switch (o.kind) {
    case 'sofa': {
      const legH = Math.min(160, Math.round(h * 0.2));
      const leg = 42;
      const armW = Math.min(180, Math.max(90, Math.round(w * 0.075)));
      const backD = Math.min(200, Math.max(110, Math.round(d * 0.2)));
      const baseH = Math.round(h * 0.19);
      const seatH = Math.round(h * 0.18);
      const armH = Math.round(h * 0.56);
      const inset = 45;
      for (const [lx, rx] of [
        ['fl', inset],
        ['fr', w - inset - leg],
      ] as const) {
        add(`leg-${lx}`, 'Jalka etu', 'wood', [leg, leg, legH], [rx, inset, 0]);
        add(`leg-${lx}b`, 'Jalka taka', 'wood', [leg, leg, legH], [rx, d - inset - leg, 0]);
      }
      add('base', 'Sohvan runko', 'fabric', [w, d, baseH], [0, 0, legH]);
      add('arm-l', 'Käsinoja vasen', 'fabric', [armW, d, armH - baseH], [0, 0, legH + baseH]);
      add(
        'arm-r',
        'Käsinoja oikea',
        'fabric',
        [armW, d, armH - baseH],
        [w - armW, 0, legH + baseH],
      );
      add(
        'back',
        'Selkänoja',
        'fabric',
        [w - 2 * armW, backD, h - legH - baseH],
        [armW, d - backD, legH + baseH],
      );
      const innerW = w - 2 * armW;
      const seats = Math.max(1, Math.min(4, Math.round(innerW / 650)));
      const gap = 8;
      const cw = (innerW - gap * (seats + 1)) / seats;
      const cd = d - backD - 12;
      for (let i = 0; i < seats; i++) {
        const cx = armW + gap + i * (cw + gap);
        add(`seat-${i}`, `Istuintyyny ${i + 1}`, 'cushion', [cw, cd, seatH], [cx, 6, legH + baseH]);
        add(
          `back-cush-${i}`,
          `Selkätyyny ${i + 1}`,
          'cushion',
          [cw, Math.min(150, cd * 0.24), Math.max(120, h - legH - baseH - seatH - 20)],
          [cx, d - backD - Math.min(155, cd * 0.25), legH + baseH + seatH],
        );
      }
      break;
    }

    case 'dining-table': {
      const topT = Math.min(45, Math.max(22, Math.round(h * 0.045)));
      const apronH = Math.min(75, Math.round(h * 0.09));
      const leg = Math.min(68, Math.max(40, Math.round(Math.min(w, d) * 0.06)));
      const inset = Math.min(90, Math.round(Math.min(w, d) * 0.08));
      const legH = h - topT;
      add('top', 'Pöytälevy', 'wood', [w, d, topT], [0, 0, legH]);
      add(
        'apron-f',
        'Sarja etu',
        'wood',
        [w - 2 * inset - 2 * leg, 22, apronH],
        [inset + leg, inset + 12, legH - apronH],
      );
      add(
        'apron-b',
        'Sarja taka',
        'wood',
        [w - 2 * inset - 2 * leg, 22, apronH],
        [inset + leg, d - inset - 34, legH - apronH],
      );
      for (const [k, lx, ly] of [
        ['fl', inset, inset],
        ['fr', w - inset - leg, inset],
        ['bl', inset, d - inset - leg],
        ['br', w - inset - leg, d - inset - leg],
      ] as const) {
        add(`leg-${k}`, 'Pöydän jalka', 'wood', [leg, leg, legH], [lx, ly, 0]);
      }
      break;
    }

    case 'chair': {
      const seatZ = Math.round(h * 0.55);
      const seatT = 28;
      const leg = Math.min(36, Math.max(24, Math.round(w * 0.07)));
      const inset = 18;
      add('leg-fl', 'Etujalka vasen', 'wood', [leg, leg, seatZ], [inset, inset, 0]);
      add('leg-fr', 'Etujalka oikea', 'wood', [leg, leg, seatZ], [w - inset - leg, inset, 0]);
      add('leg-bl', 'Takajalka vasen', 'wood', [leg, leg, h], [inset, d - inset - leg, 0]);
      add(
        'leg-br',
        'Takajalka oikea',
        'wood',
        [leg, leg, h],
        [w - inset - leg, d - inset - leg, 0],
      );
      add('seat', 'Istuin', 'cushion', [w - 16, d - 24, seatT], [8, 10, seatZ]);
      const backH = Math.round((h - seatZ) * 0.55);
      add(
        'backrest',
        'Selkänoja',
        'wood',
        [w - 2 * inset - 2 * leg, 24, backH],
        [inset + leg, d - inset - leg, h - backH - 12],
      );
      break;
    }

    case 'bed': {
      const legH = 120;
      const frameH = 220;
      const headT = 90;
      const mattH = Math.min(260, Math.round(h * 0.24));
      const rail = 36;
      add('headboard', 'Sängynpääty', 'fabric', [w, headT, h], [0, d - headT, 0]);
      add('frame', 'Sängyn runko', 'fabric', [w, d - headT, frameH], [0, 0, legH]);
      for (const [k, lx, ly] of [
        ['fl', 60, 60],
        ['fr', w - 110, 60],
        ['bl', 60, d - headT - 90],
        ['br', w - 110, d - headT - 90],
      ] as const) {
        add(`leg-${k}`, 'Sängyn jalka', 'wood', [50, 50, legH], [lx, ly, 0]);
      }
      const mw = w - 2 * rail;
      const md = d - headT - rail;
      const mattZ = legH + frameH - 35;
      add('mattress', 'Patja', 'cushion', [mw, md, mattH], [rail, rail, mattZ]);
      const pillows = w >= 1300 ? 2 : 1;
      const pw = (mw - 120 - (pillows - 1) * 40) / pillows;
      for (let i = 0; i < pillows; i++) {
        add(
          `pillow-${i}`,
          `Tyyny ${i + 1}`,
          'cushion',
          [pw, 420, 120],
          [rail + 60 + i * (pw + 40), d - headT - 470, mattZ + mattH],
        );
      }
      add(
        'blanket',
        'Päiväpeite',
        'fabric',
        [mw + 16, md * 0.62, 34],
        [rail - 8, rail - 6, mattZ + mattH],
      );
      break;
    }

    case 'pendant-lamp': {
      const canopyW = Math.min(140, w * 0.45);
      const canopyH = 34;
      const shadeH = Math.min(280, Math.max(120, Math.round(h * 0.28)));
      const cord = 12;
      const wall = 10;
      add(
        'canopy',
        'Kattokupu',
        'metal',
        [canopyW, canopyW, canopyH],
        [(w - canopyW) / 2, (d - canopyW) / 2, h - canopyH],
      );
      add(
        'cord',
        'Ripustusjohto',
        'metal',
        [cord, cord, Math.max(40, h - canopyH - shadeH)],
        [(w - cord) / 2, (d - cord) / 2, shadeH],
      );
      // Open-bottom lampshade box so the internal LED surface illuminates downward cleanly
      add('shade-top', 'Varjostin kansi', 'shade', [w, d, wall], [0, 0, shadeH - wall]);
      add('shade-l', 'Varjostin vasen', 'shade', [wall, d, shadeH - wall], [0, 0, 0]);
      add('shade-r', 'Varjostin oikea', 'shade', [wall, d, shadeH - wall], [w - wall, 0, 0]);
      add('shade-f', 'Varjostin etu', 'shade', [w - 2 * wall, wall, shadeH - wall], [wall, 0, 0]);
      add(
        'shade-b',
        'Varjostin taka',
        'shade',
        [w - 2 * wall, wall, shadeH - wall],
        [wall, d - wall, 0],
      );
      const ledW = Math.max(60, w - 60);
      const ledD = Math.max(60, d - 60);
      add(
        'led',
        'Valonlähde (LED)',
        'light',
        [ledW, ledD, 14],
        [(w - ledW) / 2, (d - ledD) / 2, shadeH - wall - 28],
      );
      break;
    }

    case 'floor-lamp': {
      const baseW = Math.min(w * 0.8, 300);
      const baseH = 26;
      const pole = 22;
      const shadeH = Math.min(340, Math.round(h * 0.22));
      const wall = 10;
      add('base', 'Jalusta', 'metal', [baseW, baseW, baseH], [(w - baseW) / 2, (d - baseW) / 2, 0]);
      add(
        'pole',
        'Varsi',
        'metal',
        [pole, pole, h - baseH - shadeH + 40],
        [(w - pole) / 2, (d - pole) / 2, baseH],
      );
      const sz = h - shadeH;
      add('shade-l', 'Varjostin vasen', 'shade', [wall, d, shadeH], [0, 0, sz]);
      add('shade-r', 'Varjostin oikea', 'shade', [wall, d, shadeH], [w - wall, 0, sz]);
      add('shade-f', 'Varjostin etu', 'shade', [w - 2 * wall, wall, shadeH], [wall, 0, sz]);
      add('shade-b', 'Varjostin taka', 'shade', [w - 2 * wall, wall, shadeH], [wall, d - wall, sz]);
      const ledW = Math.max(60, w * 0.45);
      add(
        'led',
        'Valonlähde (LED)',
        'light',
        [ledW, ledW, 18],
        [(w - ledW) / 2, (d - ledW) / 2, sz + shadeH * 0.45],
      );
      break;
    }

    case 'sink-faucet': {
      const basinH = Math.min(180, Math.round(h * 0.5));
      const wall = 22;
      // Basin rim & walls (recessed below z=0 slightly or resting cleanly on counter z=0)
      add('basin-bot', 'Altaan pohja', 'ceramic', [w, d, wall], [0, 0, 0]);
      add('basin-l', 'Altaan reuna vasen', 'ceramic', [wall, d, basinH], [0, 0, 0]);
      add('basin-r', 'Altaan reuna oikea', 'ceramic', [wall, d, basinH], [w - wall, 0, 0]);
      add('basin-f', 'Altaan reuna etu', 'ceramic', [w - 2 * wall, wall, basinH], [wall, 0, 0]);
      add('basin-b', 'Altaan reuna taka', 'ceramic', [w - 2 * wall, 65, basinH], [wall, d - 65, 0]);
      // Faucet
      const stem = 32;
      const spoutH = Math.max(120, h - basinH);
      const fx = w / 2 - stem / 2;
      const fy = d - 48;
      add('faucet-stem', 'Hanan runko', 'metal', [stem, stem, spoutH], [fx, fy, basinH]);
      add(
        'faucet-arm',
        'Hanan juoksuputki',
        'metal',
        [22, Math.min(190, d * 0.42), 22],
        [w / 2 - 11, fy - Math.min(170, d * 0.38), basinH + spoutH - 22],
      );
      add(
        'faucet-tip',
        'Poresuutin',
        'metal',
        [22, 22, 34],
        [w / 2 - 11, fy - Math.min(170, d * 0.38), basinH + spoutH - 52],
      );
      add('faucet-handle', 'Hanan vipu', 'metal', [58, 16, 16], [fx + stem, fy + 8, basinH + 45]);
      break;
    }

    case 'potted-plant': {
      const potW = Math.round(w * 0.68);
      const potD = Math.round(d * 0.68);
      const potH = Math.round(h * 0.34);
      const px = (w - potW) / 2;
      const py = (d - potD) / 2;
      add('pot', 'Ruukku', 'ceramic', [potW, potD, potH], [px, py, 0]);
      add('soil', 'Multa', 'soil', [potW - 24, potD - 24, 18], [px + 12, py + 12, potH - 12]);
      const stem = Math.max(20, Math.round(potW * 0.1));
      add(
        'trunk',
        'Runko',
        'wood',
        [stem, stem, Math.round(h * 0.42)],
        [(w - stem) / 2, (d - stem) / 2, potH],
      );
      // Stylized layered architectural foliage crown
      const c1Z = Math.round(h * 0.46);
      const c2Z = Math.round(h * 0.64);
      const c3Z = Math.round(h * 0.8);
      add(
        'leaf-1',
        'Lehvästö ala',
        'foliage',
        [w * 0.88, d * 0.88, h * 0.2],
        [w * 0.06, d * 0.06, c1Z],
      );
      add(
        'leaf-2',
        'Lehvästö keski',
        'foliage',
        [w * 0.72, d * 0.72, h * 0.2],
        [w * 0.14, d * 0.14, c2Z],
      );
      add(
        'leaf-3',
        'Lehvästö ylä',
        'foliage',
        [w * 0.48, d * 0.48, h * 0.18],
        [w * 0.26, d * 0.26, c3Z],
      );
      break;
    }

    case 'framed-art': {
      const fw = Math.min(32, Math.max(14, Math.round(Math.min(w, h) * 0.035)));
      add('frame-l', 'Kehys vasen', 'wood', [fw, d, h], [0, 0, 0]);
      add('frame-r', 'Kehys oikea', 'wood', [fw, d, h], [w - fw, 0, 0]);
      add('frame-b', 'Kehys ala', 'wood', [w - 2 * fw, d, fw], [fw, 0, 0]);
      add('frame-t', 'Kehys ylä', 'wood', [w - 2 * fw, d, fw], [fw, 0, h - fw]);
      add(
        'mat',
        'Paspartuuri',
        'ceramic',
        [w - 2 * fw, Math.max(6, d * 0.35), h - 2 * fw],
        [fw, d * 0.45, fw],
      );
      const pad = Math.min(60, Math.round(Math.min(w, h) * 0.09));
      add(
        'canvas',
        'Kuva-alue',
        'canvas',
        [w - 2 * (fw + pad), 4, h - 2 * (fw + pad)],
        [fw + pad, d * 0.4, fw + pad],
      );
      break;
    }

    case 'rug': {
      const border = Math.min(80, Math.round(Math.min(w, d) * 0.05));
      add('rug-main', 'Matto', 'rug', [w, d, h], [0, 0, 0]);
      if (w > 400 && d > 400) {
        add(
          'rug-inlay',
          'Maton keskiosa',
          'cushion',
          [w - 2 * border, d - 2 * border, 2],
          [border, border, h],
        );
      }
      break;
    }
  }

  return parts;
}

export function interiorBodies(parts: InteriorPart[], groupId: string, preview = false): Body[] {
  return parts.map((p) => {
    const mat = interiorRoleMaterial(p.role);
    const body = p.mesh
      ? makeBody(1, 1, 1, p.origin, p.name)
      : makeBody(...p.size, p.origin, p.name);
    return {
      ...body,
      ...(p.mesh && { feature: p.mesh, quantityBasis: undefined }),
      id: preview ? `interior-${p.key}` : uid(),
      groupId,
      parametricRole: p.styleKey ?? p.role,
      purpose: 'component' as const,
      color: p.color ?? mat.color,
      material: mat.material,
      appearance: mat.appearance,
    };
  });
}

export function insertInteriorElement(project: Project, options: InteriorOptions) {
  const parts = interiorPlan(options);
  const group: BodyGroup = {
    id: uid(),
    name: options.name.trim(),
    kind: 'assembly',
    hidden: false,
    locked: false,
    parametric: {
      kind: 'interior',
      params: { ...options },
    },
  };
  const bodies = interiorBodies(parts, group.id);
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
