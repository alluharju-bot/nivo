import {
  Box3,
  BoxGeometry,
  BufferGeometry,
  CubicBezierCurve3,
  CylinderGeometry,
  LatheGeometry,
  Matrix4,
  Quaternion,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three';
import type {
  InteriorCategory,
  InteriorOptions,
  InteriorPart,
  InteriorPartRole,
  InteriorPreset,
} from './interiorElements';
import type { Vec3 } from './project';

type Piece = {
  key: string;
  name: string;
  role: InteriorPartRole;
  color: string;
  geometry: BufferGeometry;
  box?: boolean;
};

function box(
  key: string,
  name: string,
  role: InteriorPartRole,
  color: string,
  size: Vec3,
  corner: Vec3,
): Piece {
  const [w, d, h] = size;
  return {
    key,
    name,
    role,
    color,
    box: true,
    geometry: new BoxGeometry(w, d, h).translate(
      corner[0] + w / 2,
      corner[1] + d / 2,
      corner[2] + h / 2,
    ),
  };
}

// Cross sections run from the underside up the outside and back down the inside.
function turned(section: [number, number][], sides = 48) {
  const geometry = new LatheGeometry(
    section.map(([r, z]) => new Vector2(r, z)),
    sides,
  );
  // LatheGeometry emits a collapsed triangle per segment at each pole.
  const indices = geometry.getIndex()!;
  const triangles: number[] = [];
  for (let i = 0; i < indices.count; i += 3) {
    const ids = [indices.getX(i), indices.getX(i + 1), indices.getX(i + 2)];
    if (ids.filter((id) => section[id % section.length][0] === 0).length < 2)
      triangles.push(...ids);
  }
  geometry.setIndex(triangles);
  return geometry.rotateX(Math.PI / 2);
}

function handle(start: Vec3, upper: Vec3, lower: Vec3, end: Vec3, radius: number) {
  const path = new CubicBezierCurve3(
    new Vector3(...start),
    new Vector3(...upper),
    new Vector3(...lower),
    new Vector3(...end),
  );
  const steps = 24,
    sides = 12;
  const geometry = new TubeGeometry(path, steps, radius, sides);
  const triangles = Array.from(geometry.getIndex()!.array);
  const last = steps * (sides + 1);
  // Cap the two rings embedded in the wall so the handle remains a closed part.
  for (let i = 1; i < sides - 1; i++) {
    triangles.push(0, i, i + 1, last, last + i + 1, last + i);
  }
  geometry.setIndex(triangles);
  return geometry;
}

const porcelain = '#f2e9db',
  paper = '#efe8d8',
  brass = '#c99b4d';

function coffeeCup(): Piece[] {
  return [
    {
      key: 'saucer',
      name: 'Aluslautanen',
      role: 'ceramic',
      color: porcelain,
      geometry: turned([
        [0, 0],
        [39, 0],
        [54, 2],
        [73, 6],
        [75, 8],
        [74, 10],
        [69, 10],
        [49, 5],
        [34, 4],
        [0, 4],
      ]),
    },
    {
      key: 'cup',
      name: 'Posliinikuppi',
      role: 'ceramic',
      color: porcelain,
      geometry: turned([
        [0, 4],
        [23, 4],
        [26, 6],
        [26, 9],
        [32, 13],
        [37, 25],
        [42, 49],
        [44, 73],
        [43, 76],
        [40, 76],
        [39, 72],
        [37, 49],
        [32, 26],
        [25, 15],
        [0, 15],
      ]),
    },
    {
      key: 'handle',
      name: 'Kupin korva',
      role: 'ceramic',
      color: porcelain,
      geometry: handle([42, 0, 60], [76, 0, 83], [71, 0, 10], [34, 0, 21], 3.8).rotateZ(-0.2),
    },
    {
      key: 'coffee',
      name: 'Kahvi',
      role: 'coffee',
      color: '#492c20',
      geometry: turned([
        [0, 66],
        [39, 66],
        [39, 67.5],
        [38, 68],
        [0, 68],
      ]),
    },
  ];
}

function trophy(): Piece[] {
  return [
    box('plinth', 'Tumma jalusta', 'wood', '#574337', [90, 82, 33], [-45, -41, 0]),
    box('plate', 'Kaiverruslaatta', 'metal', brass, [55, 1.4, 15], [-27.5, -42.4, 9]),
    {
      key: 'bowl',
      name: 'Pokaalin malja ja jalka',
      role: 'metal',
      color: brass,
      geometry: turned([
        [0, 33],
        [36, 33],
        [36, 37],
        [30, 40],
        [19, 44],
        [11, 51],
        [8, 63],
        [8, 77],
        [14, 83],
        [13, 90],
        [20, 96],
        [34, 106],
        [45, 123],
        [52, 143],
        [54, 163],
        [56, 166],
        [56, 170],
        [52, 170],
        [50, 165],
        [49, 145],
        [42, 126],
        [32, 110],
        [20, 101],
        [9, 96],
        [0, 95],
      ]),
    },
    ...[-1, 1].map((sign): Piece => ({
      key: sign < 0 ? 'left-handle' : 'right-handle',
      name: sign < 0 ? 'Vasen sanka' : 'Oikea sanka',
      role: 'metal',
      color: brass,
      geometry: handle(
        [53 * sign, 0, 155],
        [85 * sign, 0, 181],
        [86 * sign, 0, 112],
        [41 * sign, 0, 118],
        3.2,
      ),
    })),
  ];
}

function monitor(): Piece[] {
  return [
    box('foot', 'Jalustan levy', 'metal', '#52595c', [235, 195, 9], [190, 0, 0]),
    box('neck', 'Jalustan varsi', 'metal', '#656d70', [38, 26, 225], [288, 104, 9]),
    box('mount', 'Näytön kiinnike', 'metal', '#3a4144', [92, 40, 65], [261.5, 75, 185]),
    box('housing', 'Näytön runko', 'fabric', '#252c30', [615, 27, 355], [0, 48, 105]),
    box('screen', 'Näyttöpinta', 'screen', '#233440', [602, 1.5, 338], [6.5, 46.5, 115]),
    box('power', 'Merkkivalo', 'ceramic', '#bacbd1', [5, 1, 1.2], [595, 47, 109]),
  ];
}

function binders(): Piece[] {
  const pieces: Piece[] = [];
  ['#355954', '#a05d47', '#555f70'].forEach((color, i) => {
    const x = i * 79,
      key = `binder-${i}`,
      n = i + 1;
    pieces.push(
      box(`${key}-spine`, `Mapin ${n} selkä`, 'fabric', color, [75, 5, 320], [x, 1.5, 0]),
      box(`${key}-left`, `Mapin ${n} vasen kansi`, 'fabric', color, [3, 278, 320], [x, 6.5, 0]),
      box(
        `${key}-right`,
        `Mapin ${n} oikea kansi`,
        'fabric',
        color,
        [3, 278, 320],
        [x + 72, 6.5, 0],
      ),
      box(`${key}-pages`, `Mapin ${n} paperit`, 'paper', paper, [66, 263, 301], [x + 4.5, 7, 9]),
      box(
        `${key}-label`,
        `Mapin ${n} etiketti`,
        'paper',
        '#f4f0e2',
        [47, 1.5, 87],
        [x + 14, 0, 173],
      ),
      {
        key: `${key}-ring`,
        name: `Mapin ${n} vedinrengas`,
        role: 'metal',
        color: '#b8b8b4',
        geometry: new TorusGeometry(10, 1.8, 10, 40)
          .rotateX(Math.PI / 2)
          .translate(x + 37.5, 1, 55),
      },
      {
        key: `${key}-inset`,
        name: `Mapin ${n} vetimen syvennys`,
        role: 'fabric',
        color: '#282a28',
        geometry: new CylinderGeometry(9, 9, 1, 24).translate(x + 37.5, 1.3, 55),
      },
    );
  });
  return pieces;
}

function books(): Piece[] {
  const pieces: Piece[] = [];
  let z = 0;
  for (const [i, [w, d, h, x, y, color]] of (
    [
      [266, 192, 32, 0, 4, '#405957'],
      [248, 181, 24, 12, 0, '#b17f53'],
      [224, 168, 21, 5, 14, '#62697b'],
    ] as const
  ).entries()) {
    const key = `book-${i}`;
    pieces.push(
      box(`${key}-bottom`, 'Kirjan alakansi', 'fabric', color, [w, d, 2], [x, y, z]),
      box(`${key}-pages`, 'Sivut', 'paper', paper, [w - 5, d - 4, h - 4], [x + 2.5, y + 2, z + 2]),
      box(`${key}-spine`, 'Kirjan selkä', 'fabric', color, [w, 2, h - 4], [x, y, z + 2]),
      box(`${key}-top`, 'Kirjan yläkansi', 'fabric', color, [w, d, 2], [x, y, z + h - 2]),
    );
    z += h;
  }
  return pieces;
}

function drawingRolls(): Piece[] {
  const pieces: Piece[] = [];
  for (const [i, [start, y, z, length]] of [
    [0, 0, 22, 445],
    [13, 44, 22, 420],
    [4, 22, 60, 430],
  ].entries()) {
    const key = `roll-${i}`;
    const alongX = (g: BufferGeometry) => g.rotateY(Math.PI / 2).translate(start, y, z);
    pieces.push(
      {
        key,
        name: `Piirustusrulla ${i + 1}`,
        role: 'paper',
        color: paper,
        geometry: alongX(
          turned(
            [
              [16, 0],
              [22, 0],
              [22, length],
              [16, length],
              [16, 0],
            ],
            32,
          ),
        ),
      },
      {
        key: `${key}-band`,
        name: 'Paperivyöte',
        role: 'paper',
        color: '#bb996e',
        geometry: alongX(
          turned(
            [
              [21.8, 0],
              [22.4, 0],
              [22.4, 24],
              [21.8, 24],
              [21.8, 0],
            ],
            32,
          ).translate(0, 0, length * 0.56),
        ),
      },
    );
  }
  return pieces;
}

function flowers(): Piece[] {
  const pieces: Piece[] = [
    {
      key: 'vase',
      name: 'Kivitavaramaljakko',
      role: 'ceramic',
      color: '#a7b9af',
      geometry: turned([
        [0, 0],
        [34, 0],
        [41, 5],
        [48, 30],
        [48, 62],
        [43, 89],
        [28, 116],
        [25, 135],
        [25, 141],
        [21, 141],
        [21, 134],
        [24, 116],
        [38, 87],
        [43, 61],
        [43, 31],
        [37, 9],
        [0, 9],
      ]),
    },
  ];
  for (const [i, [x, y, z]] of [
    [-54, -18, 230],
    [44, -31, 247],
    [-26, 37, 258],
    [39, 34, 227],
    [1, 3, 278],
  ].entries()) {
    const start = new Vector3(x * 0.18, y * 0.18, 127),
      end = new Vector3(x, y, z);
    const direction = end.clone().sub(start);
    const stem = new CylinderGeometry(2.1, 2.4, direction.length(), 10);
    stem.applyQuaternion(
      new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), direction.normalize()),
    );
    const center = start.clone().lerp(end, 0.5);
    pieces.push({
      key: `stem-${i}`,
      name: 'Tulppaanin varsi',
      role: 'foliage',
      color: '#698154',
      geometry: stem.translate(...center.toArray()),
    });
    const leaf = new SphereGeometry(1, 12, 8)
      .translate(0, 0, 1)
      .scale(7, 3, 36)
      .rotateY(x < 0 ? -0.53 : 0.53)
      .rotateZ(i * 0.48);
    const anchor = start.clone().lerp(end, 0.42);
    pieces.push({
      key: `leaf-${i}`,
      name: 'Tulppaanin lehti',
      role: 'foliage',
      color: '#638368',
      geometry: leaf.translate(...anchor.toArray()),
    });
    for (let p = 0; p < 5; p++) {
      const angle = (p * 2 * Math.PI) / 5 + i;
      const petal = new SphereGeometry(1, 12, 10)
        .scale(10, 4, 19)
        .rotateX(-0.23)
        .translate(0, 8, 15)
        .rotateZ(angle)
        .translate(x, y, z);
      pieces.push({
        key: `petal-${i}-${p}`,
        name: 'Tulppaanin terälehti',
        role: 'fabric',
        color: ['#db999e', '#ecbab1', '#e9c5ad'][i % 3],
        geometry: petal,
      });
    }
  }
  return pieces;
}

