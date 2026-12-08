import type { Scaling } from '../model/scaling';
import type { WearBrush } from './wearBrush';
import type { Markup, AreaMarkup, NoteMarkup } from '../model/project';
import type { GuideEndpoint } from '../model/guideEditing';
import type { ColorPreview } from '../model/colorPreview';
import type { PreviewAnnotationColor } from '../model/annotationStyle';
import type { ModelDisplay } from '../model/display';
import type { Section } from '../model/sections';
import type { PickCandidate } from '../ui/OverlapPicker';
import type { ReferenceImage } from '../model/referenceImages';
import type { SectionResult } from '../cad/protocol';
import type { TextureAsset, TexturePlacement } from '../model/materials';
import type { Rotation } from '../model/transforms';
import type {
  Anchor,
  PointDimension,
  Axis,
  Body,
  BodyGroup,
  Dimension,
  FaceRef,
  Guide,
  Vec3,
  View,
  WorkPlane,
} from '../model/project';
import type {
  BodyMesh,
  FaceTarget,
  FaceSpan,
  BoundaryTarget,
  EdgeDetailTarget,
  EdgeDetailResult,
} from '../cad/protocol';
import type { ReferencePoint } from '../model/snap';
import type { SketchFrame } from '../model/sketch';
export type Tool =
  | 'knife'
  | 'paint'
  | 'detail'
  | 'erase'
  | 'offset'
  | 'rotate'
  | 'scale'
  | 'select'
  | 'rectangle'
  | 'circle'
  | 'boolean'
  | 'extrude'
  | 'move'
  | 'navigate'
  | 'measure'
  | 'pen';
export interface CameraCommand {
  id: number;
  type: 'fit' | 'view' | 'projection' | 'origin' | 'frame';
  ids?: string[];
  locate?: boolean;
  frame?: SketchFrame;
  width?: number;
  height?: number;
  view?: View;
  fit?: boolean;
  projection?: 'perspective' | 'orthographic';
}
export type Gesture =
  | { type: 'profile'; frame: SketchFrame; width: number; depth: number; start?: Vec3; end?: Vec3 }
  | { type: 'rectangle'; origin: Vec3; start?: Vec3; width: number; depth: number }
  | { type: 'extrude'; distance: number; rawDistance?: number }
  | { type: 'offset'; distance: number }
  | { type: 'detail'; size: number }
  | { type: 'move'; origin: Vec3; bodyId?: string; axis?: Axis; direction?: Vec3; rawDelta?: Vec3 }
  | {
      type: 'measure';
      anchor: Anchor;
      end: Vec3;
      plane: WorkPlane;
      freeAngle: boolean;
      endAnchor?: Anchor;
      direction?: Vec3;
      offset?: Vec3;
      offsetDirection?: Vec3;
      edgeLength?: number;
    }
  | { type: 'pen'; point: Vec3; close?: boolean };
export interface ViewportProps {
  pointEditing?: import('./pointLightHandles').PointLightEditing;
  onAnnotationColorReady?: (preview?: PreviewAnnotationColor) => void;
  modelFov?: number;
  onAnimationCameraReady?: (
    bridge?: import('../model/cameraAnimation').AnimationCameraBridge,
  ) => void;
  geometryEditing?: import('./GeometryStage').GeometryStageProps;
  geometryActive?: boolean;
  /** Actual Hold locks; body.locked also includes temporary edit-context guards. */
  heldSelectionIds?: string[];
  scaling?: Scaling;
  onScaleChange: (patch: Partial<Scaling>) => void;
  onScalePick: (point: Vec3) => void;

