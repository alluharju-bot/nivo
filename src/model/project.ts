import { layerAssetIds } from './decals';
import { revolutionSchema } from './revolution';
import { animationSchema } from './animationSchema';
import { motionSchema, motionError } from './motion';
import { drawingAnnotationSchema } from './drawingAnnotations';
import { productReferenceSchema } from './productReference';
import { distributionSchema } from './distributionSchema';
import { quantityBasis } from './quantityBasis';
import { surfaceLevelsSchema } from './surfaceLevels';
import { renderViewSchema } from './renderViews';
import { drawingSheetSchema } from './drawingSheets';
import { modelDisplaySchema } from './display';
import { annotationStyle, dimensionTextStyle, dimensionLineStyleSchema } from './annotationStyle';
import { highlightStyle } from './highlightStyle';
import { sectionSchema } from './sections';
import { referenceImageSchema } from './referenceImages';
import { appearanceSchema, assetSchema, customMaterialSchema } from './materials';
import { cutSettingsSchema } from './cutSettings';
import { partTypeSchema, quantityBasisSchema, typeNameKey } from './quantitySchema';
import { z } from 'zod';
import { resolveAnchor } from './guides';
import { polygonError } from './polygon';
import {
  frameSchema,
  profileSchema,
  profileBounds,
  type Profile,
  type SketchFrame,
} from './sketch';

const length = z.number().finite().min(0.1).max(100_000);
const coordinate = z.number().finite().min(-100_000).max(100_000);
const id = z.string().min(1).max(100);
// Project validation guard, not a promise of interactive rendering capacity.
export const MAX_PROJECT_BODIES = 10_000;
export const MAX_RENDER_POINT_LIGHTS = 16;
export const pointSchema = z.tuple([coordinate, coordinate, coordinate]);
const renderPointLightSchema = z.object({
  id,
  fixtureId: id.optional(),
  // World millimetres for free lights, fixture-local millimetres for attached lights.
  position: pointSchema,
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  power: z.number().finite().min(0).max(4),
});
export type RenderPointLight = z.infer<typeof renderPointLightSchema>;
const rectangleFeature = z.object({
  type: z.literal('rectangle-extrusion'),
  width: length,
  depth: length,
  height: z.number().finite().min(0).max(100_000),
});
const polygonFeature = z
  .object({
    type: z.literal('polygon-extrusion'),
    width: length,
    depth: length,
    height: z.number().finite().min(0).max(100_000),
    points: z
      .array(z.tuple([coordinate, coordinate]))
      .min(3)
      .max(300),
  })
  .superRefine((feature, ctx) => {
    const error = polygonError(feature.points);
    if (error) ctx.addIssue({ code: 'custom', message: error });
    for (let axis = 0; axis < 2; axis++) {
      const values = feature.points.map((p) => p[axis]);
      if (
        Math.abs(Math.min(...values)) > 1e-5 ||
        Math.abs(Math.max(...values) - [feature.width, feature.depth][axis]) > 1e-5
      )
        ctx.addIssue({ code: 'custom', message: 'Monikulmion rajat eivät vastaa verteksiä.' });
    }
  });
const extent = z.number().finite().min(0).max(100_000);
// Validate packed numeric mesh data without creating a schema parse context per
// coordinate. As with z.array(), successful parses own a fresh array.
function meshNumbers(min: number, max: number, valid: (n: number) => boolean) {
  return z.unknown().transform((value, ctx): number[] => {
    if (!Array.isArray(value) || value.length < min || value.length > max) {
      ctx.addIssue({ code: 'custom', message: 'Kolmiomallin taulukon koko on virheellinen.' });
      return z.NEVER;
    }
    for (let i = 0; i < value.length; i++) {
      if (typeof value[i] !== 'number' || !valid(value[i])) {
        ctx.addIssue({
          code: 'custom',
          path: [i],
          message: 'Kolmiomallin lukuarvo on virheellinen.',
        });
        return z.NEVER;
      }
    }
    return value.slice();
  });
}
const meshIndex = (n: number) => Number.isSafeInteger(n) && n >= 0;
const meshFeature = z
  .object({
    type: z.literal('mesh'),
    width: extent,
    depth: extent,
    height: extent,
    vertices: meshNumbers(9, 3_000_000, (n) => n >= -100_000 && n <= 100_000),
    triangles: meshNumbers(3, 1_500_000, meshIndex),
    normals: meshNumbers(0, 3_000_000, Number.isFinite).optional(),
    uv: meshNumbers(0, 2_000_000, Number.isFinite).optional(),
    patches: meshNumbers(0, 500_000, meshIndex).optional(),
    groups: z
      .array(z.object({ start: z.number().int().min(0), count: z.number().int().min(3) }))
      .max(1000)
      .optional(),
    solid: z.boolean(),
  })
  .superRefine((f, ctx) => {
    const count = f.vertices.length / 3;
    const min = [Infinity, Infinity, Infinity],
      max = [-Infinity, -Infinity, -Infinity];
    f.vertices.forEach((n, i) => {
      min[i % 3] = Math.min(min[i % 3], n);
      max[i % 3] = Math.max(max[i % 3], n);
    });
    if (
      !Number.isInteger(count) ||
      f.triangles.length % 3 ||
      f.triangles.some((i) => i >= count) ||
      (f.normals && f.normals.length !== f.vertices.length) ||
      (f.uv && f.uv.length !== count * 2) ||
      (f.patches && f.patches.length !== f.triangles.length / 3) ||
      f.groups?.some(
        (g, i) =>
          g.start % 3 ||
          g.count % 3 ||
          g.start !== (i ? f.groups![i - 1].start + f.groups![i - 1].count : 0) ||
          g.start + g.count > f.triangles.length,
      ) ||
      (f.groups?.length &&
        f.groups.at(-1)!.start + f.groups.at(-1)!.count !== f.triangles.length) ||
      min.some((n) => Math.abs(n) > 1e-4) ||
      max.some((n, i) => Math.abs(n - [f.width, f.depth, f.height][i]) > 1e-4)
    )
      ctx.addIssue({
        code: 'custom',
        message: 'Kolmiomallin pisteet, kolmiot tai mitat ovat virheelliset.',
      });
  });