const recipes = {
  'vase-flowers': flowers,
  'desktop-monitor': monitor,
  'coffee-cup': coffeeCup,
  'ring-binders': binders,
  'trophy-cup': trophy,
  'book-stack': books,
  'drawing-rolls': drawingRolls,
};
export type DecorKind = keyof typeof recipes;

function preset(
  kind: DecorKind,
  name: string,
  category: InteriorCategory,
  description: string,
  [width, depth, height]: Vec3,
): InteriorPreset {
  return { kind, name, category, description, defaults: { kind, name, width, depth, height } };
}

export const decorPresets = [
  preset(
    'vase-flowers',
    'Tulppaanit maljakossa',
    'Sisustus',
    'Viisi puuterinsävyistä tulppaania kivitavaramaljakossa',
    [150, 125, 315],
  ),
  preset(
    'desktop-monitor',
    'Tietokonenäyttö',
    'Työhuone',
    '27 tuuman näyttö pöytäjalustalla',
    [615, 195, 460],
  ),
  preset(
    'coffee-cup',
    'Kahvikuppi ja aluslautanen',
    'Ruokailu',
    'Kahvilla täytetty posliinikuppi ja matala aluslautanen',
    [150, 150, 76],
  ),
  preset(
    'ring-binders',
    'Mappirivi',
    'Työhuone',
    'Kolme A4-mappia selkäetiketteineen',
    [233, 285, 320],
  ),
  preset(
    'trophy-cup',
    'Pokaali',
    'Sisustus',
    'Messinginvärinen palkintomalja puisella jalustalla',
    [170, 125, 220],
  ),
  preset(
    'book-stack',
    'Kirjapino',
    'Sisustus',
    'Kolme erikokoista kangaskantista kirjaa',
    [266, 196, 77],
  ),
  preset(
    'drawing-rolls',
    'Piirustusrullat',
    'Työhuone',
    'Kolme rullattua piirustusta paperivyötteillä',
    [445, 89, 83],
  ),
];