  recentMeasures?: readonly number[];
  dimensionLocks?: ReadonlySet<string>;
  onRememberMeasures?: (...values: number[]) => void;
  onCaptureReady?: (
    capture?: (format?: import('./capture').CaptureFormat) => Promise<Blob>,
  ) => void;
  editingTexture?: { id: string; texture: TexturePlacement };
  colorPreview?: ColorPreview;
  onTexture?: (texture: TexturePlacement) => void;
  onTextureCommit?: () => void;
  modelDisplay?: ModelDisplay;
  knifeMode: 'line' | 'polyline' | 'curve' | 'free';
  knifeCommand?: { id: number; action: 'finish' | 'clear' };
  onKnife: (rays: import('../cad/modeling').KnifeRay[], curveNormal?: Vec3) => void;
  onKnifeExit: () => void;
  section?: Section;
  sectionResult?: SectionResult;
  sectionControls?: boolean;
  sectionExtent?: number;
  sectionPick?: boolean;
  onWorkspaceCancel?: () => void;
  onSectionPick?: (target: FaceTarget) => void;
  onSectionMove?: (section: Section, commit: boolean) => void;
  referenceImages?: ReferenceImage[];
  calibration?: { id: string; points: [number, number][] };
  onCalibrationPoint?: (point: [number, number]) => void;
  editingBodyId?: string;
  /** Only surface-edit drawing owns this part; explicit new-part drawing stays free. */
  sketchEditingBodyId?: string;
  scopeIds?: string[];
  paintScope?: 'body' | 'face';
  paintPick?: boolean;
  wearBrush?: WearBrush;
  onPaint: (id: string, face: number, uv?: [number, number]) => void;
  onContextMenu: (target: {
    x: number;
    y: number;
    bodyId?: string;
    guideId?: string;
    dimensionId?: string;
    markupId?: string;
    candidates?: PickCandidate[];
  }) => void;
  modalOpen?: boolean;
  pickOthers?: boolean;
  pickHoveredIds?: string[];
  onPickCandidates?: (target: { x: number; y: number; candidates: PickCandidate[] }) => void;
  onEditBody: (id: string) => void;
  onCloseBodyEdit: () => void;
  onEditBlocked: (position: { x: number; y: number }) => void;
  detailTarget?: EdgeDetailTarget;
  detailPreview?: EdgeDetailResult;
  detailPreviews?: EdgeDetailResult[];
  surfacePreview?: EdgeDetailResult;
  surfacePreviewSources?: string[];
  detailSize: number;
  detailSizeLocked: boolean;
  detailOperation: 'fillet' | 'chamfer';
  detailPreviewSize?: number;
  onDetailEdge: (bodyId: string, indices: number[], dragging?: boolean) => void;
  onDetailDragCancel: () => void;
  onRemoveBoundary: (target: BoundaryTarget) => void;
  onRemoveWire: (id: string) => void;
  onRemoveGuide: (id: string) => void;
  rotation?: Rotation;
  onRotationPick: (pivot: Vec3, axis?: Vec3, bodyId?: string) => void;
  onRotationGrip: (point: Vec3) => void;
  onRotationAngle: (angle: number) => void;
  onRotationAxis: (axis: Vec3) => void;
  assets?: Record<string, TextureAsset>;
  bodies: Body[];
  groups: BodyGroup[];
  dimensions: Dimension[];
  dimensionDisplay: 'all' | 'selected' | 'hidden';
  dimensionLineStyle?: import('../model/annotationStyle').DimensionLineStyle;
  meshes: BodyMesh[];
  selected?: string;
  selectedIds: string[];
  moveHoveredIds?: string[];
  selectionHoveredIds?: string[];
  onSelectionHover?: (id?: string) => void;
  onMoveHover?: (id?: string) => number;
  selectedGroupId?: string;
  selectedFace?: FaceRef;
  tool: Tool;
  motion?: import('../model/motion').MotionViewport;
  animation?: import('../ui/AnimationWorkspace').AnimationViewport;
  lightEditing?: import('../ui/LightPanel').LightEditing;
  preview?: Body;
  placementPreview?: { ids: string[]; offset: Vec3 };
  objectPick?: (id: string) => void;
  axisPicker?: import('../ui/RevolvePanel').AxisPicker;
  revolutionAxis?: { origin: Vec3; direction: Vec3 };
  moveMode?: 'axis' | 'free';
  copyMove: boolean;
  onCopyMove: (copy: boolean) => void;
  onCopyRotation: (copy: boolean) => void;
  offsetDistance: number;
  offsetOutline?: number[];
  offsetPreviewDistance?: number;
  axis?: Axis;
  constraintReset?: number;
  onCameraProjection?: (projection: 'perspective' | 'orthographic') => void;
  onCameraView?: (view?: View) => void;
  gridSnap: boolean;
  gridStep: number;
  busy: boolean;
  command?: CameraCommand;
  guides: Guide[];
  guidePreview?: Guide;
  guideXray: boolean;
  axisStyle: 'subtle' | 'strong';
  axisLabels: boolean;
  selectedGuideId?: string;
  selectedGuideIds: string[];
  selectedDimensionIds?: string[];
  onSelectDimension?: (id: string, additive?: boolean, editing?: boolean) => void;
  freeRotate: boolean;
  guideRotationStep: number;
  faceTarget?: FaceTarget;
  faceDistance: number;
  extrusionLocked: boolean;
  faceSpan?: FaceSpan;
  measureMode: 'guide' | 'free' | 'dimension' | 'area' | 'note' | 'highlight';
  markups?: Markup[];
  markupBodies?: Body[];
  markupDraft?: Markup;
  selectedMarkupIds?: string[];
  markupStyle?: {
    area: Pick<AreaMarkup, 'name' | 'color'>;
    highlight: Pick<
      import('../model/project').HighlightMarkup,
      'name' | 'color' | 'lineStyle' | 'lineWidth' | 'fillOpacity'
    >;
    note: Pick<
      NoteMarkup,
      'text' | 'color' | 'textColor' | 'shape' | 'fontSize' | 'bold' | 'leader'
    >;
  };
  markupCommand?: { id: number; action: 'finish' | 'back' };
  onMarkupPreview?: (markup?: Markup) => void;
  onMarkupCommit?: (markup: Markup, editText?: boolean) => void;
  onMarkupSelect?: (id: string, additive?: boolean) => void;