const planarFeature = z
  .object({
    type: z.literal('planar-polygon'),
    width: extent,
    depth: extent,
    height: extent,
    points: z.array(pointSchema).min(3).max(300),
  })
  .superRefine((feature, ctx) => {
    try {
      validatePlanarPolygon(feature.points);
    } catch (error) {
      ctx.addIssue({ code: 'custom', message: (error as Error).message });
    }
    const sizes = [feature.width, feature.depth, feature.height];
    for (let i = 0; i < 3; i++) {
      const values = feature.points.map((p) => p[i]);
      if (Math.abs(Math.min(...values)) > 1e-5 || Math.abs(Math.max(...values) - sizes[i]) > 1e-5)
        ctx.addIssue({ code: 'custom', message: 'Tasomuodon rajat eivät vastaa verteksiä.' });
    }
  });
const brepFeature = z.object({
  type: z.literal('brep'),
  width: extent,
  depth: extent,
  height: extent,
  data: z.string().min(1).max(16_000_000),
  solid: z.boolean(),
  topologyId: id,
  surfaceLevels: surfaceLevelsSchema.optional(),
  revolution: revolutionSchema.optional(),
  // Full sketch and its actual trimmed face, both in this feature's local frame.
  // Retain the cutter across holes/roundovers, without attaching it to a stale face index.
  cutProfiles: z
    .array(
      z.object({
        face: z.string().min(1).max(16_000_000),
        profile: z.string().min(1).max(16_000_000),
      }),
    )
    .max(128)
    .optional(),
});
const profileFeature = z
  .object({
    type: z.literal('profile-extrusion'),
    width: extent,
    depth: extent,
    height: extent,
    profile: profileSchema,
    frame: frameSchema,
    distance: z.number().finite().min(-100_000).max(100_000),
    outline: z.boolean().optional(),
  })
  .superRefine((f, ctx) => {
    if (f.outline && Math.abs(f.distance) > 1e-8)
      ctx.addIssue({ code: 'custom', message: 'Ääriviivalla ei voi olla paksuutta.' });
    const { min, max } = profileBounds(f.profile, f.frame, f.distance),
      sizes = [f.width, f.depth, f.height];
    if (min.some((n) => Math.abs(n) > 1e-5) || max.some((n, i) => Math.abs(n - sizes[i]) > 1e-5))
      ctx.addIssue({ code: 'custom', message: 'Muodon mitat eivät vastaa piirtotasoa.' });
  });
const primitiveFeature = z.discriminatedUnion('type', [
  rectangleFeature,
  polygonFeature,
  planarFeature,
  brepFeature,
  profileFeature,
]);
const unionFeature = z
  .object({
    type: z.literal('union'),
    width: length,
    depth: length,
    height: length,
    operands: z
      .array(z.object({ feature: primitiveFeature, origin: pointSchema }))
      .min(2)
      .max(1000),
  })
  .superRefine((feature, ctx) => {
    const sizes = [feature.width, feature.depth, feature.height];
    for (let i = 0; i < 3; i++) {
      const min = Math.min(...feature.operands.map((o) => o.origin[i]));
      const max = Math.max(
        ...feature.operands.map(
          (o) => o.origin[i] + [o.feature.width, o.feature.depth, o.feature.height][i],
        ),
      );
      if (Math.abs(min) > 0.00001 || Math.abs(max - sizes[i]) > 0.00001)
        ctx.addIssue({
          code: 'custom',
          message: 'Yhdistetyn kappaleen rajat eivät vastaa geometriaa.',
        });
    }
    if (feature.operands.some((o) => !featureIsSolid(o.feature)))
      ctx.addIssue({ code: 'custom', message: 'Yhdistä vain tilavuuskappaleita.' });
  });