export function isDecorKind(kind: InteriorOptions['kind']): kind is DecorKind {
  return Object.hasOwn(recipes, kind);
}

export function decorPlan(kind: DecorKind, o: InteriorOptions): InteriorPart[] {
  const pieces = recipes[kind]();
  const envelope = new Box3();
  for (const { geometry } of pieces) {
    geometry.computeBoundingBox();
    envelope.union(geometry.boundingBox!);
  }
  const size = envelope.getSize(new Vector3());
  const matrix = new Matrix4()
    .makeScale(o.width / size.x, o.depth / size.y, o.height / size.z)
    .multiply(new Matrix4().makeTranslation(-envelope.min.x, -envelope.min.y, -envelope.min.z));
  if (o.orientation === 'y') {
    matrix
      .premultiply(new Matrix4().makeRotationZ(Math.PI / 2))
      .premultiply(new Matrix4().makeTranslation(o.depth, 0, 0));
  }
  return pieces.map(({ key, name, role, color, geometry, box }) => {
    geometry.applyMatrix4(matrix);
    const bounds = geometry.boundingBox!;
    const [width, depth, height] = bounds.getSize(new Vector3()).toArray();
    const part: InteriorPart = {
      key,
      name,
      role,
      color,
      styleKey: key,
      size: [width, depth, height],
      origin: [o.origin[0] + bounds.min.x, o.origin[1] + bounds.min.y, o.origin[2] + bounds.min.z],
    };
    if (!box || Math.min(width, depth, height) < 0.1) {
      const positions = geometry.getAttribute('position');
      part.mesh = {
        type: 'mesh',
        width,
        depth,
        height,
        solid: true,
        vertices: Array.from(positions.array, (v, i) => v - bounds.min.getComponent(i % 3)),
        normals: Array.from(geometry.getAttribute('normal').array),
        triangles: Array.from(geometry.getIndex()!.array),
      };
    }
    geometry.dispose();
    return part;
  });
}