  measureStart?: Pick<Guide, 'anchor' | 'plane'>;
  guidePointEditing?: boolean;
  onEditGuidePoint: (target: GuideEndpoint) => void;
  onGuidePointMenu: (menu: { x: number; y: number; targets: GuideEndpoint[] }) => void;
  onDimensionPreview: (dimension?: PointDimension) => void;
  onDimensionCommit: (dimension: PointDimension) => void;
  penMode: 'line' | 'bezier';
  bezierStyle: 'smooth' | 'bezier';
  spherePreview: boolean;
  sphereSegments?: number;
  penPoints: Vec3[];
  penRotation?: import('../model/penInput').PenRotation;
  onPenAngle: (angle: number) => void;
  penHover?: Vec3;
  reference?: ReferencePoint;
  pickReference: boolean;
  epoch: number;
  onSelect: (id?: string, face?: FaceRef, additive?: boolean) => void;
  onSelectMany: (
    ids: string[],
    additive: boolean,
    guideIds?: string[],
    dimensionIds?: string[],
    markupIds?: string[],
  ) => void;
  onGesture: (gesture: Gesture) => void;
  onAccept: (continueMeasure?: boolean, pointerType?: string) => void;
  onPenHover: (point?: Vec3, rawPoint?: Vec3) => void;
  onSnap: (label: string) => void;
  onReference: (point?: ReferencePoint) => void;
  onReferencePicked: () => void;
  onStart: () => void;
  onMoveTarget: (id: string) => string[] | undefined;
  onImpactPick?: (target: FaceTarget) => void;
  onFaceTarget: (target: FaceTarget) => void;
  onFaceHover: (target?: FaceTarget) => void;
  onSelectGuide: (id: string, additive?: boolean) => void;
  onAxis: (axis?: Axis) => void;
  onConstraint: (direction?: Vec3) => void;
  radialShape: 'circle' | 'ellipse' | 'polygon';
  rectangleOrigin?: 'corner' | 'center';
  sketchFrame?: SketchFrame;
  sketchTarget?: FaceTarget;
  onSketchPlane: (frame: SketchFrame, target?: FaceTarget) => void;
  booleanTargets: string[];
  booleanTools: string[];
  opening?: {
    targets: string[];
    affected: string[];
    cutters: BodyMesh[];
    onToggle: (id: string) => void;
  };
  pickDepth: boolean;
  onDepthPicked: (distance: number) => void;
}