const featureSchema = z.discriminatedUnion('type', [
  meshFeature,
  rectangleFeature,
  polygonFeature,
  planarFeature,
  brepFeature,
  profileFeature,
  unionFeature,
]);
const treatmentLayerSchema = z.object({
  id,
  source: featureSchema,
  offset: pointSchema,
  rotation: z.tuple([
    z.number().finite(),
    z.number().finite(),
    z.number().finite(),
    z.number().finite(),
  ]),
  indices: z.array(z.number().int().min(0)).min(1).max(10000),
  operation: z.enum(['fillet', 'chamfer']),
  size: length,
});

export const bodySchema = z.object({
  id,
  product: productReferenceSchema.optional(),
  name: z.string().min(1).max(120),
  kind: z.literal('cad'),
  feature: featureSchema,
  curve: z
    .object({
      points: z.array(pointSchema).min(2).max(301),
      mode: z.enum(['smooth', 'bezier']),
      closed: z.boolean(),
    })
    .optional(),
  curveSnaps: z.array(z.number().finite().min(0).max(1)).max(64).optional(),
  // Automatically filled drawing network. Editing/moving/copying a resulting face detaches it.
  penRegion: z
    .object({
      sources: z.array(id).max(256),
      owner: id,
      origin: pointSchema,
      detached: z.boolean().optional(),
    })
    .optional(),
  edgeTreatment: treatmentLayerSchema
    .extend({
      // Oldest first; each source is in its parent's local coordinate frame.
      previous: z.array(treatmentLayerSchema).max(64).optional(),
    })
    .optional(),
  origin: pointSchema,
  listColor: z
    .string()
    .regex(/^#[0-9a-f]{6}$/i)
    .optional(),
  color: z.string().regex(/^#[0-9a-f]{6}$/i),
  material: z.enum(['matte', 'paint', 'wood', 'metal', 'glass']).optional(),
  appearance: appearanceSchema.optional(),
  // Keys are exact CAD face indices, not display-triangle or world-axis indices.
  faceMaterials: z
    .record(
      z.string().regex(/^(0|[1-9]\d{0,7})$/),
      z.object({
        color: z.string().regex(/^#[0-9a-f]{6}$/i),
        appearance: appearanceSchema,
      }),
    )
    .optional(),
  textureFrame: z
    .object({
      offset: pointSchema,
      rotation: z.tuple([
        z.number().finite(),
        z.number().finite(),
        z.number().finite(),
        z.number().finite(),
      ]),
    })
    .optional(),
  purpose: z.enum(['model', 'construction', 'drawing', 'component']).default('model'),
  component: z
    .object({
      id,
      offset: pointSchema,
      rotation: z.tuple([
        z.number().finite(),
        z.number().finite(),
        z.number().finite(),
        z.number().finite(),
      ]),
    })
    .optional(),
  localMaterial: z.boolean().optional(),
  localTexture: z.boolean().optional(),
  surfaceWorkflow: z
    .object({
      sourceId: id,
      sourceStamp: z.string().max(32),
      uvAtlas: z.boolean(),
      baked: z.boolean().optional(),
      mask: z.array(z.number().min(0).max(1)).max(65000).optional(),
      loops: z
        .array(z.array(z.number().int().min(0).max(64999)).max(65000))
        .max(16)
        .optional(),
    })
    .optional(),
  locked: z.boolean().default(false),
  hidden: z.boolean().default(false),
  groupId: id.optional(),
  partTypeId: id.optional(),
  parametricRole: z.string().min(1).max(64).optional(),
  quantityBasis: quantityBasisSchema.optional(),
  vertexRefs: z.record(z.string().max(512), pointSchema).optional(),
  linearEdges: z.array(z.tuple([pointSchema, pointSchema])).optional(),
});
const vertexAnchorSchema = z.object({
  bodyId: id,
  key: z.string().min(1).max(512),
  local: pointSchema,
});
export const edgeAnchorSchema = z.object({
  edge: z.object({ from: vertexAnchorSchema, to: vertexAnchorSchema, t: z.number().min(0).max(1) }),
});
export const anchorSchema = z.union([
  vertexAnchorSchema,
  edgeAnchorSchema,
  z.object({ point: pointSchema }),
]);
export const guideSchema = z.object({
  ...annotationStyle,
  id,
  anchor: anchorSchema,
  plane: z.enum(['XY', 'XZ', 'YZ']),
  angle: z.number().finite().min(-360).max(360),
  length,
  mode: z.enum(['guide', 'free']),
  endAnchor: anchorSchema.optional(),
  direction: pointSchema
    .refine((v) => Math.hypot(...v) > 1e-9, 'Suunnan tulee olla nollasta poikkeava.')
    .optional(),
  offset: pointSchema.optional(),
  xray: z.boolean().optional(),
});
const markupBase = {
  id,
  hidden: z.boolean().optional(),
  color: z
    .string()
    .regex(/^#[0-9a-f]{6}$/i)
    .default('#428a83'),
};
export const areaMarkupSchema = z.object({
  ...markupBase,
  kind: z.literal('area'),
  name: z.string().trim().min(1).max(120),
  frame: frameSchema,
  rectangles: z
    .array(
      z
        .tuple([coordinate, coordinate, coordinate, coordinate])
        .refine((r) => r[2] > r[0] && r[3] > r[1], 'Alueella tulee olla leveys ja korkeus.'),
    )
    .min(1)
    .max(64),
});
export const noteMarkupSchema = z.object({
  ...markupBase,
  kind: z.literal('note'),
  text: z.string().trim().min(1).max(600),
  anchor: anchorSchema,
  fallback: pointSchema,
  offset: pointSchema,
  shape: z.enum(['rounded', 'square', 'plain']).default('rounded'),
  textColor: z
    .string()
    .regex(/^#[0-9a-f]{6}$/i)
    .default('#263c36'),
  fontSize: z.number().int().min(10).max(28).default(14),
  bold: z.boolean().default(false),
  leader: z.boolean().optional(),
  leaderColor: z
    .string()
    .regex(/^#[0-9a-f]{6}$/i)
    .optional(),
});
export const highlightMarkupSchema = areaMarkupSchema.extend({
  kind: z.literal('highlight'),
  ...highlightStyle,
});
export const markupSchema = z.discriminatedUnion('kind', [
  areaMarkupSchema,
  noteMarkupSchema,
  highlightMarkupSchema,
]);
export type AreaMarkup = z.infer<typeof areaMarkupSchema>;
export type HighlightMarkup = z.infer<typeof highlightMarkupSchema>;
export type RegionMarkup = AreaMarkup | HighlightMarkup;
export type NoteMarkup = z.infer<typeof noteMarkupSchema>;
export type Markup = z.infer<typeof markupSchema>;
const extentDimensionSchema = z.object({
  ...annotationStyle,
  ...dimensionTextStyle,
  id,
  bodyId: id,
  axis: z.enum(['x', 'y', 'z']),
  // Semantic references survive retessellation and edits of this feature.
  from: z.literal('min'),
  to: z.literal('max'),
});
export const pointDimensionSchema = z.object({
  ...annotationStyle,
  ...dimensionTextStyle,
  id,
  kind: z.literal('points'),
  start: anchorSchema,
  end: anchorSchema,
  fallback: z.tuple([pointSchema, pointSchema]),
  axis: z.enum(['distance', 'x', 'y', 'z']),
  offset: pointSchema,
  normal: pointSchema,
});
export const dimensionTargetSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('parts'),
    ids: z
      .array(id)
      .min(1)
      .max(MAX_PROJECT_BODIES)
      .refine((ids) => new Set(ids).size === ids.length),
  }),
  z.object({ kind: z.literal('group'), groupId: id }),
]);
export const overallDimensionSchema = z.object({
  ...annotationStyle,
  ...dimensionTextStyle,
  id,
  kind: z.literal('overall'),
  target: dimensionTargetSchema,
  axis: z.enum(['x', 'y', 'z']),
});
export type DimensionTarget = z.infer<typeof dimensionTargetSchema>;
export type OverallDimension = z.infer<typeof overallDimensionSchema>;
export const dimensionSchema = z.union([
  extentDimensionSchema,
  pointDimensionSchema,
  overallDimensionSchema,
]);
export type PointDimension = z.infer<typeof pointDimensionSchema>;
export const isPointDimension = (d: Dimension): d is PointDimension =>
  'kind' in d && d.kind === 'points';
export const isOverallDimension = (d: Dimension): d is OverallDimension =>
  'kind' in d && d.kind === 'overall';
export const parametricValueSchema = z.union([
  z.number().finite(),
  z.string().max(120),
  z.boolean(),
  pointSchema,
]);
export const parametricSpecSchema = z.object({
  kind: z.enum(['cabinet', 'door', 'window', 'interior']),
  params: z.record(z.string().min(1).max(64), parametricValueSchema),
});
export type ParametricSpec = z.infer<typeof parametricSpecSchema>;
export const groupSchema = z.object({
  listColor: z
    .string()
    .regex(/^#[0-9a-f]{6}$/i)
    .optional(),
  id,
  name: z.string().trim().min(1).max(120),
  hidden: z.boolean().default(false),
  locked: z.boolean().optional(),
  parentId: id.optional(),
  kind: z.enum(['folder', 'assembly']).optional(),
  parametric: parametricSpecSchema.optional(),
});
export type BodyGroup = z.infer<typeof groupSchema>;
export const projectSchema = z
  .object({
    format: z.literal('nivo'),
    version: z.literal(9),
    id,
    name: z.string().min(1).max(120),
    units: z.literal('mm'),
    animation: animationSchema.optional(),
    motions: z.array(motionSchema).max(1000).optional(),
    distributions: z.array(distributionSchema).max(1000).optional(),
    assets: z.record(z.string().max(100), assetSchema).optional(),
    sections: z.array(sectionSchema).max(100).optional(),
    drawingSheets: z.array(drawingSheetSchema).max(50).optional(),
    drawingAnnotations: z.array(drawingAnnotationSchema).max(2000).optional(),
    referenceImages: z.array(referenceImageSchema).max(50).optional(),
    materials: z.array(customMaterialSchema).max(200).optional(),
    renderViews: z.array(renderViewSchema).max(50).optional(),
    partTypes: z.array(partTypeSchema).max(1000).optional(),
    bodies: z.array(bodySchema).max(MAX_PROJECT_BODIES),
    groups: z.array(groupSchema).max(1000).default([]),
    dimensions: z.array(dimensionSchema).max(3000),
    guides: z.array(guideSchema).max(1000),
    annotations: z.array(markupSchema).max(1000).optional(),
    settings: z
      .object({
        markupsHidden: z.boolean().optional(),
        activeSectionId: z.string().max(100).optional(),
        guideXray: z.boolean(),
        moveMode: z.enum(['axis', 'free']).optional(),
        gridStep: z.number().min(0.1).max(10000).optional(),
        cutting: cutSettingsSchema.optional(),
        axisStyle: z.enum(['subtle', 'strong']).default('subtle'),
        axisLabels: z.boolean().default(false),
        dimensionDisplay: z.enum(['all', 'selected', 'hidden']).default('all'),
        dimensionLineStyle: dimensionLineStyleSchema.optional(),
        measurementsHidden: z.boolean().optional(),
        modelDisplay: modelDisplaySchema.optional(),
        render: z
          .object({
            environment: z.enum(['studio', 'warm', 'dark']),
            exposure: z.number().min(0.3).max(2.5),
            focalLength: z.number().finite().min(12).max(200).optional(),
            shadows: z.boolean(),
            lightRotation: z.number().finite().min(0).max(360).optional(),
            lightElevation: z.number().finite().min(0).max(90).optional(),
            lightPower: z.number().finite().min(0).max(4).optional(),
            environmentPower: z.number().finite().min(0).max(4).optional(),
            ground: z.boolean().optional(),
            studioSoftness: z.number().finite().min(0.1).max(3).optional(),
            pointLights: z.array(renderPointLightSchema).max(MAX_RENDER_POINT_LIGHTS).optional(),
            look: z.enum(['standard', 'filmic', 'soft', 'dream', 'mist']).optional(),
            lookStrength: z.number().finite().min(0).max(1).optional(),
            sun: z
              .object({
                enabled: z.boolean(),
                azimuth: z.number().finite().min(0).max(360),
                elevation: z.number().finite().min(5).max(90),
                power: z.number().finite().min(0).max(5),
                color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
                softness: z.number().finite().min(0.1).max(10),
              })
              .optional(),
          })
          .optional(),
      })
      .default({
        guideXray: false,
        axisStyle: 'subtle',
        axisLabels: false,
        dimensionDisplay: 'all',
      }),
    updatedAt: z.string().datetime(),
  })
  .superRefine((p, ctx) => {
    for (const list of [
      p.bodies,
      p.dimensions,
      p.guides,
      p.groups,
      p.sections ?? [],
      p.drawingSheets ?? [],
      p.drawingAnnotations ?? [],
      p.referenceImages ?? [],
      p.partTypes ?? [],
      p.renderViews ?? [],
      p.settings.render?.pointLights ?? [],
      p.distributions ?? [],
      p.motions ?? [],
    ]) {
      if (new Set(list.map((item) => item.id)).size !== list.length)
        ctx.addIssue({ code: 'custom', message: 'Tunnisteet eivät saa toistua.' });
    }
    if (
      p.animation?.nodes.some(
        (n) =>
          (n.bodyId && !p.bodies.some((b) => b.id === n.bodyId)) ||
          (n.groupId && !p.groups.some((g) => g.id === n.groupId)),
      )
    )
      ctx.addIssue({ code: 'custom', message: 'Animaation kohde puuttuu projektista.' });
    const movementError = motionError(p.motions ?? [], p.bodies);
    if (movementError) ctx.addIssue({ code: 'custom', message: movementError });
    if (p.bodies.some((body) => body.groupId && !p.groups.some((g) => g.id === body.groupId)))
      ctx.addIssue({ code: 'custom', message: 'Kappale viittaa puuttuvaan ryhmään.' });
    const partTypes = new Set((p.partTypes ?? []).map((t) => t.id));
    if (p.bodies.some((b) => b.partTypeId && !partTypes.has(b.partTypeId)))
      ctx.addIssue({ code: 'custom', message: 'Osan tyyppi puuttuu projektista.' });
    if (new Set((p.partTypes ?? []).map((t) => typeNameKey(t.name))).size !== partTypes.size)
      ctx.addIssue({ code: 'custom', message: 'Osatyyppien nimien tulee olla yksilöllisiä.' });
    if (p.settings.activeSectionId && !p.sections?.some((s) => s.id === p.settings.activeSectionId))
      ctx.addIssue({ code: 'custom', message: 'Aktiivinen poikkileikkaus puuttuu.' });
    if (p.referenceImages?.some((image) => !p.assets?.[image.assetId]))
      ctx.addIssue({ code: 'custom', message: 'Pohjakuvan kuva puuttuu projektista.' });
    const assetSize = Object.values(p.assets ?? {}).reduce((sum, a) => sum + a.dataUrl.length, 0);
    if (assetSize > 32_000_000)
      ctx.addIssue({
        code: 'custom',
        message: 'Projektin kuvien yhteiskoko saa olla enintään 32 Mt.',
      });
    for (const appearance of [
      ...p.bodies.map((b) => b.appearance),
      ...p.bodies.flatMap((b) => Object.values(b.faceMaterials ?? {}).map((m) => m.appearance)),
      ...(p.materials ?? []).map((m) => m.appearance),
    ])
      if (layerAssetIds(appearance).some((id) => id && !p.assets?.[id]))
        ctx.addIssue({ code: 'custom', message: 'Tekstuurin kuva puuttuu projektista.' });
    const groups = new Map(p.groups.map((g) => [g.id, g]));
    for (const group of p.groups) {
      const visited = new Set([group.id]);
      let parent = group.parentId;
      while (parent) {
        if (!groups.has(parent) || visited.has(parent)) {
          ctx.addIssue({
            code: 'custom',
            message: 'Ryhmähierarkiassa on puuttuva tai kiertävä viite.',
          });
          break;
        }
        visited.add(parent);
        parent = groups.get(parent)!.parentId;
      }
    }
  });
export type Body = z.infer<typeof bodySchema>;
export type Dimension = z.infer<typeof dimensionSchema>;
export type Project = z.infer<typeof projectSchema>;
export function projectValidationMessage(error: z.ZodError): string {
  const collectionNames: Record<string, string> = {
    bodies: 'osaa',
    groups: 'ryhmää',
    dimensions: 'mittaa',
    guides: 'apuviivaa',
    materials: 'omaa materiaalia',
    sections: 'poikkileikkausta',
    referenceImages: 'pohjakuvaa',
  };
  for (const issue of error.issues) {
    if (issue.code === 'too_big' && issue.origin === 'string' && issue.path.at(-1) === 'data')
      return 'Yhden osan tarkka geometria ylittää 16 Mt:n rajan. Jaa osa pienempiin kokonaisuuksiin. Edellinen malli säilyi.';
    if (issue.code === 'too_big' && issue.origin === 'array' && issue.path.length === 1) {
      const name = collectionNames[String(issue.path[0])];
      if (name)
        return `Projektissa voi olla enintään ${Number(issue.maximum).toLocaleString('fi-FI')} ${name}. Toiminto ylittäisi tämän määrän. Edellinen malli säilyi.`;
    }
    if (
      (issue.code === 'too_big' && issue.origin === 'number' && issue.maximum === 100_000) ||
      (issue.code === 'too_small' && issue.origin === 'number' && issue.minimum === -100_000)
    )
      return 'Mitta tai sijainti ylittää 100 000 mm:n rajan. Tarkista osan mitat ja sijainti. Edellinen malli säilyi.';
    if (issue.code === 'custom') return issue.message;
  }
  return 'Projektin tiedot tai versio eivät ole sallittuja. Tarkista syöte. Edellinen malli säilyi.';
}
export type Guide = z.infer<typeof guideSchema>;
export type VertexAnchor = z.infer<typeof vertexAnchorSchema>;
export type EdgeAnchor = z.infer<typeof edgeAnchorSchema>;
export type Anchor = z.infer<typeof anchorSchema>;
export type WorkPlane = Guide['plane'];
export type Vec3 = [number, number, number];
export type Axis = 'x' | 'y' | 'z';
export type FaceRef =
  'x:min' | 'x:max' | 'y:min' | 'y:max' | 'z:min' | 'z:max' | `surface:${number}`;
export type View = 'iso' | 'front' | 'right' | 'top';
export const axisIndex = { x: 0, y: 1, z: 2 } as const;
export const uid = () => crypto.randomUUID();
export const freshProject = (): Project => ({
  format: 'nivo',
  version: 9,
  id: uid(),
  name: 'Nimetön projekti',
  units: 'mm',
  bodies: [],
  groups: [],
  dimensions: [],
  guides: [],
  settings: { guideXray: false, axisStyle: 'subtle', axisLabels: false, dimensionDisplay: 'all' },
  updatedAt: new Date().toISOString(),
});
function sizedBody(input: unknown): Body {
  const body = bodySchema.parse(input);
  const basis = quantityBasis(body);
  return basis ? { ...body, quantityBasis: basis } : body;
}
export function makeBody(
  width = 600,
  depth = 400,
  height = 0,
  origin: Vec3 = [0, 0, 0],
  name = 'Levy',
): Body {
  return sizedBody({
    id: uid(),
    name,
    kind: 'cad',
    feature: { type: 'rectangle-extrusion', width, depth, height },
    origin,
    color: '#c3a57e',
  });
}
export function dimensionValue(project: Project, dimension: Dimension): number | null {
  if (isPointDimension(dimension)) {
    const a = resolveAnchor(project.bodies, dimension.start),
      b = resolveAnchor(project.bodies, dimension.end);
    if (!a || !b) return null;
    return dimension.axis === 'distance'
      ? Math.hypot(...a.map((v, i) => b[i] - v))
      : Math.abs(b[axisIndex[dimension.axis]] - a[axisIndex[dimension.axis]]);
  }
  const body = dimensionEnvelope(project, dimension);
  if (!body) return null; // Never silently attach a missing reference to another body.
  return [body.feature.width, body.feature.depth, body.feature.height][axisIndex[dimension.axis]];
}
/** Resolve a semantic set, never the vertices which happened to be extreme at creation. */
export function dimensionTargetBodies(
  project: Pick<Project, 'bodies' | 'groups'>,
  target: DimensionTarget,
): Body[] | undefined {
  if (target.kind === 'parts') {
    const byId = new Map(project.bodies.map((b) => [b.id, b]));
    if (target.ids.some((id) => !byId.has(id))) return;
    return target.ids.map((id) => byId.get(id)!);
  }
  if (!project.groups.some((g) => g.id === target.groupId)) return;
  const groups = new Map(project.groups.map((g) => [g.id, g]));
  const members = project.bodies.filter((body) => {
    if (body.purpose === 'construction') return false;
    let id = body.groupId;
    const seen = new Set<string>();
    while (id && !seen.has(id)) {
      if (id === target.groupId) return true;
      seen.add(id);
      id = groups.get(id)?.parentId;
    }
    return false;
  });
  return members.length ? members : undefined;
}
/** Bounds proxy for dimension layout only; it is never inserted as CAD geometry. */
export function dimensionEnvelope(
  project: Pick<Project, 'bodies' | 'groups'>,
  dimension: Exclude<Dimension, PointDimension>,
) {
  if (!isOverallDimension(dimension)) return project.bodies.find((b) => b.id === dimension.bodyId);
  const parts = dimensionTargetBodies(project, dimension.target);
  if (!parts?.length) return;
  const box = bounds(parts);
  const target = dimension.target;
  return {
    id: dimension.id,
    name:
      target.kind === 'group'
        ? project.groups.find((g) => g.id === target.groupId)!.name
        : `Kokonaismitta · ${parts.length} osaa`,
    purpose: 'model' as const,
    origin: box.min,
    feature: {
      width: box.max[0] - box.min[0],
      depth: box.max[1] - box.min[1],
      height: box.max[2] - box.min[2],
    },
  };
}
export function corners(body: {
  origin: Vec3;
  feature: { width: number; depth: number; height: number };
}): Vec3[] {
  const [x, y, z] = body.origin;
  const { width: w, depth: d, height: h } = body.feature;
  return [0, w].flatMap((dx) =>
    [0, d].flatMap((dy) => [0, h].map((dz) => [x + dx, y + dy, z + dz] as Vec3)),
  );
}
export function bounds(bodies: Body[]): { min: Vec3; max: Vec3 } {
  if (!bodies.length) return { min: [0, 0, 0], max: [600, 400, 400] };
  const points = bodies.flatMap(corners);
  return {
    min: [0, 1, 2].map((i) => Math.min(...points.map((p) => p[i]))) as Vec3,
    max: [0, 1, 2].map((i) => Math.max(...points.map((p) => p[i]))) as Vec3,
  };
}
export function parseProject(text: string): Project {
  if (text.length > 64_000_000)
    throw new Error('Projektitiedosto on liian suuri (enintään 64 Mt).');
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new Error('Tiedosto ei ole luettava Nivo-projekti.');
  }
  // V1 files are migrated in memory; the original file is never rewritten implicitly.
  if (value && typeof value === 'object' && 'version' in value && value.version === 1)
    value = { ...value, version: 2, guides: [] };
  if (value && typeof value === 'object' && 'version' in value && value.version === 2)
    value = { ...value, version: 3, settings: { guideXray: false } };
  if (value && typeof value === 'object' && 'version' in value && value.version === 3)
    value = { ...value, version: 4 };
  if (value && typeof value === 'object' && 'version' in value && value.version === 4)
    value = { ...value, version: 5, groups: [] };
  if (value && typeof value === 'object' && 'version' in value && value.version === 5)
    value = { ...value, version: 6 };
  if (value && typeof value === 'object' && 'version' in value && value.version === 6)
    value = { ...value, version: 7 };
  if (value && typeof value === 'object' && 'version' in value && value.version === 7)
    value = { ...value, version: 8 };
  if (value && typeof value === 'object' && 'version' in value && value.version === 8)
    value = { ...value, version: 9 };
  const result = projectSchema.safeParse(value);
  if (!result.success) throw new Error(projectValidationMessage(result.error));
  return result.data;
}
export function mergeBodies(bodies: Body[]): Body {
  if (bodies.length < 2 || bodies.some((b) => !featureIsSolid(b.feature)))
    throw new Error('Valitse vähintään kaksi kappaletta, joilla on paksuus.');
  const box = bounds(bodies);
  const operands = bodies.flatMap((body) => {
    const parts =
      body.feature.type === 'union'
        ? body.feature.operands
        : [{ feature: body.feature, origin: [0, 0, 0] as Vec3 }];
    return parts.map((part) => ({
      feature: part.feature,
      origin: part.origin.map((v, i) => v + body.origin[i] - box.min[i]) as Vec3,
    }));
  });
  return bodySchema.parse({
    id: uid(),
    name: 'Yhdistetty osa',
    kind: 'cad',
    origin: box.min,
    color: bodies[0].color,
    feature: {
      type: 'union',
      width: box.max[0] - box.min[0],
      depth: box.max[1] - box.min[1],
      height: box.max[2] - box.min[2],
      operands,
    },
  });
}
export function makePolygonBody(points: Vec3[], name = 'Kynämuoto'): Body {
  if (points.some((p) => Math.abs(p[2] - points[0][2]) > 1e-6)) {
    validatePlanarPolygon(points);
    const origin = [0, 1, 2].map((i) => Math.min(...points.map((p) => p[i]))) as Vec3;
    const sizes = [0, 1, 2].map((i) => Math.max(...points.map((p) => p[i])) - origin[i]);
    return sizedBody({
      id: uid(),
      name,
      kind: 'cad',
      origin,
      color: '#c3a57e',
      feature: {
        type: 'planar-polygon',
        width: sizes[0],
        depth: sizes[1],
        height: sizes[2],
        points: points.map((p) => p.map((n, i) => n - origin[i])),
      },
    });
  }
  const minX = Math.min(...points.map((p) => p[0])),
    minY = Math.min(...points.map((p) => p[1]));
  const local = points.map((p) => [p[0] - minX, p[1] - minY] as [number, number]);
  const error = polygonError(local);
  if (error) throw new Error(error);
  return sizedBody({
    id: uid(),
    name,
    kind: 'cad',
    color: '#c3a57e',
    origin: [minX, minY, points[0][2]],
    feature: {
      type: 'polygon-extrusion',
      width: Math.max(...local.map((p) => p[0])),
      depth: Math.max(...local.map((p) => p[1])),
      height: 0,
      points: local,
    },
  });
}
export function featureIsSolid(feature: Body['feature']): boolean {
  return feature.type === 'profile-extrusion'
    ? Math.abs(feature.distance) > 1e-8
    : feature.type === 'brep' || feature.type === 'mesh'
      ? feature.solid
      : feature.type === 'planar-polygon'
        ? false
        : feature.height > 0;
}
export function makeProfileBody(
  profile: Profile,
  frame: SketchFrame,
  distance = 0,
  name = 'Muoto',
  purpose: Body['purpose'] = 'model',
): Body {
  const { min, max } = profileBounds(profile, frame, distance);
  return sizedBody({
    id: uid(),
    name,
    kind: 'cad',
    origin: min,
    color: '#c3a57e',
    purpose,
    feature: {
      type: 'profile-extrusion',
      width: max[0] - min[0],
      depth: max[1] - min[1],
      height: max[2] - min[2],
      profile,
      frame: { ...frame, origin: frame.origin.map((n, i) => n - min[i]) },
      distance,
      ...(purpose === 'construction' && !distance ? { outline: true } : {}),
    },
  });
}
export function validatePlanarPolygon(points: Vec3[]) {
  if (points.length < 3) throw new Error('Muoto tarvitsee vähintään kolme verteksiä.');
  const start = points[0],
    a = points[1].map((n, i) => n - start[i]);
  let normal: number[] = [0, 0, 0];
  for (const p of points.slice(2)) {
    const b = p.map((n, i) => n - start[i]);
    normal = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    if (Math.hypot(...normal) > 1e-8) break;
  }
  const size = Math.hypot(...normal);
  if (size < 1e-8) throw new Error('Verteksit eivät muodosta pinta-alaa.');
  normal = normal.map((n) => n / size);
  if (points.some((p) => Math.abs(p.reduce((s, n, i) => s + (n - start[i]) * normal[i], 0)) > 1e-5))
    throw new Error(
      'Suljettavan muodon pisteiden tulee olla samalla tasolla. Voit jatkaa tai poistaa viimeisen pisteen.',
    );
  const omit = normal.map(Math.abs).indexOf(Math.max(...normal.map(Math.abs)));
  const axes = [0, 1, 2].filter((i) => i !== omit);
  const error = polygonError(points.map((p) => [p[axes[0]], p[axes[1]]]));
  if (error) throw new Error(error);
}
export function cabinetProject(): Project {
  return {
    ...freshProject(),
    name: 'Ensimmäinen kaappi',
    bodies: [
      makeBody(18, 560, 800, [0, 0, 0], 'Vasen sivu'),
      makeBody(18, 560, 800, [582, 0, 0], 'Oikea sivu'),
      makeBody(564, 560, 18, [18, 0, 0], 'Pohja'),
      makeBody(564, 560, 18, [18, 0, 782], 'Kansi'),
      makeBody(564, 530, 18, [18, 15, 390], 'Hylly'),
      makeBody(564, 18, 764, [18, 542, 18], 'Tausta'),
    ],
  };
}
