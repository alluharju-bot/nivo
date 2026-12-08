import { textureFrameMatrix } from './render/materials';
import { layerAssetIds } from './model/decals';
import type { TextureAsset } from './model/materials';
import { AlignmentPanel } from './ui/AlignmentPanel';
import { RevolvePanel, type AxisPicker } from './ui/RevolvePanel';
import { Matrix4, Vector3 } from 'three';
import { useAnimationWorkspace, AnimationPanel, AnimationTimeline } from './ui/AnimationWorkspace';
import { useMotionWorkspace } from './ui/MotionWorkspace';
import { radialPolygon, facetedSphere } from './model/roundPrimitives';
import { SweepPanel } from './ui/SweepPanel';
import { SurfaceLayersPanel } from './ui/SurfaceLayersPanel';
import {
  changeLayerBase,
  changeSurfaceLayers,
  patchSurfaceLayer,
  newSurfaceLayer,
  type SurfaceLayer,
} from './model/surfaceLayers';
import { BodyDimensions } from './ui/BodyDimensions';
import type { DimensionKey } from './model/editableDimensions';
import type { GeometryStageProps } from './viewport/GeometryStage';
import type { GeometrySelection } from './model/geometryEditing';
// Keep the core editor loaded: a deploy can remove old lazy chunk URLs while modeling.
import { GeometryEditor, type GeometrySession } from './ui/GeometryEditor';
import SurfaceWorkspace from './surface/SurfaceWorkspace';
import FractureWorkspace from './fracture/FractureWorkspace';
import { insertFragments } from './fracture/project';
import { useTreeExpansion } from './ui/useTreeExpansion';
import { setGroupHold, setSelectionHold } from './model/groups';
import { RenderArchiveContext } from './cloud/useRenderArchive';
import { useCloud } from './cloud/useCloud';
import type { DrawingScope } from './model/drawingAnnotations';
import type { DrawingView } from './model/drawingViews';
import { ProjectShare } from './ui/ProjectShare';
import { readProjectTransfer, compareTransferredProject } from './storage/projectTransfer';
import { ProjectLibrary } from './ui/ProjectLibrary';
import { ProductSource } from './ui/ProductSource';
import { ImportDialog, ExportDialog } from './ui/ExchangeDialogs';
import { MeshStatistics } from './ui/MeshStatistics';
import { useFullscreen } from './ui/useFullscreen';
import { useMobileWorkspace } from './ui/useMobileWorkspace';
import { MobileStart } from './ui/MobileStart';
import { mergeProject, selectionProject } from './model/projectImport';
import {
  listLocalProjects,
  loadLocalSession,
  saveLocal,
  updateThumbnail,
  type LocalSession,
} from './storage/projects';
import { chamferSelection, edgeDetailRequests } from './model/edgeSelections';
import { setCuttingSettings } from './model/quantities';
import {
  scaleFactor,
  scaleSize,
  factorsFor,
  scaleAxes,
  scalingFactor,
  prepareScaling,
  applyScaling,
  type Scaling,
} from './model/scaling';
import { ScalingPanel } from './ui/ScalingPanel';
import { Scaling as ScalingIcon, Repeat2, FlipHorizontal2 } from 'lucide-react';
import { guideForTool } from './ui/guides/catalog';
import { useMeasureMemory } from './ui/useMeasureMemory';
import { GuideBoundary } from './ui/guides/GuideBoundary';
import { hiddenItems, newlyHidden, revealItems } from './model/visibility';
import { NewPartPrompt } from './ui/NewPartPrompt';
import { GroupOptions } from './ui/GroupOptions';
import { MarkupProperties } from './ui/MarkupProperties';
import { areaText, areaUnion, markupName } from './model/markups';
import type { Markup, Project } from './model/project';
import type { MeasureMode } from './ui/ToolRail';
import { AnnotationProperties } from './ui/AnnotationProperties';
import {
  annotationText,
  type AnnotationPatch,
  type PreviewAnnotationColor,
} from './model/annotationStyle';
import { singleOpening, type OpeningPattern } from './model/openingPattern';
import { OpeningPatternFields } from './ui/OpeningPatternFields';
import { profileCorners } from './model/profileCorners';
import { applySplitResult } from './model/splitReferences';
import { preserveRegionReferences } from './model/penRegionReferences';
import { colorPreviewTargets, type ColorPreview } from './model/colorPreview';
import { toolFaceTarget } from './model/faceTarget';
import { linkSplitCopies } from './model/linkedSplit';
import {
  commonDisplayMode,
  displayLabels,
  displayModes,
  setModelDisplay,
  setGhostOpacity,
  type DisplayMode,
} from './model/display';
import { defaultModelFov } from './render/cameraLens';
import type { CaptureFormat } from './viewport/capture';
import { DisplayControls } from './ui/DisplayControls';
import { selectionDescription } from './model/activity';
import { bezierInstruction } from './model/bezier';
import { ThroughShapesPanel } from './ui/ThroughShapesPanel';
import { SurfaceLevelsPanel } from './ui/SurfaceLevelsPanel';
import { CurvePointsPanel } from './ui/CurvePointsPanel';
import { upsertGuide } from './model/guideMerge';
import { GuidePointMenu } from './ui/GuidePointMenu';
import { guideEndAnchor, moveGuideEndpoint, type GuideEndpoint } from './model/guideEditing';
import { SheetWorkspace } from './drawing/SheetWorkspace';
import { SelectionDialog } from './ui/SelectionDialog';
import { SectionDrawing } from './drawing/SectionDrawing';
import { ActivityHistory } from './ui/ActivityHistory';
import { useActivityHistory } from './ui/useActivityHistory';
import type { Activity, OperationContext, SelectionContext } from './model/activity';
import { useWorkspaceViews } from './ui/WorkspaceViews';
import { ModelMaterials, type MaterialChange } from './ui/MaterialSurface';
import { isPointDimension, dimensionEnvelope, type PointDimension } from './model/project';
import { PaintPanel } from './ui/PaintPanel';
import { LightPanel, useLightWorkspace } from './ui/LightPanel';
import { faceMaterialBody, paintSurface, type PaintScope } from './model/faceMaterials';
import { TexturePanel } from './ui/TexturePanel';
import {
  hasTexture,
  placeMaterial,
  varyTextures,
  type TextureVariation,
} from './model/textureVariation';
import { ContextActions, organizeActions, type QuickAction } from './ui/ContextActions';
import { CommandSearch } from './ui/CommandSearch';
import type { Command } from './ui/commands';
import { ToolContext } from './ui/ToolContext';
import { HoldSelection } from './ui/HoldSelection';
import { RepeatAction } from './ui/RepeatAction';
import { DistributionDialog } from './ui/DistributionDialog';
import {
  applyDistribution,
  distributionMembers,
  matchingDistribution,
  newDistribution,
} from './model/distribution';
import type { Distribution } from './model/distributionSchema';
import { repeatTranslation } from './model/repeat';
import { OverlapPicker, type PickCandidate } from './ui/OverlapPicker';
import {
  defaultAppearance,
  findPreset,
  type TexturePlacement,
  type Appearance,
} from './model/materials';
import { CabinetBuilder } from './ui/CabinetBuilder';
import { insertCabinet } from './model/cabinet';
import { OpeningBuilder } from './ui/OpeningBuilder';
import { insertDoor, insertWindow, openingCutterBody } from './model/openings';
import { InteriorLibraryDialog } from './ui/InteriorLibraryDialog';
import { DynamicComponentPanel } from './ui/DynamicComponentPanel';
import { findParametricGroup, updateParametricGroup } from './model/dynamicComponents';
import { useRenderJob } from './render/useRenderJob';
import { RenderJobCard } from './ui/RenderJobCard';
import { dimensionBodyIds, pointDimensionGeometry } from './model/dimensions';
import { flushSync } from 'react-dom';
import {
  lazy,
  Suspense,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  Eye,
  EyeOff,
  Ghost,
  UnlockKeyhole,
  ScanLine,
  ImagePlus,
  Focus,
  ArrowDownToLine,
  Eraser,
  Paintbrush,
  ArrowLeftRight,
  ArrowUpFromLine,
  Box,
  Check,
  CircleHelp,
  Camera,
  Circle,
  Scissors,
  Slice,
  Copy,
  Download,
  FilePlus2,
  FolderOpen,
  LibraryBig,
  GitCompareArrows,
  Grid2X2,
  Hand,
  Layers2,
  Link2,
  LockKeyhole,
  Maximize,
  Minimize,
  MoreHorizontal,
  Settings2,
  Share2,
  Search,
  MousePointer2,
  Move3D,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Redo2,
  Ruler,
  Pencil,
  Merge,
  Crosshair,
  RotateCw,
  Square,
  SquareDashed,
  Trash2,
  Undo2,
  X,
  XCircle,
  CheckCircle2,
  LoaderCircle,
} from 'lucide-react';
import {
  bodyLocked,
  groupAncestors,
  groupContains,
  groupAroundBody,
  groupBodies,
  groupPath,
  reparentGroup,
  dissolveGroup,
  translateSelection,
  moveInTree,
  type TreeMove,
} from './model/groups';
import { useEdgeDetailPreview } from './ui/useEdgeDetailPreview';
import { EdgeDetailPanel } from './ui/EdgeDetailPanel';
import type { BodyMesh, EdgeDetailTarget, SplitResult } from './cad/protocol';
import { GroupActions } from './ui/GroupActions';
import { Viewport, type CameraCommand, type Tool } from './viewport/Viewport';
import { RenderStage } from './render/RenderStage';
import { renderDefaults } from './render/scene';
import { DrawingWorkspace } from './drawing/DrawingWorkspace';
import { ToolRail } from './ui/ToolRail';
import { ModelBrowser } from './ui/ModelBrowser';
import { InlineName } from './ui/InlineName';
import type { ToolDock } from './ui/ToolRail';
import { removeSelection, selectionUnit, inAssembly } from './model/selection';
import { asComponent, uniqueComponents } from './model/components';
import { PartsWorkspace } from './ui/PartsWorkspace';
import { QuantityProperties } from './ui/QuantityProperties';
import { useEditor } from './useEditor';
import {
  bounds,
  cabinetProject,
  dimensionValue,
  freshProject,
  makeBody,
  makePolygonBody,
  makeProfileBody,
  mergeBodies,
  parseProject,
  featureIsSolid,
  uid,
  type Anchor,
  type Guide,
  type WorkPlane,
  type Axis,
  type Body,
  type FaceRef,
  type Vec3,
  type View,
} from './model/project';
import { formatLength, parseLength } from './model/units';
import { addBodyDimensions } from './model/dimensions';
import { downloadFile, safeFilename } from './storage/projects';
import type { FaceTarget, FaceSpan } from './cad/protocol';
import {
  extrusionDistance,
  distanceToSize,
  transferExtrusionValue,
  inputNumber,
  type ExtrusionMode,
} from './model/extrusion';
import { ObjectTree } from './ui/ObjectTree';
import { ObjectActions } from './ui/ObjectActions';
import {
  bodyVisible,
  moveToOrigin,
  bodiesCenter,
  rotationAngle,
  applyRotation,
  applyMirror,
  requireMovable,
  type MirrorAxis,
  type Rotation,
} from './model/transforms';
import { RotationPanel } from './ui/RotationPanel';
import { useOffsetOutline } from './ui/useOffsetOutline';
import { DynamicInput, type NumericField } from './ui/DynamicInput';
import {
  penTravelDirection,
  penPointAtLength,
  penAngle,
  penAngleDirection,
  type PenRotation,
} from './model/penInput';
import { CommitCheckbox } from './ui/CommitCheckbox';
import { BooleanPanel, ShapeProperties, type Operation } from './ui/ModelingPanel';
import { applyBoolean, type BooleanOperation } from './model/operations';
import {
  sketchFrame as createSketchFrame,
  toUV,
  fromUV,
  frameV,
  cross,
  type SketchFrame,
  type Profile,
} from './model/sketch';
import {
  angleBetween,
  guidePoints,
  guideMeasurement,
  guideVector,
  guidePlaneNormal,
  guideDirection,
  parseAngle,
  resolveAnchor,
} from './model/guides';
import {
  add,
  sub,
  scale as scaleVector,
  unit,
  dot,
  axisVector,
  planeForDirection,
} from './model/geometry';
import type { ReferencePoint } from './model/snap';
import type { Gesture } from './viewport/types';
import type { BoundaryTarget } from './cad/protocol';

const faceNames: Record<FaceRef, string> = {
  'x:min': 'Vasen pinta',
  'x:max': 'Oikea pinta',
  'y:min': 'Etupinta',
  'y:max': 'Takapinta',
  'z:min': 'Alapinta',
  'z:max': 'Yläpinta',
};
const RevisionReview = lazy(() => import('./ui/RevisionReview'));
const ToolGuide = lazy(() => import('./ui/guides/ToolGuide'));

const tools: { id: Tool; label: string; icon: ReactNode; shortcut: string }[] = [
  { id: 'knife', label: 'Veitsi', icon: <Slice />, shortcut: 'N' },
  { id: 'paint', label: 'Maalipensseli', icon: <Paintbrush />, shortcut: 'P' },
  { id: 'select', label: 'Valitse', icon: <MousePointer2 />, shortcut: 'V' },
  { id: 'rectangle', label: 'Suorakulmio', icon: <Square />, shortcut: 'S' },
  { id: 'circle', label: 'Ympyrä', icon: <Circle />, shortcut: 'C' },
  { id: 'scale', label: 'Skaalaa', icon: <ScalingIcon />, shortcut: 'L' },
  { id: 'rotate', label: 'Kierrä', icon: <RotateCw />, shortcut: 'R' },
  { id: 'detail', label: 'Reunat', icon: <SquareDashed />, shortcut: 'F' },
  { id: 'offset', label: 'Offset', icon: <SquareDashed />, shortcut: 'O' },
  {
    id: 'extrude',
    label: 'Push / pull',
    icon: <ArrowUpFromLine />,
    shortcut: 'E',
  },
  { id: 'move', label: 'Siirrä', icon: <Move3D />, shortcut: 'M' },
  { id: 'pen', label: 'Kynä', icon: <Pencil />, shortcut: 'K' },
  { id: 'erase', label: 'Kumita', icon: <Eraser />, shortcut: 'U' },
  { id: 'boolean', label: 'Muotoile', icon: <Scissors />, shortcut: 'B' },
  { id: 'measure', label: 'Mittatyökalu', icon: <Ruler />, shortcut: 'T' },
  { id: 'navigate', label: 'Navigoi', icon: <Hand />, shortcut: '' },
];
const toolOrder: Tool[] = [
  'select',
  'extrude',
  'pen',
  'erase',
  'move',
  'rotate',
  'scale',
  'offset',
  'detail',
  'paint',
  'boolean',
  'knife',
  'measure',
  'navigate',
  'rectangle',
  'circle',
];
tools.sort((a, b) => toolOrder.indexOf(a.id) - toolOrder.indexOf(b.id));
const instructions: Record<Tool, string> = {
  scale:
    'L · Vedä kulmakahvasta tasaisesti tai sivukahvasta yhdellä akselilla. X/Y/Z valitsee akselin. Kirjoita kerroin tai tavoitemitta. Enter tai vapautus hyväksyy, Esc peruu.',
  knife:
    'Piirrä leikkaus nykyisestä näkymästä. Valitse sitten pala: poista tai murenna ja heitä. Leikkaa jatkaa viiltoa. Esc peruu reitin; seuraava Esc päättää työkalun.',
  paint:
    'P · Valitse materiaali ja napsauta osia maalataksesi. Kohdevalinta kertoo, maalataanko koko valinta. Esc päättää.',
  detail:
    'F · Napsauta reunat tai vedä reunasta säätääksesi kokoa. Kirjoita tarkka mitta. Vapautus tai Enter hyväksyy, Esc peruu.',
  erase:
    'U · Osoita pintojen välistä jakoviivaa. Korostetut tasopinnat yhdistyvät klikkauksella. Kulmat ja aukot säilyvät.',
  rotate:
    'R · Poimi kiertopiste tai reuna. Vedä rengasta tai anna kulma. X/Y/Z valitsee akselin; veto tarttuu 5° välein. Shift kiertää vapaasti. Esc peruu toiminnon; seuraava Esc päättää työkalun.',
  offset:
    'O · Osoita pintaa ja liikuta hiirtä tai vedä pinnasta. Kirjoita tarkka mitta. Klikkaus, vapautus tai Enter hyväksyy. Esc peruu.',
  select:
    'Klikkaus valitsee osan. Veto vasemmalta oikealle valitsee kokonaan sisällä olevat osat, oikealta vasemmalle kaikki alueeseen osuvat. Shift lisää valintaan. M siirtää; tuplaklikkaus avaa osan.',
  rectangle:
    'Klikkaa alkukulmaa, siirrä osoitinta ja klikkaa vastakulmaa. X/Y/Z vaihtaa piirtotasoa. Myös veto tai numerosarja → Tab toimii. Enter hyväksyy.',
  circle:
    'C · Klikkaa keskipistettä ja sitten reunaa tai vedä säde. Kirjoita halkaisija, Tab vaihtaa kenttää. Enter hyväksyy.',
  boolean:
    'Valitse kohteet ja työstökappaleet. Tab vaihtaa valintaryhmää. Vaihda keskenään kääntää leikkauksen suunnan.',
  extrude:
    'E · Shift poimii tavoitemitan pisteestä, reunasta, apuviivasta tai pinnasta. Kirjoitettu mitta ohittaa tartunnan. Enter tai klikkaus hyväksyy.',
  move: 'Korostus näyttää siirrettävät osat. Vedä valitusta osasta; Shift-klikkaus muuttaa valintaa. Tyhjästä veto valitsee laatikolla. X/Y/Z lukitsee akselin, Ctrl vaihtaa kopioinnin.',
  pen: 'Osoita suunta ja kirjoita viivan pituus. + jatkaa osoitettuun suuntaan, − vastakkaiseen. Enter lisää pisteen. Tab vie X/Y/Z-siirtymiin. Shift lukitsee suunnan ja poimii viitepituuden.',
  measure:
    'Vedä verteksistä tai reunasta. X/Y/Z lukitsee siirtosuunnan. Esc peruu toiminnon; seuraava Esc päättää työkalun. R aloittaa hiirellä kierron 22,5° välein, Shift+R vapaasti.',
  navigate: 'Vedä yhdellä sormella kiertääksesi. Kahdella sormella panoroit ja zoomaat.',
};
type Fields = {
  factor: string;
  remaining: string;
  thickness: string;
  width: string;
  depth: string;
  height: string;
  x: string;
  y: string;
  z: string;
  length: string;
  angle: string;
  offset: string;
};
const defaults: Fields = {
  factor: '1',
  remaining: '0',
  thickness: '0',
  width: '600',
  depth: '400',
  height: '18',
  x: '0',
  y: '0',
  z: '0',
  length: '100',
  angle: '0',
  offset: '0',
};

function IconButton({
  children,
  label,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      {...props}
      className={`icon-button ${props.className ?? ''}`}
      aria-label={label}
      title={label}
    >
      {children}
      <span className="icon-button-label">{label}</span>
    </button>
  );
}
export default function App() {
  const editor = useEditor();
  const cloud = useCloud(editor.project, editor.flushSave);
  const { project, busy, ready } = editor;
  const measureMemory = useMeasureMemory(project.id);
  const liveProject = useRef({ project, busy });
  liveProject.current = { project, busy };
  const [newPartId, setNewPartId] = useState<string>();
  const [selected, setSelected] = useState<string>();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [moveHovered, setMoveHovered] = useState<string>();
  const [selectionHovered, setSelectionHovered] = useState<string>();
  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const [isolated, setIsolated] = useState<{ projectId: string; excluded: Set<string> }>();
  const [drawingSheetOpen, setDrawingSheetOpen] = useState(false);
  const [drawingSectionId, setDrawingSectionId] = useState<string>();
  const [drawingView, setDrawingView] = useState<DrawingView>('front');
  const [drawingScopeOverride, setDrawingScopeOverride] = useState<DrawingScope>();
  const [multiSelect, setMultiSelect] = useState(false);
  const [selectedGroupId, setSelectedGroupId] = useState<string>();
  const [measureMode, setMeasureMode] = useState<MeasureMode>('guide');
  const [measureStart, setMeasureStart] = useState<Pick<Guide, 'anchor' | 'plane'>>();
  const [markupDraft, setMarkupDraft] = useState<Markup>();
  const [markupAppearance, setMarkupAppearance] = useState<Markup>();
  const [markupFocus, setMarkupFocus] = useState<{ id: string; serial: number }>();
  const [selectedMarkupIds, setSelectedMarkupIds] = useState<string[]>([]);
  const selectedMarkup =
    selectedMarkupIds.length === 1
      ? project.annotations?.find((m) => m.id === selectedMarkupIds[0])
      : undefined;
  const [areaName, setAreaName] = useState('Pinta-alue 1');
  const [areaColor, setAreaColor] = useState('#428a83');
  const [noteText, setNoteText] = useState('Huomautus');
  const [noteLeader, setNoteLeader] = useState(true);
  const [markupCommand, setMarkupCommand] = useState<{ id: number; action: 'finish' | 'back' }>();
  const markupStyle = useMemo(
    () => ({
      area: { name: areaName.trim() || 'Pinta-alue', color: areaColor },
      highlight: {
        name: 'Korostusalue',
        color: '#b18b35',
        lineStyle: 'solid' as const,
        lineWidth: 2,
        fillOpacity: 0,
      },
      note: {
        text: noteText.trim() || 'Huomautus',
        leader: noteLeader,
        color: '#fff2ce',
        textColor: '#263c36',
        shape: 'rounded' as const,
        fontSize: 14,
        bold: false,
      },
    }),
    [areaName, areaColor, noteText, noteLeader],
  );
  const visibleMarkups = useMemo(
    () =>
      project.settings.markupsHidden ? [] : (project.annotations ?? []).filter((m) => !m.hidden),
    [project.annotations, project.settings.markupsHidden],
  );
  const displayedMarkupDraft = useMemo(
    () =>
      (markupAppearance && !project.settings.markupsHidden ? markupAppearance : undefined) ??
      (markupDraft && !(project.annotations ?? []).some((m) => m.id === markupDraft.id)
        ? ({
            ...markupDraft,
            ...markupStyle[markupDraft.kind],
          } as Markup)
        : markupDraft),
    [
      markupAppearance,
      markupDraft,
      markupStyle,
      project.annotations,
      project.settings.markupsHidden,
    ],
  );
  const [dimensionDraft, setDimensionDraft] = useState<PointDimension>();
  const [measureMenu, setMeasureMenu] = useState(false);
  const [guidePointEdit, setGuidePointEdit] = useState<GuideEndpoint>();
  const [guidePointMenu, setGuidePointMenu] = useState<{
    x: number;
    y: number;
    targets: GuideEndpoint[];
  }>();
  const [reference, setReference] = useState<ReferencePoint>();
  const [pickReference, setPickReference] = useState(false);
  const [epoch, setEpoch] = useState(0);
  const [scalingDraft, setScalingDraft] = useState<Scaling>();
  const scalingRef = useRef<Scaling | undefined>(undefined);
  const [scaleInput, setScaleInput] = useState<'factor' | 'x' | 'y' | 'z'>('factor');
  const scaleInputRef = useRef<'factor' | 'x' | 'y' | 'z'>('factor');
  const [rotationDraft, setRotationDraft] = useState<Omit<Rotation, 'angle'>>();
  const rotationRef = useRef<Omit<Rotation, 'angle'> | undefined>(undefined);
  const [popup, setPopup] = useState<[number, number]>();
  const [knifeMode, setKnifeMode] = useState<'line' | 'polyline' | 'curve' | 'free'>('line');
  const [knifePicking, setKnifePicking] = useState(false);
  const [knifeImpactPicking, setKnifeImpactPicking] = useState(false);
  const [knifeDirection, setKnifeDirection] = useState<Vec3>([0, 1, 0]);
  const [knifeUnique, setKnifeUnique] = useState(false);
  const [knifeCommand, setKnifeCommand] = useState<{ id: number; action: 'finish' | 'clear' }>();
  const [penMode, setPenMode] = useState<'line' | 'bezier'>('line');
  const [bezierStyle, setBezierStyle] = useState<'smooth' | 'bezier'>('smooth');
  const [alignmentDraft, setAlignmentDraft] = useState<{
    ids: string[];
    targetId?: string;
    revision: number;
  }>();
  const [alignmentOffset, setAlignmentOffset] = useState<Vec3>();
  const [revolveOpen, setRevolveOpen] = useState(false);
  const [revolveEditingId, setRevolveEditingId] = useState<string>();
  const [revolvePicking, setRevolvePicking] = useState<AxisPicker>();
  const [revolutionAxis, setRevolutionAxis] = useState<{ origin: Vec3; direction: Vec3 }>();
  useEffect(() => {
    if (alignmentDraft && alignmentDraft.revision !== editor.revision()) {
      setAlignmentDraft(undefined);
      setAlignmentOffset(undefined);
    }
  }, [project]);
  const [sweepOpen, setSweepOpen] = useState(false);
  const [loftOpen, setLoftOpen] = useState(false);
  const [surfaceLevelsOpen, setSurfaceLevelsOpen] = useState(false);
  const LoftPanel = sweepOpen ? SweepPanel : ThroughShapesPanel;
  const [geometryBodyId, setGeometryBodyId] = useState<string>();
  const geometryBody = project.bodies.find((b) => b.id === geometryBodyId);
  const [geometrySelection, setGeometrySelection] = useState<GeometrySelection>('points');
  const [geometryStage, setGeometryStage] = useState<GeometryStageProps>();
  const [surfaceSource, setSurfaceSource] = useState<{ body: Body; projectId: string }>();
  const [fractureSource, setFractureSource] = useState<{
    body: Body;
    mesh: BodyMesh;
    projectId: string;
    launchDirection?: Vec3;
    impact?: { point: Vec3; normal: Vec3 };
  }>();
  const geometrySession = useRef<GeometrySession | undefined>(undefined);
  const [geometryNextTool, setGeometryNextTool] = useState<Tool>();
  const [geometryClosing, setGeometryClosing] = useState(false);
  const geometryPreviousEdit = useRef<string | undefined>(undefined);
  const [levelEditingId, setLevelEditingId] = useState<string>();
  const [loftIds, setLoftIds] = useState<string[]>([]);
  const [loftPreview, setLoftPreview] = useState<import('./cad/protocol').EdgeDetailResult>();
  const [penRotation, setPenRotation] = useState<PenRotation>();
  const penRotationRef = useRef<PenRotation>(undefined);
  const changePenRotation = (value?: PenRotation) => {
    penRotationRef.current = value;
    setPenRotation(value);
  };
  const [penPoints, setPenPoints] = useState<Vec3[]>([]);
  const penRef = useRef<Vec3[]>([]);
  const penSplitRequest = useRef(0);
  const [penHover, setPenHover] = useState<Vec3>();
  const [penConstraint, setPenConstraint] = useState<Vec3>();
  const constraintRef = useRef<Vec3 | undefined>(undefined);
  const penPointerRef = useRef<Vec3 | undefined>(undefined);
  const penDirectionRef = useRef<Vec3 | undefined>(undefined);
  const penLengthDirectionRef = useRef<Vec3 | undefined>(undefined);
  const [penInputAxis, setPenInputAxis] = useState<Axis>('x');
  const [constraintReset, setConstraintReset] = useState(0);
  const [faceTarget, setFaceTarget] = useState<FaceTarget>();
  const faceRef = useRef<FaceTarget | undefined>(undefined);
  const [faceSpan, setFaceSpan] = useState<FaceSpan>();
  const spanRef = useRef<FaceSpan | undefined>(undefined);
  const spanRequest = useRef(0);
  const [spanError, setSpanError] = useState('');
  const [spanLoading, setSpanLoading] = useState(false);
  const [extrusionMode, setExtrusionMode] = useState<ExtrusionMode>('height');
  const extrusionModeRef = useRef<ExtrusionMode>('height');
  const dragDirection = useRef(1);
  const [selectedDimensionIds, setSelectedDimensionIds] = useState<string[]>([]);
  const [annotationFocus, setAnnotationFocus] = useState(0);
  const selectedDimensionSet = useMemo(() => new Set(selectedDimensionIds), [selectedDimensionIds]);
  const selectedDimension =
    selectedDimensionIds.length === 1
      ? project.dimensions.find((d) => d.id === selectedDimensionIds[0])
      : undefined;
  const [selectedGuideIds, setSelectedGuideIds] = useState<string[]>([]);
  const selectedGuideId = selectedGuideIds.length === 1 ? selectedGuideIds[0] : undefined;
  const setSelectedGuideId = (id?: string) => setSelectedGuideIds(id ? [id] : []);
  const selectedGuideSet = useMemo(() => new Set(selectedGuideIds), [selectedGuideIds]);
  useEffect(() => {
    const existing = new Set(project.dimensions.map((d) => d.id));
    setSelectedDimensionIds((ids) =>
      ids.every((id) => existing.has(id)) ? ids : ids.filter((id) => existing.has(id)),
    );
  }, [project.dimensions]);
  useEffect(() => {
    const existing = new Set(project.guides.map((g) => g.id));
    setSelectedGuideIds((ids) =>
      ids.every((id) => existing.has(id)) ? ids : ids.filter((id) => existing.has(id)),
    );
  }, [project.guides]);
  useEffect(() => {
    const existing = new Set(project.annotations?.map((m) => m.id));
    setSelectedMarkupIds((ids) =>
      ids.every((id) => existing.has(id)) ? ids : ids.filter((id) => existing.has(id)),
    );
  }, [project.annotations]);
  const selectedAnnotationsHidden = [
    ...project.dimensions.filter((d) => selectedDimensionSet.has(d.id)),
    ...project.guides.filter((g) => selectedGuideSet.has(g.id)),
  ].every((a) => a.hidden);

  const [freeRotate, setFreeRotate] = useState(false);
  const [guideRotationStep, setGuideRotationStep] = useState(22.5);
  const [shapeFrame, setShapeFrame] = useState<SketchFrame>();
  const shapeFrameRef = useRef<SketchFrame | undefined>(undefined);
  const rectangleGestureRef = useRef<
    Extract<Gesture, { type: 'profile' | 'rectangle' }> | undefined
  >(undefined);
  const [sketchTarget, setSketchTarget] = useState<FaceTarget>();
  const sketchTargetRef = useRef<FaceTarget | undefined>(undefined);
  const [detailTarget, setDetailTarget] = useState<EdgeDetailTarget>();
  const detailDragBefore = useRef<
    | {
        target?: EdgeDetailTarget;
        size: string;
        locked: boolean;
        selected?: string;
        selectedIds: string[];
        awaiting: boolean;
      }
    | undefined
  >(undefined);
  const [detailOperation, setDetailOperation] = useState<'fillet' | 'chamfer'>('fillet');
  const [surfaceMode, setSurfaceMode] = useState<'new' | 'region'>('new');
  const [editingBodyId, setEditingBodyId] = useState<string>();
  const [editNotice, setEditNotice] = useState<{ x?: number; y?: number }>();
  const gestureActive = useRef(false);
  const [shapeKind, setShapeKind] = useState<'circle' | 'ellipse' | 'polygon' | 'sphere'>('circle');
  const [rectangleOrigin, setRectangleOrigin] = useState<'corner' | 'center'>('corner');
  const moveRawDelta = useRef<Vec3>([0, 0, 0]);
  const [shapeSides, setShapeSides] = useState(6);
  const [roundSides, setRoundSides] = useState<number>();
  const [shapePurpose, setShapePurpose] = useState<Body['purpose']>('model');
  const [shapeName, setShapeName] = useState('');
  const [booleanOperation, setBooleanOperation] = useState<BooleanOperation>('cut');
  const [booleanTargets, setBooleanTargets] = useState<string[]>([]);
  const [booleanTools, setBooleanTools] = useState<string[]>([]);
  const [booleanActive, setBooleanActive] = useState<'targets' | 'tools'>('targets');
  const [booleanLinkPrompt, setBooleanLinkPrompt] = useState(false);
  const [keepTools, setKeepTools] = useState(true);
  const [pickDepth, setPickDepth] = useState(false);
  const [copyMove, setCopyMove] = useState(false);
  const [moveInputAxis, setMoveInputAxis] = useState<Axis>();
  const [moveDirection, setMoveDirection] = useState<Vec3>();
  const moveTravelRef = useRef<Vec3 | undefined>(undefined);
  const [repeatStep, setRepeatStep] = useState<{
    revision: number;
    ids: string[];
    groupId?: string;
    offset: Vec3;
    copy: boolean;
  }>();
  const [repeatCount, setRepeatCount] = useState('1');
  const [distributionDraft, setDistributionDraft] = useState<{
    series: Distribution;
    selection: string[];
    revision: number;
    editing: boolean;
    groupId?: string;
  }>();
  const copyMoveRef = useRef(false);
  const pickedFaceRef = useRef<{ bodyId: string; face: FaceRef } | undefined>(undefined);
  const hoveredFaceRef = useRef<FaceTarget | undefined>(undefined);
  const hoverRef = useRef<Vec3 | undefined>(undefined);
  const [guideDraft, setGuideDraft] = useState<{
    anchor: Anchor;
    plane: WorkPlane;
    endAnchor?: Anchor;
    id?: string;
    direction?: Vec3;
    offset?: Vec3;
    xray?: boolean;
    edgeLength?: number;
    offsetDirection?: Vec3;
  }>();
  const guideRef = useRef<typeof guideDraft>(undefined);
  const lockRef = useRef(new Set<string>());
  const [locked, setLocked] = useState(new Set<string>());
  const committing = useRef(false);
  const [selectedFace, setSelectedFace] = useState<FaceRef>();
  const [tool, setTool] = useState<Tool>('select');
  const markupMode = tool === 'measure' && ['area', 'note', 'highlight'].includes(measureMode);

  const [renderOpen, setRenderOpen] = useState(false);
  const [selectedPointId, setSelectedPointId] = useState('');
  const [partsOpen, setPartsOpen] = useState(false);
  const [partsInitialTab, setPartsInitialTab] = useState<'exploded' | 'quantities'>('exploded');
  const [groupMove, setGroupMove] = useState<TreeMove>();
  const [groupDestination, setGroupDestination] = useState('');
  const [openingDraft, setOpeningDraft] = useState<{
    profile: Body;
    lastProfile: Body;
    pattern: OpeningPattern;
    validPattern: OpeningPattern;
    normal: Vec3;
    meshes: import('./cad/protocol').BodyMesh[];
    cutters: import('./cad/protocol').BodyMesh[];
    candidates: Body[];
    transient?: boolean;
    pending?: boolean;
    error?: string;
    requestedTargets?: string[];
    bodies: Body[];
    affected: string[];
    included: string[];
    revision: number;
    keep: boolean;
    unique?: boolean;
  }>();
  const [openingBusy, setOpeningBusy] = useState(false);
  const [repeatOpening, setRepeatOpening] = useState<{
    profile: Body;
    targetIds: string[];
    pattern: OpeningPattern;
    revision: number;
  }>();
  const [surfaceSplitDraft, setSurfaceSplitDraft] = useState<{
    profile: Body;
    results: SplitResult[];
    included: string[];
    revision: number;
    unique?: boolean;
  }>();
  const openingRequest = useRef(0);
  const [actionMenu, setActionMenu] = useState<{
    x: number;
    y: number;
    candidates?: PickCandidate[];
    visibilityOnly?: boolean;
  }>();
  const [commandOpen, setCommandOpen] = useState(false);
  const [pickOthers, setPickOthers] = useState(false);
  const [pickList, setPickList] = useState<{ x: number; y: number; candidates: PickCandidate[] }>();
  const [pickHovered, setPickHovered] = useState<string>();
  const [brush, setBrush] = useState({
    appearance: defaultAppearance('paint-solid'),
    color: '#ffffff',
  });
  const [paintAll, setPaintAll] = useState(true);
  const [paintLinked, setPaintLinked] = useState(true);
  const [lightLinked, setLightLinked] = useState(false);
  const [paintMode, setPaintMode] = useState<'paint' | 'texture' | 'layers' | 'decals' | 'light'>(
    'paint',
  );
  const [layerKind, setLayerKind] = useState<SurfaceLayer['kind']>('dust');
  const [layerTarget, setLayerTarget] = useState<{ id: string; face?: number }>();
  const [layerPlacing, setLayerPlacing] = useState<false | 'new' | string>(false);
  const [decalDraft, setDecalDraft] = useState(() => newSurfaceLayer('decal'));
  const pendingDecalAssets = useRef<Record<string, TextureAsset>>({});
  const layerEdits = useRef<Promise<unknown>>(Promise.resolve());
  const pendingLayerEdits = useRef(0);
  const [wearBrush, setWearBrush] = useState<{
    layerId?: string;
    radius: number;
    strength: number;
    hardness: number;
    erase: boolean;
  }>({ radius: 15, strength: 1, hardness: 0.7, erase: false });
  const [paintScope, setPaintScope] = useState<PaintScope>('body');
  const [paintPick, setPaintPick] = useState(false);
  const [sampledBrush, setSampledBrush] = useState(false);
  const [textureDraft, setTextureDraft] = useState<{ id: string; texture: TexturePlacement }>();
  const textureDraftRef = useRef<typeof textureDraft>(undefined);
  const [openedAssembly, setOpenedAssembly] = useState<string>();
  const [mode, setMode] = useState<'model' | 'drawing'>('model');
  const motion = useMotionWorkspace(project, selectedIds, busy, editor.transact);
  const animation = useAnimationWorkspace(
    project,
    editor.meshes,
    busy,
    editor.transact,
    selectedIds,
    selectedGroupId,
  );
  const transformBodies = animation.open ? animation.posed.bodies : project.bodies;
  useEffect(() => {
    if (renderOpen || partsOpen || mode !== 'model') {
      motion.close();
      animation.close();
    }
  }, [renderOpen, partsOpen, mode]);
  const geometryActive =
    !!geometryBody &&
    mode === 'model' &&
    !renderOpen &&
    !partsOpen &&
    !loftOpen &&
    ['select', 'move', 'rotate', 'scale'].includes(tool);
  const colorContext = `${selectedIds.join(',')}:${selected}:${tool}:${mode}:${renderOpen}:${editingBodyId}:${openedAssembly}`;
  const [colorDraft, setColorDraft] = useState<{
    value: ColorPreview;
    project: typeof project;
    context: string;
  }>();
  const colorPreview =
    colorDraft?.project === project && colorDraft.context === colorContext
      ? colorDraft.value
      : undefined;
  useEffect(() => {
    setColorDraft((draft) =>
      draft && (draft.project !== project || draft.context !== colorContext) ? undefined : draft,
    );
  }, [project, colorContext]);
  const previewColor = (ids: string[], color?: string) => {
    setColorDraft(
      color
        ? {
            value: { ids: colorPreviewTargets(project.bodies, project.groups, ids), color },
            project,
            context: colorContext,
          }
        : undefined,
    );
  };
  const actionContext: SelectionContext = {
    ids: loftOpen ? loftIds : selectedIds,
    guideIds: loftOpen ? [] : selectedGuideIds,
    dimensionIds: loftOpen ? [] : selectedDimensionIds,
    markupIds: loftOpen ? [] : selectedMarkupIds,
    primary: loftOpen ? loftIds[0] : selected,
    groupId: loftOpen ? undefined : selectedGroupId,
    editingBodyId,
    openedAssembly,
  };
  editor.setActionContext(actionContext);
  const activityHistory = useActivityHistory(project.id, ready, editor.activity);
  useEffect(() => setMoveHovered(undefined), [tool, selectedIds]);
  const [dock, setDock] = useState<ToolDock>(() => {
    const saved = localStorage.getItem('nivo-tool-dock');
    return ['left', 'right', 'top', 'bottom'].includes(saved ?? '') ? (saved as ToolDock) : 'left';
  });
  const [cabinetOpen, setCabinetOpen] = useState(false);
  const [openingOpen, setOpeningOpen] = useState(false);
  const [interiorOpen, setInteriorOpen] = useState(false);
  const renderJob = useRenderJob(cloud.media.save);
  const [captureFormat, setCaptureFormat] = useState<CaptureFormat>('screen');
  const [modelFov, setModelFov] = useState(defaultModelFov);
  const captureModel = useRef<((format?: CaptureFormat) => Promise<Blob>) | undefined>(undefined);
  const previewAnnotationColor = useRef<PreviewAnnotationColor>(undefined);
  const [capturingModel, setCapturingModel] = useState(false);
  const saveModelImage = async () => {
    if (!captureModel.current || capturingModel || busy) return;
    setCapturingModel(true);
    try {
      const image = await captureModel.current(captureFormat);
      const suffix =
        captureFormat === 'screen'
          ? 'nakyma'
          : captureFormat === 'a3-portrait'
            ? 'a3-pysty'
            : 'a3-vaaka';
      const filename = `${safeFilename(project.name)}-${suffix}.png`;
      downloadFile(image, filename, 'image/png');
      cloud.media.save?.(image, filename);
      editor.setMessage('Mallinnusnäkymä tallennettu PNG-kuvaksi.');
    } catch (error) {
      editor.setError(error instanceof Error ? error.message : 'Kuvan tallentaminen epäonnistui.');
    } finally {
      setCapturingModel(false);
    }
  };
  const displayIds = editingBodyId ? [editingBodyId] : selectedIds;
  const [displayPreview, setDisplayPreview] = useState<Project['settings']['modelDisplay']>();
  useEffect(() => {
    setDisplayPreview(undefined);
  }, [project.settings.modelDisplay, displayIds.join(',')]);
  const changeDisplay = (value: DisplayMode) => {
    if (busy) return;
    const next = setModelDisplay(project, value, displayIds);
    setDisplayPreview(undefined);
    if (next !== project)
      void editor.transact(
        next,
        `${displayLabels[value]} · ${displayIds.length ? `${displayIds.length} valittua osaa` : 'koko näkymä'}.`,
      );
  };
  const [fields, setFields] = useState<Fields>(defaults);
  const fieldsRef = useRef(fields);
  const constructionLine =
    shapePurpose === 'construction' &&
    (() => {
      try {
        return parseLength(fields.thickness, true, true) === 0;
      } catch {
        return false;
      }
    })();
  const [draftId, setDraftId] = useState<string>(uid);
  const [axis, setAxis] = useState<Axis>();
  const [gridSnap, setGridSnap] = useState(true);
  const [snapLabel, setSnapLabel] = useState('Ruudukko · 10 mm');
  useEffect(() => {
    setSnapLabel(gridSnap ? `Ruudukko · ${project.settings.gridStep ?? 10} mm` : 'Vapaa tartunta');
  }, [gridSnap, project.settings.gridStep]);
  const [projection, setProjection] = useState<'perspective' | 'orthographic'>('perspective');
  const [view, setView] = useState<View>();
  const [cameraCommand, setCameraCommand] = useState<CameraCommand>();
  const compact = useMobileWorkspace();
  const [desktopPanelOpen, setDesktopPanelOpen] = useState(true);
  const [mobilePanelOpen, setMobilePanelOpen] = useState(false);
  const panelOpen = compact ? mobilePanelOpen : desktopPanelOpen;
  const setPanelOpen = compact ? setMobilePanelOpen : setDesktopPanelOpen;
  const [touchReview, setTouchReview] = useState(false);
  const [viewMenuOpen, setViewMenuOpen] = useState(false);
  const [mobileStart, setMobileStart] = useState(
    () =>
      compact &&
      matchMedia('(any-pointer: coarse)').matches &&
      localStorage.getItem('nivo-mobile-start') !== 'off' &&
      !matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches &&
      !(navigator as Navigator & { standalone?: boolean }).standalone,
  );
  const fullscreenSupported = !!document.fullscreenEnabled;
  const [help, setHelp] = useState(false);
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  const { fullscreen, escapeCaptured, toggleFullscreen } = useFullscreen(editor.setError);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [revisionsOpen, setRevisionsOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [libraryRevision, setLibraryRevision] = useState(0);
  const [exportOpen, setExportOpen] = useState<boolean | 'lod'>(false);
  const importMode = useRef<'open' | 'add'>('open');
  const [importFiles, setImportFiles] = useState<File[]>();
  const [savePartName, setSavePartName] = useState<string>();
  const [linkDialog, setLinkDialog] = useState(false);
  const [linkSourceId, setLinkSourceId] = useState('');
  useEffect(() => {
    if (!headerMenuOpen) return;
    const outside = (event: PointerEvent) => {
      if (!(event.target as HTMLElement).closest('#header-controls, .header-menu-toggle'))
        setHeaderMenuOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setHeaderMenuOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [headerMenuOpen]);
  const [tab, setTab] = useState<'objects' | 'dimensions' | 'guides' | 'markups'>('objects');
  const treeExpansion = useTreeExpansion(
    project.id,
    project.bodies,
    project.groups,
    selectedIds,
    selected,
    selectedGroupId,
  );
  useEffect(() => {
    if (treeExpansion.activeKey) setTab('objects');
  }, [treeExpansion.revealKey]);
  const fileInput = useRef<HTMLInputElement>(null);
  const inspectorDetails = useRef<HTMLDivElement>(null);
  const body = transformBodies.find((b) => b.id === selected);
  const selectedGroup = project.groups.find((g) => g.id === selectedGroupId);
  const editingBody = project.bodies.find((b) => b.id === editingBodyId);
  const selectionBox = useMemo(
    () => bounds(project.bodies.filter((b) => selectedIdSet.has(b.id))),
    [project.bodies, selectedIds],
  );
  const scopeIds = useMemo(
    () => (openedAssembly ? groupBodies(project, openedAssembly).map((b) => b.id) : undefined),
    [project.bodies, project.groups, openedAssembly],
  );
  const selectionSize = selectionBox.max.map((n, i) => n - selectionBox.min[i]);
  const selectedGuide = project.guides.find((g) => g.id === selectedGuideId);
  const heldSelection = useMemo(
    () => project.bodies.filter((b) => selectedIdSet.has(b.id) && bodyLocked(b, project.groups)),
    [project.bodies, project.groups, selectedIdSet],
  );
  const heldSelectionIds = useMemo(() => heldSelection.map((b) => b.id), [heldSelection]);
  const [awaitingStart, setAwaitingStart] = useState(false);
  const visibleBodies = useMemo(
    () =>
      project.bodies
        .filter(
          (b) =>
            bodyVisible(b, project.groups) &&
            (isolated?.projectId !== project.id || !isolated.excluded.has(b.id)),
        )
        .map((b) => ({
          ...b,
          locked: bodyLocked(b, project.groups) || !inAssembly(project, b.id, openedAssembly),
        })),
    [project.bodies, project.groups, openedAssembly, isolated, project.id],
  );
  const visibleBodyIds = useMemo(() => visibleBodies.map((b) => b.id), [visibleBodies]);
  const textureBody =
    tool === 'paint' && paintMode === 'texture' && !renderOpen
      ? visibleBodies.find(
          (b) =>
            b.id === selected &&
            !b.locked &&
            hasTexture(b) &&
            (!editingBodyId || b.id === editingBodyId),
        )
      : undefined;
  const activeTexture = textureBody
    ? {
        id: textureBody.id,
        texture:
          textureDraft?.id === textureBody.id
            ? textureDraft.texture
            : (textureBody.appearance ?? defaultAppearance(textureBody.material)).texture,
      }
    : undefined;
  useEffect(() => {
    textureDraftRef.current = undefined;
    setTextureDraft(undefined);
  }, [project, selected, paintMode, tool, renderOpen]);
  const previewTexture = (texture: TexturePlacement) => {
    if (!textureBody || busy) return;
    const draft = { id: textureBody.id, texture };
    textureDraftRef.current = draft;
    setTextureDraft(draft);
  };
  const commitTexture = () => {
    const draft = textureDraftRef.current;
    if (!draft || busy || !textureBody || textureBody.id !== draft.id) return;
    textureDraftRef.current = undefined;
    const appearance = textureBody.appearance ?? defaultAppearance(textureBody.material);
    if (JSON.stringify(appearance.texture) === JSON.stringify(draft.texture)) return;
    void editor.transact(
      {
        ...project,
        bodies: project.bodies.map((b) =>
          b.id === draft.id
            ? { ...b, localTexture: true, appearance: { ...appearance, texture: draft.texture } }
            : b,
        ),
      },
      `Tekstuurin sijoittelu · ${textureBody.name}.`,
    );
  };
  const textureSelection = project.bodies.filter((b) => selectedIdSet.has(b.id) && hasTexture(b));
  const textureSelectionBlocked = textureSelection.some(
    (b) =>
      bodyLocked(b, project.groups) ||
      !inAssembly(project, b.id, openedAssembly) ||
      (!!editingBodyId && b.id !== editingBodyId),
  );
  const varySelectedTextures = (options: TextureVariation) => {
    if (busy || textureSelectionBlocked) return;
    try {
      const next = varyTextures(
        project,
        selectedIds,
        options,
        crypto.getRandomValues(new Uint32Array(1))[0],
        editor.meshes,
      );
      void editor.transact(next, `Tekstuurien vaihtelu · ${textureSelection.length} osaa.`);
    } catch (error) {
      editor.setError((error as Error).message);
    }
  };
  const visibleDimensions = useMemo(() => {
    if (project.settings.measurementsHidden) return [];
    const ids = new Set(visibleBodies.map((body) => body.id));
    return project.dimensions.filter(
      (d) => !d.hidden && dimensionBodyIds(d, project).every((id) => ids.has(id)),
    );
  }, [project.dimensions, visibleBodies, project.settings.measurementsHidden]);
  const visibleGuides = useMemo(
    () => (project.settings.measurementsHidden ? [] : project.guides.filter((g) => !g.hidden)),
    [project.guides, project.settings.measurementsHidden],
  );
  const toggleMeasurements = async () => {
    const measurementsHidden = !project.settings.measurementsHidden;
    if (
      await editor.transact(
        { ...project, settings: { ...project.settings, measurementsHidden } },
        measurementsHidden
          ? 'Kaikki mittaviivat ja apuviivat piilotettu.'
          : 'Mittaviivat ja apuviivat näkyvät.',
      )
    ) {
      setSelectedGuideId(undefined);
      setSelectedGuideIds([]);
      setSelectedDimensionIds([]);
      setGuidePointMenu(undefined);
    }
  };
  const renderBodies = useMemo(() => {
    const visible = new Set(visibleBodies.map((b) => b.id));
    return project.bodies
      .filter((b) => visible.has(b.id) && (b.purpose === 'model' || b.purpose === 'component'))
      .map((b) => ({ ...b, locked: bodyLocked(b, project.groups) }));
  }, [visibleBodies, project.bodies, project.groups]);
  const movePointLight = (id: string, position: Vec3) => {
    const render = project.settings.render;
    if (!render?.pointLights) return;
    const pointLights = render.pointLights.map((p) => (p.id === id ? { ...p, position } : p));
    void editor.transact(
      { ...project, settings: { ...project.settings, render: { ...render, pointLights } } },
      'Pistevalo siirretty.',
    );
  };
  const visibleMeshes = useMemo(() => {
    const ids = new Set(visibleBodies.map((body) => body.id));
    return editor.meshes.filter((mesh) => ids.has(mesh.id));
  }, [editor.meshes, visibleBodies]);
  useLayoutEffect(() => {
    const toolbar = document.querySelector<HTMLElement>('.canvas-topbar');
    const host = toolbar?.closest<HTMLElement>('.canvas-area');
    if (!toolbar || !host) return;
    const opacity = toolbar.querySelector<HTMLElement>('.display-opacity');
    const positionOverlays = () =>
      host.style.setProperty(
        '--view-toolbar-bottom',
        `${Math.max(
          toolbar.offsetTop + toolbar.offsetHeight,
          opacity?.getClientRects().length
            ? opacity.getBoundingClientRect().bottom - host.getBoundingClientRect().top
            : 0,
        )}px`,
      );
    positionOverlays();
    const observer = new ResizeObserver(positionOverlays);
    observer.observe(toolbar);
    if (opacity) observer.observe(opacity);
    return () => observer.disconnect();
  }, [
    mode,
    editingBodyId,
    geometryBodyId,
    openedAssembly,
    project.settings.modelDisplay,
    selectedIds,
  ]);
  const moveHoveredIds = useMemo(() => {
    if (tool !== 'move' || !moveHovered) return [];
    const target = visibleBodies.find((b) => b.id === moveHovered);
    if (!target || target.locked) return [];
    return selectedIds.length
      ? selectedIdSet.has(moveHovered)
        ? selectedIds
        : []
      : selectionUnit(project, moveHovered, openedAssembly).ids;
  }, [tool, moveHovered, visibleBodies, selectedIds, project.groups, openedAssembly]);
  const selectionHoveredIds = useMemo(() => {
    if (
      (tool !== 'select' && tool !== 'paint') ||
      !selectionHovered ||
      (editingBodyId && selectionHovered !== editingBodyId) ||
      !inAssembly(project, selectionHovered, openedAssembly)
    )
      return [];
    const visible = new Set(visibleBodies.map((b) => b.id));
    if (tool === 'paint')
      return !paintPick && paintScope === 'body' && (paintMode === 'paint' || paintMode === 'light')
        ? paintAll && selectedIdSet.has(selectionHovered)
          ? selectedIds
          : [selectionHovered]
        : [];
    return selectionUnit(project, selectionHovered, openedAssembly).ids.filter((id) =>
      visible.has(id),
    );
  }, [
    tool,
    selectionHovered,
    visibleBodies,
    project,
    editingBodyId,
    openedAssembly,
    paintScope,
    paintMode,
    paintAll,
    selectedIds,
    paintPick,
  ]);
  const workspace = useWorkspaceViews(
    project,
    visibleBodies,
    editor.cad,
    busy,
    editor.transact,
    editor.setError,
    (command) => {
      setCameraCommand(command);
      if (command.type === 'frame') {
        setProjection('orthographic');
        const n = command.frame!.normal;
        setView(Math.abs(n[2]) > 0.9 ? 'top' : Math.abs(n[0]) > 0.9 ? 'right' : 'front');
      }
    },
    (id) => {
      setDrawingSheetOpen(false);
      setDrawingSectionId(id);
      setMode('drawing');
    },
  );
  const isolateSelection = () => {
    const ids = new Set(selectedIds);
    setIsolated({
      projectId: project.id,
      excluded: new Set(project.bodies.filter((b) => !ids.has(b.id)).map((b) => b.id)),
    });
  };
  const editing =
    !awaitingStart &&
    [
      'rectangle',
      'circle',
      'extrude',
      'offset',
      'detail',
      'move',
      'measure',
      'pen',
      'rotate',
      'scale',
    ].includes(tool);
  useLayoutEffect(() => {
    if (inspectorDetails.current) inspectorDetails.current.scrollTop = 0;
  }, [tool, editing, selected, selectedGroupId]);
  const offsetDistance = (() => {
    try {
      return parseLength(fields.offset, tool === 'offset');
    } catch {
      return NaN;
    }
  })();
  const offsetPreview = useOffsetOutline(
    editor.cad,
    tool === 'offset' && editing && !busy
      ? project.bodies.find((b) => b.id === faceTarget?.bodyId)
      : undefined,
    faceTarget?.face,
    offsetDistance,
  );
  const detailSource = project.bodies.find((b) => b.id === detailTarget?.bodyId);
  const detailCorners = profileCorners(
    detailSource && !detailTarget?.editing
      ? { ...detailSource, edgeTreatment: undefined }
      : detailSource,
    (() => {
      const mesh = editor.meshes.find((m) => m.id === detailSource?.id);
      return mesh && !detailTarget?.editing ? { ...mesh, sourceDetailEdges: undefined } : mesh;
    })(),
  );
  const selectProfileCorners = (full = false) => {
    if (!detailSource || !detailCorners) return;
    setDetailTarget((old) => ({ ...old, bodyId: detailSource.id, indices: detailCorners.indices }));
    if (full && detailCorners.halfWidth) {
      setDetailOperation('fillet');
      writeFields({ offset: String(detailCorners.halfWidth) });
    }
  };
  const detailSelections = useMemo(
    () => (detailTarget ? [detailTarget, ...(detailTarget.others ?? [])] : []),
    [detailTarget],
  );
  const detailBatch = useMemo(
    () =>
      tool === 'detail' && !busy
        ? edgeDetailRequests(
            project.bodies.filter((b) => !bodyLocked(b, project.groups)),
            editor.meshes,
            detailSelections,
          )
        : { requests: [], error: undefined },
    [tool, busy, detailSelections, project.bodies, project.groups, editor.meshes],
  );
  const detailRequests = detailBatch.requests;
  const detailPreview = useEdgeDetailPreview(
    editor.cad,
    detailRequests,
    detailOperation,
    offsetDistance,
  );
  const changeAppearance = (
    ids: string[],
    ...[appearance, color, asset]: Parameters<MaterialChange>
  ) => {
    // Image decoding can finish after another edit or opening a different project.
    const current = liveProject.current;
    if (
      current.busy ||
      current.project.id !== project.id ||
      !current.project.bodies.some((b) => ids.includes(b.id))
    ) {
      editor.setError(
        'Materiaalin kohde muuttui tai sitä muokataan. Valitse osa ja kokeile uudelleen.',
      );
      return Promise.resolve(false);
    }
    return editor.transact(
      {
        ...current.project,
        assets: asset
          ? { ...current.project.assets, [asset.id]: asset.asset }
          : current.project.assets,
        bodies: current.project.bodies.map((b) => {
          if (!ids.includes(b.id)) return b;
          const old = b.appearance ?? defaultAppearance(b.material);
          const textureOnly =
            color === undefined &&
            JSON.stringify({ ...old, texture: undefined }) ===
              JSON.stringify({ ...appearance, texture: undefined }) &&
            JSON.stringify(old.texture) !== JSON.stringify(appearance.texture);
          return {
            ...b,
            appearance: placeMaterial(
              b,
              appearance,
              editor.meshes.find((m) => m.id === b.id),
            ),
            color: color ?? b.color,
            localTexture: textureOnly ? true : b.localTexture,
          };
        }),
      },
      'Materiaali ja tekstuuri tallennettu.',
    );
  };
  const changeCopyMove = (copy: boolean) => {
    copyMoveRef.current = copy;
    setCopyMove(copy);
  };
  const writeFields = (patch: Partial<Fields>) => {
    fieldsRef.current = { ...fieldsRef.current, ...patch };
    setFields(fieldsRef.current);
  };
  const extrusionValue = () => {
    if (extrusionModeRef.current === 'remaining') {
      if (!spanRef.current) throw new Error('Odota vastapinnan mittausta.');
      return distanceToSize(
        fieldsRef.current.remaining,
        spanRef.current.depth,
        spanRef.current.solid,
        dragDirection.current,
      );
    }
    return extrusionDistance(fieldsRef.current.height, dragDirection.current);
  };
  const measureTarget = (target: FaceTarget, picked = false) => {
    const request = ++spanRequest.current;
    spanRef.current = undefined;
    setFaceSpan(undefined);
    setSpanError('');
    setSpanLoading(true);
    extrusionModeRef.current = 'height';
    setExtrusionMode('height');
    dragDirection.current = 1;
    const source = project.bodies.find((b) => b.id === target.bodyId)!;
    void editor.cad
      .faceSpan(source, target.face, picked ? target.point : undefined)
      .then((span) => {
        if (request !== spanRequest.current) return;
        spanRef.current = span;
        setFaceSpan(span);
        setSpanLoading(false);
      })
      .catch((e: Error) => {
        if (request !== spanRequest.current) return;
        setSpanLoading(false);
        setSpanError(e.message);
      });
  };
  const activateExtrusion = (key: string, transfer = false) => {
    if (key !== 'height' && key !== 'remaining') return;
    if (key === extrusionModeRef.current || (key === 'remaining' && !spanRef.current)) return;
    const old = extrusionModeRef.current;
    let value: string;
    if (transfer && lockRef.current.has(old))
      value = transferExtrusionValue(fieldsRef.current[old], key);
    else {
      try {
        const distance = extrusionValue();
        value =
          key === 'height'
            ? `${distance >= 0 ? '+' : ''}${inputNumber(distance)}`
            : inputNumber(
                spanRef.current!.solid
                  ? Math.max(0, spanRef.current!.depth + distance)
                  : Math.abs(distance),
              );
      } catch {
        value = key === 'height' ? '0' : inputNumber(spanRef.current?.depth ?? 0);
      }
    }
    const wasLocked = lockRef.current.has(old);
    lockRef.current.delete(old);
    if (wasLocked) lockRef.current.add(key);
    extrusionModeRef.current = key;
    setExtrusionMode(key);
    setLocked(new Set(lockRef.current));
    writeFields({ [key]: value });
  };
  const field = (key: string, value: string) => {
    gestureActive.current = true;
    if (tool === 'scale' && ['factor', 'x', 'y', 'z'].includes(key)) {
      const input = key as 'factor' | 'x' | 'y' | 'z';
      scaleInputRef.current = input;
      setScaleInput(input);
      writeFields({ [input]: value });
      try {
        const next = scalingValue();
        if (next) {
          scalingRef.current = next;
          setScalingDraft(next);
          const size = scaleSize(project.bodies.filter((b) => next.ids.includes(b.id)));
          const derived: Partial<Fields> = {
            factor: inputNumber(scalingFactor(next)),
            x: inputNumber(size[0] * next.factors[0]),
            y: inputNumber(size[1] * next.factors[1]),
            z: inputNumber(size[2] * next.factors[2]),
          };
          delete derived[input];
          writeFields(derived);
        }
      } catch {}
      return;
    }
    // An intentional dimension edit is a numeric start; merely choosing the tool is not.
    if (awaitingStart && ['rectangle', 'circle'].includes(tool) && ['width', 'depth'].includes(key))
      setAwaitingStart(false);
    if (tool === 'detail' && key === 'offset') editor.setError('');
    if (tool === 'move' && key === 'length')
      for (const axis of ['x', 'y', 'z']) lockRef.current.delete(axis);
    if (tool === 'extrude' && (key === 'height' || key === 'remaining')) {
      if (key === 'height' && /^[+-]/.test(value.trim())) {
        try {
          const distance = parseLength(value, true, true);
          if (Math.abs(distance) > 1e-8) dragDirection.current = Math.sign(distance);
        } catch {}
      }
      extrusionModeRef.current = key;
      setExtrusionMode(key);
      lockRef.current.delete(key === 'height' ? 'remaining' : 'height');
    }
    if (key === 'thickness') {
      writeFields({ thickness: value });
      return;
    }
    if (tool === 'pen' && key === 'length' && penRotationRef.current?.choosing)
      changePenRotation({ ...penRotationRef.current, choosing: false });
    if (tool === 'pen' && key === 'length' && !lockRef.current.has(key)) {
      penLengthDirectionRef.current = penDirectionRef.current;
      for (const axis of ['x', 'y', 'z']) lockRef.current.delete(axis);
    }
    if (tool === 'pen' && ['x', 'y', 'z'].includes(key) && lockRef.current.has('length')) {
      penPointerRef.current = hoverRef.current;
      lockRef.current.delete('length');
      penLengthDirectionRef.current = undefined;
    }
    lockRef.current.add(key);
    setLocked(new Set(lockRef.current));
    writeFields({ [key]: value });
    if (tool === 'rectangle' && (key === 'width' || key === 'depth') && rectangleGestureRef.current)
      // Re-evaluate the original pointer gesture with the typed dimensions. Its
      // first corner and drawing directions stay fixed even without a mousemove.
      gesture(rectangleGestureRef.current);
    if (tool === 'pen' && key === 'angle' && penRotationRef.current) {
      try {
        const next = { ...penRotationRef.current, angle: parseAngle(value), exact: true };
        changePenRotation(next);
        const direction = penAngleDirection(next);
        penDirectionRef.current = direction;
        if (lockRef.current.has('length')) penLengthDirectionRef.current = direction;
        const start = penRef.current.at(-1)!;
        penMove(penPointAtLength(start, direction, Number(fieldsRef.current.length) || 0));
      } catch {}
    } else if (tool === 'pen') penMove(penPointerRef.current ?? penRef.current.at(-1));
    if (tool === 'measure' && guideRef.current) {
      guideRef.current = { ...guideRef.current, endAnchor: undefined };
      if (key === 'angle') {
        try {
          guideRef.current.direction = guideDirection(guideRef.current.plane, parseAngle(value));
          setAxis(undefined);
        } catch {}
      }
      setGuideDraft(guideRef.current);
    }
  };
  const clearLocks = () => {
    changePenRotation(undefined);
    lockRef.current.clear();
    setLocked(new Set());
    penPointerRef.current = undefined;
    penDirectionRef.current = undefined;
    penLengthDirectionRef.current = undefined;
    setPenInputAxis('x');
  };
  const resetGesture = () => {
    setDistributionDraft(undefined);
    setBooleanLinkPrompt(false);
    setTouchReview(false);
    setNewPartId(undefined);
    setMarkupAppearance(undefined);
    setMarkupFocus(undefined);
    setMarkupDraft(undefined);
    setSelectedMarkupIds([]);
    setAnnotationFocus(0);
    setSelectedDimensionIds([]);
    openingRequest.current++;
    setOpeningBusy(false);
    setOpeningDraft(undefined);
    setSurfaceSplitDraft(undefined);
    setGroupMove(undefined);
    setPickOthers(false);
    setPickList(undefined);
    setPickHovered(undefined);
    gestureActive.current = false;
    setDimensionDraft(undefined);
    setDetailTarget(undefined);
    detailDragBefore.current = undefined;
    copyMoveRef.current = false;
    setMoveInputAxis(undefined);
    setMoveDirection(undefined);
    moveTravelRef.current = undefined;
    moveRawDelta.current = [0, 0, 0];
    setCopyMove(false);
    scalingRef.current = undefined;
    setScalingDraft(undefined);
    rotationRef.current = undefined;
    setRotationDraft(undefined);
    setEpoch((e) => e + 1);
    guideRef.current = undefined;
    setGuideDraft(undefined);
    setMeasureStart(undefined);
    setGuidePointEdit(undefined);
    setGuidePointMenu(undefined);
    penRef.current = [];
    setPenPoints([]);
    hoverRef.current = undefined;
    setPenHover(undefined);
    clearLocks();
    setReference(undefined);
    setPickReference(false);
    faceRef.current = undefined;
    setFaceTarget(undefined);
    spanRequest.current++;
    spanRef.current = undefined;
    setFaceSpan(undefined);
    setSpanError('');
    setSpanLoading(false);
    extrusionModeRef.current = 'height';
    setExtrusionMode('height');
    dragDirection.current = 1;
    setSelectedGuideId(undefined);
    setFreeRotate(false);
    constraintRef.current = undefined;
    setPenConstraint(undefined);
    setAxis(undefined);
    shapeFrameRef.current = undefined;
    rectangleGestureRef.current = undefined;
    setShapeFrame(undefined);
    sketchTargetRef.current = undefined;
    setSketchTarget(undefined);
    setPickDepth(false);
    setPaintPick(false);
  };
  const toggleBoolean = (id: string, group: 'targets' | 'tools' = booleanActive) => {
    if (
      booleanOperation === 'cut' &&
      group === 'targets' &&
      !featureIsSolid(project.bodies.find((b) => b.id === id)!.feature)
    ) {
      editor.setMessage('Anna luonnokselle ensin paksuus.');
      return;
    }
    const change = (ids: string[]) =>
      ids.includes(id) ? ids.filter((v) => v !== id) : [...ids, id];
    if (group === 'targets') {
      setBooleanTargets(change);
      setBooleanTools((ids) => ids.filter((v) => v !== id));
    } else {
      setBooleanTools(change);
      setBooleanTargets((ids) => ids.filter((v) => v !== id));
    }
  };
  const explainEditContext = (position?: { x: number; y: number }) => {
    setEditNotice(position ?? {});
    editor.setMessage(
      openedAssembly && !editingBodyId
        ? 'Kokoonpano on avoinna. Sulje kokoonpano valitaksesi ulkopuolisia osia.'
        : 'Muokkaat yhtä osaa. Valitse Lopeta muokkaus, jotta voit valita muita osia.',
    );
  };
  const select = (id?: string, face?: FaceRef, additive = false, force = false) => {
    if (alignmentDraft && !force) {
      if (id && !alignmentDraft.ids.includes(id))
        setAlignmentDraft((d) => (d ? { ...d, targetId: id } : d));
      return;
    }
    if (openingDraft && !force) {
      if (id) toggleOpeningTarget(id);
      return;
    }
    if (loftOpen && !force) {
      if (surfaceLevelsOpen && levelEditingId) return;
      if (id) {
        const candidate = project.bodies.find((b) => b.id === id);
        if (candidate && !featureIsSolid(candidate.feature))
          setLoftIds((ids) =>
            sweepOpen || revolveOpen
              ? ids[0] === id
                ? []
                : [id]
              : ids.includes(id)
                ? ids.filter((value) => value !== id)
                : [...ids, id],
          );
        else editor.setMessage('Valitse viiva tai tasomuoto pintatyökalun profiiliksi.');
      }
      return;
    }
    if (id && !force && !inAssembly(project, id, openedAssembly)) {
      editor.setMessage('Sulje avoin kokoonpano valitaksesi sen ulkopuolisia osia.');
      return;
    }
    if (
      editingBodyId &&
      id &&
      id !== editingBodyId &&
      !force &&
      !(geometryBodyId && tool === 'boolean')
    ) {
      explainEditContext();
      return;
    }
    if (tool === 'boolean' && !force) {
      if (id) toggleBoolean(id);
      return;
    }
    const extend =
      !force &&
      (additive || multiSelect || (!!selectedGroupId && selectedGroup?.kind !== 'assembly'));
    const unit =
      id && !force
        ? selectionUnit(project, id, openedAssembly)
        : { ids: id ? [id] : [], groupId: undefined };
    if (!extend && selectedIds.length + selectedGuideIds.length + selectedDimensionIds.length > 1)
      activityHistory.prepare(actionContext);
    const ids = id
      ? extend
        ? unit.ids.every((key) => selectedIdSet.has(key))
          ? selectedIds.filter((key) => !unit.ids.includes(key))
          : [...new Set([...selectedIds, ...unit.ids])]
        : unit.ids
      : additive
        ? selectedIds
        : [];
    setSelected(ids.includes(id!) ? id : ids[0]);
    setSelectedIds(ids);
    setSelectedGroupId(
      extend && selectedGroup && selectedGroup.kind !== 'assembly'
        ? selectedGroupId
        : !extend
          ? unit.groupId
          : undefined,
    );
    pickedFaceRef.current = id && face ? { bodyId: id, face } : undefined;
    // In an opened part, a click selects a surface region. Outside it, keep
    // ordinary whole-part selection and Shift's existing multi-part behavior.
    setSelectedFace(force || (editingBodyId === id && !extend) ? face : undefined);
    setAwaitingStart(true);
    setMeasureMenu(false);
    resetGesture();
    if (extend) {
      setSelectedGuideIds(selectedGuideIds);
      setSelectedDimensionIds(selectedDimensionIds);
      setSelectedMarkupIds(selectedMarkupIds);
    }
    if (tool === 'rotate' && id && !force) startRotation(ids);
    if (tool === 'scale' && id && !force) startScaling(ids);
  };
  const finishOperation = (id?: string, face?: FaceRef) => {
    if (editingBodyId && id && id !== editingBodyId) {
      id = editingBodyId;
      face = undefined;
    }
    select(id, face, false, true);
    if (
      id &&
      !project.bodies.some((b) => b.id === id) &&
      ['rectangle', 'circle', 'pen'].includes(tool)
    )
      setNewPartId(id);
    setDraftId(uid());
    writeFields({
      ...defaults,
      ...(tool === 'circle' ? { width: '100', depth: '60' } : {}),
      ...(['offset', 'detail'].includes(tool) ? { offset: fieldsRef.current.offset } : {}),
    });
    setShapeName('');
    if (tool === 'boolean') {
      setBooleanTargets([]);
      setBooleanTools([]);
      setBooleanActive('targets');
    }
  };
  const openAssembly = (id: string) => {
    const group = project.groups.find((g) => g.id === id);
    if (
      busy ||
      editingBodyId ||
      !group ||
      groupAncestors(project.groups, id).some((g) => g.locked || g.hidden)
    )
      return;
    resetGesture();
    setTool('select');
    setOpenedAssembly(id);
    setSelectedGroupId(undefined);
    setSelectedIds([]);
    setSelected(undefined);
    setMultiSelect(false);
    setEditNotice(undefined);
    editor.setMessage(`Muokkaa osia: ${group.name}. Voit valita kokoonpanon osat erikseen.`);
  };
  const openBodyEdit = (id: string) => {
    if (busy) return;
    const target = project.bodies.find((b) => b.id === id);
    const unit = selectionUnit(project, id, openedAssembly);
    if (!target || bodyLocked(target, project.groups) || !bodyVisible(target, project.groups)) {
      editor.setMessage('Vapauta ja näytä osa ennen muokkaamista.');
      return;
    }
    if (unit.groupId && !editingBodyId) {
      openAssembly(unit.groupId);
      return;
    }
    if (editingBodyId && editingBodyId !== id) {
      editor.setMessage('Päätä nykyisen osan muokkaus ensin.');
      return;
    }
    select(id, undefined, false, true);
    setTool('select');
    setEditingBodyId(id);
    setEditNotice(undefined);
    hoveredFaceRef.current = undefined;
    setSurfaceMode('region');
    setPanelOpen(true);
    editor.setError('');
    editor.setMessage(`Muokataan: ${target.name}. Piirrot jakavat tämän osan pintaa.`);
  };
  const closeBodyEdit = () => {
    if (busy) return;
    if (geometryBodyId) {
      void closeGeometryEditing();
      return;
    }
    resetGesture();
    hoveredFaceRef.current = undefined;
    setTool('select');
    setAwaitingStart(true);
    if (!editingBodyId && openedAssembly)
      setOpenedAssembly(
        groupAncestors(project.groups, openedAssembly)
          .slice(1)
          .find((g) => g.kind === 'assembly')?.id,
      );
    setSelected(editingBodyId);
    setSelectedIds(editingBodyId ? [editingBodyId] : []);
    setSelectedFace(undefined);
    setEditingBodyId(undefined);
    setEditNotice(undefined);
    setSurfaceMode('new');
    editor.setError('');
    editor.setMessage('Osan muokkaus päätetty. Piirtäminen luo uuden osan.');
  };
  const eraseBoundary = async (target: BoundaryTarget) => {
    if (busy || committing.current) return;
    const source = project.bodies.find((b) => b.id === target.bodyId);
    if (
      !source ||
      bodyLocked(source, project.groups) ||
      (editingBodyId && source.id !== editingBodyId)
    )
      return;
    committing.current = true;
    try {
      if (
        await editor.transact(async () => {
          const next = await editor.cad.removeBoundary(source, target.faces);
          return {
            ...project,
            bodies: project.bodies.map((b) => (b.id === source.id ? next : b)),
          };
        }, 'Rajaus poistettu. Tasopinnat yhdistetty; kappaleen mitat ja materiaali säilyivät.')
      )
        finishOperation(source.id);
    } finally {
      committing.current = false;
    }
  };
  const fit = () => setCameraCommand({ id: performance.now(), type: 'fit' });
  const changeView = (next: View, fit = false) => {
    setView(next);
    setProjection(next === 'iso' ? 'perspective' : 'orthographic');
    setCameraCommand({ id: performance.now(), type: 'view', view: next, fit });
  };
  const changeRotation = (patch: Partial<Rotation>) => {
    if (!rotationRef.current) return;
    if (patch.pivot || patch.picking || 'grip' in patch) {
      lockRef.current.delete('angle');
      setLocked(new Set(lockRef.current));
      writeFields({ angle: '0' });
    }
    rotationRef.current = {
      ...rotationRef.current,
      ...(patch.pivot ? { grip: undefined } : {}),
      ...patch,
    };
    setRotationDraft(rotationRef.current);
  };
  const startRotation = (ids: string[]) => {
    const parts = transformBodies.filter((b) => ids.includes(b.id));
    try {
      requireMovable(parts, project.groups);
      rotationRef.current = {
        ids,
        pivot: (animation.open ? animation.pivot(ids) : undefined) ?? bodiesCenter(parts),
        axis: [0, 0, 1],
      };
      setRotationDraft(rotationRef.current);
      setAwaitingStart(false);
      writeFields({ angle: '0' });
    } catch (error) {
      editor.setError((error as Error).message);
    }
  };
  const startScaling = (ids: string[]) => {
    const parts = transformBodies.filter((b) => ids.includes(b.id));
    try {
      requireMovable(parts, project.groups);
      scalingRef.current = {
        ids,
        pivot: (animation.open ? animation.pivot(ids) : undefined) ?? bodiesCenter(parts),
        factors: [1, 1, 1],
        mode: 'uniform',
      };
      setScalingDraft(scalingRef.current);
      scaleInputRef.current = 'factor';
      setScaleInput('factor');
      writeFields({
        factor: '1',
        x: inputNumber(scaleSize(parts)[0]),
        y: inputNumber(scaleSize(parts)[1]),
        z: inputNumber(scaleSize(parts)[2]),
      });
      setAwaitingStart(false);
    } catch (error) {
      editor.setError((error as Error).message);
    }
  };
  const changeScaling = (patch: Partial<Scaling>) => {
    if (!scalingRef.current) return;
    const next = { ...scalingRef.current, ...patch };
    if (patch.mode && !patch.factors)
      next.factors = factorsFor(patch.mode, scalingFactor(scalingRef.current));
    scalingRef.current = next;
    setScalingDraft(next);
    if (patch.factors || patch.mode) {
      const size = scaleSize(transformBodies.filter((b) => next.ids.includes(b.id)));
      const value = scalingFactor(next);
      writeFields({
        factor: inputNumber(value),
        x: inputNumber(size[0] * next.factors[0]),
        y: inputNumber(size[1] * next.factors[1]),
        z: inputNumber(size[2] * next.factors[2]),
      });
      scaleInputRef.current = 'factor';
      setScaleInput('factor');
      gestureActive.current = true;
    }
  };
  const scalingValue = (): Scaling | undefined => {
    const draft = scalingRef.current;
    if (!draft) return;
    const input = scaleInputRef.current;
    const size = scaleSize(transformBodies.filter((b) => draft.ids.includes(b.id)));
    const index = ['x', 'y', 'z'].indexOf(input);
    const factor =
      input === 'factor'
        ? scaleFactor(fieldsRef.current.factor)
        : parseLength(fieldsRef.current[input]) / size[index];
    if (!Number.isFinite(factor) || factor <= 0 || factor > 1000)
      throw new Error('Anna positiivinen tavoitemitta tai skaalauskerroin.');
    return { ...draft, factors: factorsFor(draft.mode, factor) };
  };
  const begin = (next: Tool, prepared = false) => {
    if (busy) return;
    if (animation.open && !['select', 'move', 'rotate', 'scale', 'navigate'].includes(next)) {
      animation.setError(
        'Animaatiossa muokataan asentoa. Palaa Malli-tilaan muuttaaksesi geometriaa.',
      );
      return;
    }
    if (animation.open && animation.playing) {
      animation.setError('Tauota toisto ennen asennon muokkaamista.');
      return;
    }
    if (animation.open) animation.pause();
    if (motion.open) motion.close();
    if (!prepared && geometryActive && geometrySession.current?.pending) {
      void geometrySession.current.finish().then((ok) => {
        if (ok) setGeometryNextTool(next);
      });
      return;
    }
    if (geometryBody && ['select', 'move', 'rotate', 'scale'].includes(next)) {
      resetGesture();
      setTool(next);
      setSelected(geometryBody.id);
      setSelectedIds([geometryBody.id]);
      setSelectedFace(undefined);
      setPanelOpen(true);
      return;
    }
    setLoftOpen(false);
    setSurfaceLevelsOpen(false);
    setSweepOpen(false);
    setRevolveOpen(false);
    setRevolveEditingId(undefined);
    setRevolvePicking(undefined);
    setRevolutionAxis(undefined);
    setAlignmentDraft(undefined);
    setAlignmentOffset(undefined);
    setLayerPlacing(false);
    setLevelEditingId(undefined);
    setLoftPreview(undefined);
    if (next !== 'select' && next !== 'navigate') activityHistory.prepare(actionContext);
    setPartsOpen(false);
    if (editingBodyId && next === 'boolean' && !geometryBodyId) {
      editor.setMessage('Päätä osan muokkaus ennen usean kappaleen Cut/Join-toimintoa.');
      return;
    }
    if (next === 'measure' && tool === 'measure') return;
    if (['move', 'rotate', 'scale', 'paint'].includes(next)) {
      if (next === 'paint' && selectedFace) setPaintScope('face');
      setSelectedFace(undefined);
    }
    resetGesture();
    setAwaitingStart(['rectangle', 'circle'].includes(next));
    setTool(next);
    if (!['select', 'move', 'rotate', 'scale'].includes(next)) setSelectedGroupId(undefined);
    setMode('model');
    setMeasureMenu(false);
    editor.setError('');
    if (next === 'boolean') {
      setPanelOpen(true);
      const planar = new Set(
        project.bodies.filter((b) => !featureIsSolid(b.feature)).map((b) => b.id),
      );
      setBooleanTargets(
        booleanOperation === 'cut' ? selectedIds.filter((id) => !planar.has(id)) : selectedIds,
      );
      setBooleanTools(booleanOperation === 'cut' ? selectedIds.filter((id) => planar.has(id)) : []);
      setBooleanActive('targets');
      return;
    }
    if (next === 'detail') {
      setPanelOpen(true);
      writeFields({
        ...defaults,
        offset: String(body?.edgeTreatment?.size ?? 2),
      });
      setDetailOperation(body?.edgeTreatment?.operation ?? 'fillet');
      if (body && !bodyLocked(body, project.groups))
        setDetailTarget({
          bodyId: body.id,
          indices: [],
        });
      return;
    }
    if (next === 'knife' || next === 'paint') {
      if (next === 'knife') {
        setKnifeUnique(false);
        setKnifePicking(false);
        setKnifeImpactPicking(false);
      }
      setPanelOpen(true);
      return;
    }
    if (
      [
        'rectangle',
        'circle',
        'extrude',
        'offset',
        'move',
        'measure',
        'pen',
        'rotate',
        'scale',
      ].includes(next)
    ) {
      setPanelOpen(!compact);
      setDraftId(uid());
      // Re-selecting O continues with the current inset, like clicking the next
      // face. Resetting to 18 mm made a second offset fail on small circles.
      const offsetStart = tool === 'offset' ? fieldsRef.current.offset : '18';
      writeFields({ ...defaults, ...(next === 'offset' ? { offset: offsetStart } : {}) });
      if (next === 'circle') writeFields({ width: '100', depth: '60' });
      if (['rectangle', 'circle', 'pen'].includes(next))
        setShapeName(
          `${next === 'rectangle' ? 'Levy' : next === 'circle' ? 'Ympyrä' : 'Kynämuoto'} ${project.bodies.length + 1}`,
        );
      const hovered = hoveredFaceRef.current;
      const target = toolFaceTarget(
        editor.meshes,
        body && selectedFace ? { bodyId: body.id, face: selectedFace } : undefined,
        hovered,
        body
          ? {
              bodyId: body.id,
              face:
                pickedFaceRef.current?.bodyId === body.id ? pickedFaceRef.current.face : undefined,
            }
          : undefined,
      );
      const faceBody = project.bodies.find((b) => b.id === target?.bodyId);
      if (
        (next === 'extrude' || (next === 'offset' && (hovered || selectedFace))) &&
        target &&
        faceBody &&
        !bodyLocked(faceBody, project.groups) &&
        (!editingBodyId || faceBody.id === editingBodyId) &&
        inAssembly(project, faceBody.id, openedAssembly)
      ) {
        const mesh = editor.meshes.find((m) => m.id === faceBody.id);
        const face = mesh?.faces.find((f) => f.ref === target.face);
        if (face?.planar) {
          setSelected(faceBody.id);
          setSelectedIds([faceBody.id]);
          faceRef.current = target;
          setFaceTarget(target);
          writeFields({ height: '0' });
          if (next === 'extrude')
            measureTarget(
              target,
              hovered?.bodyId === target.bodyId && hovered.face === target.face,
            );
        } else if (selectedFace) {
          editor.setMessage(
            `${next === 'extrude' ? 'Push / pull' : 'Offset'} tarvitsee tasaisen pinnan. Valittu pinta säilyy.`,
          );
        }
      }
      if (next === 'rectangle' || next === 'circle' || next === 'pen') {
        setSelected(undefined);
        setSelectedIds([]);
        setSelectedFace(undefined);
      }
    }
    if (next === 'rotate' && body) startRotation(selectedIds.length ? selectedIds : [body.id]);
    if (next === 'scale' && body) startScaling(selectedIds.length ? selectedIds : [body.id]);
  };
  const makePreview = (): Body | undefined => {
    const fields = fieldsRef.current;
    if (
      !editing ||
      ['measure', 'pen', 'extrude', 'offset', 'detail', 'rotate', 'scale'].includes(tool)
    )
      return;
    if (tool === 'rectangle' || tool === 'circle') {
      const frame =
        shapeFrameRef.current ??
        createSketchFrame([
          parseLength(fields.x, true, true),
          parseLength(fields.y, true, true),
          parseLength(fields.z, true, true),
        ]);
      const width = parseLength(fields.width),
        depth = parseLength(fields.depth),
        distance = parseLength(fields.thickness, true, true);
      if (tool === 'circle') {
        const profile: Profile =
          roundSides !== undefined && (shapeKind === 'circle' || shapeKind === 'ellipse')
            ? radialPolygon(width / 2, (shapeKind === 'ellipse' ? depth : width) / 2, roundSides)
            : shapeKind === 'circle' || shapeKind === 'sphere'
              ? { kind: 'circle', radius: width / 2 }
              : shapeKind === 'ellipse'
                ? { kind: 'ellipse', radiusX: width / 2, radiusY: depth / 2 }
                : {
                    kind: 'polygon',
                    points: Array.from({ length: shapeSides }, (_, i) => [
                      (width / 2) * Math.cos((i / shapeSides) * Math.PI * 2),
                      (width / 2) * Math.sin((i / shapeSides) * Math.PI * 2),
                    ]),
                  };
        return {
          ...makeProfileBody(profile, frame, distance, shapeName || 'Muoto', shapePurpose),
          id: draftId,
        };
      }
      if (
        shapePurpose === 'construction' ||
        frame.normal[2] < 0.999999 ||
        Math.abs(frame.u[0] - 1) > 1e-6 ||
        distance < 0
      )
        return {
          ...makeProfileBody(
            { kind: 'rectangle', width, depth },
            frame,
            distance,
            shapeName || 'Levy',
            shapePurpose,
          ),
          id: draftId,
        };
      return {
        ...makeBody(
          width,
          depth,
          distance,
          frame.origin,
          shapeName || `Levy ${project.bodies.length + 1}`,
        ),
        id: draftId,
        purpose: shapePurpose,
      };
    }
    if (!body) return;
    requireMovable(
      project.bodies.filter((b) =>
        selectedIds.length ? selectedIdSet.has(b.id) : b.id === body.id,
      ),
      project.groups,
    );
    if (bodyLocked(body, project.groups))
      throw new Error('Kappale on kiinnitetty paikalleen. Vapauta se G-näppäimellä.');
    return {
      ...body,
      origin:
        tool === 'move' && moveDirection && !axis && moveTravelRef.current
          ? add(
              body.origin,
              scaleVector(moveTravelRef.current, parseLength(fields.length, true, true)),
            )
          : (body.origin.map(
              (n, i) => n + parseLength(fields[(['x', 'y', 'z'] as const)[i]], true, true),
            ) as Vec3),
    };
  };
  const preview = useMemo(() => {
    try {
      return makePreview();
    } catch {
      return undefined;
    }
  }, [
    tool,
    awaitingStart,
    fields,
    moveDirection,
    axis,
    body,
    draftId,
    project.bodies.length,
    shapeFrame,
    shapeKind,
    shapeSides,
    roundSides,
    shapePurpose,
    shapeName,
  ]);
  const faceDistance = useMemo(() => {
    try {
      return extrusionValue();
    } catch {
      return 0;
    }
  }, [fields.height, fields.remaining, extrusionMode, faceSpan]);
  const finalSize = faceSpan
    ? faceSpan.solid
      ? Math.max(0, faceSpan.depth + faceDistance)
      : Math.abs(faceDistance)
    : undefined;

  const makeGuide = (): Guide | undefined => {
    const draft = guideRef.current;
    if (!draft || (measureMode !== 'guide' && measureMode !== 'free')) return;
    const guide: Guide = {
      id: draft.id ?? draftId,
      anchor: draft.anchor,
      plane: draft.plane,
      endAnchor: draft.endAnchor,
      mode: measureMode,
      length: parseLength(fieldsRef.current.length),
      angle: parseAngle(fieldsRef.current.angle),
      direction: draft.direction,
      xray: draft.xray,
    };
    if (draft.offset) {
      // Typing an offset immediately after picking an edge must work even
      // while the pointer is still exactly on that edge (zero-length offset).
      const direction =
        draft.offsetDirection ??
        (Math.hypot(...draft.offset) > 1e-8
          ? unit(draft.offset)
          : axis
            ? axisVector(axis)
            : unit(cross(guidePlaneNormal(guide), guideVector(guide))));
      guide.offset = scaleVector(direction, parseLength(fieldsRef.current.offset, true, true));
    }
    return guide;
  };
  const guidePreview = useMemo(() => {
    try {
      return makeGuide();
    } catch {
      return undefined;
    }
  }, [guideDraft, fields, measureMode, draftId, axis]);
  const precisePenPoint = (point: Vec3): Vec3 => {
    const start = penRef.current.at(-1);
    if (!start) return point;
    if (lockRef.current.has('length'))
      return penPointAtLength(
        start,
        penLengthDirectionRef.current,
        parseLength(fieldsRef.current.length, true, true),
      );
    return point.map((value, i) => {
      const key = (['x', 'y', 'z'] as const)[i];
      return lockRef.current.has(key)
        ? start[i] + parseLength(fieldsRef.current[key], true, true)
        : value;
    }) as Vec3;
  };
  const changeOperation = (operation: Operation) => {
    if (operation === 'new') {
      begin('rectangle');
      return;
    }
    if (tool !== 'boolean') begin('boolean');
    if (operation === 'join') {
      setBooleanTargets([
        ...new Set(tool === 'boolean' ? [...booleanTargets, ...booleanTools] : selectedIds),
      ]);
      setBooleanTools([]);
      setBooleanActive('targets');
    } else {
      const solidIds = new Set(
        project.bodies.filter((b) => featureIsSolid(b.feature)).map((b) => b.id),
      );
      setBooleanTargets((ids) => ids.filter((id) => solidIds.has(id)));
      setBooleanTools((ids) => [
        ...new Set([...ids, ...booleanTargets.filter((id) => !solidIds.has(id))]),
      ]);
    }
    setBooleanOperation(operation);
  };
  const commitShape = async (candidate: Body) => {
    const rememberSize = () => {
      const size = (key: 'width' | 'depth') => parseLength(fieldsRef.current[key]);
      if (tool === 'rectangle') measureMemory.remember(size('width'), size('depth'));
      else if (tool === 'circle')
        measureMemory.remember(size('width'), ...(shapeKind === 'ellipse' ? [size('depth')] : []));
    };
    candidate = { ...candidate, groupId: candidate.groupId ?? openedAssembly };
    const target =
      editingBodyId && surfaceMode === 'region' && shapePurpose === 'model'
        ? sketchTargetRef.current
        : undefined;
    const source = project.bodies.find((b) => b.id === target?.bodyId),
      distance = parseLength(fieldsRef.current.thickness, true, true);
    if (
      editingBodyId &&
      surfaceMode === 'region' &&
      shapePurpose === 'model' &&
      (!source || source.id !== editingBodyId)
    )
      throw new Error('Aloita muokattavan osan tasopinnalta tai valitse piirtotavaksi Uusi osa.');
    let selectedRegion: FaceRef | undefined;
    if (target && source && bodyLocked(source, project.groups) && surfaceMode === 'region')
      throw new Error(
        'Kappale on kiinnitetty. Valitse Uusi osa tai vapauta kappale G-näppäimellä.',
      );
    if (target && source && !bodyLocked(source, project.groups)) {
      let flat = candidate;
      if (candidate.feature.type === 'profile-extrusion')
        flat = makeProfileBody(
          candidate.feature.profile,
          {
            ...candidate.feature.frame,
            origin: add(candidate.origin, candidate.feature.frame.origin),
          },
          0,
          candidate.name,
        );
      else if (candidate.feature.type === 'rectangle-extrusion')
        flat = { ...candidate, feature: { ...candidate.feature, height: 0 } };
      const committed = await editor.transact(
        async () => {
          const split = await editor.cad.split(source, target.face, flat);
          selectedRegion = split.face;
          const next = distance
            ? await editor.cad.pushPull(split.body, split.face, distance)
            : split.body;
          return {
            ...project,
            bodies: project.bodies.map((b) => (b.id === source.id ? next : b)),
          };
        },
        distance
          ? 'Pintaan tehty muotoilu.'
          : 'Pinta jaettu. Rajattu alue on valittu; paina E muokataksesi sitä.',
      );
      if (committed) {
        rememberSize();
        finishOperation(source.id, distance ? undefined : selectedRegion);
      }
    } else if (
      await editor.transact(
        { ...project, bodies: [...project.bodies, candidate] },
        candidate.purpose === 'construction' && !featureIsSolid(candidate.feature)
          ? 'Rakennusviiva valmis. Osan pinta säilyi; viivan pisteet tarjoavat tartunnat.'
          : 'Muoto valmis. Voit muokata pintaa E:llä tai käyttää kappaletta Cut/Join-työkalussa.',
      )
    ) {
      rememberSize();
      finishOperation(candidate.id);
    }
  };
  const closeBooleanLinkPrompt = () => {
    if (busy) editor.cancel();
    setBooleanLinkPrompt(false);
  };
  const applyBooleanOperation = async (linkMode?: 'unique' | 'shared') => {
    if (busy || (linkMode && committing.current)) return;
    const targetIds = new Set(booleanTargets);
    const families = new Map<string, number>();
    for (const body of project.bodies)
      if (body.component)
        families.set(body.component.id, (families.get(body.component.id) ?? 0) + 1);
    if (
      booleanOperation === 'cut' &&
      !linkMode &&
      booleanTools.length &&
      project.bodies.some(
        (body) => targetIds.has(body.id) && body.component && families.get(body.component.id)! > 1,
      )
    ) {
      editor.setError('');
      setBooleanLinkPrompt(true);
      return;
    }
    // Detach only the targets, in the same transaction as the cut. Failed or
    // cancelled geometry must not leave a separate unlink operation behind.
    const base =
      booleanOperation === 'cut' && linkMode === 'unique'
        ? uniqueComponents(project, booleanTargets)
        : project;
    const targets = base.bodies.filter((b) => targetIds.has(b.id)),
      tools = base.bodies.filter((b) => booleanTools.includes(b.id));
    let nextSelected: string | undefined;
    committing.current = true;
    try {
      const success = await editor.transact(
        async () => {
          requireMovable(targets, project.groups);
          if (tools.length && (booleanOperation === 'join' || !keepTools))
            requireMovable(tools, project.groups);
          const results = await editor.cad.boolean(targets, tools, booleanOperation);
          nextSelected = results[0]?.id;
          if (
            booleanOperation === 'cut' &&
            results.length === targets.length &&
            results.every(
              (b) =>
                JSON.stringify(b.feature) ===
                JSON.stringify(targets.find((t) => t.id === b.id)?.feature),
            )
          )
            throw new Error('Työstökappaleet eivät leikkaa kohteita. Tarkista sijainnit.');
          return applyBoolean(
            base,
            booleanTargets,
            booleanTools,
            results,
            booleanOperation,
            keepTools,
          );
        },
        booleanOperation === 'cut'
          ? linkMode === 'unique'
            ? 'Kohteet tehty uniikeiksi ja leikattu.'
            : 'Leikkaus valmis.'
          : 'Kappaleet yhdistetty.',
      );
      if (success) {
        setBooleanLinkPrompt(false);
        finishOperation(nextSelected);
      }
    } finally {
      committing.current = false;
    }
  };
  const commitDimension = async (dimension: PointDimension) => {
    if (busy) return;
    if (
      await editor.transact(
        {
          ...project,
          bodies: project.bodies.map((b) => {
            // A measurement owns its reference coordinates. Held parts must
            // remain byte-for-byte unchanged, including their reference cache.
            if (bodyLocked(b, project.groups)) return b;
            const anchors = [dimension.start, dimension.end].filter(
              (a) => 'bodyId' in a && a.bodyId === b.id && a.key.startsWith('reference:'),
            );
            return anchors.length
              ? {
                  ...b,
                  vertexRefs: {
                    ...b.vertexRefs,
                    ...Object.fromEntries(
                      anchors.map((a) => ('bodyId' in a ? [a.key, a.local] : [])),
                    ),
                  },
                }
              : b;
          }),
          dimensions: [...project.dimensions.filter((d) => d.id !== dimension.id), dimension],
        },
        'Dimensio tallennettu.',
      )
    ) {
      measureMemory.remember(pointDimensionGeometry(project.bodies, dimension).value);
      setDimensionDraft(undefined);
      resetGesture();
      if (tool === 'select') setSelectedDimensionIds([dimension.id]);
      setAwaitingStart(false);
    }
  };
  const penSurface = () => {
    const target = sketchTargetRef.current;
    const source = project.bodies.find((b) => b.id === target?.bodyId);
    if (
      !target ||
      !source ||
      shapePurpose !== 'model' ||
      bodyLocked(source, project.groups) ||
      !inAssembly(project, source.id, openedAssembly)
    )
      return;
    if (editingBodyId) {
      if (source.id !== editingBodyId || surfaceMode !== 'region') return;
    } else if (source.component || source.purpose === 'component') return;
    return { source, target };
  };
  const finishPenPath = async (final: boolean) => {
    const points = penRef.current;
    const surface = penSurface();
    if (points.length < 2 || (!final && penMode === 'bezier')) return;
    const request = ++penSplitRequest.current,
      revision = editor.revision();
    const current = () =>
      request === penSplitRequest.current &&
      points === penRef.current &&
      revision === editor.revision();
    let ownsCommit = false;
    try {
      const edited =
        editingBodyId && surfaceMode === 'region' && shapePurpose === 'model'
          ? project.bodies.find((b) => b.id === editingBodyId)
          : undefined;
      if (edited) requireMovable([edited], project.groups);
      const path = {
        ...(await (penMode === 'bezier'
          ? editor.cad.bezier(
              points,
              shapeName || `Bézier ${project.bodies.length + 1}`,
              false,
              bezierStyle,
            )
          : editor.cad.penPath(points, shapeName || `Kynäviiva ${project.bodies.length + 1}`))),
        groupId: openedAssembly,
      };
      if (!current()) return;
      const onSurface =
        surface &&
        points.every(
          (p) => Math.abs(dot(sub(p, surface.target.point), surface.target.normal)) <= 1e-5,
        );
      const split = onSurface
        ? await editor.cad.splitPath(surface.source, surface.target.face, path)
        : undefined;
      if (!current()) return;
      const divided = split && !split.unchanged ? split : undefined;
      // Closed drawing cells may include a lower drain rim or another sloping edge.
      // Keep their exact boundary wires, so the next stroke can subdivide the network.
      const boundaries =
        (!divided || edited) &&
        penMode === 'line' &&
        shapePurpose === 'model' &&
        (!editingBodyId || edited)
          ? project.bodies.filter((b) => {
              const mesh = editor.meshes.find((m) => m.id === b.id);
              return (
                bodyVisible(b, project.groups) &&
                b.id !== edited?.id &&
                !featureIsSolid(b.feature) &&
                !b.penRegion &&
                inAssembly(project, b.id, openedAssembly) &&
                mesh &&
                (mesh.faces.length === 0 || (mesh.faces.length === 1 && mesh.faces[0].planar))
              );
            })
          : [];
      const regions = boundaries.length
        ? await editor.cad.penRegions(
            path,
            boundaries,
            edited
              ? []
              : project.bodies
                  .filter((b) => b.penRegion)
                  .map((b) => ({ ...b, locked: bodyLocked(b, project.groups) })),
            edited ? 'stroke' : 'network',
          )
        : undefined;
      if (!current()) return;
      // A loop over a hole has no existing face to split. In part edit mode
      // retain its surface in that part instead of creating a separate object.
      const added =
        edited && regions?.bodies.length
          ? await editor.cad.addSurfaceRegions(
              divided?.body ?? edited,
              regions.bodies,
              surface?.target.normal ?? shapeFrameRef.current?.normal,
            )
          : undefined;
      if (!current()) return;
      const changed = added ?? divided;
      const standalone = edited ? undefined : regions;
      // A dangling segment remains editable. It must not add an empty history
      // action or turn into a separate wire until the user finishes it.
      if (!changed && !standalone?.bodies.length && !final) return;
      committing.current = true;
      ownsCommit = true;
      const next = changed
        ? {
            ...project,
            bodies: project.bodies.map((b) => (b.id === changed.body.id ? changed.body : b)),
          }
        : {
            ...preserveRegionReferences(project, standalone?.replaceIds ?? []),
            bodies: [
              ...project.bodies.filter((b) => !standalone?.replaceIds.includes(b.id)),
              {
                ...path,
                purpose:
                  shapePurpose === 'construction'
                    ? ('construction' as const)
                    : ('drawing' as const),
              },
              ...(standalone?.bodies.map((b) => ({ ...b, groupId: openedAssembly })) ?? []),
            ],
          };
      if (
        await editor.transact(
          next,
          added
            ? 'Suljettu rajaus lisätty osan pinnaksi. E muokkaa uutta pintaa.'
            : divided
              ? 'Pinta jaettu viivalla. E muokkaa kumpaakin aluetta erikseen.'
              : standalone?.bodies.length
                ? 'Suljetut rajaukset täytetty pinnoiksi. Reunojen korkeudet säilytettiin.'
                : 'Piirrosviiva valmis. Valitse viiva ja Jaa pinta liittääksesi sen osaan.',
        )
      )
        finishOperation(changed?.body.id ?? standalone?.bodies[0]?.id ?? path.id, changed?.face);
    } catch (e) {
      if (current()) editor.setError((e as Error).message);
    } finally {
      if (ownsCommit) committing.current = false;
    }
  };
  const apply = async (forceClose = false, continueMeasure = false) => {
    if (committing.current || busy) return;
    if (tool === 'pen' && penRotationRef.current?.choosing && !forceClose) {
      acceptPenAngle();
      return;
    }
    try {
      if (animation.open) {
        let ids = selectedIds,
          delta: Matrix4 | undefined;
        if (tool === 'move') {
          const candidate = makePreview(),
            source = transformBodies.find((b) => b.id === candidate?.id);
          if (candidate && source)
            delta = new Matrix4().makeTranslation(...sub(candidate.origin, source.origin));
        } else if (tool === 'rotate' && rotationRef.current) {
          const r = rotationRef.current;
          ids = r.ids;
          delta = new Matrix4()
            .makeTranslation(...r.pivot)
            .multiply(
              new Matrix4().makeRotationAxis(
                new Vector3(...r.axis).normalize(),
                (rotationAngle(fieldsRef.current.angle) * Math.PI) / 180,
              ),
            )
            .multiply(new Matrix4().makeTranslation(...(r.pivot.map((n) => -n) as Vec3)));
        } else if (tool === 'scale') {
          const scale = scalingValue();
          if (scale) {
            ids = scale.ids;
            delta = new Matrix4()
              .makeTranslation(...scale.pivot)
              .multiply(new Matrix4().makeScale(...scale.factors))
              .multiply(new Matrix4().makeTranslation(...(scale.pivot.map((n) => -n) as Vec3)));
          }
        }
        if (delta) {
          animation.transform(ids, delta);
          resetGesture();
          writeFields({ ...defaults });
          setAwaitingStart(true);
          editor.setMessage(
            'Animaation asento muutettu. Lisää avain tallentaaksesi sen aikajanalle.',
          );
        }
        return;
      }
      if (['extrude', 'offset'].includes(tool) && faceRef.current)
        requireMovable(
          project.bodies.filter((b) => b.id === faceRef.current!.bodyId),
          project.groups,
        );
      if (markupMode) {
        setMarkupCommand({ id: performance.now(), action: 'finish' });
        return;
      }
      if (tool === 'measure' && measureMode === 'dimension') {
        if (dimensionDraft) await commitDimension(dimensionDraft);
        return;
      }
      if (tool === 'detail') {
        if (detailBatch.error) {
          editor.setError(detailBatch.error);
          return;
        }
        if (!detailSource || !detailRequests.length) {
          editor.setMessage('Valitse ensin käsiteltävät reunat.');
          return;
        }
        requireMovable(
          detailRequests.map((r) => r.body),
          project.groups,
        );
        committing.current = true;
        if (
          await editor.transact(
            async () => {
              const replacements = new Map<string, Body>();
              for (const request of detailRequests) {
                const size = parseLength(fieldsRef.current.offset);
                const preview =
                  !detailPreview.loading && !detailPreview.error && detailPreview.size === size
                    ? detailPreview.results?.find((r) => r.body.id === request.body.id)
                    : undefined;
                const result =
                  preview ??
                  (await editor.cad.edgeDetail(
                    request.body,
                    request.indices,
                    detailOperation,
                    size,
                    !!request.editing,
                  ));
                replacements.set(result.body.id, result.body);
              }
              return { ...project, bodies: project.bodies.map((b) => replacements.get(b.id) ?? b) };
            },
            detailOperation === 'fillet' ? 'Reunat pyöristetty.' : 'Reunat viistetty.',
          )
        )
          finishOperation(detailSource.id);
      } else if (tool === 'scale') {
        const scaling = scalingValue();
        if (!scaling) {
          editor.setMessage('Valitse ensin skaalattava osa.');
          return;
        }
        const base = prepareScaling(project, scaling);
        committing.current = true;
        const success =
          scaling.factors.every((f) => Math.abs(f - 1) < 1e-12) ||
          (await editor.transact(async () => {
            const results = await editor.cad.scale(base.sources, scaling.pivot, scaling.factors);
            return applyScaling(base.project, results, scaling);
          }, `Skaalaus · ${scaling.ids.length} osaa`));
        if (success) {
          const group = selectedGroupId;
          finishOperation(scaling.ids[0]);
          setSelectedIds(scaling.ids);
          setSelectedGroupId(group);
        }
      } else if (tool === 'rotate') {
        const draft = rotationRef.current;
        if (!draft) {
          editor.setMessage('Valitse ensin kierrettävä kappale.');
          return;
        }
        const rotation = {
          ...draft,
          angle: rotationAngle(fieldsRef.current.angle),
        };
        const parts = project.bodies.filter((b) => draft.ids.includes(b.id));
        requireMovable(parts, project.groups);
        committing.current = true;
        let resultIds = draft.ids,
          resultGroup = selectedGroupId;
        const success =
          Math.abs(rotation.angle % 360) < 1e-9 ||
          (await editor.transact(
            async () => {
              const base = rotation.copy
                ? translateSelection(project, draft.ids, [0, 0, 0], true, selectedGroupId)
                : { project, ids: draft.ids, groupId: selectedGroupId };
              resultIds = base.ids;
              resultGroup = base.groupId;
              const results = await editor.cad.rotate(
                base.project.bodies.filter((b) => base.ids.includes(b.id)),
                rotation.pivot,
                rotation.axis,
                rotation.angle,
              );
              return applyRotation(base.project, results, rotation);
            },
            rotation.copy
              ? `Kierretty kopio · ${parts.length} osaa · ${rotation.angle}°`
              : 'Valinta kierretty.',
          ));
        if (success) {
          finishOperation(resultIds[0]);
          setSelectedIds(resultIds);
          setSelectedGroupId(resultGroup);
        }
      } else if (tool === 'boolean') {
        committing.current = true;
        await applyBooleanOperation();
      } else if (tool === 'offset') {
        const target = faceRef.current,
          source = project.bodies.find((b) => b.id === target?.bodyId);
        if (!target || !source || (editingBodyId && source.id !== editingBodyId)) {
          editor.setMessage('Valitse sisennettävä pinta.');
          return;
        }
        const distance = parseLength(fieldsRef.current.offset, true);
        committing.current = true;
        let region: FaceRef | undefined;
        if (
          await editor.transact(
            async () => {
              requireMovable([source], project.groups);
              const result = await editor.cad.offset(source, target.face, distance);
              region = result.face;
              return {
                ...project,
                bodies: project.bodies.map((b) => (b.id === source.id ? result.body : b)),
              };
            },
            distance < 0
              ? 'Ulkokehä valmis. E: nosta kehä seiniksi.'
              : 'Sisennys valmis. E: työnnä aluetta sisään tai leikkaa läpi.',
          )
        ) {
          hoveredFaceRef.current = undefined;
          finishOperation(source.id, region);
        }
      } else if (tool === 'extrude') {
        const target = faceRef.current,
          source = project.bodies.find((b) => b.id === target?.bodyId);
        if (!target || !source || (editingBodyId && source.id !== editingBodyId)) {
          editor.setMessage('Osoita pintaa ja aloita veto.');
          return;
        }
        const distance = extrusionValue();
        if (Math.abs(distance) < 1e-8) {
          editor.setMessage('Mitta on jo haluttu. Kappale säilyi ennallaan.');
          finishOperation(source.id);
          return;
        }
        committing.current = true;
        let repeatProfile: Body | undefined;
        if (
          await editor.transact(async () => {
            if (
              distance < 0 &&
              featureIsSolid(source.feature) &&
              editor.meshes
                .find((m) => m.id === source.id)
                ?.faces.find((f) => f.ref === target.face)?.planar
            ) {
              try {
                repeatProfile = await editor.cad.faceProfile(source, target.face);
              } catch {
                /* Optional repetition must never prevent the face edit itself. */
              }
            }
            const next = await editor.cad.pushPull(source, target.face, distance);
            return {
              ...project,
              bodies: project.bodies.map((b) => (b.id === next.id ? next : b)),
            };
          }, 'Pintaa muokattu.')
        ) {
          finishOperation(source.id);
          if (repeatProfile)
            setRepeatOpening({
              profile: repeatProfile,
              targetIds: [source.id],
              pattern: { ...singleOpening, first: 1, depth: -distance },
              revision: editor.revision(),
            });
        }
      } else if (tool === 'pen') {
        if (!forceClose && (lockRef.current.size || penRotationRef.current) && hoverRef.current) {
          const point = precisePenPoint(hoverRef.current);
          if (Math.hypot(...sub(point, penRef.current.at(-1)!)) < 1e-8) {
            editor.setError('');
            editor.setMessage('Siirtymä on nolla. Jatka osoittamalla seuraavan viivan suunta.');
            clearLocks();
            document
              .querySelector<HTMLCanvasElement>('canvas[data-testid="viewport"]')
              ?.focus({ preventScroll: true });
            return;
          }
          penRef.current = [...penRef.current, point];
          if (penMode === 'line')
            measureMemory.remember(Math.hypot(...sub(point, penRef.current.at(-2)!)));
          setPenPoints(penRef.current);
          clearLocks();
          writeFields({ x: '0', y: '0', z: '0', length: '0' });
          // The next number starts a new length; Shift/X/Y/Z must reach the drawing tool.
          document
            .querySelector<HTMLCanvasElement>('canvas[data-testid="viewport"]')
            ?.focus({ preventScroll: true });
          editor.setError('');
          void finishPenPath(false);
          return;
        }
        if (!forceClose) {
          if (penRef.current.length < 2) {
            editor.setMessage('Valitse vähintään kaksi pistettä.');
            return;
          }
          committing.current = true;
          await finishPenPath(true);
          return;
        }
        if (penMode === 'bezier') {
          const originalPoints = penRef.current,
            revision = editor.revision();
          const first = penRef.current[0];
          const points = [...penRef.current];
          if (bezierStyle === 'bezier' && points.length % 3 === 0) points.push(first);
          let curve = await editor.cad.bezier(
            points,
            shapeName || 'Bézier-muoto',
            true,
            bezierStyle,
            constructionLine,
          );
          const thickness = parseLength(fieldsRef.current.thickness, true, true);
          if (thickness) curve = await editor.cad.pushPull(curve, 'surface:0', thickness);
          if (revision !== editor.revision() || originalPoints !== penRef.current) return;
          committing.current = true;
          await commitShape({ ...curve, purpose: shapePurpose });
          return;
        }
        const spatialPoints = penRef.current;
        const spatialNormal = spatialPoints
          .slice(2)
          .map((p) => cross(sub(spatialPoints[1], spatialPoints[0]), sub(p, spatialPoints[0])))
          .find((n) => Math.hypot(...n) > 1e-8);
        if (
          spatialNormal &&
          spatialPoints.some(
            (p) => Math.abs(dot(sub(p, spatialPoints[0]), unit(spatialNormal))) > 1e-5,
          )
        ) {
          if (parseLength(fieldsRef.current.thickness, true, true))
            throw new Error(
              'Eri tasoissa olevan rajauksen pinta tehdään ilman paksuutta. Aseta paksuudeksi 0.',
            );
          const revision = editor.revision();
          const path = await editor.cad.penPath(
            [...spatialPoints, spatialPoints[0]],
            shapeName || 'Kynäpinta',
          );
          const result = constructionLine ? undefined : await editor.cad.penRegions(path, []);
          if (revision !== editor.revision() || spatialPoints !== penRef.current) return;
          if (!constructionLine && result?.bodies.length !== 1)
            throw new Error('Rajaus ei muodosta yhtä ehjää pintaa. Tarkista risteävät viivat.');
          committing.current = true;
          await commitShape({
            ...(result?.bodies[0] ?? path),
            penRegion: undefined,
            purpose: shapePurpose,
          });
          return;
        }
        let candidate = {
          ...makePolygonBody(penRef.current, shapeName || `Kynämuoto ${project.bodies.length + 1}`),
          purpose: shapePurpose,
        };
        const distance = parseLength(fieldsRef.current.thickness, true, true),
          frame = shapeFrameRef.current;
        if (
          editingBodyId &&
          surfaceMode === 'region' &&
          sketchTargetRef.current &&
          frame &&
          penRef.current.some((p) => Math.abs(dot(sub(p, frame.origin), frame.normal)) > 1e-5)
        )
          throw new Error('Pintaan piirretyn muodon pisteiden tulee pysyä piirtotasossa.');
        if (distance) {
          const points = penRef.current,
            start = points[0],
            normal = points
              .slice(2)
              .map((p) => cross(sub(points[1], start), sub(p, start)))
              .find((n) => Math.hypot(...n) > 1e-8)!;
          const plane = sketchTargetRef.current && frame ? frame : createSketchFrame(start, normal);
          candidate = makeProfileBody(
            { kind: 'polygon', points: points.map((p) => toUV(p, plane)) },
            plane,
            distance,
            candidate.name,
            shapePurpose,
          );
        }
        committing.current = true;
        await commitShape(candidate);
      } else if (tool === 'measure') {
        if (
          measureMode === 'free' &&
          measureStart &&
          !continueMeasure &&
          !lockRef.current.size &&
          !freeRotate
        ) {
          resetGesture();
          setAwaitingStart(true);
          editor.setMessage('Mittaviivaketju valmis. Napsauta uuden mittauksen alkupistettä.');
          return;
        }
        if (continueMeasure && measureMode === 'free' && Number(fieldsRef.current.length) === 0)
          return;
        const candidate = makeGuide();
        if (!candidate) {
          editor.setMessage(
            measureMode === 'guide'
              ? 'Valitse ensin kappaleen verteksi tai reuna.'
              : 'Valitse mittaviivan alkupiste.',
          );
          return;
        }
        const ends = guidePoints(project.bodies, candidate);
        if (measureMode === 'free' && ends && Math.hypot(...sub(ends[1], ends[0])) < 0.1) return;
        committing.current = true;
        const committed =
          guidePointEdit && ends
            ? moveGuideEndpoint(
                project.bodies,
                project.guides,
                guidePointEdit,
                candidate.endAnchor ?? { point: ends[1] },
              ).find((g) => g.id === candidate.id)!
            : candidate;
        const result = upsertGuide(project.bodies, project.guides, committed);
        const label = result.unchanged
          ? 'Osuus on jo mittaviivassa.'
          : result.merged
            ? 'Päällekkäiset mittaviivat yhdistetty.'
            : guidePointEdit
              ? 'Mittaviivan pää siirretty. Muut viivat pysyvät paikoillaan.'
              : measureMode === 'guide'
                ? 'Apuviiva lisätty. Piirtäminen ja siirtäminen tarttuvat siihen.'
                : 'Mittaviiva lisätty.';
        if (
          result.unchanged ||
          (await editor.transact({ ...project, guides: result.guides }, label))
        ) {
          if (result.unchanged) editor.setMessage(label);
          measureMemory.remember(
            candidate.offset ? Math.hypot(...candidate.offset) : candidate.length,
          );
          finishOperation();
          setSelectedGuideId(result.guide.id);
          setTab('guides');
          if (continueMeasure && !guidePointEdit && measureMode === 'free' && ends) {
            const next = {
              anchor: candidate.endAnchor ?? { point: ends[1] },
              plane: candidate.plane,
            };
            setMeasureStart(next);
            guideRef.current = { ...next, direction: guideVector(candidate) };
            setGuideDraft(guideRef.current);
            setSelectedGuideId(undefined);
            gestureActive.current = true;
            setAwaitingStart(false);
            writeFields({ length: '0', angle: '0' });
            editor.setMessage(`${label} Jatka päätepisteestä. Enter tai Esc päättää ketjun.`);
          }
        }
      } else {
        const candidate = makePreview();
        if (!candidate) return;
        committing.current = true;
        if (tool === 'circle' && shapeKind === 'sphere') {
          const center = shapeFrameRef.current?.origin ?? candidate.origin;
          const radius = parseLength(fieldsRef.current.width) / 2;
          let id: string | undefined;
          if (
            await editor.transact(async () => {
              const sphere = {
                ...(roundSides === undefined
                  ? await editor.cad.sphere(
                      center,
                      radius,
                      shapeName || `Pallo ${project.bodies.length + 1}`,
                    )
                  : facetedSphere(
                      center,
                      radius,
                      roundSides,
                      shapeName || `Pallo ${project.bodies.length + 1}`,
                    )),
                groupId: openedAssembly,
                purpose: shapePurpose,
              };
              id = sphere.id;
              return { ...project, bodies: [...project.bodies, sphere] };
            }, 'Pallo lisätty. Halkaisija määrää pallon koon.')
          ) {
            measureMemory.remember(radius * 2);
            finishOperation(id);
          }
          return;
        }
        if (tool === 'rectangle' || tool === 'circle') {
          await commitShape(candidate);
          return;
        }
        const source = project.bodies.find((b) => b.id === candidate.id)!;
        const offset = sub(candidate.origin, source.origin);
        const copying = copyMoveRef.current;
        const result = translateSelection(
          project,
          selectedIds.length ? selectedIds : [source.id],
          sub(candidate.origin, source.origin),
          copyMoveRef.current,
          selectedGroupId,
        );
        if (
          await editor.transact(
            result.project,
            copyMoveRef.current
              ? `Kopioitu ${result.ids.length} kappaletta · ${sub(candidate.origin, source.origin)
                  .map((n, i) => (n ? `${'XYZ'[i]} ${n > 0 ? '+' : ''}${formatLength(n)} mm` : ''))
                  .filter(Boolean)
                  .join(' · ')}`
              : `Siirretty ${result.ids.length} kappaletta · ${sub(candidate.origin, source.origin)
                  .map((n, i) => (n ? `${'XYZ'[i]} ${n > 0 ? '+' : ''}${formatLength(n)} mm` : ''))
                  .filter(Boolean)
                  .join(' · ')}`,
          )
        ) {
          finishOperation(result.ids[0]);
          setSelectedIds(result.ids);
          setSelectedGroupId(result.groupId);
          setRepeatStep(
            Math.hypot(...offset) > 1e-8
              ? {
                  revision: editor.revision(),
                  ids: result.ids,
                  groupId: result.groupId,
                  offset,
                  copy: copying,
                }
              : undefined,
          );
          setRepeatCount('1');
        }
      }
    } catch (e) {
      editor.setError((e as Error).message);
    } finally {
      committing.current = false;
    }
  };
  const cancel = (finish = false) => {
    if (!finish && pickOthers) {
      setPickOthers(false);
      return;
    }
    activityHistory.prepare(actionContext);
    const hadGesture =
      gestureActive.current ||
      !!dimensionDraft ||
      !!guideRef.current ||
      !!measureStart ||
      !!penRef.current.length ||
      (tool === 'offset' && !!faceTarget) ||
      (tool === 'detail' && !!detailRequests.length) ||
      (tool === 'boolean' && booleanTools.length > 0) ||
      busy;
    if (!finish && hadGesture) {
      if (busy) editor.cancel();
      resetGesture();
      setAwaitingStart(true);
      writeFields({
        ...defaults,
        ...(tool === 'circle' ? { width: '100', depth: '60' } : {}),
        ...(tool === 'offset' ? { offset: '18' } : tool === 'detail' ? { offset: '2' } : {}),
      });
      setMeasureMenu(false);
      if (tool === 'boolean') {
        setBooleanTools([]);
        setBooleanTargets([]);
        setBooleanActive('targets');
      }
      editor.setError('');
      editor.setMessage(
        'Toiminto peruttu. Työkalu on valmis uuteen aloitukseen. Esc päättää työkalun.',
      );
      return;
    }
    if (busy) editor.cancel();
    resetGesture();
    setTool('select');
    setSelectedGroupId(undefined);
    setMultiSelect(false);
    pickedFaceRef.current = undefined;
    setAwaitingStart(false);
    setSelected(undefined);
    setSelectedIds([]);
    setSelectedFace(undefined);
    setMeasureMenu(false);
    editor.setError('');
    if (openedAssembly && !editingBodyId && !hadGesture && tool === 'select')
      setOpenedAssembly(
        groupAncestors(project.groups, openedAssembly)
          .slice(1)
          .find((g) => g.kind === 'assembly')?.id,
      );
    if (editingBodyId) {
      if (!hadGesture && tool === 'select') {
        setEditingBodyId(undefined);
        setSurfaceMode('new');
        editor.setMessage('Osan muokkaus päätetty. Piirtäminen luo uuden osan.');
      }
      setSelected(editingBodyId);
      setSelectedIds([editingBodyId]);
    }
  };
  const rotateGuide = (free = false) => {
    if (!guideRef.current && selectedGuideId) {
      const guide = project.guides.find((g) => g.id === selectedGuideId);
      if (guide) editGuide(guide);
    }
    if (!guideRef.current) return;
    // Starting an interactive rotation gives Enter to the model, even after
    // Save or a panel button held keyboard focus. Other UI controls keep their
    // normal Enter/Space behavior until this operation is explicitly started.
    document
      .querySelector<HTMLCanvasElement>('canvas[data-testid="viewport"]')
      ?.focus({ preventScroll: true });
    setAxis(undefined);
    constraintRef.current = undefined;
    setPenConstraint(undefined);
    lockRef.current.delete('angle');
    setLocked(new Set(lockRef.current));
    setGuideRotationStep(free ? 0 : 22.5);
    setFreeRotate(true);
    editor.setMessage(
      free
        ? 'Kierrä mittaviivaa hiirellä vapaasti. Napsautus tai Enter hyväksyy.'
        : 'Kierrä mittaviivaa hiirellä · 22,5° askel. Napsautus tai Enter hyväksyy.',
    );
  };
  const rotatePen = () => {
    const start = penRef.current.at(-1);
    if (!start) return;
    const frame = { ...(shapeFrameRef.current ?? createSketchFrame(start)), origin: start };
    const point = hoverRef.current ?? add(start, frame.u);
    const angle = penAngle(frame, point);
    clearLocks();
    setAxis(undefined);
    constraintRef.current = undefined;
    setPenConstraint(undefined);
    changePenRotation({ frame, angle, choosing: true });
    writeFields({ angle: inputNumber(angle) });
    penMove(
      penPointAtLength(
        start,
        penAngleDirection({ frame, angle }),
        Math.hypot(...sub(point, start)),
      ),
    );
    editor.setMessage(
      'Kierrä hiirellä 22,5° välein tai kirjoita kulma. Napsautus tai Enter lukitsee suunnan; sen jälkeen määritä pituus.',
    );
  };
  const acceptPenAngle = () => {
    const rotation = penRotationRef.current;
    if (!rotation) return;
    try {
      const angle = parseAngle(fieldsRef.current.angle);
      changePenRotation({ ...rotation, angle, choosing: false });
      lockRef.current.delete('angle');
      setLocked(new Set(lockRef.current));
      document
        .querySelector<HTMLCanvasElement>('canvas[data-testid="viewport"]')
        ?.focus({ preventScroll: true });
      editor.setMessage(
        'Suunta lukittu. Osoita pituus tai kirjoita mitta. Shift poimii pituuden viitteestä.',
      );
    } catch (e) {
      editor.setError((e as Error).message);
    }
  };
  const penMove = (point?: Vec3, rawPoint = point) => {
    penPointerRef.current = point;
    if (point && penRef.current.length) {
      const start = penRef.current.at(-1)!;
      if (!lockRef.current.has('length')) {
        penDirectionRef.current = penTravelDirection(
          start,
          Math.hypot(...sub(point, start)) > 1e-8 ? point : (rawPoint ?? point),
          constraintRef.current,
          penDirectionRef.current,
        );
        writeFields({
          length: inputNumber(Math.hypot(...sub(point, start))),
        });
        const delta = sub(point, start);
        const travel = sub(rawPoint ?? point, start);
        if (!lockRef.current.size && Math.hypot(...travel) > 1e-8) {
          const index = travel.map(Math.abs).indexOf(Math.max(...travel.map(Math.abs)));
          setPenInputAxis((['x', 'y', 'z'] as const)[index]);
        }
        const patch: Partial<Fields> = {};
        for (const [i, key] of (['x', 'y', 'z'] as const).entries())
          if (!lockRef.current.has(key)) patch[key] = inputNumber(delta[i]);
        writeFields(patch);
      } else {
        // Keep the direction captured before typing; the adjusted preview must
        // never feed back into the sign of the next digit or pointer event.
        penLengthDirectionRef.current ??= penTravelDirection(start, point, constraintRef.current);
      }
      try {
        point = precisePenPoint(point);
        if (lockRef.current.has('length')) {
          const delta = sub(point, start);
          writeFields({
            x: inputNumber(delta[0]),
            y: inputNumber(delta[1]),
            z: inputNumber(delta[2]),
          });
        }
      } catch {}
    }
    hoverRef.current = point;
    setPenHover(point);
  };
  const gesture = (event: Gesture) => {
    gestureActive.current = true;
    const patch: Partial<Fields> = {};
    if (event.type === 'profile') {
      if (tool === 'rectangle') rectangleGestureRef.current = event;
      if (!lockRef.current.has('width')) patch.width = String(event.width);
      if (!lockRef.current.has('depth')) patch.depth = String(event.depth);
      let frame = event.frame;
      if (tool === 'rectangle' && event.start && event.end) {
        const relative = { ...frame, origin: event.start },
          delta = toUV(event.end, relative);
        let w = event.width,
          d = event.depth;
        try {
          if (lockRef.current.has('width')) w = parseLength(fieldsRef.current.width);
          if (lockRef.current.has('depth')) d = parseLength(fieldsRef.current.depth);
        } catch {
          return;
        }
        frame = {
          ...frame,
          origin: fromUV(
            rectangleOrigin === 'center'
              ? [-w / 2, -d / 2]
              : [delta[0] < 0 ? -w : 0, delta[1] < 0 ? -d : 0],
            relative,
          ),
        };
      }
      shapeFrameRef.current = frame;
      setShapeFrame(frame);
      patch.x = String(frame.origin[0]);
      patch.y = String(frame.origin[1]);
      patch.z = String(frame.origin[2]);
      writeFields(patch);
    } else if (event.type === 'rectangle') {
      rectangleGestureRef.current = event;
      if (!lockRef.current.has('width')) patch.width = String(event.width);
      if (!lockRef.current.has('depth')) patch.depth = String(event.depth);
      const origin = [...event.origin];
      if (event.start)
        for (const [i, key] of ['width', 'depth'].entries()) {
          if (lockRef.current.has(key) && origin[i] < event.start[i])
            try {
              origin[i] = event.start[i] - parseLength(fieldsRef.current[key as 'width' | 'depth']);
            } catch {}
        }
      patch.x = String(origin[0]);
      patch.y = String(origin[1]);
      writeFields(patch);
    } else if (event.type === 'extrude') {
      if (!lockRef.current.has('height') && !lockRef.current.has('remaining')) {
        const travel = event.rawDistance ?? event.distance;
        if (Math.abs(travel) > 1e-8) dragDirection.current = Math.sign(travel);
        extrusionModeRef.current = 'height';
        setExtrusionMode('height');
        writeFields({
          height: `${event.distance >= 0 ? '+' : ''}${inputNumber(event.distance)}`,
        });
      }
    } else if (event.type === 'detail') {
      if (!lockRef.current.has('offset')) writeFields({ offset: inputNumber(event.size) });
    } else if (event.type === 'offset') {
      if (!lockRef.current.has('offset')) writeFields({ offset: inputNumber(event.distance) });
    } else if (event.type === 'move') {
      if (event.rawDelta) moveRawDelta.current = event.rawDelta;
      setMoveInputAxis(event.axis);
      const local = !event.axis && event.direction;
      setMoveDirection(local || undefined);
      const source = transformBodies.find((b) => b.id === event.bodyId) ?? body;
      if (!source) return;
      if (local) {
        if (lockRef.current.has('length')) return;
        const delta = event.rawDelta ?? sub(event.origin, source.origin),
          length = Math.hypot(...delta);
        if (length > 1e-8) moveTravelRef.current = scaleVector(delta, 1 / length);
        else moveTravelRef.current ??= local;
        patch.length = inputNumber(Math.hypot(...sub(event.origin, source.origin)));
      } else if (lockRef.current.delete('length')) {
        setLocked(new Set(lockRef.current));
      }
      for (const [i, key] of ['x', 'y', 'z'].entries())
        if (!lockRef.current.has(key))
          patch[key as 'x' | 'y' | 'z'] = String(
            Math.round((event.origin[i] - source.origin[i]) * 1e8) / 1e8,
          );
      writeFields(patch);
    } else if (event.type === 'measure') {
      const start = resolveAnchor(project.bodies, event.anchor);
      if (!start) return;
      const length = Math.hypot(...event.end.map((n, i) => n - start[i]));
      if (length >= 0.1) {
        if (!lockRef.current.has('length'))
          patch.length = String(Math.round((event.edgeLength ?? length) * 100) / 100);
        if (!lockRef.current.has('angle'))
          patch.angle = String(
            Math.round(angleBetween(start, event.end, event.plane, true) * 100) / 100,
          );
      }
      if (event.direction && !lockRef.current.has('angle'))
        patch.angle = String(
          Math.round(angleBetween([0, 0, 0], event.direction, event.plane, true) * 100) / 100,
        );
      if (event.offset && !lockRef.current.has('offset'))
        patch.offset = String(Math.round(Math.hypot(...event.offset) * 100) / 100);
      writeFields(patch);
      guideRef.current = {
        anchor: event.anchor,
        plane: event.plane,
        id: guideRef.current?.id,
        endAnchor: measureMode === 'free' && !lockRef.current.size ? event.endAnchor : undefined,
        direction: lockRef.current.has('angle') ? guideRef.current?.direction : event.direction,
        offset: event.offset ?? guideRef.current?.offset,
        offsetDirection: event.offsetDirection ?? guideRef.current?.offsetDirection,
        xray: guideRef.current?.xray,
        edgeLength: event.edgeLength,
      };
      setGuideDraft(guideRef.current);
    } else if (event.type === 'pen') {
      if (committing.current || busy) return;
      if (penRotationRef.current?.choosing) {
        acceptPenAngle();
        return;
      }
      if (event.close && !lockRef.current.size) {
        void apply(true);
        return;
      }
      try {
        precisePenPoint(event.point); // Validate numeric input before committing.
        penMove(event.point);
      } catch (e) {
        editor.setError((e as Error).message);
        return;
      }
      penRef.current = [...penRef.current, hoverRef.current ?? event.point];
      if (penMode === 'line' && penRef.current.length > 1)
        measureMemory.remember(Math.hypot(...sub(penRef.current.at(-1)!, penRef.current.at(-2)!)));
      setPenPoints(penRef.current);
      clearLocks();
      writeFields({ x: '0', y: '0', z: '0' });
      editor.setError('');
      void finishPenPath(false);
    }
  };
  const knifeTargets = visibleBodies.filter(
    (b) =>
      featureIsSolid(b.feature) &&
      !bodyLocked(b, project.groups) &&
      (!selectedIds.length || selectedIdSet.has(b.id)) &&
      (!editingBodyId || b.id === editingBodyId) &&
      inAssembly(project, b.id, openedAssembly),
  );
  const applyKnife = async (rays: import('./cad/modeling').KnifeRay[], curveNormal?: Vec3) => {
    if (busy || committing.current) return;
    if (!knifeTargets.length) {
      editor.setMessage('Valitse muokattava tilavuuskappale tai vapauta sen lukitus.');
      return;
    }
    committing.current = true;
    try {
      let pieces: string[] = [];
      const ok = await editor.transact(async () => {
        requireMovable(knifeTargets, project.groups);
        let result = await editor.cad.knife(knifeTargets, rays, curveNormal);
        if (!result.affected.length)
          throw new Error(
            'Viiva ei halkaissut kappaletta. Vedä reitti kappaleen reunasta reunaan tai sulje siluetti sen sisällä.',
          );
        if (!knifeUnique)
          result = await linkSplitCopies(project, result, (source, targets) =>
            editor.cad.instances(source, targets),
          );
        pieces = result.pieces;
        return applySplitResult(project, result);
      }, 'Veitsi · osat paloiteltu. Molemmat puolet säilyvät; Peru palauttaa alkuperäiset osat.');
      if (ok) {
        finishOperation(pieces[0]);
        setEditingBodyId(undefined);
        setSurfaceMode('new');
        setSelected(undefined);
        setSelectedIds([]);
        setSelectedFace(undefined);
        setSelectedGroupId(undefined);
        setKnifePicking(true);
        setKnifeImpactPicking(false);
        setKnifeDirection(rays[0].direction);
        editor.setMessage(
          'Valitse leikattu pala: poista tai murenna ja heitä. Leikkaa jatkaa veitsellä.',
        );
      }
    } finally {
      committing.current = false;
    }
  };
  const softenSelected = () => {
    if (!body || bodyLocked(body, project.groups)) return;
    begin('detail');
    setDetailOperation('fillet');
    const mesh = editor.meshes.find((m) => m.id === body.id);
    setDetailTarget({
      bodyId: body.id,
      indices: (mesh?.detailEdges ?? []).map((e) => e.index),
    });
    setAwaitingStart(false);
    gestureActive.current = true;
    editor.setMessage(
      'Pehmennä reunat: säädä pyöristyksen säde ja hyväksy Enterillä. Esikatselu näyttää mittoihin tulevan muutoksen.',
    );
  };
  const mergeSelected = async () => {
    if (busy) return;
    try {
      const sources = project.bodies.filter((b) => selectedIdSet.has(b.id));
      requireMovable(sources, project.groups);
      const planar = sources.every((b) => !featureIsSolid(b.feature));
      let candidate: Body | undefined;
      if (
        await editor.transact(
          async () => {
            candidate = planar ? await editor.cad.mergePlanar(sources) : mergeBodies(sources);
            return applyBoolean(
              project,
              sources.map((b) => b.id),
              [],
              [candidate],
              'join',
              false,
            );
          },
          planar
            ? 'Muodot yhdistetty. Päällekkäisyydet ja sisäiset rajat poistettu. Peru palauttaa alkuperäiset muodot.'
            : 'Valitut osat yhdistetty yhdeksi objektiksi. Peru palauttaa erilliset osat.',
        )
      )
        select(candidate!.id);
    } catch (e) {
      editor.setError((e as Error).message);
    }
  };
  const patchAnnotation = (
    kind: 'dimensions' | 'guides',
    ids: string[],
    patch: AnnotationPatch,
  ) => {
    if (busy) return;
    const next = {
      ...project,
      [kind]: project[kind].map((a) => (ids.includes(a.id) ? { ...a, ...patch } : a)),
    };
    void editor.transact(
      next,
      'lineColor' in patch || 'labelColor' in patch || 'labelShape' in patch || 'lineStyle' in patch
        ? 'Merkinnän ulkoasu muutettu.'
        : patch.labelRotation !== undefined
          ? 'Mittatekstin kierto muutettu.'
          : patch.hidden === undefined
            ? 'Merkinnän teksti muutettu.'
            : patch.hidden
              ? 'Merkintä piilotettu.'
              : 'Merkintä palautettu näkyviin.',
    );
  };
  const selectDimension = (id: string, additive = false, editing = false) => {
    if (busy) return;
    if (tool !== 'select') resetGesture();
    if (!additive) setSelectedMarkupIds([]);
    if (!additive && selectedIds.length + selectedGuideIds.length + selectedDimensionIds.length > 1)
      activityHistory.prepare(actionContext);
    setTool('select');
    if (!additive) {
      setSelected(undefined);
      setSelectedIds([]);
      setSelectedGroupId(undefined);
      setSelectedGuideIds([]);
    }
    setSelectedFace(undefined);
    setSelectedDimensionIds(
      additive
        ? selectedDimensionSet.has(id)
          ? selectedDimensionIds.filter((key) => key !== id)
          : [...selectedDimensionIds, id]
        : [id],
    );
    setPanelOpen(true);
    setTab('dimensions');
    setAnnotationFocus((n) => (editing ? n + 1 : 0));
    editor.setMessage('Dimensio valittu. Muokkaa tekstiä tai näkyvyyttä oikealla.');
  };
  const selectMarkup = (id: string, additive = false) => {
    if (busy) return;
    if (tool !== 'select' && !markupMode) resetGesture();
    if (!additive) {
      setSelected(undefined);
      setSelectedIds([]);
      setSelectedGroupId(undefined);
      setSelectedGuideIds([]);
      setSelectedDimensionIds([]);
    }
    if (!markupMode) setTool('select');
    setSelectedMarkupIds((old) =>
      additive ? (old.includes(id) ? old.filter((key) => key !== id) : [...old, id]) : [id],
    );
    setSelectedFace(undefined);
    setPanelOpen(true);
    setTab('markups');
  };
  const commitMarkup = async (markup: Markup, editText = false) => {
    if (busy) return;
    const existing = project.annotations?.some((m) => m.id === markup.id);
    if (
      await editor.transact(
        {
          ...project,
          annotations: [...(project.annotations ?? []).filter((m) => m.id !== markup.id), markup],
        },
        existing
          ? 'Merkintä päivitetty.'
          : markup.kind === 'area'
            ? 'Pinta-alue yhdistetty ja tallennettu.'
            : markup.kind === 'highlight'
              ? 'Korostusalue tallennettu.'
              : 'Huomautus tallennettu.',
      )
    ) {
      resetGesture();
      setSelected(undefined);
      setSelectedIds([]);
      setSelectedGroupId(undefined);
      setSelectedMarkupIds([markup.id]);
      setTab('markups');
      if (editText && markup.kind === 'note')
        setMarkupFocus({ id: markup.id, serial: performance.now() });
      if (markup.kind === 'area' && !existing)
        setAreaName(
          `Pinta-alue ${(project.annotations ?? []).filter((m) => m.kind === 'area').length + 2}`,
        );
    }
  };
  const changeMarkup = (markup: Markup) => {
    if (busy) return;
    void editor.transact(
      {
        ...project,
        annotations: project.annotations?.map((m) => (m.id === markup.id ? markup : m)),
      },
      'Merkintä päivitetty.',
    );
  };
  const removeMarkup = (ids: string[]) => {
    if (!busy)
      void editor
        .transact(
          {
            ...project,
            annotations: (project.annotations ?? []).filter((m) => !ids.includes(m.id)),
          },
          'Merkinnät poistettu.',
        )
        .then((ok) => {
          if (ok) setSelectedMarkupIds([]);
        });
  };
  const selectGuide = (id: string, additive = false) => {
    if (busy) return;
    resetGesture();
    setTool('select');
    if (!additive) {
      setSelected(undefined);
      setSelectedIds([]);
      setSelectedGroupId(undefined);
    }
    setSelectedFace(undefined);
    setSelectedGuideIds(
      additive
        ? selectedGuideSet.has(id)
          ? selectedGuideIds.filter((key) => key !== id)
          : [...selectedGuideIds, id]
        : [id],
    );
    setAwaitingStart(true);
    setTab('guides');
    setPanelOpen(true);
    if (additive) {
      setSelectedDimensionIds(selectedDimensionIds);
      setSelectedMarkupIds(selectedMarkupIds);
    }
    editor.setMessage('Viiva valittu. Valitse toiminto viivan valikosta.');
  };
  const removeGuide = async (id: string) => {
    if (busy) return;
    if (
      await editor.transact(
        { ...project, guides: project.guides.filter((g) => g.id !== id) },
        'Viiva poistettu. Peru palauttaa sen.',
      )
    ) {
      resetGesture();
      setAwaitingStart(true);
    }
  };
  const editGuide = (guide: Guide) => {
    resetGesture();
    setTool('measure');
    setAwaitingStart(false);
    setMode('model');
    setMeasureMode(guide.mode);
    setDraftId(guide.id);
    setSelectedGuideId(guide.id);
    guideRef.current = {
      anchor: guide.anchor,
      plane: guide.plane,
      endAnchor: guide.endAnchor,
      id: guide.id,
      direction: guide.direction,
      offset: guide.offset,
      xray: guide.xray,
    };
    setGuideDraft(guideRef.current);
    writeFields({
      ...defaults,
      length: String(guide.length),
      angle: String(guide.angle),
      offset: String(Math.hypot(...(guide.offset ?? [0, 0, 0]))),
    });
  };
  const editGuidePoint = (target: GuideEndpoint) => {
    const guide = project.guides.find((g) => g.id === target.guideId && g.mode === 'free');
    if (!guide || busy) return;
    const points = guidePoints(project.bodies, guide);
    if (!points) return;
    const fixed = target.end === 0 ? 1 : 0;
    editGuide(guide);
    setGuidePointEdit(target);
    gestureActive.current = true;
    const delta = sub(points[target.end], points[fixed]);
    guideRef.current = {
      ...guideRef.current!,
      anchor: guideEndAnchor(project.bodies, guide, fixed),
      endAnchor: guideEndAnchor(project.bodies, guide, target.end),
      offset: undefined,
      direction: unit(delta),
    };
    setGuideDraft(guideRef.current);
    writeFields({
      ...defaults,
      length: String(Math.hypot(...delta)),
      angle: String(angleBetween(points[fixed], points[target.end], guide.plane, true)),
    });
    editor.setMessage(
      'Siirrä valitun mittaviivan päätä. Muut viivat jäävät paikoilleen. Klikkaus tai Enter hyväksyy, Esc peruu.',
    );
  };
  const rotation = useMemo(() => {
    if (!rotationDraft || awaitingStart) return;
    try {
      return { ...rotationDraft, angle: rotationAngle(fields.angle) };
    } catch {
      return { ...rotationDraft, angle: 0 };
    }
  }, [rotationDraft, fields.angle, awaitingStart]);
  const scaling = (() => {
    if (tool !== 'scale' || awaitingStart || !scalingDraft) return;
    try {
      return scalingValue();
    } catch {
      return { ...scalingDraft, factors: [1, 1, 1] as Vec3 };
    }
  })();
  const scaleDimensions = scalingDraft
    ? scaleSize(transformBodies.filter((b) => scalingDraft.ids.includes(b.id)))
    : [0, 0, 0];
  const numericFields: NumericField[] =
    tool === 'scale'
      ? [
          {
            key: 'factor',
            label: 'Kerroin',
            value: fields.factor,
            unit: '×',
            testId: 'scale-factor',
          },
          ...(['x', 'y', 'z'] as const).flatMap((axis, i) =>
            scaleDimensions[i] > 1e-6 && scalingDraft && scaleAxes(scalingDraft.mode).includes(axis)
              ? [
                  {
                    key: axis,
                    label: `Tavoitemitta ${axis.toUpperCase()}`,
                    value: fields[axis],
                    unit: 'mm',
                    testId: `scale-${axis}`,
                  },
                ]
              : [],
          ),
        ]
      : tool === 'detail'
        ? [
            {
              key: 'offset',
              label: detailOperation === 'fillet' ? 'Säde' : 'Viisteen koko',
              value: fields.offset,
              unit: 'mm',
              testId: 'detail-size',
            },
          ]
        : tool === 'offset'
          ? faceTarget
            ? [
                {
                  key: 'offset',
                  label: 'Offset',
                  value: fields.offset,
                  unit: 'mm',
                  testId: 'offset-input',
                },
              ]
            : []
          : tool === 'rotate'
            ? [
                {
                  key: 'angle',
                  label: 'Kiertokulma',
                  value: fields.angle,
                  unit: '°',
                  testId: 'rotation-angle',
                  signed: true,
                },
              ]
            : tool === 'circle'
              ? [
                  {
                    key: 'width',
                    label: shapeKind === 'ellipse' ? 'Halkaisija · X' : 'Halkaisija',
                    value: fields.width,
                    unit: 'mm',
                    testId: 'diameter-input',
                  },
                  ...(shapeKind === 'ellipse'
                    ? [
                        {
                          key: 'depth',
                          label: 'Halkaisija · Y',
                          value: fields.depth,
                          unit: 'mm',
                          testId: 'ellipse-depth',
                        },
                      ]
                    : []),
                ]
              : tool === 'rectangle'
                ? [
                    {
                      key: 'width',
                      label: 'Leveys · X',
                      value: fields.width,
                      unit: 'mm',
                      testId: 'width-input',
                    },
                    {
                      key: 'depth',
                      label: 'Syvyys · Y',
                      value: fields.depth,
                      unit: 'mm',
                      testId: 'depth-input',
                    },
                  ]
                : tool === 'extrude'
                  ? faceTarget
                    ? [
                        {
                          key: 'height',
                          label: 'Pinnan siirtymä',
                          value:
                            extrusionMode === 'height'
                              ? fields.height
                              : `${faceDistance >= 0 ? '+' : ''}${inputNumber(faceDistance)}`,
                          unit: 'mm',
                          testId: 'height-input',
                          signed: true,
                        },
                        ...(faceSpan
                          ? [
                              {
                                key: 'remaining',
                                label: 'Toteutuva kokonaismitta',
                                value:
                                  extrusionMode === 'remaining'
                                    ? fields.remaining
                                    : inputNumber(finalSize!),
                                unit: 'mm',
                                testId: 'remaining-input',
                              },
                            ]
                          : []),
                      ]
                    : []
                  : tool === 'measure'
                    ? [
                        {
                          key: guideDraft?.offset ? 'offset' : 'length',
                          label: guideDraft?.offset ? 'Etäisyys lähtökohdasta' : 'Pituus',
                          value: guideDraft?.offset ? fields.offset : fields.length,
                          unit: 'mm',
                          testId: 'guide-length',
                        },
                        {
                          key: 'angle',
                          label: 'Kulma',
                          value: fields.angle,
                          unit: '°',
                          testId: 'guide-angle',
                        },
                      ]
                    : tool === 'pen'
                      ? [
                          ...(penRotation
                            ? [
                                {
                                  key: 'angle',
                                  label: 'Kulma piirtotasossa',
                                  value: fields.angle,
                                  unit: '°',
                                  testId: 'pen-angle',
                                  signed: true,
                                },
                              ]
                            : []),
                          {
                            key: 'length',
                            label: penConstraint
                              ? 'Pituus lukitulla suunnalla'
                              : 'Pituus piirtosuuntaan',
                            value: fields.length,
                            unit: 'mm',
                            testId: 'pen-length',
                            signed: true,
                          },
                          ...(!penConstraint && !penRotation
                            ? [
                                penInputAxis,
                                ...(['x', 'y', 'z'] as Axis[]).filter((a) => a !== penInputAxis),
                              ].map((key) => ({
                                key,
                                label: `Siirtymä · ${key.toUpperCase()}`,
                                value: fields[key],
                                unit: 'mm',
                                testId: `move-${key}`,
                                signed: true,
                              }))
                            : []),
                        ]
                      : tool === 'move' && moveDirection && !axis
                        ? [
                            {
                              key: 'length',
                              label: 'Siirtymä reunan suuntaan',
                              value: fields.length,
                              unit: 'mm',
                              testId: 'move-distance',
                              signed: true,
                            },
                          ]
                        : ['x', 'y', 'z'].map((key) => ({
                            key,
                            label: `Siirtymä · ${key.toUpperCase()}`,
                            value: fields[key as 'x' | 'y' | 'z'],
                            unit: 'mm',
                            testId: `move-${key}`,
                            signed: true,
                          }));
  const removeBody = async () => {
    const ids = selectedIds.length ? selectedIds : body ? [body.id] : [];
    if (busy) return;
    if (editingBodyId && ids.length) {
      if (!body || body.id !== editingBodyId || !selectedFace) {
        editor.setMessage('Valitse poistettava pinta. Lopeta muokkaus poistaaksesi koko osan.');
        return;
      }
      let kept = true;
      if (
        await editor.transact(async () => {
          requireMovable([body], project.groups);
          const result = await editor.cad.removeFaces(body, [selectedFace]);
          kept = result.length > 0;
          return kept
            ? { ...project, bodies: project.bodies.map((b) => (b.id === body.id ? result[0] : b)) }
            : removeSelection(project, [body.id]);
        }, 'Pinta poistettu. Peru palauttaa sen.')
      ) {
        select(kept ? body.id : undefined, undefined, false, true);
      }
      return;
    }
    if (
      !ids.length &&
      !selectedGuideIds.length &&
      !selectedDimensionIds.length &&
      !selectedMarkupIds.length
    ) {
      if (selectedGroup) await removeGroup(selectedGroup.id);
      return;
    }
    try {
      const cleaned = ids.length ? removeSelection(project, ids) : project;
      if (
        await editor.transact(
          {
            ...cleaned,
            guides: cleaned.guides.filter((g) => !selectedGuideSet.has(g.id)),
            dimensions: cleaned.dimensions.filter((d) => !selectedDimensionSet.has(d.id)),
            annotations: cleaned.annotations?.filter((m) => !selectedMarkupIds.includes(m.id)),
          },
          `${[ids.length ? `${ids.length} osaa` : '', selectedGuideIds.length ? `${selectedGuideIds.length} viivaa` : '', selectedDimensionIds.length ? `${selectedDimensionIds.length} dimensiota` : '', selectedMarkupIds.length ? `${selectedMarkupIds.length} merkintää` : ''].filter(Boolean).join(' + ')} poistettu. Peru palauttaa koko valinnan.`,
        )
      )
        select(undefined, undefined, false, true);
    } catch (e) {
      editor.setError((e as Error).message);
    }
  };
  const copyBody = () => {
    if (!selectedIds.length && !body) return;
    begin('move');
    changeCopyMove(true);
    editor.setMessage(
      'Kopioi valinta: tartu osan kulmaan tai anna siirtymä. Enter hyväksyy, Esc peruu.',
    );
  };
  const mirrorSelected = async (axis: MirrorAxis, copy = false) => {
    const ids = selectedIds.length ? selectedIds : selected ? [selected] : [];
    const parts = project.bodies.filter((b) => ids.includes(b.id));
    if (!parts.length) {
      editor.setMessage('Valitse ensin peilattava osa tai ryhmä.');
      return;
    }
    try {
      requireMovable(parts, project.groups);
      const pivot = bodiesCenter(parts);
      const axisLabel = axis.toUpperCase();
      let resultIds = ids,
        resultGroup = selectedGroupId;
      const success = await editor.transact(
        async () => {
          const base = copy
            ? translateSelection(project, ids, [0, 0, 0], true, selectedGroupId)
            : { project, ids, groupId: selectedGroupId };
          resultIds = base.ids;
          resultGroup = base.groupId;
          const results = await editor.cad.mirror(
            base.project.bodies.filter((b) => base.ids.includes(b.id)),
            pivot,
            axis,
          );
          return applyMirror(base.project, results, pivot, axis);
        },
        copy
          ? `Peilattu kopio (${axisLabel}) · ${parts.length} osaa`
          : `Valinta peilattu ${axisLabel}-suunnassa.`,
      );
      if (success) {
        finishOperation(resultIds[0]);
        setSelectedIds(resultIds);
        setSelectedGroupId(resultGroup);
      }
    } catch (error) {
      editor.setError((error as Error).message);
    }
  };
  const patchBodies = async (ids: string[], patch: Partial<Body>) => {
    if (busy) return;
    const success = await editor.transact(
      {
        ...project,
        bodies: project.bodies.map((b) => {
          if (!ids.includes(b.id)) return b;
          if (patch.localMaterial === false && b.component) {
            const family = project.bodies.filter(
              (other) => other.component?.id === b.component?.id,
            );
            const shared = family.find((other) => !other.localMaterial) ?? family[0];
            return {
              ...b,
              ...patch,
              color: shared.color,
              material: shared.material,
              appearance: shared.appearance,
            };
          }
          return { ...b, ...patch };
        }),
      },
      patch.locked === true
        ? 'Kappale kiinnitetty paikalleen. G vapauttaa.'
        : patch.locked === false
          ? 'Kiinnitys vapautettu.'
          : 'Kappaleen tiedot päivitetty.',
    );
    if (success && (patch.locked !== undefined || patch.hidden !== undefined)) {
      if (patch.hidden === true) {
        const hiddenSet = new Set(ids);
        const remaining = selectedIds.filter((id) => !hiddenSet.has(id));
        setSelectedIds(remaining);
        setSelected((old) => (old && !hiddenSet.has(old) ? old : remaining[0]));
        if (selectedFace && hiddenSet.has(selectedFace.split(':')[0])) setSelectedFace(undefined);
        if (!remaining.length) {
          setSelectedGroupId(undefined);
          setMultiSelect(false);
        }
      }
      resetGesture();
      setAwaitingStart(true);
    }
  };
  const hidden = useMemo(() => hiddenItems(project), [project]);
  const hasHideSelection = !!(
    selectedIds.length ||
    selectedGroup ||
    selectedGuideIds.length ||
    selectedDimensionIds.length ||
    selectedMarkupIds.length
  );
  const hideSelected = async () => {
    if (busy || !hasHideSelection) return;
    const next: Project = {
      ...project,
      bodies: project.bodies.map((b) =>
        !selectedGroup && selectedIdSet.has(b.id) ? { ...b, hidden: true } : b,
      ),
      groups: project.groups.map((g) => (g.id === selectedGroup?.id ? { ...g, hidden: true } : g)),
      guides: project.guides.map((g) => (selectedGuideSet.has(g.id) ? { ...g, hidden: true } : g)),
      dimensions: project.dimensions.map((d) =>
        selectedDimensionSet.has(d.id) ? { ...d, hidden: true } : d,
      ),
      annotations: project.annotations?.map((m) =>
        selectedMarkupIds.includes(m.id) ? { ...m, hidden: true } : m,
      ),
    };
    if (!newlyHidden(project, next).size) return;
    if (await editor.transact(next, 'Valinta piilotettu. Shift+H palauttaa viimeksi piilotetut.')) {
      setSelected(undefined);
      setSelectedIds([]);
      setSelectedGroupId(undefined);
      setSelectedFace(undefined);
      setSelectedGuideIds([]);
      setSelectedDimensionIds([]);
      setSelectedMarkupIds([]);
      setMultiSelect(false);
      resetGesture();
      setAwaitingStart(true);
    }
  };
  const revealHidden = async (all: boolean) => {
    const items = all ? hidden : editor.lastHidden;
    if (busy || !items.size) return;
    if (
      await editor.transact(
        revealItems(project, items),
        all ? 'Kaikki piilotetut näytetään.' : 'Viimeksi piilotetut palautettu näkyviin.',
      )
    ) {
      resetGesture();
      setAwaitingStart(true);
    }
  };
  const visibilityActions: QuickAction[] = [
    {
      label: 'Piilota valinta · H',
      run: () => void hideSelected(),
      disabled: busy || !hasHideSelection,
    },
    {
      label: 'Näytä viimeksi piilotetut · Shift+H',
      run: () => void revealHidden(false),
      disabled: busy || !editor.lastHidden.size,
    },
    {
      label: 'Näytä kaikki piilotetut · Alt+H',
      run: () => void revealHidden(true),
      disabled: busy || !hidden.size,
    },
  ];
  const holdSelected = () => {
    if (busy) return;
    if (selectedGroup) {
      if (groupAncestors(project.groups, selectedGroup.parentId).some((g) => g.locked)) {
        void editor.transact(
          setSelectionHold(project, selectedIds, false),
          'Valitut osat vapautettu lukituksesta.',
        );
        return;
      }
      const held =
        selectedGroup.locked ||
        groupBodies(project, selectedGroup.id).some((b) => bodyLocked(b, project.groups));
      void patchGroup(selectedGroup.id, { locked: !held });
      return;
    }
    const ids = selectedIds.length ? selectedIds : selected ? [selected] : [];
    if (!ids.length || busy) return;
    const unlock = project.bodies.some((b) => ids.includes(b.id) && bodyLocked(b, project.groups));
    void editor.transact(
      setSelectionHold(project, ids, !unlock),
      unlock ? 'Valitut osat vapautettu lukituksesta.' : 'Valitut osat lukittu.',
    );
  };
  const originSelected = async (reference: 'min' | 'center') => {
    try {
      const ids = selectedIds.length ? selectedIds : selected ? [selected] : [];
      if (
        await editor.transact(moveToOrigin(project, ids, reference), 'Valinta siirretty origoon.')
      ) {
        resetGesture();
        setAwaitingStart(true);
        fit();
      }
    } catch (error) {
      editor.setError((error as Error).message);
    }
  };
  const patchGroup = async (id: string, patch: Partial<import('./model/project').BodyGroup>) => {
    if (busy) return;
    try {
      let next = 'parentId' in patch ? reparentGroup(project, id, patch.parentId) : project;
      if (patch.locked !== undefined) next = setGroupHold(next, id, patch.locked);
      if (
        await editor.transact(
          {
            ...next,
            groups: next.groups.map((g) => (g.id === id ? { ...g, ...patch } : g)),
          },
          'Ryhmän tiedot päivitetty.',
        )
      ) {
        if (patch.hidden === true) {
          const hiddenBodyIds = new Set(groupBodies(project, id).map((b) => b.id));
          const remaining = selectedIds.filter((bodyId) => !hiddenBodyIds.has(bodyId));
          setSelectedIds(remaining);
          setSelected((old) => (old && !hiddenBodyIds.has(old) ? old : remaining[0]));
          if (selectedFace && hiddenBodyIds.has(selectedFace.split(':')[0]))
            setSelectedFace(undefined);
          if (
            selectedGroupId === id ||
            (selectedGroupId && groupContains(project.groups, id, selectedGroupId)) ||
            !remaining.length
          ) {
            setSelectedGroupId(undefined);
          }
          if (!remaining.length) setMultiSelect(false);
        }
        resetGesture();
        setAwaitingStart(true);
      }
    } catch (e) {
      editor.setError((e as Error).message);
    }
  };
  const arrangeTree = async (move: TreeMove, parentId?: string, targetBodyId?: string) => {
    if (busy || editingBodyId || editing || tool === 'boolean') return;
    if (openedAssembly) {
      editor.setMessage('Sulje kokoonpano ennen hierarkian järjestämistä.');
      return;
    }
    try {
      const created = targetBodyId ? groupAroundBody(project, move, targetBodyId) : undefined;
      const next = created?.project ?? moveInTree(project, move, parentId);
      if (next === project) return;
      if (
        await editor.transact(
          next,
          created
            ? 'Osat ryhmitelty. Voit nimetä ryhmän listassa.'
            : parentId
              ? 'Valinta siirretty ryhmään.'
              : 'Valinta siirretty päätasolle.',
        )
      ) {
        resetGesture();
        setAwaitingStart(true);
        setSelectedGroupId(created?.groupId ?? (move.kind === 'group' ? move.id : undefined));
        const ids = created
          ? groupBodies(next, created.groupId).map((b) => b.id)
          : move.kind === 'group'
            ? groupBodies(next, move.id).map((b) => b.id)
            : move.ids;
        setSelectedIds(ids);
        setSelected(ids[0]);
      }
    } catch (e) {
      editor.setError((e as Error).message);
    }
  };
  const createGroup = async (parentId?: string, assembly = false) => {
    if (busy) return;
    const group = {
      id: uid(),
      name: `${assembly ? 'Kokoonpano' : 'Ryhmä'} ${project.groups.length + 1}`,
      kind: assembly ? ('assembly' as const) : ('folder' as const),
      hidden: false,
      parentId,
    };
    const fullGroups = project.groups.filter(
      (g) =>
        !groupContains(project.groups, g.id, parentId) &&
        groupBodies(project, g.id).length &&
        groupBodies(project, g.id).every((b) => selectedIdSet.has(b.id)),
    );
    const roots = fullGroups.filter(
      (g) =>
        !fullGroups.some(
          (other) => other.id !== g.id && groupContains(project.groups, other.id, g.id),
        ),
    );
    const ok = await editor.transact(
      {
        ...project,
        groups: [
          ...project.groups.map((g) =>
            roots.some((r) => r.id === g.id) ? { ...g, parentId: group.id } : g,
          ),
          group,
        ],
        bodies: project.bodies.map((b) =>
          selectedIdSet.has(b.id) &&
          !roots.some((r) => groupContains(project.groups, r.id, b.groupId))
            ? { ...b, groupId: group.id }
            : b,
        ),
      },
      assembly
        ? 'Kokoonpano luotu. Tuplaklikkaa avataksesi sen.'
        : 'Ryhmä luotu. Voit nimetä sen listassa.',
    );
    if (ok) {
      setSelectedGroupId(group.id);
      setMultiSelect(!assembly);
    }
  };
  const removeGroup = async (id: string) => {
    if (
      await editor.transact(
        dissolveGroup(project, id),
        'Ryhmä poistettu. Osat ja alaryhmät säilyivät ylemmällä tasolla.',
      )
    )
      setSelectedGroupId(undefined);
  };
  useEffect(() => {
    if (
      openedAssembly &&
      (!project.groups.some((g) => g.id === openedAssembly) ||
        groupAncestors(project.groups, openedAssembly).some((g) => g.hidden || g.locked))
    ) {
      setOpenedAssembly(undefined);
      setEditingBodyId(undefined);
    }
  }, [project.groups, openedAssembly]);
  const resetProjectWorkspace = () => {
    setGeometryBodyId(undefined);
    setGeometryStage(undefined);
    setGeometryNextTool(undefined);
    setGeometryClosing(false);
    setEditingBodyId(undefined);
    setOpenedAssembly(undefined);
    setSelectedGroupId(undefined);
    setSelected(undefined);
    setSelectedIds([]);
    setSelectedFace(undefined);
    setSurfaceMode('new');
    finishOperation();
    setTool('select');
    setMode('model');
    setPartsOpen(false);
    setRenderOpen(false);
    setLibraryOpen(false);
    changeView('iso', true);
  };
  const openProjectSession = async (session: LocalSession) => {
    if (!leaveGeometryForView()) return false;
    const ok = await editor.transact(
      session.project,
      'Projekti avattu.',
      'replace',
      undefined,
      session.history,
    );
    if (ok) resetProjectWorkspace();
    return ok;
  };
  const newProject = async () => {
    await openProjectSession({ project: freshProject() });
  };
  const addProject = async (incoming: Project, place = false) => {
    if (!leaveGeometryForView()) return false;
    const merged = mergeProject(project, incoming);
    if (!(await editor.transact(merged.project, `Lisätty malliin: ${incoming.name}.`)))
      return false;
    setEditingBodyId(undefined);
    setOpenedAssembly(undefined);
    setSurfaceMode('new');
    finishOperation();
    setMode('model');
    setPartsOpen(false);
    setRenderOpen(false);
    setLibraryOpen(false);
    setSelectedIds(merged.ids);
    setSelected(merged.ids[0]);
    setSelectedGroupId(merged.group.id);
    setSelectedFace(undefined);
    setPanelOpen(true);
    setTool(place ? 'move' : 'select');
    setAwaitingStart(true);
    editor.setMessage(
      `Lisätty ${merged.ids.length} osaa ryhmään ”${merged.group.name}”. Siirrä · M`,
    );
    return true;
  };
  const savingPart = useRef(false);
  const saveSelectionToLibrary = async () => {
    if (!savePartName?.trim() || savingPart.current || busy) return;
    savingPart.current = true;
    try {
      const saved = selectionProject(project, selectedIds, savePartName.trim());
      await saveLocal(saved, undefined, { kind: 'part', activate: false });
      setSavePartName(undefined);
      editor.setMessage('Valinta tallennettu omiin osiin.');
    } catch (e) {
      editor.setError((e as Error).message);
    } finally {
      savingPart.current = false;
    }
  };
  const chooseImport = (mode: 'open' | 'add') => {
    importMode.current = mode;
    fileInput.current?.click();
  };
  const openLibrary = async () => {
    if (geometrySession.current?.pending) {
      editor.setError(
        'Hyväksy geometriamuutos Enterillä tai peru Escillä ennen projektikirjaston avaamista.',
      );
      return;
    }
    try {
      await editor.flushSave();
      // Initial empty projects have no edit yet; store them before listing the library.
      if (!(await listLocalProjects()).some((entry) => entry.id === project.id))
        await saveLocal(project);
      setLibraryOpen(true);
      if (captureModel.current && !renderOpen) {
        const bitmap = await createImageBitmap(await captureModel.current());
        try {
          const canvas = document.createElement('canvas');
          canvas.width = 240;
          canvas.height = 160;
          const ctx = canvas.getContext('2d')!,
            scale = Math.min(240 / bitmap.width, 160 / bitmap.height);
          ctx.fillStyle = '#f0f3f1';
          ctx.fillRect(0, 0, 240, 160);
          ctx.drawImage(
            bitmap,
            (240 - bitmap.width * scale) / 2,
            (160 - bitmap.height * scale) / 2,
            bitmap.width * scale,
            bitmap.height * scale,
          );
          await updateThumbnail(project.id, canvas.toDataURL('image/jpeg', 0.72));
          setLibraryRevision((value) => value + 1);
        } finally {
          bitmap.close();
        }
      }
    } catch (e) {
      editor.setError((e as Error).message);
    }
  };
  const example = async () => {
    if (
      await editor.transact(
        cabinetProject(),
        'Esimerkkikaappi avattu. Jokainen levy on erillinen muokattava kappale.',
        'replace',
      )
    ) {
      setEditingBodyId(undefined);
      setSurfaceMode('new');
      finishOperation();
      setMode('model');
      setPartsOpen(false);
      setRenderOpen(false);
      changeView('iso', true);
    }
  };
  const finishedExample = async (curves: boolean | 'camera' = false) => {
    try {
      const response = await fetch(
        `${import.meta.env.BASE_URL}examples/${curves === 'camera' ? 'kamerakierros' : curves ? 'muotojen-lapi' : 'viimeistelty-kaappi'}.nivo`,
      );
      if (!response.ok) throw new Error('Esimerkkiprojektia ei saatu avattua.');
      if (
        await editor.transact(
          { ...parseProject(await response.text()), id: uid() },
          curves === 'camera'
            ? 'Kamerakierros avattu. Avaa Animaatio → Kamera & reitti → Renderöity esikatselu.'
            : curves
              ? 'Käyräesimerkki avattu. Lähtömuodot löytyvät piilotettuina mallilistasta. Muodot → Muotojen läpi luo uuden pinnan.'
              : 'Viimeistelty kaappiesimerkki avattu. Tutki reunakäsittelyjä F:llä, mittoja ja renderin tekstuureja.',
          'replace',
        )
      ) {
        setEditingBodyId(undefined);
        setSurfaceMode('new');
        finishOperation();
        setMode('model');
        setPartsOpen(false);
        setRenderOpen(false);
        changeView('iso', true);
      }
    } catch (error) {
      editor.setError((error as Error).message);
    }
  };
  const importProject = async (files: File[] = []) => {
    const file = files.find((f) => /\.(nivo|json|step|stp|stl|glb|gltf)$/i.test(f.name));
    if (!file) return;
    try {
      if (file.size > 64 * 1024 * 1024)
        throw new Error('Projektitiedosto on liian suuri (enintään 64 MiB).');
      if (!/\.(nivo|json)$/i.test(file.name)) {
        setImportFiles(files);
        return;
      }
      const incoming = await readProjectTransfer(await file.text());
      const loaded = incoming.project;
      if (importMode.current === 'add') await addProject(loaded);
      else if (incoming.transfer) {
        await editor.flushSave();
        const local = await loadLocalSession(loaded.id, false);
        const relation = await compareTransferredProject(local?.project, incoming);
        if (relation === 'same') {
          // Opening the matching local session explicitly authorizes its tracked revision.
          const tracked = await loadLocalSession(loaded.id);
          if (tracked) await openProjectSession(tracked);
        } else {
          const copy = relation === 'different';
          await openProjectSession({
            project: copy
              ? { ...loaded, id: uid(), name: `${loaded.name.slice(0, 100)} · tuotu versio` }
              : loaded,
          });
          if (copy)
            editor.setMessage(
              'Projektista oli jo eri versio. Tuotu versio tallennettiin erikseen; molemmat ovat projektikirjastossa.',
            );
        }
      } else await openProjectSession({ project: { ...loaded, id: uid() } });
    } catch (e) {
      editor.setError((e as Error).message);
    } finally {
      if (fileInput.current) fileInput.current.value = '';
    }
  };
  const leaveGeometryForView = () => {
    if (!geometryBodyId) return true;
    if (busy) return false;
    if (geometrySession.current?.pending) {
      editor.setError(
        'Hyväksy geometriamuutos Enterillä tai peru Escillä ennen näkymän vaihtamista.',
      );
      return false;
    }
    setGeometryBodyId(undefined);
    setGeometryStage(undefined);
    return true;
  };
  const openRender = () => {
    setAlignmentDraft(undefined);
    setAlignmentOffset(undefined);
    if (!leaveGeometryForView()) return;
    setLoftOpen(false);
    setLoftPreview(undefined);
    setPartsOpen(false);
    resetGesture();
    setEditingBodyId(undefined);
    setSurfaceMode('new');
    setTool('navigate');
    setRenderOpen(true);
  };
  const closeRender = () => {
    setPartsOpen(false);
    resetGesture();
    setRenderOpen(false);
    setMode('model');
    setTool('select');
  };
  const openMotions = () => {
    setAlignmentDraft(undefined);
    setAlignmentOffset(undefined);
    if (!leaveGeometryForView() || busy) return;
    resetGesture();
    setGeometryBodyId(undefined);
    setEditingBodyId(undefined);
    setOpenedAssembly(undefined);
    setLoftOpen(false);
    setPartsOpen(false);
    setRenderOpen(false);
    setMode('model');
    setTool('select');
    setSelectedFace(undefined);
    if (workspace.panel) workspace.open(workspace.panel);
    setPanelOpen(true);
    motion.close();
    animation.start();
  };
  const openDrawing = () => {
    setAlignmentDraft(undefined);
    setAlignmentOffset(undefined);
    if (!leaveGeometryForView()) return;
    setDrawingScopeOverride(undefined);
    setLoftOpen(false);
    setLoftPreview(undefined);
    setPartsOpen(false);
    setRenderOpen(false);
    resetGesture();
    setEditingBodyId(undefined);
    setSurfaceMode('new');
    setTool('select');
    setMode('drawing');
    setTab('dimensions');
  };
  const openParts = () => {
    setAlignmentDraft(undefined);
    setAlignmentOffset(undefined);
    if (!leaveGeometryForView()) return;
    resetGesture();
    setEditingBodyId(undefined);
    setSurfaceMode('new');
    setRenderOpen(false);
    setPartsOpen(true);
    setPartsInitialTab('exploded');
    setTool('select');
  };
  const selectQuantityParts = (ids: string[]) => {
    activityHistory.prepare(actionContext);
    closeRender();
    setEditingBodyId(undefined);
    setOpenedAssembly(undefined);
    setSurfaceMode('new');
    setIsolated(undefined);
    setSelectedIds(ids);
    setSelected(ids[0]);
    setSelectedGroupId(undefined);
    setSelectedFace(undefined);
    pickedFaceRef.current = undefined;
    setAwaitingStart(true);
    setSelectedGuideIds([]);
    setSelectedDimensionIds([]);
    setSelectedMarkupIds([]);
    setPanelOpen(true);
    const hidden = project.bodies.filter(
      (b) => ids.includes(b.id) && !bodyVisible(b, project.groups),
    ).length;
    editor.setMessage(
      `${ids.length} osaa valittu.${hidden ? ` Näistä ${hidden} on piilossa.` : ''}`,
    );
  };
  const dimensionSelection = async () => {
    const ids = selectedIds.length ? selectedIds : body ? [body.id] : [];
    const next = addBodyDimensions(project, ids);
    if (next.dimensions.length === project.dimensions.length) {
      editor.setMessage('Valinnan kokonaismitat on jo lisätty.');
      setTab('dimensions');
      return;
    }
    if (await editor.transact(next, 'Kokonaismitat lisätty 3D-näkymään ja mittakuvaan.')) {
      setTab('dimensions');
    }
  };

  useEffect(() => {
    if (!editNotice) return;
    const timer = window.setTimeout(() => setEditNotice(undefined), 5000);
    return () => window.clearTimeout(timer);
  }, [editNotice]);
  useEffect(() => setEditNotice(undefined), [editingBodyId, tool]);
  useEffect(() => {
    if (selectedGroupId && !selectedGroup) setSelectedGroupId(undefined);
  }, [selectedGroupId, selectedGroup]);
  useEffect(() => {
    setSelectedIds((ids) => ids.filter((id) => project.bodies.some((b) => b.id === id)));
    if (selected && !project.bodies.some((b) => b.id === selected)) {
      setSelected(undefined);
      setSelectedFace(undefined);
    }
  }, [project.bodies, selected]);
  useEffect(() => {
    if (
      editingBodyId &&
      (!editingBody ||
        bodyLocked(editingBody, project.groups) ||
        !bodyVisible(editingBody, project.groups))
    ) {
      setEditingBodyId(undefined);
      setSurfaceMode('new');
      resetGesture();
      setTool('select');
    }
  }, [editingBodyId, editingBody, project.groups]);
  // Commands must observe the same busy/history state as the committed UI, including
  // a redo pressed immediately after undo renders the new object list.
  useLayoutEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        surfaceSource ||
        fractureSource ||
        cabinetOpen ||
        openingOpen ||
        interiorOpen ||
        actionMenu ||
        revisionsOpen ||
        libraryOpen ||
        importFiles ||
        exportOpen ||
        savePartName !== undefined ||
        linkDialog
      )
        return;
      if (animation.open) {
        const target = event.target as HTMLElement;
        if (!target.closest('input, textarea, select, [contenteditable]')) {
          const key = event.key.toLowerCase();
          if (key === ' ') {
            event.preventDefault();
            resetGesture();
            animation.playing ? animation.pause() : animation.play();
            return;
          }
          if (key === 'i' && !event.ctrlKey && !event.metaKey) {
            event.preventDefault();
            resetGesture();
            void animation.addKey();
            return;
          }
          if (key === 'escape') {
            event.preventDefault();
            if (gestureActive.current || tool !== 'select') {
              resetGesture();
              setTool('select');
            } else if (animation.dirty) animation.discard();
            else animation.close();
            return;
          }
          if (
            !event.ctrlKey &&
            !event.metaKey &&
            ![
              'm',
              'r',
              'l',
              'v',
              'x',
              'y',
              'z',
              'tab',
              'enter',
              'shift',
              'alt',
              'control',
              'backspace',
              'delete',
              'arrowleft',
              'arrowright',
              'arrowup',
              'arrowdown',
            ].includes(key) &&
            !/^[0-9.,+\-]$/.test(key)
          )
            return;
          if (['delete', 'backspace'].includes(key) || (key === 'x' && tool === 'select')) return;
        }
      }
      if (motion.open) {
        if (event.key === 'Escape') {
          event.preventDefault();
          motion.close();
        }
        return;
      }
      if (alignmentDraft) {
        if (event.key === 'Escape') {
          event.preventDefault();
          setAlignmentDraft(undefined);
          setAlignmentOffset(undefined);
        }
        return;
      }
      if (loftOpen) {
        if (event.key === 'Escape') {
          event.preventDefault();
          if (busy) editor.cancel();
          setLoftOpen(false);
          setLoftPreview(undefined);
        }
        return;
      }
      if (measureMenu || guidePointMenu) return;
      if (distributionDraft) {
        if (event.key === 'Escape') {
          event.preventDefault();
          closeDistribution();
        }
        return;
      }
      if (booleanLinkPrompt) {
        if (event.key === 'Escape') {
          event.preventDefault();
          closeBooleanLinkPrompt();
        }
        return;
      }
      if (
        commandOpen ||
        pickList ||
        groupMove ||
        openingDraft ||
        openingBusy ||
        surfaceSplitDraft
      ) {
        if (openingDraft && event.key === 'Enter') {
          event.preventDefault();
          void acceptOpening();
        }
        if (event.key === 'Escape') {
          event.preventDefault();
          setCommandOpen(false);
          setGroupMove(undefined);
          cancelOpening();
          setSurfaceSplitDraft(undefined);
          setPickList(undefined);
          setPickHovered(undefined);
        }
        return;
      }
      if (help) {
        if (event.key === 'Escape') setHelp(false);
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setCommandOpen(true);
        return;
      }
      if (event.key === 'Escape') {
        if (tool === 'paint' && wearBrush.layerId) {
          setWearBrush((b) => ({ ...b, layerId: undefined }));
          return;
        }
        if (!renderOpen && tool === 'paint' && paintMode === 'light' && light.aiming) {
          event.preventDefault();
          light.cancel();
          return;
        }
        if (geometryActive) {
          event.preventDefault();
          void closeGeometryEditing();
          return;
        }
        if (tool === 'pen' && penRotationRef.current) {
          event.preventDefault();
          clearLocks();
          setConstraintReset((v) => v + 1);
          return;
        }
        if (!renderOpen && tool === 'paint' && layerPlacing) {
          event.preventDefault();
          setLayerPlacing(false);
          return;
        }
        if (!renderOpen && tool === 'paint' && paintPick) {
          event.preventDefault();
          setPaintPick(false);
          return;
        }
        if (renderOpen || partsOpen || mode === 'drawing') {
          closeRender();
          return;
        }
        cancel();
        return;
      }
      const target = event.target as HTMLElement;
      if (
        tool === 'boolean' &&
        booleanOperation === 'cut' &&
        event.key === 'Tab' &&
        !busy &&
        !renderOpen &&
        !partsOpen &&
        mode !== 'drawing' &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        !target.closest(
          'textarea, select, [contenteditable], input:not([type="checkbox"]):not([type="radio"])',
        )
      ) {
        event.preventDefault();
        if (!event.repeat) setBooleanActive((group) => (group === 'targets' ? 'tools' : 'targets'));
        return;
      }
      if (target.closest('input, textarea, select, [contenteditable]')) return;
      // Enter/Space belong to the focused control, e.g. a view-cube face while
      // drawing. Do not accept geometry instead of activating that control.
      if (['Enter', ' '].includes(event.key) && target.closest('button, a, summary, [role=button]'))
        return;
      const key = event.key.toLowerCase();
      if ((event.ctrlKey || event.metaKey) && key === 's') {
        event.preventDefault();
        void saveProjectFile();
        return;
      }
      if (busy) return;
      if ((event.ctrlKey || event.metaKey) && key === 'z') {
        event.preventDefault();
        resetGesture();
        setAwaitingStart(true);
        if (event.shiftKey) void editor.redo();
        else void editor.undo();
        return;
      }
      if (renderOpen || partsOpen || mode === 'drawing') return;
      if ((key === 'h' || event.code === 'KeyH') && !event.ctrlKey && !event.metaKey) {
        event.preventDefault();
        if (event.repeat) return;
        if (event.altKey) void revealHidden(true);
        else if (event.shiftKey) void revealHidden(false);
        else void hideSelected();
        return;
      }
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (geometryActive && ['delete', 'backspace'].includes(key)) {
        event.preventDefault();
        editor.setMessage('Poista pinta tai viiva Kumita-työkalulla.');
        return;
      }
      if (tool === 'paint' && key === 'i') {
        event.preventDefault();
        if (!event.repeat) {
          setPaintMode('paint');
          setPaintPick((value) => !value);
        }
        return;
      }
      if (
        tool === 'select' &&
        !event.shiftKey &&
        !event.repeat &&
        /^[1-4]$/.test(key) &&
        !dimensionDraft &&
        !guideDraft &&
        !pickOthers &&
        !workspace.sectionPick &&
        !workspace.calibration &&
        !document.querySelector('[data-testid="viewport"]')?.hasAttribute('data-pointer-active')
      ) {
        event.preventDefault();
        changeDisplay(displayModes[Number(key) - 1]);
        return;
      }
      if (
        awaitingStart &&
        numericFields.length &&
        !(tool === 'measure' && measureMode === 'dimension') &&
        /^[\d.,+\-]$/.test(event.key) &&
        ['rectangle', 'circle', 'move', 'pen'].includes(tool)
      ) {
        event.preventDefault();
        flushSync(() => {
          setAwaitingStart(false);
          const key =
            tool === 'move'
              ? (axis ?? (moveDirection ? 'length' : moveInputAxis) ?? 'x')
              : numericFields[0].key;
          field(
            key,
            tool === 'move' &&
              /^[\d.,]$/.test(event.key) &&
              Number(fieldsRef.current[key as 'x' | 'y' | 'z']) < 0
              ? `-${event.key}`
              : event.key,
          );
        });
        const input = document.querySelector<HTMLInputElement>(
          `[data-testid="${numericFields[0].testId}"]`,
        );
        input?.focus();
        input?.setSelectionRange(input.value.length, input.value.length);
        return;
      }
      if (markupMode && (key === 'enter' || key === 'backspace')) {
        event.preventDefault();
        setMarkupCommand({ id: performance.now(), action: key === 'enter' ? 'finish' : 'back' });
        return;
      }
      if (key === 'enter' && (editing || tool === 'boolean' || !!dimensionDraft)) {
        event.preventDefault();
        void apply();
      }
      if (key === 'r' && tool === 'pen' && penRef.current.length) {
        event.preventDefault();
        if (!event.repeat) rotatePen();
        return;
      }
      if (key === 'r' && ((tool === 'measure' && guideRef.current) || selectedGuideId)) {
        event.preventDefault();
        rotateGuide(event.shiftKey);
        return;
      }
      if (key === 'g') {
        event.preventDefault();
        holdSelected();
        return;
      }
      if (key === 'backspace' && tool === 'pen') {
        event.preventDefault();
        clearLocks();
        penRef.current = penRef.current.slice(0, -1);
        setPenPoints(penRef.current);
        return;
      }
      const chosen = tools.find((t) => t.shortcut.toLowerCase() === key);
      if (chosen) {
        if (chosen.id === 'pen') setPenMode('line');
        begin(chosen.id);
      }
      if (tool === 'move' && ['x', 'y', 'z'].includes(key))
        setAxis(axis === key ? undefined : (key as Axis));
      if (key === 'delete' || key === 'backspace' || (key === 'x' && tool === 'select')) {
        event.preventDefault();
        void removeBody();
      }
    };
    window.addEventListener('keydown', keydown);
    return () => window.removeEventListener('keydown', keydown);
  });
  useEffect(() => {
    if (tool === 'measure' && axis && guideRef.current && !guideRef.current.offset) {
      const draft = guideRef.current;
      const prior =
        draft.direction ?? guideDirection(draft.plane, Number(fieldsRef.current.angle) || 0);
      draft.direction = scaleVector(
        axisVector(axis),
        prior[{ x: 0, y: 1, z: 2 }[axis]] < 0 ? -1 : 1,
      );
      draft.plane = planeForDirection(draft.direction, draft.plane);
      lockRef.current.delete('angle');
      writeFields({
        angle: String(angleBetween([0, 0, 0], draft.direction, draft.plane, true)),
      });
      setGuideDraft({ ...draft });
    }
  }, [axis, tool]);

  const objectTree = (
    <ObjectTree
      key={project.id}
      expansion={treeExpansion}
      onListColor={(ids, groupId, listColor) => {
        const chosen = new Set(ids);
        void editor.transact(
          {
            ...project,
            bodies: project.bodies.map((b) =>
              !groupId && chosen.has(b.id) ? { ...b, listColor } : b,
            ),
            groups: project.groups.map((g) => (g.id === groupId ? { ...g, listColor } : g)),
          },
          listColor ? 'Mallilistan riviväri asetettu.' : 'Mallilistan riviväri poistettu.',
        );
      }}
      bodies={project.bodies}
      groups={project.groups}
      selected={loftOpen ? loftIds : selectedIds}
      busy={busy}
      onSelect={(id, additive) => {
        if (loftOpen || alignmentDraft) {
          select(id);
          return;
        }
        // An explicit part row names the intended part. Open its assembly visibly;
        // viewport clicks still select a closed assembly as a single unit.
        if (tool === 'select' && !editingBodyId && !editing && !additive && !multiSelect) {
          const part = project.bodies.find((b) => b.id === id);
          const assembly = groupAncestors(project.groups, part?.groupId).find(
            (g) => g.kind === 'assembly',
          );
          setOpenedAssembly(
            assembly &&
              !groupAncestors(project.groups, assembly.id).some((g) => g.locked || g.hidden)
              ? assembly.id
              : undefined,
          );
          select(id, undefined, false, true);
        } else {
          select(id, undefined, additive);
          if (additive) setSelectedGroupId(undefined);
        }
      }}
      onSelectRange={(range, additive) => {
        if (busy) return;
        if (alignmentDraft) {
          const id = range.find((id) => !alignmentDraft.ids.includes(id));
          if (id) select(id);
          return;
        }
        if (editingBodyId) {
          explainEditContext();
          return;
        }
        if (loftOpen) {
          if (surfaceLevelsOpen && levelEditingId) return;
          setLoftIds((old) => {
            const eligible = range.filter((id) =>
              project.bodies.some((b) => b.id === id && !featureIsSolid(b.feature)),
            );
            return sweepOpen || revolveOpen
              ? eligible.slice(0, 1)
              : [...new Set([...old, ...eligible])];
          });
          return;
        }
        if (tool === 'boolean') {
          if (booleanActive === 'targets') {
            const eligible = range.filter(
              (id) =>
                booleanOperation === 'join' ||
                project.bodies.some((b) => b.id === id && featureIsSolid(b.feature)),
            );
            setBooleanTargets((old) => [...new Set([...old, ...eligible])]);
            setBooleanTools((old) => old.filter((id) => !eligible.includes(id)));
          } else {
            setBooleanTools((old) => [...new Set([...old, ...range])]);
            setBooleanTargets((old) => old.filter((id) => !range.includes(id)));
          }
          return;
        }
        const ids = additive ? [...new Set([...selectedIds, ...range])] : [...new Set(range)];
        resetGesture();
        setOpenedAssembly(undefined);
        setSelectedGroupId(undefined);
        setSelectedIds(ids);
        setSelected(ids.at(-1));
        setSelectedFace(undefined);
        setAwaitingStart(true);
        if (tool === 'rotate') startRotation(ids);
        if (tool === 'scale') startScaling(ids);
      }}
      onFit={(id) => {
        const part = project.bodies.find((b) => b.id === id);
        if (part) setCameraCommand({ id: performance.now(), type: 'fit', ids: [id], locate: true });
      }}
      onSelectGroup={(id, additive) => {
        if (alignmentDraft) {
          const target = groupBodies(project, id).find((b) => !alignmentDraft.ids.includes(b.id));
          if (target) select(target.id);
          return;
        }
        if (editingBodyId) {
          editor.setMessage('Päätä osan muokkaus ennen ryhmän valintaa.');
          return;
        }
        const ids = groupBodies(project, id).map((b) => b.id);
        if (ids.some((bodyId) => !inAssembly(project, bodyId, openedAssembly))) {
          editor.setMessage('Sulje avoin kokoonpano ennen ulkopuolisen ryhmän valintaa.');
          return;
        }
        if (tool === 'boolean') {
          ids.forEach((bodyId) => toggleBoolean(bodyId));
          return;
        }
        const extend = additive || multiSelect;
        if (extend) {
          const allSelected = ids.length > 0 && ids.every((bodyId) => selectedIdSet.has(bodyId));
          const nextIds = allSelected
            ? selectedIds.filter((bodyId) => !ids.includes(bodyId))
            : [...new Set([...selectedIds, ...ids])];
          resetGesture();
          setSelectedIds(nextIds);
          setSelected(nextIds.at(-1));
          setSelectedFace(undefined);
          // Clear single-group focus when combining multiple groups so hide/move/delete apply to all selected items.
          setSelectedGroupId(nextIds.length === ids.length && !allSelected ? id : undefined);
          setAwaitingStart(true);
          if (!nextIds.length) setTool('select');
          else if (tool === 'rotate') startRotation(nextIds);
          if (nextIds.length && tool === 'scale') startScaling(nextIds);
          return;
        }
        select(ids[0], undefined, false, true);
        setSelectedIds(ids);
        setSelectedGroupId(id);
        setMultiSelect(false);
        if (!ids.length) {
          resetGesture();
          setTool('select');
        } else if (tool === 'rotate') startRotation(ids);
        if (tool === 'scale') startScaling(ids);
      }}
      onBody={(id, patch) => void patchBodies([id], patch)}
      onGroup={(id, patch) => void patchGroup(id, patch)}
      selectedGroupId={selectedGroupId}
      onNewGroup={() => void createGroup()}
      arrangingDisabled={!!editingBodyId || editing || tool === 'boolean'}
      multiSelect={multiSelect}
      onMultiSelect={() => setMultiSelect(!multiSelect)}
      onMove={(move, parentId, targetBodyId) => void arrangeTree(move, parentId, targetBodyId)}
    />
  );
  const linkSelected = async (sourceId = selected) => {
    const sourceBody = project.bodies.find((b) => b.id === sourceId);
    if (!sourceBody || busy) return;
    const source = { ...asComponent(sourceBody), localMaterial: false, localTexture: false };
    const targets = project.bodies
      .filter((b) => selectedIdSet.has(b.id) && b.id !== sourceBody.id)
      .map((b) => asComponent(b, source.component!.id));
    if ([source, ...targets].some((b) => bodyLocked(b, project.groups))) {
      editor.setError('Vapauta Hold ennen komponenttien linkittämistä.');
      return;
    }
    if (targets.some((b) => (b.feature.type === 'mesh') !== (source.feature.type === 'mesh'))) {
      editor.setError('Linkitä CAD-osat keskenään ja kolmiomallit keskenään.');
      return;
    }
    const linked = await editor.transact(
      async () => {
        const placed = await editor.cad.instances(source, targets);
        const changes = new Map(
          [
            source,
            ...placed.map((b) => ({
              ...b,
              color: source.color,
              appearance: source.appearance,
              material: source.material,
              faceMaterials: source.faceMaterials,
              localMaterial: false,
              localTexture: false,
            })),
          ].map((b) => [b.id, b]),
        );
        return { ...project, bodies: project.bodies.map((b) => changes.get(b.id) ?? b) };
      },
      targets.length
        ? 'Osat linkitetty lähtöosan geometriaan. Sijainnit ja kierrot säilyivät.'
        : 'Komponentti luotu. Sen kopiot ovat linkitettyjä.',
    );
    if (linked) setLinkDialog(false);
  };
  const makeUnique = () => {
    void editor.transact(
      uniqueComponents(
        project,
        selectedGroup ? groupBodies(project, selectedGroup.id).map((b) => b.id) : selectedIds,
        !!selectedGroup,
      ),
      selectedGroup
        ? 'Ryhmän osat erotettu muista kopioista. Ryhmän sisäiset linkit säilyivät.'
        : 'Valinnan komponenttilinkit irrotettu.',
    );
  };
  const linkedSelection =
    selectedIds.length > 0 &&
    project.bodies.filter((b) => selectedIdSet.has(b.id)).every((b) => !!b.component);
  const toggleLink = () => {
    if (linkedSelection) makeUnique();
    else if (selectedIds.length > 1) void linkSelected();
    else {
      setLinkSourceId('');
      setLinkDialog(true);
    }
  };
  const light = useLightWorkspace({
    project,
    meshes: editor.meshes,
    selected,
    selectedIds,
    active: tool === 'paint' && paintMode === 'light' && !renderOpen && !geometryActive,
    busy,
    scope: paintScope,
    linked: lightLinked,
    select: (id) => {
      if (selectedIdSet.has(id)) setSelected(id);
      else select(id);
    },
    transact: editor.transact,
  });
  const paintParts = (
    ids: string[],
    appearance: Appearance,
    color: string,
    face?: number,
    sampled = false,
  ) =>
    editor.transact(
      {
        ...project,
        bodies: project.bodies.map((b) =>
          ids.includes(b.id)
            ? {
                ...paintSurface(
                  b,
                  sampled
                    ? appearance
                    : placeMaterial(
                        faceMaterialBody(b, face),
                        appearance,
                        editor.meshes.find((m) => m.id === b.id),
                        true,
                      ),
                  color,
                  face,
                ),
                localMaterial: !paintLinked,
              }
            : b,
        ),
      },
      face === undefined
        ? `${ids.length} osan materiaali päivitetty.`
        : 'Pinnan materiaali päivitetty.',
    );
  const layerBody = project.bodies.find(
    (b) => b.id === (layerTarget && selectedIdSet.has(layerTarget.id) ? layerTarget.id : selected),
  );
  const layerFace = layerBody?.id === layerTarget?.id ? layerTarget?.face : undefined;
  const layerSurface = layerBody && faceMaterialBody(layerBody, layerFace);
  const shownLayers =
    paintScope === 'face' && layerFace === undefined
      ? []
      : (layerSurface?.appearance?.layers ?? []);
  const layerIds =
    layerFace === undefined && layerBody && selectedIdSet.has(layerBody.id)
      ? selectedIds
      : layerBody
        ? [layerBody.id]
        : [];
  const updateLayers = (
    change: (layers: SurfaceLayer[]) => SurfaceLayer[],
    label: string,
    ids = layerIds,
    face = layerFace,
  ) => {
    if (!ids.length || (busy && !pendingLayerEdits.current)) return;
    const projectId = project.id;
    pendingLayerEdits.current++;
    const task = layerEdits.current
      .then(async () => {
        const latest = editor.currentProject();
        if (latest.id !== projectId) return false;
        if (latest.bodies.some((b) => ids.includes(b.id) && bodyLocked(b, latest.groups))) {
          editor.setError('Poista osan tai ryhmän Hold-lukitus ennen pinnan muokkausta.');
          return false;
        }
        const bodies = latest.bodies.map((b) => {
          if (!ids.includes(b.id)) return b;
          let next = {
            ...changeSurfaceLayers(
              b,
              (layers) => {
                const changed = change(layers);
                if (changed.length > 8)
                  throw new Error(
                    'Pinnalle mahtuu kahdeksan kerrosta. Poista ensin jokin nykyisistä.',
                  );
                return changed;
              },
              face,
            ),
            localMaterial: !paintLinked,
          };
          const mesh = editor.meshes.find((m) => m.id === b.id);
          const inverse = textureFrameMatrix(b).invert();
          for (const surface of mesh?.faces ?? []) {
            if (!surface.cylinder || (face !== undefined && surface.index !== face)) continue;
            const source = faceMaterialBody(next, surface.index);
            if (
              source.appearance?.surfaceMapping ||
              !source.appearance?.layers?.some((l) => l.maskMode && l.maskMode !== 'automatic')
            )
              continue;
            const cylinder = surface.cylinder;
            const origin = new Vector3(...cylinder.origin).applyMatrix4(inverse);
            const axis = new Vector3(...cylinder.axis).transformDirection(inverse);
            const vertex = mesh!.triangles[surface.start];
            const radial = new Vector3()
              .fromArray(mesh!.vertices, vertex * 3)
              .applyMatrix4(inverse)
              .sub(origin);
            radial.addScaledVector(axis, -radial.dot(axis)).normalize();
            next = {
              ...next,
              faceMaterials: {
                ...next.faceMaterials,
                [surface.index]: {
                  color: source.color,
                  appearance: {
                    ...source.appearance!,
                    surfaceMapping: {
                      kind: 'cylinder' as const,
                      origin: origin.toArray(),
                      axis: axis.toArray(),
                      uAxis: radial.toArray(),
                      radius: cylinder.radius,
                    },
                  },
                },
              },
            };
          }
          return next;
        });
        const usedAssets = new Set(
          bodies.flatMap((b) => [
            ...layerAssetIds(b.appearance),
            ...Object.values(b.faceMaterials ?? {}).flatMap((f) => layerAssetIds(f.appearance)),
          ]),
        );
        const addedAssets = Object.fromEntries(
          Object.entries(pendingDecalAssets.current).filter(
            ([id]) => usedAssets.has(id) && !latest.assets?.[id],
          ),
        );
        return editor.transact(
          {
            ...latest,
            bodies,
            ...(Object.keys(addedAssets).length
              ? { assets: { ...latest.assets, ...addedAssets } }
              : {}),
          },
          label,
        );
      })
      .catch((error) => {
        editor.setError((error as Error).message);
        return false;
      })
      .finally(() => {
        pendingLayerEdits.current--;
      });
    layerEdits.current = task;
    return task;
  };
  const saveProjectFile = async () => {
    await layerEdits.current;
    const saved = editor.currentProject();
    downloadFile(
      JSON.stringify(saved, null, 2),
      `${safeFilename(saved.name)}.nivo`,
      'application/json',
    );
  };
  const addLayer = () => {
    const layer = newSurfaceLayer(layerKind);
    try {
      void updateLayers((layers) => [...layers, layer], 'Pintakerros lisätty.');
    } catch (error) {
      editor.setError((error as Error).message);
    }
  };
  const paintBody = (id: string, face: number, uv?: [number, number]) => {
    if (paintMode === 'light') {
      if (
        !busy &&
        inAssembly(project, id, openedAssembly) &&
        (!editingBodyId || id === editingBodyId)
      )
        light.pick(id, face);
      return;
    }
    if ((paintMode === 'layers' || paintMode === 'decals') && !paintPick) {
      if (
        busy ||
        !inAssembly(project, id, openedAssembly) ||
        (editingBodyId && id !== editingBodyId)
      )
        return;
      if (layerPlacing) {
        const target = editor.meshes.find((m) => m.id === id)?.faces.find((f) => f.index === face);
        if (!uv || !target?.planar) {
          editor.setMessage(
            'Paikallinen jälki tarvitsee tässä versiossa tasopinnan. Koko pinnan kerrokset toimivat myös kaarevilla pinnoilla.',
          );
          return;
        }
        if (layerPlacing !== 'new' && (id !== layerBody?.id || face !== layerFace)) {
          editor.setMessage('Valitse uusi paikka samalta pinnalta.');
          return;
        }
        const layer = {
          ...(layerKind === 'decal'
            ? { ...decalDraft, id: crypto.randomUUID() }
            : newSurfaceLayer(layerKind)),
          center: uv,
        };
        try {
          void updateLayers(
            (layers) =>
              layerPlacing === 'new'
                ? [...layers, layer]
                : layers.map((l) => (l.id === layerPlacing ? { ...l, center: uv } : l)),
            layerPlacing === 'new' ? 'Paikallinen pintajälki lisätty.' : 'Pintajälki siirretty.',
            [id],
            face,
          );
        } catch (error) {
          editor.setError((error as Error).message);
        }
        setLayerPlacing(false);
        setPaintScope('face');
        select(id);
        setLayerTarget({ id, face });
        return;
      }
      if (!selectedIdSet.has(id)) select(id);
      setLayerTarget({ id, face: paintScope === 'face' ? face : undefined });
      return;
    }

    if (paintPick) {
      const source = project.bodies.find((b) => b.id === id);
      if (!source) return;
      const surface = faceMaterialBody(source, face);
      setSampledBrush(true);
      setBrush({
        appearance: structuredClone(surface.appearance ?? defaultAppearance(surface.material)),
        color: surface.color,
      });
      setPaintPick(false);
      setSelectionHovered(undefined);
      editor.setMessage('Materiaali poimittu. Napsauta maalattavaa osaa tai pintaa.');
      return;
    }
    if (busy || !inAssembly(project, id, openedAssembly) || (editingBodyId && id !== editingBodyId))
      return;
    if (paintMode === 'texture') {
      if (selectedIdSet.has(id)) setSelected(id);
      else select(id);
      return;
    }
    const ids = paintScope === 'body' && paintAll && selectedIdSet.has(id) ? selectedIds : [id];
    void paintParts(
      ids,
      brush.appearance,
      brush.color,
      paintScope === 'face' ? face : undefined,
      sampledBrush,
    );
  };
  const movementBlocked = heldSelection.length
    ? heldSelection.length === 1
      ? `”${heldSelection[0].name}” on Hold-lukittu. Vapauta lukitus ennen muokkaamista.`
      : `${heldSelection.length} valittua osaa on Hold-lukittu. Katso lukitut osat valinnan tiedoista.`
    : undefined;
  const holdNotice = (
    <HoldSelection
      parts={heldSelection}
      groups={project.groups}
      count={selectedIds.length}
      onFocus={(id) =>
        setCameraCommand({ id: performance.now(), type: 'fit', ids: [id], locate: true })
      }
    />
  );
  const planarSelection =
    selectedIds.length > 1 &&
    project.bodies.filter((b) => selectedIdSet.has(b.id)).every((b) => !featureIsSolid(b.feature));
  const canMergeSelection =
    selectedIds.length > 1 &&
    (planarSelection ||
      project.bodies
        .filter((b) => selectedIdSet.has(b.id))
        .every((b) => featureIsSolid(b.feature)));
  const canRepeat =
    repeatStep &&
    repeatStep.revision === editor.revision() &&
    repeatStep.ids.length === selectedIds.length &&
    repeatStep.ids.every((id) => selectedIdSet.has(id)) &&
    !gestureActive.current &&
    !movementBlocked;
  const repeatLabel =
    repeatStep?.offset
      .map((n, i) => (n ? `${'XYZ'[i]} ${n > 0 ? '+' : ''}${formatLength(n)} mm` : ''))
      .filter(Boolean)
      .join(' · ') ?? '';
  const repeatLast = async () => {
    if (!canRepeat || !repeatStep || busy || committing.current) return;
    committing.current = true;
    try {
      const result = repeatTranslation(
        project,
        repeatStep.ids,
        repeatStep.offset,
        Number(repeatCount),
        repeatStep.copy,
        repeatStep.groupId,
      );
      if (
        await editor.transact(
          result.project,
          `${repeatStep.copy ? 'Kopiointi' : 'Siirto'} toistettu ${repeatCount} kertaa · ${repeatStep.ids.length} osaa · ${repeatLabel}`,
        )
      ) {
        finishOperation(result.ids[0]);
        setSelectedIds(result.ids);
        setSelectedGroupId(result.groupId);
        setRepeatStep({
          ...repeatStep,
          revision: editor.revision(),
          ids: result.ids,
          groupId: result.groupId,
        });
      }
    } catch (error) {
      editor.setError((error as Error).message);
    } finally {
      committing.current = false;
    }
  };
  const distributionKind = selectedIds.length ? 'bodies' : 'guides';
  const distributionIds = selectedIds.length ? selectedIds : selectedGuideIds;
  const canDistribute =
    mode === 'model' &&
    !editingBodyId &&
    !selectedDimensionIds.length &&
    !selectedMarkupIds.length &&
    !!distributionIds.length &&
    !(selectedIds.length && selectedGuideIds.length);
  const selectedDistribution = useMemo(
    () =>
      canDistribute ? matchingDistribution(project, distributionKind, distributionIds) : undefined,
    [project, canDistribute, distributionKind, distributionIds],
  );
  const distributionLabel = selectedDistribution ? 'Muokkaa tasajakoa' : 'Tasajako';
  const closeDistribution = () => {
    if (busy) editor.cancel();
    setDistributionDraft(undefined);
  };
  const openDistribution = () => {
    if (!canDistribute || busy) return;
    try {
      const ids = [...distributionIds];
      const series =
        selectedDistribution ??
        newDistribution(
          project,
          distributionKind,
          ids,
          distributionKind === 'guides'
            ? ids.length > 2
              ? 'arrange'
              : 'copy'
            : distributionMembers(project, ids, openedAssembly).length > 1
              ? 'arrange'
              : 'copy',
          selectedGroupId,
          openedAssembly,
        );
      resetGesture();
      setTool('select');
      editor.setError('');
      setDistributionDraft({
        series,
        selection: ids,
        editing: !!selectedDistribution,
        revision: editor.revision(),
        groupId: selectedGroupId,
      });
    } catch (error) {
      editor.setError((error as Error).message);
    }
  };
  const acceptDistribution = async (series: Distribution, cut = false) => {
    if (!distributionDraft || busy || committing.current) return;
    if (distributionDraft.revision !== editor.revision()) {
      editor.setError('Malli muuttui. Avaa tasajako uudelleen nykyisestä valinnasta.');
      return;
    }
    committing.current = true;
    try {
      const result = applyDistribution(project, series);
      if (
        await editor.transact(
          result.project,
          `Tasajako · ${series.options.count} ${series.kind === 'guides' ? 'viivaa' : 'valintaa'} · ${formatLength(result.plan.extent)} mm`,
        )
      ) {
        setDistributionDraft(undefined);
        setTool('select');
        setSelectedGroupId(undefined);
        setSelectedFace(undefined);
        if (series.kind === 'bodies') {
          setSelectedIds(result.ids);
          setSelected(result.ids[0]);
          setSelectedGuideIds([]);
          if (cut) {
            setTool('boolean');
            setBooleanOperation('cut');
            setBooleanTargets([]);
            setBooleanTools(result.ids);
            setBooleanActive('targets');
            setKeepTools(true);
            setPanelOpen(true);
            editor.setMessage('Tasajako valmis. Valitse nyt leikattavat kohteet.');
          }
        } else {
          setSelectedIds([]);
          setSelected(undefined);
          setSelectedGuideIds(result.ids);
        }
      }
    } catch (error) {
      editor.setError((error as Error).message);
    } finally {
      committing.current = false;
    }
  };
  const releaseDistribution = async () => {
    if (!distributionDraft || busy) return;
    if (
      await editor.transact(
        {
          ...project,
          distributions: project.distributions?.filter((s) => s.id !== distributionDraft.series.id),
        },
        'Tasajako vapautettu. Osat ja viivat säilyvät.',
      )
    )
      setDistributionDraft(undefined);
  };
  const distributionButton = canDistribute ? (
    <button
      className="button outlined full"
      disabled={busy || !!movementBlocked}
      onClick={openDistribution}
    >
      <Repeat2 size={15} /> {distributionLabel}
    </button>
  ) : null;
  const canDivideSurface =
    !!body &&
    selectedIds.length === 1 &&
    !featureIsSolid(body.feature) &&
    !editor.meshes.find((m) => m.id === body.id)?.faces.some((f) => !f.planar) &&
    !bodyLocked(body, project.groups) &&
    !editingBodyId;
  const canCutOpening =
    canDivideSurface && editor.meshes.find((m) => m.id === body?.id)?.faces.length === 1;
  const acceptSurfaceSplit = async (draft: NonNullable<typeof surfaceSplitDraft>) => {
    if (busy || !draft.included.length || draft.revision !== editor.revision()) return;
    const results = draft.results.filter((r) => draft.included.includes(r.body.id));
    const cleaned = removeSelection(project, [draft.profile.id]);
    const byId = new Map(results.map((r) => [r.body.id, r.body]));
    const candidate = {
      ...cleaned,
      bodies: cleaned.bodies.map((b) => byId.get(b.id) ?? b),
    };
    const next = draft.unique ? uniqueComponents(candidate, draft.included) : candidate;
    if (
      await editor.transact(
        next,
        `Pinta jaettu · ${results.length} osaa. E muokkaa rajattua aluetta.`,
        'commit',
        {
          context: {
            ids: [draft.profile.id, ...draft.included],
            primary: results[0].body.id,
            openedAssembly,
          },
        },
      )
    ) {
      setTool('select');
      finishOperation(results[0].body.id, results[0].face);
    }
  };
  const prepareSurfaceSplit = async () => {
    if (!body || !canDivideSurface || busy || openingBusy) return;
    const revision = editor.revision(),
      request = ++openingRequest.current;
    setOpeningBusy(true);
    editor.setError('');
    try {
      const results = await editor.cad.divideSurfaces(
        body,
        visibleBodies.filter(
          (b) => b.id !== body.id && featureIsSolid(b.feature) && !bodyLocked(b, project.groups),
        ),
      );
      if (revision !== editor.revision() || request !== openingRequest.current) return;
      if (!results.length) {
        editor.setMessage(
          'Piirros ei jaa pintaa. Viivan pitää kulkea pinnan reunasta reunaan; suljetun muodon reunan pitää osua pinnan sisälle.',
        );
        return;
      }
      const draft = { profile: body, results, included: results.map((r) => r.body.id), revision };
      if (results.length === 1 && !results[0].body.component) await acceptSurfaceSplit(draft);
      else setSurfaceSplitDraft(draft);
    } catch (e) {
      editor.setError((e as Error).message);
    } finally {
      if (request === openingRequest.current) setOpeningBusy(false);
    }
  };
  const openingOperation = (draft: NonNullable<typeof openingDraft>): OperationContext => ({
    kind: 'opening',
    profileId: draft.profile.id,
    targetIds: [...draft.included],
    keep: draft.keep,
    unique: draft.unique,
    pattern: draft.validPattern,
    profile: draft.transient ? draft.profile : undefined,
  });
  const openingContext = (draft: NonNullable<typeof openingDraft>): SelectionContext => ({
    ids: [...(draft.transient ? [] : [draft.profile.id]), ...draft.included],
    primary: draft.transient ? draft.included[0] : draft.profile.id,
    openedAssembly,
  });
  const lastOpening = useRef<OperationContext | undefined>(undefined);
  const cancelOpening = () => {
    if (openingDraft) {
      lastOpening.current = openingOperation(openingDraft);
      activityHistory.record(
        {
          label: 'Aukon leikkauksen esikatselu peruttu.',
          context: openingContext(openingDraft),
          operation: lastOpening.current,
        },
        'cancel',
      );
    }
    openingRequest.current++;
    setOpeningBusy(false);
    setOpeningDraft(undefined);
  };
  const prepareOpening = async (
    profile = body,
    model = project,
    settings = lastOpening.current?.profileId === profile?.id ? lastOpening.current : undefined,
  ) => {
    if (!profile || featureIsSolid(profile.feature) || busy || openingBusy) return;
    const revision = editor.revision(),
      request = ++openingRequest.current;
    setOpeningBusy(true);
    editor.setError('');
    try {
      const targets = model.bodies.filter(
        (b) =>
          b.id !== profile.id &&
          featureIsSolid(b.feature) &&
          bodyVisible(b, model.groups) &&
          !bodyLocked(b, model.groups) &&
          (model !== project || visibleBodies.some((visible) => visible.id === b.id)),
      );
      const pattern = settings?.pattern ?? singleOpening;
      const result = await editor.cad.cutOpening(profile, targets, pattern);
      if (revision !== editor.revision() || request !== openingRequest.current) return;
      if (!result.affected.length && !settings?.profile) {
        editor.setMessage('Muodon kohdalla ei ole leikattavia näkyviä, vapaita osia.');
        return;
      }
      setOpeningDraft({
        profile,
        pattern,
        validPattern: pattern,
        candidates: targets,
        transient: !!settings?.profile,
        requestedTargets: settings?.targetIds,
        ...result,
        included: settings
          ? result.affected.filter((id) => settings.targetIds.includes(id))
          : result.affected,
        revision,
        keep: settings?.keep ?? false,
        unique: settings?.unique ?? false,
      });
    } catch (e) {
      editor.setError((e as Error).message);
    } finally {
      if (request === openingRequest.current) setOpeningBusy(false);
    }
  };
  useEffect(() => {
    const draft = openingDraft;
    if (!draft?.pending) return;
    const request = ++openingRequest.current;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const result = await editor.cad.cutOpening(draft.profile, draft.candidates, draft.pattern);
        if (cancelled || request !== openingRequest.current || draft.revision !== editor.revision())
          return;
        setOpeningDraft(
          (current) =>
            current && {
              ...current,
              ...result,
              validPattern: draft.pattern,
              pending: false,
              error: undefined,
              included: current.requestedTargets
                ? result.affected.filter((id) => current.requestedTargets!.includes(id))
                : result.affected,
            },
        );
      } catch (e) {
        if (!cancelled && request === openingRequest.current)
          setOpeningDraft(
            (current) => current && { ...current, pending: false, error: (e as Error).message },
          );
      }
    }, 220);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [openingDraft?.profile, openingDraft?.pattern, openingDraft?.revision]);
  useEffect(() => {
    if (openingDraft && openingDraft.revision !== editor.revision()) {
      openingRequest.current++;
      setOpeningDraft(undefined);
      editor.setMessage('Malli muuttui. Valitse Leikkaa aukko uudelleen.');
    }
  }, [project, openingDraft?.revision]);
  const toggleOpeningTarget = (id: string) => {
    if (busy) return;
    setOpeningDraft((draft) => {
      if (!draft || !draft.affected.includes(id)) return draft;
      const included = draft.included.includes(id)
        ? draft.included.filter((value) => value !== id)
        : [...draft.included, id];
      const requested = draft.requestedTargets ?? draft.included;
      return {
        ...draft,
        included,
        requestedTargets: included.includes(id)
          ? [...new Set([...requested, id])]
          : requested.filter((value) => value !== id),
      };
    });
  };
  // Original geometry stays pickable, even when the cut removes a whole part.
  const openingPreviewBodies = useMemo(
    () =>
      openingDraft ? visibleBodies.filter((b) => b.id !== openingDraft.profile.id) : visibleBodies,
    [openingDraft?.profile.id, visibleBodies],
  );
  const openingPreviewMeshes = useMemo(
    () =>
      openingDraft ? visibleMeshes.filter((m) => m.id !== openingDraft.profile.id) : visibleMeshes,
    [openingDraft?.profile.id, visibleMeshes],
  );
  const canRepeatOpening =
    repeatOpening &&
    repeatOpening.revision === editor.revision() &&
    selectedIds.some((id) => repeatOpening.targetIds.includes(id)) &&
    !openingDraft &&
    !gestureActive.current;
  const prepareRepeatedOpening = () => {
    if (!canRepeatOpening || !repeatOpening) return;
    void prepareOpening(repeatOpening.profile, project, {
      kind: 'opening',
      profileId: repeatOpening.profile.id,
      targetIds: repeatOpening.targetIds,
      keep: false,
      profile: repeatOpening.profile,
      pattern: repeatOpening.pattern,
    });
  };
  const restoreOpening = async (entry: Activity) => {
    if (!entry.operation || busy || openingBusy) return;
    resetGesture();
    const model = entry.actionId ? await editor.restoreAction(entry.actionId) : project;
    if (!model) return;
    const profile =
      model.bodies.find((b) => b.id === entry.operation!.profileId) ?? entry.operation.profile;
    if (!profile) return;
    setIsolated(undefined);
    setEditingBodyId(undefined);
    setSurfaceMode('new');
    setOpenedAssembly(entry.context?.openedAssembly);
    setTool('select');
    const selection = [
      ...(entry.operation.profile ? [] : [profile.id]),
      ...entry.operation.targetIds.filter((id) => model.bodies.some((b) => b.id === id)),
    ];
    setSelected(selection[0]);
    setSelectedIds(selection);
    setSelectedGroupId(undefined);
    setSelectedFace(undefined);
    setAwaitingStart(true);
    await prepareOpening(profile, model, entry.operation);
  };
  const acceptOpening = async () => {
    const draft = openingDraft;
    if (!draft || busy || draft.pending || draft.error || !draft.included.length) return;
    if (draft.revision !== editor.revision()) {
      setOpeningDraft(undefined);
      editor.setMessage('Malli muuttui. Valitse Leikkaa aukko uudelleen.');
      return;
    }
    const results = new Map(draft.bodies.map((b) => [b.id, b]));
    const removed = draft.included.filter((id) => !results.has(id));
    if (!draft.keep && !draft.transient) removed.push(draft.profile.id);
    const cleaned = removeSelection(project, removed);
    const candidate = {
      ...cleaned,
      bodies: cleaned.bodies.flatMap((b) => {
        if (!draft.included.includes(b.id)) return [b];
        const result = results.get(b.id);
        return result ? [result] : [];
      }),
    };
    const next = draft.unique ? uniqueComponents(candidate, draft.included) : candidate;
    if (
      await editor.transact(
        next,
        `${draft.pattern.count > 1 ? 'Aukkosarja' : 'Aukko'} leikattu · ${draft.pattern.count} aukkoa · ${draft.included.length} osaa.`,
        'commit',
        {
          context: openingContext(draft),
          operation: openingOperation(draft),
        },
      )
    ) {
      lastOpening.current = openingOperation(draft);
      setOpeningDraft(undefined);
      finishOperation(draft.included.find((id) => results.has(id)));
      setRepeatOpening(
        draft.pattern.radial?.fullCircle
          ? undefined
          : {
              profile: draft.lastProfile,
              targetIds: draft.included.filter((id) => results.has(id)),
              pattern: { ...draft.pattern, count: 1, first: 1 },
              revision: editor.revision(),
            },
      );
    }
  };
  const quickActions: QuickAction[] = selectedMarkupIds.length
    ? [
        { label: 'Merkinnän asetukset', run: () => setPanelOpen(true) },
        { label: 'Poista valinta', run: () => void removeBody(), disabled: busy },
      ]
    : selectedDimensionIds.length
      ? [
          {
            label: 'Muokkaa tekstiä',
            run: () => {
              setPanelOpen(true);
              setAnnotationFocus((n) => n + 1);
            },
            disabled:
              selectedDimensionIds.length !== 1 ||
              !!selectedIds.length ||
              !!selectedGuideIds.length,
          },

          { label: 'Poista valinta', run: () => void removeBody(), disabled: busy },
        ]
      : selectedGuideIds.length && (selectedGuideIds.length > 1 || selectedIds.length)
        ? [{ label: 'Poista valinta', run: () => void removeBody(), disabled: busy }]
        : selectedGuide
          ? [
              { label: 'Siirrä apuviivaa', run: () => editGuide(selectedGuide) },

              {
                label: 'Poista apuviiva',
                run: () => void removeGuide(selectedGuide.id),
                disabled: busy,
              },
            ]
          : [
              {
                label: selectedGroup?.kind === 'assembly' ? 'Muokkaa osia' : 'Muokkaa osaa',
                run: () =>
                  selectedGroup?.kind === 'assembly'
                    ? openAssembly(selectedGroup.id)
                    : body && openBodyEdit(body.id),
                disabled: busy || !body,
              },
              {
                label: 'Eristä valinta',
                run: isolateSelection,
                disabled: busy || !selectedIds.length,
              },
              {
                label: 'Siirrä · M',
                run: () => begin('move'),
                reason: movementBlocked,
                disabled: busy || !body,
              },
              {
                label: 'Kopioi ja siirrä',
                run: copyBody,
                reason: movementBlocked,
                disabled: busy || !body,
              },
              {
                label: 'Kierrä · R',
                run: () => begin('rotate'),
                reason: movementBlocked,
                disabled: busy || !body,
              },
              {
                label: 'Peilaa X (vasen ↔ oikea)',
                run: () => void mirrorSelected('x'),
                reason: movementBlocked,
                disabled: busy || !body,
              },
              {
                label: 'Peilaa Y (etu ↔ taka)',
                run: () => void mirrorSelected('y'),
                reason: movementBlocked,
                disabled: busy || !body,
              },
              {
                label: 'Peilaa Z (ylä ↔ ala)',
                run: () => void mirrorSelected('z'),
                reason: movementBlocked,
                disabled: busy || !body,
              },
              ...(body && featureIsSolid(body.feature)
                ? [
                    { label: 'Cut / Join', run: () => begin('boolean'), disabled: busy },
                    ...(selectedIds.length > 1
                      ? [
                          {
                            label: 'Yhdistä valitut',
                            run: () => void mergeSelected(),
                            disabled: busy || !!movementBlocked,
                          },
                        ]
                      : []),
                  ]
                : []),
              ...(planarSelection
                ? [
                    {
                      label: 'Yhdistä muodot',
                      run: () => void mergeSelected(),
                      disabled: busy || !!movementBlocked,
                    },
                  ]
                : []),
              ...(canRepeatOpening
                ? [
                    {
                      label: 'Toista aukko…',
                      run: prepareRepeatedOpening,
                      disabled: busy || openingBusy,
                    },
                  ]
                : []),
              ...(canDivideSurface
                ? [{ label: 'Jaa pinta', run: () => void prepareSurfaceSplit() }]
                : []),
              ...(canCutOpening
                ? [
                    {
                      label: 'Leikkaa aukko…',
                      run: () => void prepareOpening(),
                      disabled: busy || openingBusy,
                    },
                  ]
                : []),
              {
                label: 'Pehmennä reunat…',
                run: softenSelected,
                reason: movementBlocked,
                disabled:
                  busy || !body || selectedIds.length !== 1 || !featureIsSolid(body.feature),
              },
              {
                label: 'Veitsi · N',
                run: () => begin('knife'),
                reason: movementBlocked,
                disabled: busy || !body,
              },
              { label: 'Maalaa · P', run: () => begin('paint'), disabled: busy || !body },
              { label: 'Kiinnitä / vapauta · G', run: holdSelected, disabled: busy || !body },

              ...(selectedIds.length > 1 && !selectedGroup
                ? [
                    {
                      label: 'Luo kokoonpano',
                      run: () => void createGroup(openedAssembly, true),
                      disabled: busy,
                    },
                  ]
                : []),
              {
                label: 'Siirrä ryhmään…',
                run: () => {
                  setGroupDestination(
                    selectedGroup ? (selectedGroup.parentId ?? '') : (body?.groupId ?? ''),
                  );
                  setGroupMove(
                    selectedGroup
                      ? { kind: 'group', id: selectedGroup.id }
                      : { kind: 'bodies', ids: [...selectedIds] },
                  );
                },
                disabled:
                  busy ||
                  editing ||
                  !!editingBodyId ||
                  !!openedAssembly ||
                  (!selectedGroup && !selectedIds.length),
              },
              ...(selectedGroup
                ? [
                    {
                      label: 'Poista ryhmä',
                      run: () => void removeGroup(selectedGroup.id),
                      disabled: busy,
                    },
                  ]
                : []),
              {
                label:
                  editingBodyId && selectedFace
                    ? 'Poista pinta'
                    : `Poista valinta (${selectedIds.length})`,
                run: () => void removeBody(),
                reason: movementBlocked,
                disabled: busy || !selectedIds.length,
              },
            ];
  if (
    selectedIds.length &&
    !selectedGuideIds.length &&
    !selectedDimensionIds.length &&
    !selectedMarkupIds.length
  )
    quickActions.push(
      {
        label: 'Kohdista…',
        run: () => openAlignment(),
        disabled: busy || !!movementBlocked || animation.open || motion.open,
      },
      {
        label: linkedSelection ? 'Linkitetty · tee uniikiksi' : 'Uniikki · linkitä',
        run: toggleLink,
        disabled: busy || !!movementBlocked,
      },
      {
        label: 'Tallenna valinta kirjastoon',
        run: () => setSavePartName(selectedGroup?.name ?? body?.name ?? 'Oma osa'),
        disabled: busy,
      },
      { label: 'Vie 3D-malli…', run: () => setExportOpen(true), disabled: busy },
    );
  if (canDistribute)
    quickActions.push({
      label: distributionLabel,
      run: openDistribution,
      disabled: busy || !!movementBlocked,
    });
  quickActions.push({ label: 'Näkyvyys', run: () => {}, children: visibilityActions });
  if (body || selectedGroup)
    quickActions.push({
      label: 'Nimeä…',
      disabled: busy || (!selectedGroup && selectedIds.length !== 1),
      run: () => {
        setPanelOpen(true);
        requestAnimationFrame(() =>
          document.querySelector<HTMLButtonElement>('.panel-title .inline-name')?.click(),
        );
      },
    });
  const chooseOther = () => {
    if (actionMenu?.candidates?.length) {
      setPickList({ ...actionMenu, candidates: actionMenu.candidates });
    } else {
      setPickOthers(true);
    }
    setActionMenu(undefined);
  };
  const pickPreviewIds = useMemo(
    () => (pickHovered ? selectionUnit(project, pickHovered, openedAssembly).ids : undefined),
    [pickHovered, project, openedAssembly],
  );
  const pickCandidates = (() => {
    const seen = new Set<string>();
    return (pickList?.candidates ?? []).flatMap((candidate) => {
      const part = project.bodies.find((b) => b.id === candidate.bodyId);
      if (!part) return [];
      const unit = selectionUnit(project, part.id, openedAssembly);
      const key = unit.groupId ?? part.id;
      if (seen.has(key)) return [];
      seen.add(key);
      const group = project.groups.find((g) => g.id === unit.groupId);
      return [
        {
          ...candidate,
          name: group?.name ?? part.name,
          description: [
            group
              ? `Kokoonpano · ${unit.ids.length} osaa`
              : groupPath(project.groups, part.groupId) || 'Päätaso',
            bodyLocked(part, project.groups) ? 'Hold' : '',
          ]
            .filter(Boolean)
            .join(' · '),
        },
      ];
    });
  })();
  const startCommandTool = (next: Tool) => {
    setRenderOpen(false);
    setPartsOpen(false);
    begin(next);
    setPanelOpen(true);
  };
  const geometryTarget = editingBodyId
    ? project.bodies.find((b) => b.id === editingBodyId)
    : selectedIds.length === 1
      ? body
      : undefined;
  const openGeometryEditing = (selection: GeometrySelection = 'points') => {
    if (busy) return;
    if (animation.open) {
      animation.setError('Sulje animaatio ennen geometrian muokkaamista.');
      return;
    }
    if (!geometryTarget) {
      editor.setError('Valitse yksi osa geometrian muokkaamiseen.');
      return;
    }
    if (bodyLocked(geometryTarget, project.groups)) {
      editor.setError('Vapauta osan tai ryhmän lukitus ennen geometrian muokkaamista.');
      return;
    }
    resetGesture();
    setLoftOpen(false);
    setLoftPreview(undefined);
    setTool('select');
    setActionMenu(undefined);
    editor.setError('');
    geometryPreviousEdit.current = editingBodyId;
    setGeometrySelection(selection);
    setGeometryBodyId(geometryTarget.id);
    setEditingBodyId(geometryTarget.id);
    setSurfaceMode('region');
    setSelected(geometryTarget.id);
    setSelectedIds([geometryTarget.id]);
    setSelectedFace(undefined);
    setMode('model');
    setRenderOpen(false);
    setPanelOpen(true);
  };
  const openFractureAt = (hit?: FaceTarget) => {
    const target = hit
      ? project.bodies.find((b) => b.id === hit.bodyId)
      : (geometryBody ?? geometryTarget);
    if (!target || busy) return;
    if (animation.open || motion.open || geometrySession.current?.pending) {
      editor.setError(
        'Sulje animaatio tai hyväksy keskeneräinen geometriamuutos ennen rikkomista.',
      );
      return;
    }
    if (bodyLocked(target, project.groups)) {
      editor.setError('Vapauta osan tai ryhmän lukitus ennen rikkomista.');
      return;
    }
    const mesh = editor.meshes.find((m) => m.id === target.id);
    if (!mesh) {
      editor.setError('Odota osan geometrian valmistumista.');
      return;
    }
    resetGesture();
    setGeometryBodyId(undefined);
    setGeometryStage(undefined);
    setTool('select');
    setActionMenu(undefined);
    setFractureSource({
      body: target,
      mesh,
      projectId: project.id,
      launchDirection: hit
        ? (hit.normal.map((n) => -n) as Vec3)
        : tool === 'knife'
          ? knifeDirection
          : undefined,
      impact: hit
        ? { point: hit.point.map((n, i) => n - target.origin[i]) as Vec3, normal: hit.normal }
        : undefined,
    });
  };
  const openFracture = () => openFractureAt();
  const openSurfaceWorkspace = () => {
    if (animation.open) {
      animation.setError('Sulje animaatio ennen geometrian muokkaamista.');
      return;
    }
    const target = geometryBody ?? geometryTarget;
    if (!target || busy) return;
    if (bodyLocked(target, project.groups)) {
      editor.setError('Vapauta osan tai ryhmän lukitus ennen muokkaamista.');
      return;
    }
    if (geometrySession.current?.pending) {
      editor.setError('Hyväksy tai peru keskeneräinen geometriamuutos ennen työversion avaamista.');
      return;
    }
    resetGesture();
    setGeometryBodyId(undefined);
    setGeometryStage(undefined);
    setTool('select');
    setActionMenu(undefined);
    setSurfaceSource({ body: target, projectId: project.id });
  };
  const closeGeometryEditing = async () => {
    if (busy) return;
    if (geometrySession.current?.pending && !(await geometrySession.current.finish())) return;
    setGeometryClosing(true);
  };
  useEffect(() => {
    if (!busy && geometryNextTool) {
      setGeometryNextTool(undefined);
      begin(geometryNextTool, true);
    }
    if (!busy && geometryClosing) {
      setGeometryClosing(false);
      setGeometryBodyId(undefined);
      setGeometryStage(undefined);
      setEditingBodyId(geometryPreviousEdit.current);
      setSurfaceMode(geometryPreviousEdit.current ? 'region' : 'new');
      resetGesture();
      setTool('select');
    }
  }, [busy, geometryNextTool, geometryClosing]);
  useEffect(() => {
    if (
      geometryBodyId &&
      (!geometryBody ||
        bodyLocked(geometryBody, project.groups) ||
        !bodyVisible(geometryBody, project.groups))
    ) {
      setGeometryBodyId(undefined);
      setGeometryStage(undefined);
    }
  }, [geometryBodyId, geometryBody, project.groups]);
  const commitGeometry = async (points: Vec3[], meshCopy: boolean, unique: boolean) => {
    const source = geometryBody;
    if (!source || busy) return false;
    const outputId = meshCopy ? uid() : source.id;
    activityHistory.prepare(actionContext);
    const ok = await editor.transact(
      async () => {
        requireMovable([source], project.groups);
        const result = await editor.cad.commitGeometry(
          unique ? { ...source, component: undefined } : source,
          points,
          meshCopy,
        );
        const next = meshCopy
          ? {
              ...result,
              id: outputId,
              name: `${source.name.slice(0, 95)} · verkkokopio`,
              component: undefined,
              hidden: false,
            }
          : result;
        return {
          ...project,
          bodies: meshCopy
            ? [
                ...project.bodies.map((b) => (b.id === source.id ? { ...b, hidden: true } : b)),
                next,
              ]
            : project.bodies.map((b) => (b.id === source.id ? next : b)),
        };
      },
      meshCopy
        ? 'Geometriasta luotu verkkokopio. Alkuperäinen piilotettu.'
        : `Geometria · ${source.name}`,
    );
    if (ok) {
      setGeometryStage(undefined);
      setSelectedFace(undefined);
      setGeometryBodyId(outputId);
      setEditingBodyId(outputId);
      setSelected(outputId);
      setSelectedIds([outputId]);
    }
    return ok;
  };
  const dimensionFields = (part: Body) => (
    <BodyDimensions
      key={part.id}
      body={part}
      busy={busy || bodyLocked(part, project.groups)}
      linkedCount={
        part.component
          ? project.bodies.filter((b) => b.component?.id === part.component?.id).length
          : 1
      }
      onChange={async (changes: { key: DimensionKey; value: number }[], unique) => {
        if (geometrySession.current?.pending) {
          editor.setError(
            'Hyväksy geometriamuutos Enterillä tai peru Escillä ennen mittojen muuttamista.',
          );
          return false;
        }
        activityHistory.prepare(actionContext);
        return editor.transact(async () => {
          requireMovable([part], project.groups);
          let next = unique ? { ...part, component: undefined } : part;
          for (const change of changes)
            next = await editor.cad.changeDimension(next, change.key, change.value);
          return { ...project, bodies: project.bodies.map((b) => (b.id === part.id ? next : b)) };
        }, `Mitat · ${part.name}`);
      }}
    />
  );
  const openAlignment = () => {
    if (busy || !selectedIds.length || animation.open || motion.open || !leaveGeometryForView())
      return;
    try {
      requireMovable(
        project.bodies.filter((b) => selectedIds.includes(b.id)),
        project.groups,
      );
    } catch (e) {
      editor.setError((e as Error).message);
      return;
    }
    const ids = [...selectedIds];
    begin('select');
    resetGesture();
    setEditingBodyId(undefined);
    setSelectedFace(undefined);
    setAlignmentDraft({ ids, revision: editor.revision() });
    setAlignmentOffset(undefined);
  };
  const acceptAlignment = async (offset: Vec3) => {
    if (!alignmentDraft || busy) return;
    if (alignmentDraft.revision !== editor.revision()) {
      editor.setError('Malli muuttui. Avaa kohdistus uudelleen.');
      return;
    }
    try {
      const next = translateSelection(project, alignmentDraft.ids, offset).project;
      activityHistory.prepare(actionContext);
      if (await editor.transact(next, `Kohdistettu ${alignmentDraft.ids.length} osaa`)) {
        setAlignmentDraft(undefined);
        setAlignmentOffset(undefined);
      }
    } catch (e) {
      editor.setError((e as Error).message);
    }
  };
  const openRevolution = () => {
    if (busy || animation.open || motion.open || !leaveGeometryForView()) return;
    const existing = body?.feature.type === 'brep' && body.feature.revolution ? body : undefined;
    begin('select');
    resetGesture();
    setEditingBodyId(undefined);
    setSurfaceMode('new');
    setPanelOpen(true);
    setRevolveEditingId(existing?.id);
    setLoftIds(
      existing
        ? []
        : selectedIds
            .filter((id) => project.bodies.some((b) => b.id === id && !featureIsSolid(b.feature)))
            .slice(0, 1),
    );
    setRevolveOpen(true);
    setLoftOpen(true);
  };
  const openSurfaceLevels = () => {
    if (!leaveGeometryForView()) return;
    begin('select');
    resetGesture();
    setEditingBodyId(undefined);
    setSurfaceMode('new');
    setPanelOpen(true);
    const existing = body?.feature.type === 'brep' && body.feature.surfaceLevels ? body : undefined;
    setLevelEditingId(existing?.id);
    setLoftIds(
      existing
        ? [existing.id]
        : selectedIds.filter((id) =>
            project.bodies.some((b) => b.id === id && !featureIsSolid(b.feature)),
          ),
    );
    setSurfaceLevelsOpen(true);
    setLoftOpen(true);
  };
  const commands: Command[] = [
    {
      id: 'fracture',
      label: 'Riko ja pudota',
      group: 'Muokkaa',
      keywords:
        'riko murenna heitto räjäytys veitsi fragmentaatio rubble rauniot murtuma painovoima fysiikka pääty',
      reason: busy
        ? 'Odota laskentaa.'
        : !geometryTarget
          ? 'Valitse yksi osa.'
          : bodyLocked(geometryTarget, project.groups)
            ? 'Vapauta osan lukitus.'
            : animation.open || motion.open
              ? 'Palaa mallinnustilaan.'
              : undefined,
      run: openFracture,
    },
    {
      id: 'align',
      label: 'Kohdista',
      group: 'Muokkaa',
      keywords: 'keskitä keskitys akseli reuna align',
      reason: !selectedIds.length
        ? 'Valitse siirrettävät osat.'
        : busy
          ? 'Odota laskentaa.'
          : animation.open || motion.open
            ? 'Palaa mallinnustilaan.'
            : undefined,
      run: openAlignment,
    },
    ...(
      [
        { axis: 'x' as const, label: 'Peilaa X (vasen ↔ oikea)', copy: false },
        { axis: 'y' as const, label: 'Peilaa Y (etu ↔ taka)', copy: false },
        { axis: 'z' as const, label: 'Peilaa Z (ylä ↔ ala)', copy: false },
        { axis: 'x' as const, label: 'Peilaa kopiona · X', copy: true },
        { axis: 'y' as const, label: 'Peilaa kopiona · Y', copy: true },
        { axis: 'z' as const, label: 'Peilaa kopiona · Z', copy: true },
      ] as const
    ).map((m) => ({
      id: `mirror-${m.axis}${m.copy ? '-copy' : ''}`,
      label: m.label,
      group: 'Muokkaa',
      keywords: 'peilaa peilaus mirror flip käännä kätisyys ovi kopio',
      reason: !selectedIds.length
        ? 'Valitse peilattavat osat.'
        : movementBlocked
          ? movementBlocked
          : busy
            ? 'Odota laskentaa.'
            : animation.open || motion.open
              ? 'Palaa mallinnustilaan.'
              : undefined,
      run: () => void mirrorSelected(m.axis, m.copy),
    })),
    {
      id: 'revolve',
      label: 'Pyöräytä',
      group: 'Muodot',
      keywords: 'revolve sorvaa pyörähdys profiili akseli',
      reason: busy
        ? 'Odota laskentaa.'
        : animation.open || motion.open
          ? 'Palaa mallinnustilaan.'
          : undefined,
      run: openRevolution,
    },
    {
      id: 'geometry-editing',
      label: 'Geometrian muokkaus',
      group: 'Muokkaa',
      keywords: 'vertex pisteet reunat pinnat deformoi skaalaa muoto tarkka',
      reason: busy
        ? 'Odota laskennan valmistumista.'
        : !geometryTarget
          ? 'Valitse yksi osa.'
          : bodyLocked(geometryTarget, project.groups)
            ? 'Vapauta osan lukitus.'
            : undefined,
      run: () => openGeometryEditing(),
    },
    {
      id: 'distribute',
      label: distributionLabel,
      group: 'Muokkaa',
      keywords: 'tasaväli jako kopioi toisto reiät hyllyt välit mittaviivat',
      reason: !canDistribute
        ? 'Valitse osia, muotoja tai viivoja.'
        : busy
          ? 'Odota laskennan valmistumista.'
          : undefined,
      run: openDistribution,
    },
    {
      id: 'surface-levels',
      label: 'Pinnan korkeudet',
      group: 'Muodot',
      keywords: 'kaato lattia kaivo rinne korkeus rajaus pinta',
      reason: busy ? 'Odota laskennan valmistumista.' : undefined,
      run: openSurfaceLevels,
    },
    ...tools.map((t) => ({
      id: `tool-${t.id}`,
      label: t.label,
      group: 'Työkalut',
      shortcut: t.shortcut,
      keywords: (
        {
          extrude: 'pursota paksuus push pull',
          move: 'move siirto',
          rotate: 'rotate kierto',
          detail: 'viiste pyöristys fillet chamfer',
          paint: 'väri materiaali tekstuuri maalaa',
          boolean: 'cut join leikkaa yhdistä',
          offset: 'sisennys inset',
        } as Partial<Record<Tool, string>>
      )[t.id],
      reason: busy ? 'Odota keskeneräisen laskennan valmistumista.' : undefined,
      run: () => startCommandTool(t.id),
    })),
    ...(['ellipse', 'polygon'] as const).map((kind) => ({
      id: kind,
      label: kind === 'ellipse' ? 'Ellipsi' : 'Monikulmio',
      group: 'Muodot',
      reason: busy ? 'Odota laskennan valmistumista.' : undefined,
      run: () => {
        setShapeKind(kind);
        startCommandTool('circle');
      },
    })),
    ...(['dimension', 'guide', 'free'] as const).map((kind) => ({
      id: `measure-${kind}`,
      label:
        kind === 'dimension'
          ? 'Dimensio · kaksi pistettä'
          : kind === 'guide'
            ? 'Apuviiva'
            : 'Vapaa mittaviiva',
      group: 'Mittaaminen',
      keywords: 'mittaus mitta mitat mitoita pituus mittaviiva',
      reason: busy ? 'Odota laskennan valmistumista.' : undefined,
      run: () => {
        startCommandTool('measure');
        resetGesture();
        setMeasureMode(kind);
        setMeasureMenu(false);
        setAwaitingStart(true);
      },
    })),
    ...quickActions
      .flatMap((a) => a.children ?? [a])
      .map((a, i) => ({
        id: `selection-${i}`,
        label: a.label,
        group: 'Valinta',
        reason:
          a.reason ??
          (a.disabled
            ? busy
              ? 'Odota laskennan valmistumista.'
              : 'Valitse ensin osa.'
            : undefined),
        run: () => {
          setRenderOpen(false);
          setPartsOpen(false);
          setMode('model');
          a.run();
        },
      })),
    {
      id: 'pick-other',
      label: 'Valitse toinen',
      group: 'Valinta',
      keywords: 'päällekkäiset takana peitossa',
      reason:
        mode !== 'model' || renderOpen || partsOpen
          ? 'Palaa ensin Malli-näkymään.'
          : busy
            ? 'Odota laskennan valmistumista.'
            : undefined,
      run: chooseOther,
    },
    {
      id: 'section',
      label: 'Poikkileikkaus',
      group: 'Näkymät',
      keywords: 'leikkaus leikkaustaso section',
      run: () => {
        startCommandTool('select');
        workspace.open('section');
      },
    },
    {
      id: 'reference-image',
      label: 'Pohjakuva',
      group: 'Näkymät',
      keywords: 'kuva mittakaava kalibroi',
      run: () => {
        startCommandTool('select');
        workspace.open('image');
      },
    },
    {
      id: 'drawing',
      label: 'Mittakuva',
      group: 'Työtilat',
      keywords: 'piirustus tulosta pdf',
      reason: !project.bodies.length
        ? 'Luo ensin osa.'
        : busy
          ? 'Odota laskennan valmistumista.'
          : undefined,
      run: openDrawing,
    },
    {
      id: 'render',
      label: 'Renderöi',
      group: 'Työtilat',
      keywords: 'render valokuva valo',
      reason: busy ? 'Odota laskennan valmistumista.' : undefined,
      run: openRender,
    },
    {
      id: 'model',
      label: 'Malli',
      group: 'Työtilat',
      keywords: 'mallinnus takaisin',
      run: closeRender,
    },
    {
      id: 'parts',
      label: 'Osaluettelo ja leikkauslista',
      group: 'Työtilat',
      keywords: 'osat levyt räjäytyskuva',
      reason: !project.bodies.length ? 'Luo ensin osa.' : undefined,
      run: openParts,
    },
    {
      id: 'cabinet',
      label: 'Levyrunko',
      group: 'Muodot',
      keywords: 'kaappi kaluste',
      reason: editingBodyId ? 'Lopeta ensin osan muokkaus.' : undefined,
      run: () => {
        startCommandTool('select');
        setCabinetOpen(true);
      },
    },
    {
      id: 'openings',
      label: 'Ovi- ja ikkunakarmipaketti',
      group: 'Muodot',
      keywords: 'ovi ikkuna karmi aukko peitelista door window',
      reason: editingBodyId ? 'Lopeta ensin osan muokkaus.' : undefined,
      run: () => {
        startCommandTool('select');
        setOpeningOpen(true);
      },
    },
    {
      id: 'interior-library',
      label: 'Sisustuselementit (sohva, pöytä, valaisimet…)',
      group: 'Muodot',
      keywords: 'sisustus huonekalu sohva pöytä tuoli sänky valaisin kasvi matto taulu hana allas kukka tulppaani maljakko tietokonenäyttö kahvikuppi mappi pokaali kirjapino piirustusrullat toimisto työtuoli sähköpöytä neuvottelupöytä akustiikkasermi',
      reason: editingBodyId ? 'Lopeta ensin osan muokkaus.' : undefined,
      run: () => {
        startCommandTool('select');
        setInteriorOpen(true);
      },
    },
    {
      id: 'fit',
      label: 'Sovita malli näkymään',
      group: 'Kamera',
      keywords: 'zoom kamera',
      run: fit,
    },
    {
      id: 'capture-model',
      label: 'Tallenna näkymä PNG',
      group: 'Näkymät',
      keywords: 'screenshot kuvakaappaus kuva png ilman käyttöliittymää',
      reason:
        mode !== 'model'
          ? 'Avaa ensin mallinnusnäkymä.'
          : capturingModel
            ? 'Kuvaa tallennetaan.'
            : undefined,
      run: () => void saveModelImage(),
    },
    ...(
      [
        ['top', 'Ylhäältä'],
        ['front', 'Edestä'],
        ['right', 'Sivulta'],
        ['iso', '3D'],
      ] as const
    ).map(([id, label]) => ({
      id: `view-${id}`,
      label,
      group: 'Kamera',
      run: () => changeView(id),
    })),
  ];
  for (const command of commands) {
    if (!ready || busy) command.reason ??= 'Odota laskennan valmistumista.';
  }
  const activeTool = !['select', 'navigate'].includes(tool);
  const shapeTool = ['rectangle', 'circle', 'pen'].includes(tool);
  const toolTitle =
    tool === 'paint' && paintMode === 'light'
      ? 'Valo'
      : tool === 'paint' && paintMode === 'texture'
        ? 'Tekstuurin asettelu'
        : tool === 'pen' && penMode === 'bezier'
          ? 'Bézier-käyrä'
          : tool === 'circle'
            ? { circle: 'Ympyrä', ellipse: 'Ellipsi', polygon: 'Monikulmio', sphere: 'Pallo' }[
                shapeKind
              ]
            : tool === 'measure'
              ? {
                  dimension: 'Dimensio',
                  guide: 'Apuviiva',
                  free: 'Vapaa mittaviiva',
                  area: 'Pinta-ala',
                  note: 'Huomautus',
                  highlight: 'Korostusalue',
                }[measureMode]
              : tool === 'boolean'
                ? booleanOperation === 'cut'
                  ? 'Leikkaa'
                  : 'Yhdistä'
                : (tools.find((t) => t.id === tool)?.label ?? '');
  const targetName = selectedIds.length > 1 ? `${selectedIds.length} kappaletta` : body?.name;
  const shapeTarget =
    sketchTarget && project.bodies.find((b) => b.id === sketchTarget.bodyId)?.name;
  const toolContext =
    tool === 'circle' && shapeKind === 'sphere'
      ? 'Uusi pallo · keskipiste ja halkaisija'
      : shapeTool
        ? constructionLine
          ? 'Rakennusviiva · ei muuta pintaa'
          : editingBody && surfaceMode === 'region'
            ? `Muokkaa osaa · ${editingBody.name}`
            : tool === 'pen' && penSurface()
              ? `Viiva jakaa pinnan · ${shapeTarget}`
              : `Uusi osa${shapeTarget ? ` · ${shapeTarget} / pinta` : ''}`
        : editingBody
          ? `Muokkaa osaa · ${editingBody.name}`
          : targetName;
  const toolStep =
    tool === 'paint'
      ? paintMode === 'light'
        ? light.aiming
          ? 'Napsauta valon kohdetta. Esc peruu suuntaamisen.'
          : 'Valitse osa tai pinta ja säädä sen valoa.'
        : paintMode === 'layers' || paintMode === 'decals'
          ? layerPlacing
            ? 'Napsauta tasopintaa jäljen asettamiseksi. Esc peruu.'
            : 'Napsauta osaa tai pintaa muokataksesi sen pintakerroksia.'
          : paintMode === 'texture'
            ? 'Napsauta teksturoitua osaa ja vedä kuviota tai kahvaa.'
            : paintPick
              ? 'Napsauta pintaa poimiaksesi sen materiaalin. Esc peruuttaa pipetin.'
              : paintScope === 'face'
                ? 'Valitse materiaali ja napsauta maalattavaa pintaa.'
                : 'Valitse materiaali ja napsauta maalattavaa osaa.'
      : tool === 'move'
        ? selectedIds.length
          ? 'Tartu valinnan korostettuun pisteeseen ja vedä.'
          : 'Osoita osaa ja tartu korostettuun pisteeseen.'
        : tool === 'extrude'
          ? faceTarget
            ? 'Vedä pintaa tai kirjoita mitta. Shift poimii tavoitteen.'
            : 'Osoita pintaa ja vedä siitä.'
          : tool === 'offset'
            ? faceTarget
              ? 'Vedä offsetia tai kirjoita mitta. Enter hyväksyy.'
              : 'Osoita pintaa ja napsauta tai vedä.'
            : tool === 'rectangle'
              ? awaitingStart
                ? 'Napsauta alkukulmaa näkymästä.'
                : 'Napsauta vastakulmaa tai kirjoita mitat.'
              : tool === 'circle'
                ? awaitingStart
                  ? 'Napsauta keskipistettä näkymästä.'
                  : shapeKind === 'ellipse'
                    ? 'Osoita reuna tai kirjoita leveys ja syvyys.'
                    : 'Osoita reuna tai kirjoita halkaisija.'
                : tool === 'pen'
                  ? !penPoints.length
                    ? 'Napsauta alkupistettä näkymästä.'
                    : penRotation
                      ? penRotation.choosing
                        ? 'Kierrä 22,5° välein tai kirjoita kulma. Napsautus tai Enter lukitsee suunnan.'
                        : 'Osoita pituus tai kirjoita mitta. Shift poimii pituuden; R vaihtaa suunnan.'
                      : penMode === 'bezier'
                        ? bezierStyle === 'smooth'
                          ? 'Napsauta seuraava käyrän piste. Enter viimeistelee.'
                          : bezierInstruction(penPoints.length)
                        : 'Napsauta seuraava piste tai osoita suunta ja kirjoita pituus.'
                  : tool === 'scale'
                    ? scaling
                      ? scaling.picking
                        ? 'Napsauta kiintopiste näkymästä.'
                        : 'Vedä kahvasta tai kirjoita kerroin tai tavoitemitta.'
                      : 'Valitse skaalattava osa tai kokonaisuus.'
                    : tool === 'rotate'
                      ? rotation
                        ? rotation.picking === 'edge'
                          ? 'Osoita suoraa reunaa kiertoakseliksi.'
                          : rotation.picking === 'point'
                            ? 'Napsauta ankkuri kulmasta, reunasta tai mittaviivasta.'
                            : rotation.picking === 'grip'
                              ? 'Napsauta liikkuva kiinnityspiste. Sininen piste tarttuu kohteen suuntaan.'
                              : 'Oranssi ankkuri pysyy paikallaan; sininen piste tarttuu kohteen suuntaan. Vedä osasta tai renkaasta.'
                        : 'Valitse kierrettävä osa näkymästä tai listasta.'
                      : tool === 'detail'
                        ? 'Valitse reunat tai vedä reunasta säätääksesi kokoa.'
                        : tool === 'knife'
                          ? knifeImpactPicking
                            ? 'Napsauta seinää: säädä osumakohta ja räjähdyksen suunta.'
                            : knifePicking
                              ? 'Napsauta leikattua palaa: poista tai murenna ja heitä.'
                              : knifeMode === 'free'
                                ? 'Vedä viilto. Vapautus leikkaa.'
                                : knifeMode === 'curve'
                                  ? 'Napsauta alku, kaksi ohjauspistettä ja loppu.'
                                  : knifeMode === 'polyline'
                                    ? 'Napsauta reitin pisteet. Enter leikkaa.'
                                    : 'Vedä leikkausviiva osien yli.'
                          : tool === 'erase'
                            ? 'Napsauta pintojen jakoviivaa tai apuviivaa.'
                            : tool === 'boolean'
                              ? booleanOperation === 'join'
                                ? 'Valitse yhdistettävät osat ja hyväksy.'
                                : booleanActive === 'targets'
                                  ? 'Valitse muokattavat kohdeosat.'
                                  : 'Valitse työstökappaleet ja hyväksy.'
                              : tool === 'measure'
                                ? measureMode === 'highlight'
                                  ? 'Korostusalue'
                                  : measureMode === 'area'
                                    ? 'Piirrä suorakulmioita. Enter yhdistää pinta-alueen.'
                                    : measureMode === 'note'
                                      ? noteLeader
                                        ? 'Poimi kohdepiste ja sijoita tekstilaatikko.'
                                        : 'Napsauta tekstilaatikon paikka.'
                                      : guidePointEdit
                                        ? 'Aseta viivan pää. Muut viivat jäävät paikalleen.'
                                        : measureMode === 'dimension'
                                          ? 'Poimi kaksi pistettä ja sijoita mittaviiva sivulle.'
                                          : measureMode === 'free'
                                            ? 'Jatka pisteestä pisteeseen. Enter päättää ketjun.'
                                            : guideDraft
                                              ? 'Osoita etäisyys tai kirjoita mitta.'
                                              : 'Tartu reunaan tai pisteeseen ja vedä apuviiva.'
                                : instructions[tool];
  const linkTarget =
    tool === 'knife' || (tool === 'circle' && shapeKind === 'sphere')
      ? undefined
      : (editingBody ??
        (tool === 'detail'
          ? detailSource
          : ['extrude', 'offset'].includes(tool)
            ? project.bodies.find((b) => b.id === faceTarget?.bodyId)
            : !activeTool && selectedIds.length === 1
              ? body
              : undefined));
  const linkedCount = linkTarget?.component
    ? project.bodies.filter((b) => b.component?.id === linkTarget.component!.id).length
    : 0;
  const linkNotice = linkTarget && linkedCount > 1 && (
    <div className="component-link-notice" data-testid="component-link-notice">
      <div>
        <Link2 size={15} />
        <strong>{linkedCount} linkitettyä osaa</strong>
      </div>
      <p>Muodon muutos päivittyy kaikkiin kopioihin.</p>
      <button
        className="button subtle full"
        disabled={busy || bodyLocked(linkTarget, project.groups)}
        onClick={() =>
          void editor.transact(
            uniqueComponents(project, [linkTarget.id]),
            `Osasta ${linkTarget.name} tehtiin uniikki. Muut kopiot säilyivät.`,
          )
        }
      >
        Muokkaa vain tätä · tee uniikki
      </button>
    </div>
  );
  const surfaceActions = (
    <div className="shape-properties" aria-label="Piirroksen käyttö">
      <p className="muted">Erillinen piirros. Jaa alla oleva pinta tai leikkaa osien läpi.</p>
      <div className="object-quick-actions">
        <button
          className="button outlined"
          disabled={busy || openingBusy}
          onClick={() => void prepareSurfaceSplit()}
        >
          Jaa pinta
        </button>
        {canCutOpening && (
          <button
            className="button outlined"
            disabled={busy || openingBusy}
            onClick={() => void prepareOpening()}
          >
            Leikkaa aukko…
          </button>
        )}
      </div>
    </div>
  );
  const objectActions = body && mode === 'model' && (
    <ObjectActions
      key={`object:${colorContext}`}
      body={{ ...body, locked: !!movementBlocked }}
      groups={project.groups}
      mixedColor={project.bodies.some(
        (b) => selectedIdSet.has(b.id) && b.color.toLowerCase() !== body.color.toLowerCase(),
      )}
      busy={busy}
      onPreviewColor={(color) => previewColor(selectedIds.length ? selectedIds : [body.id], color)}
      onColor={(color) =>
        void patchBodies(selectedIds.length ? selectedIds : [body.id], {
          color,
        })
      }
      onGroup={(groupId) =>
        void patchBodies(selectedIds.length ? selectedIds : [body.id], {
          groupId,
        })
      }
      onOrigin={(reference) => void originSelected(reference)}
    />
  );
  const numericInput = !geometryActive &&
    (!compact || panelOpen || touchReview) &&
    !markupMode &&
    editing &&
    (tool !== 'move' || !!body) &&
    (tool !== 'rotate' || !!rotation) &&
    (tool !== 'scale' || !!scaling) &&
    (tool !== 'measure' || !!guideDraft) &&
    (tool !== 'pen' || !!penPoints.length) &&
    !(tool === 'measure' && measureMode === 'dimension') &&
    numericFields.length > 0 && (
      <DynamicInput
        fields={numericFields}
        touchReview={touchReview}
        showActions={tool !== 'detail'}
        canAccept={
          tool !== 'detail' ||
          (!!detailRequests.length && !detailPreview.loading && !detailPreview.error)
        }
        position={compact ? undefined : popup}
        onPositionChange={setPopup}
        docked={panelOpen}
        locked={locked}
        onChange={field}
        activeKey={
          tool === 'scale'
            ? scaleInput
            : tool === 'extrude'
              ? extrusionMode
              : tool === 'move'
                ? (axis ?? (moveDirection ? 'length' : moveInputAxis))
                : tool === 'pen'
                  ? penRotation?.choosing
                    ? 'angle'
                    : 'length'
                  : undefined
        }
        initialValue={
          tool === 'move' || tool === 'offset'
            ? (key, character) =>
                /^[\d.,]$/.test(character) &&
                (tool === 'move' && ['x', 'y', 'z'].includes(key)
                  ? moveRawDelta.current[['x', 'y', 'z'].indexOf(key)] < 0
                  : Number(fieldsRef.current[key as keyof Fields]) < 0)
                  ? `-${character}`
                  : character
            : undefined
        }
        onActivate={tool === 'extrude' ? activateExtrusion : undefined}
        onAccept={() => void apply()}
        onCancel={() => cancel()}
        busy={busy}
        title={
          panelOpen && !popup
            ? 'Mitat'
            : tool === 'detail'
              ? 'Viimeistele reunat'
              : tool === 'offset'
                ? 'Offset · sisennys'
                : tool === 'scale'
                  ? 'Skaalaa'
                  : tool === 'rotate'
                    ? 'Kierrä'
                    : tool === 'rectangle'
                      ? 'Suorakulmio'
                      : tool === 'circle'
                        ? shapeKind === 'sphere'
                          ? 'Pallo'
                          : shapeKind === 'circle'
                            ? 'Ympyrä'
                            : shapeKind === 'ellipse'
                              ? 'Ellipsi'
                              : 'Monikulmio'
                        : tool === 'measure'
                          ? measureMode === 'guide'
                            ? 'Apuviiva'
                            : 'Vapaa mittaviiva'
                          : tool === 'pen'
                            ? 'Kynä · seuraava piste'
                            : tool === 'move'
                              ? copyMove
                                ? 'Siirrä kopio'
                                : 'Siirrä'
                              : 'Push / pull'
        }
      />
    );

  const showModelInspector =
    panelOpen &&
    mode === 'model' &&
    !loftOpen &&
    !geometryActive &&
    !motion.open &&
    !animation.open;
  const animationActions = {
    project,
    busy,
    tool,
    operation: numericInput,
    onSelect: (ids: string[], groupId?: string) => {
      resetGesture();
      setSelectedIds(ids);
      setSelected(ids[0]);
      setSelectedGroupId(groupId);
      setSelectedFace(undefined);
      setAwaitingStart(true);
      setTool('select');
    },
    onTool: (next: 'select' | 'move' | 'rotate' | 'scale') => begin(next),
    onLegacy: () => {
      animation.close();
      motion.start();
    },
    onResetGesture: resetGesture,
  };
  const shell = (
    <div className="app-shell" data-compact={compact} onContextMenu={(e) => e.preventDefault()}>
      <header className="app-header">
        <a
          className="brand"
          href="#"
          onClick={(e) => {
            e.preventDefault();
            setHelp(true);
          }}
          aria-label="Tietoa Nivosta"
        >
          <img src={`${import.meta.env.BASE_URL}nivo.svg`} alt="" />
          <span>
            nivo<span className="brand-dot">.</span>
          </span>
        </a>
        {compact && (
          <select
            className="mobile-workspace-select"
            aria-label="Työtila"
            value={
              renderOpen
                ? 'render'
                : partsOpen
                  ? 'parts'
                  : motion.open || animation.open
                    ? 'motion'
                    : mode
            }
            onChange={(e) => {
              setHeaderMenuOpen(false);
              if (e.target.value === 'motion') openMotions();
              else if (e.target.value === 'render') openRender();
              else if (e.target.value === 'parts') openParts();
              else if (e.target.value === 'drawing') openDrawing();
              else {
                motion.close();
                animation.close();
                closeRender();
              }
            }}
          >
            <option value="model">Malli</option>
            <option value="motion" disabled={!ready || busy || !project.bodies.length}>
              Animaatio
            </option>
            <option value="drawing" disabled={!project.bodies.length || busy}>
              Mittakuva
            </option>
            <option value="render" disabled={!ready || busy}>
              Renderöi
            </option>
            <option value="parts" disabled={!ready || busy || !project.bodies.length}>
              Osat
            </option>
          </select>
        )}
        <div className="mode-switch" aria-label="Työtila">
          <button
            aria-pressed={
              !renderOpen && !partsOpen && !motion.open && !animation.open && mode === 'model'
            }
            onClick={() => {
              motion.close();
              animation.close();
              closeRender();
            }}
          >
            <Box size={16} />
            Malli
          </button>
          <button
            aria-pressed={motion.open || animation.open}
            disabled={!ready || busy || !project.bodies.length}
            onClick={openMotions}
          >
            <RotateCw size={16} /> Animaatio
          </button>
          <button
            aria-pressed={!renderOpen && !partsOpen && mode === 'drawing'}
            disabled={!project.bodies.length || busy}
            onClick={openDrawing}
          >
            <Ruler size={16} />
            Mittakuva
          </button>
          <button aria-pressed={renderOpen} disabled={!ready || busy} onClick={openRender}>
            <Camera size={16} />
            Renderöi
          </button>
          <button
            aria-pressed={partsOpen}
            disabled={!ready || busy || !project.bodies.length}
            onClick={openParts}
          >
            <Layers2 size={16} />
            Osat
          </button>
        </div>

        <button
          className="library-trigger icon-button"
          aria-label="Projektikirjasto"
          title="Projektit ja omat osat"
          disabled={!ready || busy}
          onClick={() => void openLibrary()}
        >
          <LibraryBig size={19} />
        </button>
        <div className="project-heading">
          <input
            aria-label="Projektin nimi"
            key={project.id + project.name}
            defaultValue={project.name}
            maxLength={120}
            disabled={busy}
            onBlur={(e) => {
              const name = e.target.value.trim();
              if (name && name !== project.name)
                void editor.transact({ ...project, name }, 'Projekti nimetty.');
              else e.target.value = project.name;
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur();
            }}
          />
          <span className="save-status">
            <span
              className={
                editor.saveStatus.includes('epäonnistui') ? 'status-dot error' : 'status-dot'
              }
            />
            {editor.busy ? 'Lasketaan muutosta…' : editor.saveStatus || 'Valmistellaan…'}
            {cloud.media.notice && (
              <button
                className="cloud-status"
                title={cloud.media.notice}
                onClick={() => void openLibrary()}
              >
                {cloud.media.notice.split(' · ')[0]}
              </button>
            )}
            {cloud.enabled && (
              <button
                className="cloud-status"
                onClick={() => void openLibrary()}
                title="Avaa pilvisynkronointi"
              >
                {cloud.error
                  ? 'Pilvi · yhteysvirhe'
                  : cloud.working
                    ? 'Pilvi · tallennetaan…'
                    : cloud.result.kind === 'synced'
                      ? 'Pilvessä'
                      : cloud.result.kind === 'conflict'
                        ? 'Pilvi · kaksi versiota'
                        : cloud.result.kind === 'remote'
                          ? 'Pilvi · uudempi versio'
                          : 'Pilvi · odottaa'}
              </button>
            )}
          </span>
        </div>
        <button
          className="command-search-trigger icon-button"
          aria-label="Hae toiminto"
          title="Hae toiminto · Ctrl / ⌘ K"
          onClick={() => setCommandOpen(true)}
        >
          <Search size={16} />
          <span className="command-search-label">Hae</span>
        </button>
        <IconButton
          className="fullscreen-toggle"
          label={fullscreen ? 'Poistu koko näytöstä' : 'Siirry koko näyttöön'}
          aria-pressed={fullscreen}
          onClick={() => {
            setHeaderMenuOpen(false);
            if (fullscreenSupported) void toggleFullscreen();
            else setMobileStart(true);
          }}
        >
          {fullscreen ? <Minimize /> : <Maximize />}
        </IconButton>
        <button
          className="icon-button header-menu-toggle"
          aria-label="Lisää toimintoja"
          aria-expanded={headerMenuOpen}
          aria-controls="header-controls"
          onClick={() => setHeaderMenuOpen(!headerMenuOpen)}
        >
          <MoreHorizontal />
        </button>
        <div id="header-controls" className={`header-controls ${headerMenuOpen ? 'is-open' : ''}`}>
          <div className="header-actions">
            <IconButton
              label="Projektin muutokset"
              disabled={!ready || busy}
              onClick={() => {
                setHeaderMenuOpen(false);
                setRevisionsOpen(true);
              }}
            >
              <GitCompareArrows />
            </IconButton>
            <IconButton label="Uusi projekti" disabled={busy} onClick={() => void newProject()}>
              <FilePlus2 />
            </IconButton>
            <IconButton
              label="Avaa projektitiedosto"
              disabled={busy}
              onClick={() => chooseImport('open')}
            >
              <FolderOpen />
            </IconButton>
            <button
              className="icon-button download-project"
              aria-label="Tallenna tiedosto"
              title="Tallenna tiedosto"
              disabled={!ready || busy}
              onClick={() => void saveProjectFile()}
            >
              <Download size={17} />
            </button>
          </div>
          <div className="header-actions exchange-actions">
            <IconButton
              label="Jatka toisella laitteella"
              disabled={!ready || busy}
              onClick={() => {
                setHeaderMenuOpen(false);
                setShareOpen(true);
              }}
            >
              <Share2 size={18} />
            </IconButton>
            <IconButton
              label="Lisää malli nykyiseen projektiin"
              disabled={busy}
              onClick={() => chooseImport('add')}
            >
              <Plus size={17} />
            </IconButton>
            <IconButton
              label="Vie 3D-malli"
              disabled={busy || !project.bodies.length}
              onClick={() => setExportOpen(true)}
            >
              <Download size={17} />
            </IconButton>
          </div>
          <div className="history-controls">
            <IconButton
              label="Peru"
              disabled={busy || (!editor.canUndo && !geometrySession.current?.pending)}
              onClick={() => {
                if (geometrySession.current?.pending) {
                  geometrySession.current.cancel();
                  return;
                }
                resetGesture();
                setAwaitingStart(true);
                void editor.undo();
              }}
            >
              <Undo2 />
            </IconButton>
            <IconButton
              label="Palauta"
              disabled={busy || !editor.canRedo || !!geometrySession.current?.pending}
              onClick={() => {
                resetGesture();
                setAwaitingStart(true);
                void editor.redo();
              }}
            >
              <Redo2 />
            </IconButton>
            <span className="vertical-rule" />
            {!renderOpen && !partsOpen && mode === 'model' && (
              <details className="viewport-settings">
                <summary aria-label="Asetukset" title="Asetukset">
                  <Settings2 />
                </summary>
                <div className="viewport-settings-panel">
                  <label>
                    Akselien tyyli
                    <select
                      aria-label="Akselien tyyli"
                      value={project.settings.axisStyle}
                      disabled={busy}
                      onChange={(e) =>
                        void editor.transact(
                          {
                            ...project,
                            settings: {
                              ...project.settings,
                              axisStyle: e.target.value as 'subtle' | 'strong',
                            },
                          },
                          'Akselien tyyli päivitetty.',
                        )
                      }
                    >
                      <option value="subtle">Hillitty</option>
                      <option value="strong">Korostettu</option>
                    </select>
                  </label>
                  <label>
                    <CommitCheckbox
                      label="Näytä akselien nimet ja origon teksti"
                      disabled={busy}
                      checked={project.settings.axisLabels}
                      onChange={(axisLabels) =>
                        editor.transact(
                          {
                            ...project,
                            settings: { ...project.settings, axisLabels },
                          },
                          'Akselitekstien näkyvyys päivitetty.',
                        )
                      }
                    />
                    Akselien nimet ja origo
                  </label>
                  <label>
                    Ruudukon askel (mm)
                    <input
                      aria-label="Ruudukon askel"
                      type="number"
                      min="0.1"
                      max="10000"
                      step="any"
                      key={project.settings.gridStep ?? 10}
                      defaultValue={project.settings.gridStep ?? 10}
                      disabled={busy}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          e.currentTarget.blur();
                        }
                      }}
                      onBlur={(e) => {
                        const gridStep = Number(e.target.value);
                        if (!Number.isFinite(gridStep) || gridStep < 0.1 || gridStep > 10000) {
                          e.currentTarget.value = String(project.settings.gridStep ?? 10);
                          editor.setError('Anna ruudukon askel väliltä 0,1–10 000 mm.');
                          return;
                        }
                        if (gridStep !== (project.settings.gridStep ?? 10))
                          void editor.transact(
                            {
                              ...project,
                              settings: { ...project.settings, gridStep },
                            },
                            'Ruudukon askel tallennettu.',
                          );
                      }}
                    />
                  </label>
                  <label>
                    Mitat 3D-näkymässä
                    <select
                      aria-label="Mitat 3D-näkymässä"
                      disabled={busy}
                      value={project.settings.dimensionDisplay}
                      onChange={(e) =>
                        void editor.transact(
                          {
                            ...project,
                            settings: {
                              ...project.settings,
                              dimensionDisplay: e.target.value as 'all' | 'selected' | 'hidden',
                            },
                          },
                          'Mittojen näkyvyys päivitetty.',
                        )
                      }
                    >
                      <option value="all">Kaikki lisätyt mitat</option>
                      <option value="selected">Vain valinnan mitat</option>
                      <option value="hidden">Piilota 3D-mitat</option>
                    </select>
                  </label>
                  <label>
                    Dimensioiden viivatyyli
                    <select
                      aria-label="Dimensioiden viivatyyli"
                      disabled={busy}
                      value={project.settings.dimensionLineStyle ?? 'drafting'}
                      onChange={(e) =>
                        void editor.transact(
                          {
                            ...project,
                            settings: {
                              ...project.settings,
                              dimensionLineStyle: e.target.value as 'drafting' | 'solid',
                            },
                          },
                          'Dimensioiden viivatyyli muutettu.',
                        )
                      }
                    >
                      <option value="drafting">Katkotut apuviivat ja vinot päätemerkit</option>
                      <option value="solid">Yhtenäiset viivat · alkuperäinen</option>
                    </select>
                  </label>
                  <label>
                    <CommitCheckbox
                      label="Kaikki apuviivat x-ray"
                      disabled={busy}
                      checked={project.settings.guideXray}
                      onChange={(checked) =>
                        editor.transact(
                          {
                            ...project,
                            settings: { ...project.settings, guideXray: checked },
                          },
                          'Apuviivojen näkyvyys muutettu.',
                        )
                      }
                    />
                    Kaikki apuviivat x-ray
                  </label>
                </div>
              </details>
            )}
            {!renderOpen && !partsOpen && mode === 'model' && (
              <>
                {' '}
                <IconButton
                  label={panelOpen ? 'Piilota ominaisuudet' : 'Näytä ominaisuudet'}
                  aria-pressed={panelOpen}
                  onClick={() => setPanelOpen(!panelOpen)}
                >
                  {panelOpen ? <PanelRightClose /> : <PanelRightOpen />}
                </IconButton>
              </>
            )}
            <IconButton label="Käyttöohje" onClick={() => setHelp(true)}>
              <CircleHelp />
            </IconButton>
          </div>
        </div>
        <input
          ref={fileInput}
          data-testid="project-file"
          type="file"
          accept=".nivo,.json,.step,.stp,.stl,.glb,.gltf,.bin,.png,.jpg,.jpeg,.webp"
          multiple
          hidden
          onChange={(e) => void importProject(Array.from(e.target.files ?? []))}
        />
      </header>

      <div
        className={`workspace ${animation.open ? 'animation-workspace' : ''} ${panelOpen ? 'panel-open' : ''} ${mode === 'drawing' ? 'drawing-workspace' : ''}`}
        hidden={renderOpen || partsOpen}
        data-dock={mode === 'model' ? (compact ? 'left' : dock) : undefined}
      >
        {mode === 'model' && (
          <>
            {guidePointMenu && (
              <GuidePointMenu
                {...guidePointMenu}
                choices={guidePointMenu.targets.map((target) => {
                  const index = project.guides.findIndex((g) => g.id === target.guideId);
                  return {
                    target,
                    label: `Viiva ${index + 1} · ${Number((project.guides[index]?.length ?? 0).toFixed(2)).toLocaleString('fi-FI')} mm`,
                  };
                })}
                onPreview={setSelectedGuideId}
                onClose={() => setGuidePointMenu(undefined)}
                onMove={editGuidePoint}
                onRemove={(target) => {
                  setGuidePointMenu(undefined);
                  void removeGuide(target.guideId);
                }}
              />
            )}
            <ToolRail
              compact={compact}
              dock={compact ? 'left' : dock}
              onDock={(next) => {
                setDock(next);
                localStorage.setItem('nivo-tool-dock', next);
              }}
              tools={
                animation.open
                  ? tools.filter((t) =>
                      ['select', 'move', 'rotate', 'scale', 'navigate'].includes(t.id),
                    )
                  : tools
              }
              tool={tool}
              busy={busy || animation.playing}
              onTool={(next) => {
                if (next === 'pen') setPenMode('line');
                begin(next);
              }}
              measureMode={measureMode}
              measureMenu={measureMenu}
              onMeasureMenu={setMeasureMenu}
              onMeasureMode={(mode) => {
                begin('measure');
                resetGesture();
                setAwaitingStart(false);
                setMeasureMode(mode);
                if (mode === 'area' || mode === 'note') {
                  setSelected(undefined);
                  setSelectedIds([]);
                  setPanelOpen(true);
                }
                setMeasureMenu(false);
              }}
              onCabinet={() => {
                resetGesture();
                setTool('select');
                setCabinetOpen(true);
              }}
              onOpenings={() => {
                resetGesture();
                setTool('select');
                setOpeningOpen(true);
              }}
              onInterior={() => {
                resetGesture();
                setTool('select');
                setInteriorOpen(true);
              }}
              onGeometryEditing={() => openGeometryEditing()}
              onSurfaceLevels={openSurfaceLevels}
              onRevolve={openRevolution}
              onSweep={() => {
                begin('select');
                resetGesture();
                setEditingBodyId(undefined);
                setSurfaceMode('new');
                setPanelOpen(true);
                setLoftIds(
                  selectedIds
                    .filter((id) =>
                      project.bodies.some((b) => b.id === id && !featureIsSolid(b.feature)),
                    )
                    .slice(0, 1),
                );
                setSweepOpen(true);
                setLoftOpen(true);
              }}
              onThroughShapes={() => {
                begin('select');
                resetGesture();
                setEditingBodyId(undefined);
                setSurfaceMode('new');
                setPanelOpen(true);
                setLoftIds(
                  selectedIds.filter((id) =>
                    project.bodies.some((b) => b.id === id && !featureIsSolid(b.feature)),
                  ),
                );
                setLoftOpen(true);
              }}
              onShape={(shape) => {
                if (shape === 'bezier') {
                  setPenMode('bezier');
                  begin('pen');
                  setShapeName(`Bézier ${project.bodies.length + 1}`);
                  return;
                }
                const rectangle = shape === 'rectangle' || shape === 'center-rectangle';
                if (rectangle)
                  setRectangleOrigin(shape === 'center-rectangle' ? 'center' : 'corner');
                else setShapeKind(shape);
                begin(rectangle ? 'rectangle' : 'circle');
                if (shape === 'sphere') setShapeName(`Pallo ${project.bodies.length + 1}`);
              }}
            />
          </>
        )}

        <main
          className={`canvas-area ${editingBody && mode === 'model' ? 'is-editing' : ''} ${geometryBody ? 'is-precision' : ''}`}
        >
          {pickOthers && (
            <div className="pick-instruction" role="status">
              Napsauta kohtaa, jonka päällekkäiset osat haluat nähdä.
              <button onClick={() => setPickOthers(false)}>Peru · Esc</button>
            </div>
          )}
          {compact && mode === 'model' && (
            <div className="mobile-canvas-actions">
              <button
                aria-label="Näkymän asetukset"
                aria-expanded={viewMenuOpen}
                onClick={() => setViewMenuOpen(!viewMenuOpen)}
              >
                <Eye size={18} />
                Näkymä
              </button>
              <button
                aria-label={panelOpen ? 'Sulje ominaisuudet' : 'Avaa ominaisuudet'}
                aria-expanded={panelOpen}
                onClick={() => setPanelOpen(!panelOpen)}
              >
                <Settings2 size={18} />
                {activeTool ? 'Työkalu' : 'Valinta'}
              </button>
            </div>
          )}
          <div
            className={`canvas-topbar ${compact && !viewMenuOpen ? 'mobile-collapsed' : ''}`}
            hidden={mode !== 'model'}
          >
            <DisplayControls
              display={project.settings.modelDisplay}
              ids={displayIds}
              bodyIds={project.bodies.map((b) => b.id)}
              disabled={busy}
              onChange={changeDisplay}
              onOpacityPreview={(opacity) =>
                setDisplayPreview(
                  opacity === undefined
                    ? undefined
                    : setGhostOpacity(project, opacity, displayIds).settings.modelDisplay,
                )
              }
              onOpacity={(opacity) => {
                const next = setGhostOpacity(project, opacity, displayIds);
                if (next !== project)
                  void editor
                    .transact(next, 'Mallinnusnäkymän läpinäkyvyys muutettu.')
                    .finally(() => setDisplayPreview(undefined));
                else setDisplayPreview(undefined);
              }}
              onOverview={() => changeView('iso', true)}
              captureFormat={captureFormat}
              onFormat={setCaptureFormat}
              modelFov={modelFov}
              onFov={setModelFov}
              lensDisabled={projection !== 'perspective' || !!animation.viewport?.cameraEnabled}
              onCapture={() => void saveModelImage()}
              capturing={capturingModel}
              onVisibility={(event) => {
                const r = event.currentTarget.getBoundingClientRect();
                setActionMenu({ x: r.left, y: r.bottom, visibilityOnly: true });
              }}
            />
            <div className="view-actions">
              <IconButton
                label={
                  project.settings.measurementsHidden
                    ? 'Näytä kaikki mittaviivat'
                    : 'Piilota kaikki mittaviivat'
                }
                aria-pressed={!project.settings.measurementsHidden}
                disabled={busy}
                onClick={() => void toggleMeasurements()}
              >
                <Ruler />
              </IconButton>
              <IconButton
                label="Leikkaus"
                aria-pressed={!!workspace.section || workspace.panel === 'section'}
                onClick={() => {
                  begin('select');
                  workspace.open('section');
                }}
              >
                <ScanLine />
              </IconButton>
              <IconButton
                label="Pohjakuva"
                aria-pressed={workspace.panel === 'image'}
                onClick={() => {
                  begin('select');
                  workspace.open('image');
                }}
              >
                <ImagePlus />
              </IconButton>
              {isolated?.projectId === project.id ? (
                <IconButton
                  label="Näytä koko malli"
                  aria-pressed
                  onClick={() => setIsolated(undefined)}
                >
                  <Focus />
                </IconButton>
              ) : (
                selectedIds.length > 0 && (
                  <IconButton label="Eristä valinta" onClick={isolateSelection}>
                    <Focus />
                  </IconButton>
                )
              )}
              <button
                className="projection-button"
                onClick={() => {
                  const next = projection === 'perspective' ? 'orthographic' : 'perspective';
                  setProjection(next);
                  setCameraCommand({
                    id: performance.now(),
                    type: 'projection',
                    projection: next,
                  });
                }}
              >
                {projection === 'perspective' ? 'Perspektiivi' : 'Rinnakkaisprojektio'}
                <ArrowLeftRight size={14} />
              </button>
              <IconButton
                label="Näytä origo"
                onClick={() => setCameraCommand({ id: performance.now(), type: 'origin' })}
              >
                <Crosshair />
              </IconButton>
              <IconButton label="Sovita näkymään" onClick={fit}>
                <Maximize />
              </IconButton>
            </div>
          </div>

          <div className="model-stage" hidden={mode !== 'model'}>
            {newPartId && project.bodies.some((b) => b.id === newPartId) && (
              <NewPartPrompt
                key={newPartId}
                body={project.bodies.find((b) => b.id === newPartId)!}
                groups={project.groups}
                busy={busy}
                onClose={() => setNewPartId(undefined)}
                onApply={async (name, groupId, newGroupName) => {
                  const source = project.bodies.find((b) => b.id === newPartId);
                  if (!source || busy) return;
                  const group = newGroupName
                    ? {
                        id: uid(),
                        name: newGroupName,
                        kind: 'folder' as const,
                        hidden: false,
                        parentId: source.groupId,
                      }
                    : undefined;
                  const next = { ...source, name, groupId: group?.id ?? groupId };
                  if (name === source.name && next.groupId === source.groupId) {
                    setNewPartId(undefined);
                    return;
                  }
                  if (
                    await editor.transact(
                      {
                        ...project,
                        groups: group ? [...project.groups, group] : project.groups,
                        bodies: project.bodies.map((b) => (b.id === source.id ? next : b)),
                      },
                      'Uuden osan nimi ja ryhmä tallennettu.',
                    )
                  )
                    setNewPartId(undefined);
                }}
              />
            )}
            {workspace.ui}
            {workspace.section && workspace.panel !== 'section' && (
              <div className="section-notice" role="status">
                Leikkaus {workspace.section.name}{' '}
                <button onClick={workspace.disableSection}>Poista leikkaus käytöstä</button>
              </div>
            )}
            {isolated?.projectId === project.id && (
              <div className="isolation-notice" role="status">
                Eristetty näkymä · {visibleBodies.length} osaa{' '}
                <button onClick={() => setIsolated(undefined)}>Palauta näkymä</button>
              </div>
            )}
            <ModelBrowser compact={compact}>
              <div className="object-panel">
                <div className="panel-tabs">
                  <button aria-pressed={tab === 'objects'} onClick={() => setTab('objects')}>
                    Kappaleet <span>{project.bodies.length}</span>
                  </button>
                  <button aria-pressed={tab === 'dimensions'} onClick={() => setTab('dimensions')}>
                    Mitat <span>{project.dimensions.length}</span>
                  </button>
                  <button aria-pressed={tab === 'markups'} onClick={() => setTab('markups')}>
                    Merkinnät <span>{project.annotations?.length ?? 0}</span>
                  </button>
                  <button aria-pressed={tab === 'guides'} onClick={() => setTab('guides')}>
                    Viivat <span>{project.guides.length}</span>
                  </button>
                </div>
                {tab !== 'objects' && tab !== 'markups' && project.settings.measurementsHidden && (
                  <button
                    className="annotation-visibility-notice"
                    onClick={() => void toggleMeasurements()}
                    disabled={busy}
                  >
                    Kaikki merkinnät on piilotettu · Näytä merkinnät
                  </button>
                )}
                {tab === 'markups' ? (
                  <div className="markup-list">
                    <button
                      className="markup-visibility"
                      disabled={busy}
                      onClick={() =>
                        void editor.transact(
                          {
                            ...project,
                            settings: {
                              ...project.settings,
                              markupsHidden: !project.settings.markupsHidden,
                            },
                          },
                          project.settings.markupsHidden
                            ? 'Merkinnät näkyvät.'
                            : 'Merkinnät piilotettu.',
                        )
                      }
                    >
                      {project.settings.markupsHidden ? <EyeOff size={15} /> : <Eye size={15} />}{' '}
                      {project.settings.markupsHidden
                        ? 'Näytä pinta-alueet ja huomautukset'
                        : 'Piilota pinta-alueet ja huomautukset'}
                    </button>
                    {(project.annotations ?? []).map((m) => (
                      <div
                        key={m.id}
                        data-testid={`markup-row-${m.id}`}
                        className={`${selectedMarkupIds.includes(m.id) ? 'selected' : ''} ${m.hidden ? 'is-hidden' : ''}`}
                      >
                        <button
                          onClick={(e) => {
                            if (tool !== 'select') begin('select');
                            selectMarkup(m.id, e.shiftKey);
                          }}
                        >
                          <span>
                            {markupName(m)}
                            <small>
                              {m.kind === 'area'
                                ? areaText(areaUnion(m.rectangles).area)
                                : m.kind === 'highlight'
                                  ? 'Korostusalue'
                                  : 'Tekstihuomautus'}
                            </small>
                          </span>
                        </button>
                        <IconButton
                          label={m.hidden ? 'Näytä merkintä' : 'Piilota merkintä'}
                          disabled={busy}
                          onClick={() => void commitMarkup({ ...m, hidden: !m.hidden })}
                        >
                          {m.hidden ? <EyeOff size={15} /> : <Eye size={15} />}
                        </IconButton>
                        <IconButton
                          label="Poista merkintä"
                          disabled={busy}
                          onClick={() => removeMarkup([m.id])}
                        >
                          <Trash2 size={15} />
                        </IconButton>
                      </div>
                    ))}
                    {!project.annotations?.length && (
                      <p className="empty-list">
                        Pinta-ala ja Huomautus löytyvät mittatyökalun valikosta.
                      </p>
                    )}
                  </div>
                ) : tab === 'objects' ? (
                  objectTree
                ) : tab === 'guides' ? (
                  <div className="guide-list">
                    {project.guides.map((g) => {
                      const points = guideMeasurement(project.bodies, g);
                      return (
                        <div
                          key={g.id}
                          data-testid={`guide-row-${g.id}`}
                          className={`${!points ? 'broken' : ''} ${selectedGuideSet.has(g.id) ? 'selected' : ''} ${g.hidden ? 'is-hidden' : ''}`}
                        >
                          <button onClick={(event) => selectGuide(g.id, event.shiftKey)}>
                            <Ruler size={15} />
                            <span>
                              {points
                                ? annotationText(
                                    g,
                                    Math.hypot(...points[1].map((n, i) => n - points[0][i])),
                                    `${g.mode === 'guide' ? 'Apuviiva' : 'Mittaviiva'} · ${formatLength(Math.hypot(...points[1].map((n, i) => n - points[0][i])))} mm`,
                                  )
                                : 'Viite puuttuu'}
                              <small>
                                {formatLength(g.angle)}° · {g.plane}
                              </small>
                            </span>
                          </button>
                          <IconButton
                            label={g.hidden ? 'Näytä viiva' : 'Piilota viiva'}
                            disabled={busy}
                            onClick={() => patchAnnotation('guides', [g.id], { hidden: !g.hidden })}
                          >
                            {g.hidden ? <EyeOff size={15} /> : <Eye size={15} />}
                          </IconButton>
                          <label className="guide-xray" title="Näytä tämä viiva kappaleiden läpi">
                            <CommitCheckbox
                              label="Viivan x-ray"
                              disabled={busy}
                              checked={!!g.xray}
                              onChange={(checked) =>
                                editor.transact(
                                  {
                                    ...project,
                                    guides: project.guides.map((line) =>
                                      line.id === g.id ? { ...line, xray: checked } : line,
                                    ),
                                  },
                                  'Viivan x-ray muutettu.',
                                )
                              }
                            />
                            X-ray
                          </label>
                          <IconButton
                            label="Poista viiva"
                            disabled={busy}
                            onClick={() =>
                              void editor.transact(
                                {
                                  ...project,
                                  guides: project.guides.filter((line) => line.id !== g.id),
                                },
                                'Viiva poistettu.',
                              )
                            }
                          >
                            <Trash2 size={15} />
                          </IconButton>
                        </div>
                      );
                    })}
                    {!project.guides.length && (
                      <p className="empty-list">Mittatyökalulla voit luoda mitta- ja apuviivoja.</p>
                    )}
                  </div>
                ) : (
                  <div className="dimension-list">
                    {project.dimensions.length ? (
                      project.dimensions.map((d) => {
                        const value = dimensionValue(project, d);
                        return (
                          <div
                            key={d.id}
                            data-testid={`dimension-row-${d.id}`}
                            className={`${value === null ? 'broken' : ''} ${selectedDimensionSet.has(d.id) ? 'selected' : ''} ${d.hidden ? 'is-hidden' : ''}`}
                          >
                            <button
                              onClick={(event) => selectDimension(d.id, event.shiftKey)}
                              onDoubleClick={() => selectDimension(d.id, false, true)}
                            >
                              <Ruler size={15} />
                              <span>
                                {value === null
                                  ? 'Viite puuttuu'
                                  : annotationText(
                                      d,
                                      value,
                                      `${d.axis === 'distance' ? 'Pisteväli' : d.axis.toUpperCase()} · ${formatLength(value)} mm`,
                                    )}
                                <small>
                                  {(isPointDimension(d)
                                    ? 'Kahden pisteen dimensio · vedä mittaa mallissa'
                                    : dimensionEnvelope(project, d)?.name) ?? 'Poistettu kappale'}
                                </small>
                              </span>
                            </button>
                            <IconButton
                              label={d.hidden ? 'Näytä dimensio' : 'Piilota dimensio'}
                              disabled={busy}
                              onClick={() =>
                                patchAnnotation('dimensions', [d.id], { hidden: !d.hidden })
                              }
                            >
                              {d.hidden ? <EyeOff size={15} /> : <Eye size={15} />}
                            </IconButton>
                            <IconButton
                              label="Poista mitta"
                              disabled={busy}
                              onClick={() =>
                                void editor.transact(
                                  {
                                    ...project,
                                    dimensions: project.dimensions.filter((m) => m.id !== d.id),
                                  },
                                  'Mitta poistettu.',
                                )
                              }
                            >
                              <Trash2 size={15} />
                            </IconButton>
                          </div>
                        );
                      })
                    ) : (
                      <div className="empty-list">
                        <Ruler size={26} />
                        <p>Lisää mitta Mittatyökalulla tai avaa Mittakuva.</p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </ModelBrowser>
            {geometryBody ? (
              <div className="precision-bar" role="toolbar" aria-label="Geometrian muokkaus">
                <div className="precision-title">
                  <span>Geometria</span>
                  <strong title={geometryBody.name}>{geometryBody.name}</strong>
                </div>
                <div className="mode-switch" aria-label="Geometrian valintatapa">
                  {(
                    [
                      ['points', 'Pisteet'],
                      ['edges', 'Reunat'],
                      ['faces', 'Pinnat'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      disabled={busy}
                      aria-pressed={geometryActive && geometrySelection === id}
                      onClick={() => {
                        if (geometrySession.current?.pending) {
                          editor.setError(
                            'Hyväksy muutos Enterillä tai peru Escillä ennen valintatavan vaihtamista.',
                          );
                          return;
                        }
                        setGeometrySelection(id);
                        begin('select');
                      }}
                    >
                      {label}
                    </button>
                  ))}
                  <button
                    disabled={busy}
                    onClick={() => {
                      geometryPreviousEdit.current = editingBodyId;
                      void closeGeometryEditing();
                    }}
                  >
                    Koko osa
                  </button>
                </div>
                <button
                  className="precision-done"
                  disabled={busy}
                  onClick={() => void closeGeometryEditing()}
                >
                  <Check size={16} />
                  Valmis
                </button>
                <button disabled={busy} onClick={openSurfaceWorkspace}>
                  Verkko ja pinta
                </button>
              </div>
            ) : (
              geometryTarget &&
              !animation.open &&
              mode === 'model' &&
              !renderOpen &&
              !partsOpen && (
                <div className={`precision-entry ${editingBody ? 'in-part-edit' : ''}`}>
                  {editingBody ? (
                    <div className="mode-switch" aria-label="Muokkauksen kohde">
                      <button aria-pressed={true}>Koko osa</button>
                      {(
                        [
                          ['points', 'Pisteet'],
                          ['edges', 'Reunat'],
                          ['faces', 'Pinnat'],
                        ] as const
                      ).map(([id, label]) => (
                        <button
                          key={id}
                          disabled={busy || bodyLocked(geometryTarget, project.groups)}
                          onClick={() => openGeometryEditing(id)}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="mode-switch">
                      <button
                        disabled={busy || bodyLocked(geometryTarget, project.groups)}
                        onClick={() => openGeometryEditing()}
                      >
                        Geometria
                      </button>
                      <button
                        disabled={busy || bodyLocked(geometryTarget, project.groups)}
                        onClick={openSurfaceWorkspace}
                      >
                        Verkko ja pinta
                      </button>
                    </div>
                  )}
                </div>
              )
            )}
            {openedAssembly && !editingBody && (
              <div className="edit-context assembly-context" data-testid="assembly-context">
                <Box size={18} />
                <div>
                  <strong>Kokoonpano avoinna</strong>
                  <span>{groupPath(project.groups, openedAssembly).replaceAll(' / ', ' › ')}</span>
                </div>
                <button
                  onClick={() => {
                    setOpenedAssembly(
                      groupAncestors(project.groups, openedAssembly)
                        .slice(1)
                        .find((g) => g.kind === 'assembly')?.id,
                    );
                    select(undefined, undefined, false, true);
                  }}
                >
                  Sulje kokoonpano
                </button>
              </div>
            )}
            {editingBody && !geometryBody && (
              <div className="edit-context" data-testid="edit-context" data-notice={!!editNotice}>
                <Pencil size={19} aria-hidden="true" />
                <div className="edit-context-copy" role="status">
                  <div className="edit-context-title">
                    <span>Muokkaustila</span>
                    <strong title={editingBody.name}>{editingBody.name}</strong>
                    {selectedFace && (
                      <span
                        className="face-selection-indicator"
                        data-testid="face-selection-indicator"
                      >
                        Pinta valittu
                      </span>
                    )}
                    {editingBody.groupId && (
                      <small className="edit-breadcrumb">
                        {groupPath(project.groups, editingBody.groupId).replaceAll(' / ', ' › ')}
                      </small>
                    )}
                  </div>
                  <p>
                    {editNotice
                      ? 'Lopeta muokkaus, jotta voit valita muita osia.'
                      : 'Muut osat ovat viitteitä. V: tuplaklikkaa tyhjää tilaa poistuaksesi.'}
                  </p>
                </div>
                <button
                  onClick={closeBodyEdit}
                  disabled={busy}
                  title="Lopeta muokkaus · Esc peruu ensin keskeneräisen toiminnon"
                >
                  <Check size={16} aria-hidden="true" /> Lopeta muokkaus
                </button>
              </div>
            )}
            {editingBody && editNotice?.x !== undefined && editNotice.y !== undefined && (
              <div
                className="edit-context-hint"
                data-testid="edit-context-hint"
                role="status"
                style={{
                  left: `clamp(8px, ${editNotice.x + 16}px, calc(100% - 280px))`,
                  top: `clamp(145px, ${editNotice.y + 16}px, calc(100% - 100px))`,
                }}
              >
                <strong>{editingBody.name} on muokkaustilassa</strong>
                <span>Lopeta muokkaus yläpalkista, jotta voit valita muita osia.</span>
              </div>
            )}
            {!editingBody && faceTarget && ['extrude', 'offset'].includes(tool) && (
              <div className="operation-context" role="status">
                {tool === 'extrude' ? 'Push / pull' : 'Offset'}:{' '}
                {project.bodies.find((b) => b.id === faceTarget.bodyId)?.name}
              </div>
            )}
            <Viewport
              pointEditing={
                mode === 'model' &&
                !busy &&
                !renderOpen &&
                !partsOpen &&
                !animation.open &&
                !motion.open &&
                !geometryActive &&
                !editingBodyId &&
                (tool === 'select' || tool === 'move') &&
                project.settings.render?.pointLights?.length
                  ? {
                      points: project.settings.render.pointLights,
                      bodies: renderBodies,
                      selectedId: selectedPointId,
                      axis: tool === 'move' ? axis : undefined,
                      select: (id) => {
                        select(undefined, undefined, false, true);
                        setSelectedPointId(id);
                      },
                      commit: movePointLight,
                    }
                  : undefined
              }
              modelFov={modelFov}
              onAnnotationColorReady={(preview) => {
                previewAnnotationColor.current = preview;
              }}
              onAnimationCameraReady={(bridge) => {
                animation.cameraBridge.current = bridge;
              }}
              geometryEditing={geometryActive ? geometryStage : undefined}
              geometryActive={geometryActive}
              heldSelectionIds={heldSelectionIds}
              onCaptureReady={(capture) => {
                captureModel.current = capture;
              }}
              onCameraView={setView}
              onCameraProjection={setProjection}
              constraintReset={constraintReset}
              modelDisplay={displayPreview ?? project.settings.modelDisplay}
              knifeMode={knifeMode}
              knifeCommand={knifeCommand}
              onKnife={(rays, normal) => void applyKnife(rays, normal)}
              onKnifeExit={() => begin('select')}
              section={workspace.section}
              sectionResult={workspace.sectionResult}
              sectionControls={workspace.sectionControls}
              sectionExtent={workspace.sectionExtent}
              sectionPick={workspace.sectionPick}
              onWorkspaceCancel={workspace.onWorkspaceCancel}
              onSectionPick={workspace.onSectionPick}
              onSectionMove={workspace.onSectionMove}
              referenceImages={workspace.referenceImages}
              calibration={workspace.calibration}
              onCalibrationPoint={workspace.onCalibrationPoint}
              detailTarget={detailTarget}
              detailPreview={tool === 'detail' ? detailPreview.results?.[0] : undefined}
              detailPreviews={tool === 'detail' ? detailPreview.results : undefined}
              objectPick={alignmentDraft ? (id) => select(id) : undefined}
              placementPreview={
                alignmentDraft && alignmentOffset
                  ? { ids: alignmentDraft.ids, offset: alignmentOffset }
                  : undefined
              }
              axisPicker={loftOpen && revolveOpen ? revolvePicking : undefined}
              revolutionAxis={loftOpen && revolveOpen ? revolutionAxis : undefined}
              surfacePreview={loftOpen ? loftPreview : undefined}
              surfacePreviewSources={loftOpen && surfaceLevelsOpen ? loftIds : undefined}
              detailSize={offsetDistance}
              detailSizeLocked={locked.has('offset')}
              detailOperation={detailOperation}
              detailPreviewSize={tool === 'detail' ? detailPreview.size : undefined}
              onDetailDragCancel={() => {
                const before = detailDragBefore.current;
                if (!before) return;
                detailDragBefore.current = undefined;
                setDetailTarget(before.target);
                setSelected(before.selected);
                setSelectedIds(before.selectedIds);
                setAwaitingStart(before.awaiting);
                writeFields({ offset: before.size });
                if (before.locked) lockRef.current.add('offset');
                else lockRef.current.delete('offset');
                setLocked(new Set(lockRef.current));
              }}
              onDetailEdge={(id, picked, dragging = false) => {
                if (editingBodyId && id !== editingBodyId) {
                  explainEditContext();
                  return;
                }
                const source = project.bodies.find((b) => b.id === id);
                if (!source || bodyLocked(source, project.groups)) return;
                if (dragging) {
                  detailDragBefore.current = {
                    target: detailTarget,
                    size: fieldsRef.current.offset,
                    locked: lockRef.current.has('offset'),
                    selected,
                    selectedIds,
                    awaiting: awaitingStart,
                  };
                  lockRef.current.delete('offset');
                  setLocked(new Set(lockRef.current));
                }
                editor.setError('');
                if (!picked.length) return; // An empty face click must not replace a prepared edge selection.
                setDetailTarget((old) => {
                  const targets = old
                    ? [old, ...(old.others ?? [])].map(({ others: _others, ...t }) => t)
                    : [];
                  const previous = targets.find((t) => t.bodyId === id);
                  const indices = previous?.indices ?? [];
                  const next = {
                    bodyId: id,
                    editing: previous?.editing,
                    indices: picked.every((i) => indices.includes(i))
                      ? dragging
                        ? indices
                        : indices.filter((i) => !picked.includes(i))
                      : [...new Set([...indices, ...picked])],
                  };
                  return {
                    ...next,
                    others: targets.filter((t) => t.bodyId !== id && t.indices.length),
                  };
                });
                setSelected(id);
                setSelectedIds([
                  ...new Set([
                    ...detailSelections.filter((t) => t.indices.length).map((t) => t.bodyId),
                    id,
                  ]),
                ]);
                setSelectedGroupId(undefined);
                setAwaitingStart(false);
                gestureActive.current = true;
              }}
              editingBodyId={geometryBody && tool === 'boolean' ? undefined : editingBodyId}
              scopeIds={scopeIds}
              onPaint={paintBody}
              wearBrush={
                tool === 'paint' &&
                (paintMode === 'layers' || paintMode === 'decals') &&
                wearBrush.layerId &&
                shownLayers.some(
                  (l) =>
                    l.id === wearBrush.layerId &&
                    l.enabled &&
                    l.maskMode &&
                    l.maskMode !== 'automatic',
                ) &&
                !busy &&
                !movementBlocked
                  ? {
                      ...wearBrush,
                      layerId: wearBrush.layerId,
                      bodyId: layerBody?.id,
                      face: layerFace,
                      onUnavailable: editor.setMessage,
                      onStroke: (id, face, stroke) => {
                        void updateLayers(
                          (layers) =>
                            layers.map((l) => {
                              if (l.id !== wearBrush.layerId) return l;
                              if ((l.strokes?.length ?? 0) >= 128)
                                throw new Error(
                                  'Kerrokseen mahtuu 128 siveltimenvetoa. Lisää uusi kerros jatkaaksesi.',
                                );
                              return { ...l, strokes: [...(l.strokes ?? []), stroke] };
                            }),
                          'Kuluma maalattu.',
                          [id],
                          face,
                        );
                        setPaintScope('face');
                        setLayerTarget({ id, face });
                      },
                    }
                  : undefined
              }
              lightEditing={light.viewport}
              paintPick={paintPick}
              paintScope={paintMode === 'texture' ? 'body' : layerPlacing ? 'face' : paintScope}
              editingTexture={busy ? undefined : activeTexture}
              colorPreview={colorPreview}
              onTexture={previewTexture}
              onTextureCommit={commitTexture}
              modalOpen={
                !!exportOpen ||
                touchReview ||
                (compact && mobileStart) ||
                revisionsOpen ||
                libraryOpen ||
                shareOpen ||
                help ||
                commandOpen ||
                measureMenu ||
                !!guidePointMenu ||
                !!pickList ||
                !!groupMove ||
                openingBusy ||
                !!surfaceSplitDraft
              }
              pickOthers={pickOthers}
              pickHoveredIds={alignmentDraft?.targetId ? [alignmentDraft.targetId] : pickPreviewIds}
              onPickCandidates={(list) => {
                setPickOthers(false);
                setPickList(list);
              }}
              onContextMenu={({ x, y, bodyId, guideId, dimensionId, markupId, candidates }) => {
                if (animation.open) return;
                if (busy || openingDraft) return;
                if (markupId) {
                  if (!selectedMarkupIds.includes(markupId)) selectMarkup(markupId);
                  setActionMenu({ x, y, candidates: [] });
                  setPanelOpen(true);
                  return;
                }
                if (dimensionId) {
                  if (!selectedDimensionSet.has(dimensionId)) selectDimension(dimensionId);
                  setActionMenu({ x, y, candidates: [] });
                  setPanelOpen(true);
                  return;
                }
                if (
                  bodyId &&
                  (!inAssembly(project, bodyId, openedAssembly) ||
                    (editingBodyId && bodyId !== editingBodyId))
                ) {
                  explainEditContext({ x, y });
                  return;
                }
                if (guideId) {
                  if (!selectedGuideSet.has(guideId)) selectGuide(guideId);
                } else {
                  setSelectedGuideId(undefined);
                  if (bodyId && !selectedIdSet.has(bodyId)) select(bodyId);
                }
                if (bodyId || guideId || selectedIds.length) {
                  setActionMenu({ x, y, candidates });
                  setPanelOpen(true);
                }
              }}
              onEditBody={
                animation.open
                  ? (id) => {
                      const unit = selectionUnit(project, id, openedAssembly);
                      if (unit.groupId) openAssembly(unit.groupId);
                    }
                  : openBodyEdit
              }
              onCloseBodyEdit={closeBodyEdit}
              onEditBlocked={explainEditContext}
              onRemoveBoundary={(target) => void eraseBoundary(target)}
              onRemoveWire={(id) => {
                if (!busy) {
                  try {
                    void editor.transact(removeSelection(project, [id]), 'Piirrosviiva poistettu.');
                  } catch (e) {
                    editor.setError((e as Error).message);
                  }
                }
              }}
              onRemoveGuide={(id) => void removeGuide(id)}
              assets={project.assets}
              bodies={openingPreviewBodies}
              groups={project.groups}
              meshes={openingPreviewMeshes}
              selected={selected}
              motion={motion.viewport}
              animation={
                animation.viewport
                  ? {
                      ...animation.viewport,
                      bodies: animation.posed.bodies
                        .filter((b) => openingPreviewBodies.some((v) => v.id === b.id))
                        .map((b) => ({ ...b, locked: bodyLocked(b, project.groups) })),
                      meshes: animation.posed.meshes.filter((m) =>
                        openingPreviewMeshes.some((v) => v.id === m.id),
                      ),
                    }
                  : undefined
              }
              selectedIds={
                motion.open ? (motion.active?.movingIds ?? []) : loftOpen ? loftIds : selectedIds
              }
              moveHoveredIds={openingDraft ? [] : moveHoveredIds}
              selectionHoveredIds={selectionHoveredIds}
              onSelectionHover={setSelectionHovered}
              onMoveHover={(id) => {
                setMoveHovered(id);
                return id
                  ? selectedIds.length || selectionUnit(project, id, openedAssembly).ids.length
                  : 0;
              }}
              selectedGroupId={selectedGroupId}
              selectedFace={selectedFace}
              tool={openingDraft || (tool === 'knife' && knifePicking) ? 'select' : tool}
              opening={
                openingDraft
                  ? {
                      targets: openingDraft.error ? [] : openingDraft.included,
                      affected: openingDraft.affected,
                      cutters: openingDraft.error ? [] : openingDraft.cutters,
                      onToggle: toggleOpeningTarget,
                    }
                  : undefined
              }
              preview={geometryActive ? undefined : preview}
              axis={axis}
              gridSnap={gridSnap}
              gridStep={project.settings.gridStep ?? 10}
              busy={busy}
              command={cameraCommand}
              guides={visibleGuides}
              guidePreview={tool === 'measure' ? guidePreview : undefined}
              measureMode={measureMode}
              markupBodies={project.bodies}
              markups={visibleMarkups}
              markupDraft={displayedMarkupDraft}
              selectedMarkupIds={selectedMarkupIds}
              markupStyle={markupStyle}
              markupCommand={markupCommand}
              onMarkupPreview={setMarkupDraft}
              onMarkupCommit={(m, editText) => void commitMarkup(m, editText)}
              onMarkupSelect={selectMarkup}
              measureStart={measureStart}
              guidePointEditing={!!guidePointEdit}
              onEditGuidePoint={editGuidePoint}
              onGuidePointMenu={(menu) => {
                if (busy) return;
                setSelectedGuideId(menu.targets[0].guideId);
                setGuidePointMenu(menu);
              }}
              penPoints={penPoints}
              penRotation={penRotation}
              onPenAngle={(angle) => {
                const rotation = penRotationRef.current;
                if (!rotation || rotation.exact || rotation.angle === angle) return;
                changePenRotation({ ...rotation, angle });
                writeFields({ angle: inputNumber(angle) });
              }}
              penMode={penMode}
              bezierStyle={bezierStyle}
              penHover={penHover}
              reference={reference}
              pickReference={pickReference}
              epoch={epoch}
              onSelect={(id, face, additive) => {
                if (tool === 'knife' && knifePicking) select(id, undefined, false, true);
                else select(id, face, additive);
              }}
              onSelectMany={(ids, additive, guideIds = [], dimensionIds = [], markupIds = []) => {
                if (alignmentDraft) {
                  const id = ids.find((id) => !alignmentDraft.ids.includes(id));
                  if (id) select(id);
                  return;
                }
                if (loftOpen) {
                  if (surfaceLevelsOpen && levelEditingId) return;
                  const eligible = [...new Set([...(additive ? loftIds : []), ...ids])].filter(
                    (id) => project.bodies.some((b) => b.id === id && !featureIsSolid(b.feature)),
                  );
                  setLoftIds(sweepOpen || revolveOpen ? eligible.slice(0, 1) : eligible);
                  return;
                }
                if (tool === 'boolean') {
                  const solid = new Set(
                    project.bodies.filter((b) => featureIsSolid(b.feature)).map((b) => b.id),
                  );
                  const next = [
                    ...new Set([
                      ...(additive
                        ? booleanActive === 'targets'
                          ? booleanTargets
                          : booleanTools
                        : []),
                      ...ids.filter(
                        (id) =>
                          booleanOperation === 'join' || booleanActive === 'tools' || solid.has(id),
                      ),
                    ]),
                  ];
                  const set = new Set(next);
                  if (booleanActive === 'targets') {
                    setBooleanTargets(next);
                    setBooleanTools((old) => old.filter((id) => !set.has(id)));
                  } else {
                    setBooleanTools(next);
                    setBooleanTargets((old) => old.filter((id) => !set.has(id)));
                  }
                  return;
                }
                if (
                  !additive &&
                  selectedIds.length + selectedGuideIds.length + selectedDimensionIds.length > 1
                )
                  activityHistory.prepare(actionContext);
                const visible = new Set(visibleBodies.map((b) => b.id));
                const allowed = ids
                  .filter(
                    (id) =>
                      visible.has(id) &&
                      (!editingBodyId || id === editingBodyId) &&
                      inAssembly(project, id, openedAssembly),
                  )
                  .flatMap((id) => selectionUnit(project, id, openedAssembly).ids);
                const next = additive
                  ? [...new Set([...selectedIds, ...allowed])]
                  : [...new Set(allowed)];
                setSelectedIds(next);
                setSelected(next[0]);
                setSelectedFace(undefined);
                setSelectedGuideId(undefined);
                setSelectedGroupId(undefined);
                setAwaitingStart(true);
                setMeasureMenu(false);
                resetGesture();
                const chosenGuides = additive
                  ? [...new Set([...selectedGuideIds, ...guideIds])]
                  : guideIds;
                setSelectedGuideIds(chosenGuides);
                setSelectedMarkupIds(
                  additive ? [...new Set([...selectedMarkupIds, ...markupIds])] : markupIds,
                );
                const chosenDimensions = additive
                  ? [...new Set([...selectedDimensionIds, ...dimensionIds])]
                  : dimensionIds;
                setSelectedDimensionIds(chosenDimensions);
                if (chosenDimensions.length && !next.length) {
                  setTab('dimensions');
                  setPanelOpen(true);
                }
                if (chosenGuides.length && !next.length) setTab('guides');
                if (markupIds.length && !next.length) {
                  setTab('markups');
                  setPanelOpen(true);
                }
                if (tool === 'rotate' && next.length) startRotation(next);
                if (tool === 'scale' && next.length) startScaling(next);
                editor.setMessage(
                  `${[next.length ? `${next.length} osaa` : '', chosenGuides.length ? `${chosenGuides.length} viivaa` : '', chosenDimensions.length ? `${chosenDimensions.length} dimensiota` : '', markupIds.length ? `${markupIds.length} merkintää` : ''].filter(Boolean).join(' + ') || '0 kohdetta'} valittu.${next.length && !chosenGuides.length ? ' M siirtää valinnan.' : ''}`,
                );
              }}
              radialShape={shapeKind === 'sphere' ? 'circle' : shapeKind}
              rectangleOrigin={rectangleOrigin}
              recentMeasures={measureMemory.values}
              dimensionLocks={locked}
              onRememberMeasures={measureMemory.remember}
              spherePreview={tool === 'circle' && shapeKind === 'sphere'}
              sphereSegments={roundSides}
              sketchFrame={shapeFrame}
              sketchTarget={sketchTarget}
              sketchEditingBodyId={
                surfaceMode === 'region' && shapePurpose === 'model' ? editingBodyId : undefined
              }
              booleanTargets={booleanTargets}
              booleanTools={booleanTools}
              pickDepth={pickDepth}
              onDepthPicked={(distance) => {
                field('height', `${distance >= 0 ? '+' : ''}${inputNumber(distance)}`);
                setPickDepth(false);
              }}
              onSketchPlane={(frame, target) => {
                rectangleGestureRef.current = undefined;
                shapeFrameRef.current = frame;
                setShapeFrame(frame);
                sketchTargetRef.current = target;
                setSketchTarget(target);
              }}
              onSnap={setSnapLabel}
              onGesture={gesture}
              faceTarget={faceTarget}
              faceDistance={faceDistance}
              extrusionLocked={locked.has('height') || locked.has('remaining')}
              dimensions={
                dimensionDraft
                  ? [...visibleDimensions.filter((d) => d.id !== dimensionDraft.id), dimensionDraft]
                  : visibleDimensions
              }
              onDimensionPreview={setDimensionDraft}
              onDimensionCommit={(d) => void commitDimension(d)}
              dimensionDisplay={project.settings.dimensionDisplay}
              dimensionLineStyle={project.settings.dimensionLineStyle}
              moveMode={project.settings.moveMode ?? 'axis'}
              copyMove={copyMove}
              onCopyMove={animation.open ? () => {} : changeCopyMove}
              onCopyRotation={(copy) => {
                if (!animation.open) changeRotation({ copy });
              }}
              offsetDistance={offsetDistance}
              offsetOutline={offsetPreview.lines}
              offsetPreviewDistance={offsetPreview.distance}
              faceSpan={faceSpan}
              guideXray={project.settings.guideXray}
              axisStyle={project.settings.axisStyle}
              axisLabels={project.settings.axisLabels}
              selectedGuideId={selectedGuideId}
              selectedGuideIds={selectedGuideIds}
              selectedDimensionIds={selectedDimensionIds}
              onSelectDimension={selectDimension}
              freeRotate={freeRotate}
              guideRotationStep={guideRotationStep}
              onFaceHover={(target) => {
                hoveredFaceRef.current = target;
              }}
              onImpactPick={
                tool === 'knife' && knifeImpactPicking
                  ? (target) => openFractureAt(target)
                  : undefined
              }
              onFaceTarget={(target) => {
                if (editingBodyId && target.bodyId !== editingBodyId) return;
                faceRef.current = target;
                setFaceTarget(target);
                setSelected(target.bodyId);
                setSelectedIds([target.bodyId]);
                // Picking a tool target is not an explicit face selection.
                if (selected !== target.bodyId || selectedFace !== target.face)
                  setSelectedFace(undefined);
                clearLocks();
                writeFields({ height: '0' });
                if (tool === 'extrude') measureTarget(target, true);
              }}
              onSelectGuide={selectGuide}
              onAxis={(next) => {
                if (tool === 'pen' && penRotationRef.current) clearLocks();
                setAxis(next);
                if (next) setFreeRotate(false);
              }}
              onConstraint={(direction) => {
                constraintRef.current = direction;
                setPenConstraint(direction);
                // Releasing Shift must not discard a typed length. An explicit
                // new axis reorients it using the unmodified pointer position.
                const start = penRef.current.at(-1);
                if (tool === 'pen' && direction && start && penPointerRef.current) {
                  penDirectionRef.current = penTravelDirection(
                    start,
                    penPointerRef.current,
                    direction,
                    penDirectionRef.current,
                  );
                  if (lockRef.current.has('length'))
                    penLengthDirectionRef.current = penDirectionRef.current;
                }
              }}
              onAccept={(continueMeasure, pointerType) => {
                if (
                  pointerType === 'touch' &&
                  ['rectangle', 'circle', 'extrude', 'offset'].includes(tool)
                ) {
                  setTouchReview(true);
                  if (compact) setPanelOpen(false);
                } else void apply(false, continueMeasure);
              }}
              onPenHover={penMove}
              onReference={setReference}
              onReferencePicked={() => setPickReference(false)}
              scaling={geometryActive ? undefined : scaling}
              onScaleChange={changeScaling}
              onScalePick={(point) => changeScaling({ pivot: point, picking: false })}
              rotation={geometryActive ? undefined : rotation}
              onRotationGrip={(grip) => changeRotation({ grip, picking: undefined })}
              onRotationPick={(pivot, axis, bodyId) => {
                if (bodyId) {
                  setSelected(bodyId);
                  setSelectedIds([bodyId]);
                  setSelectedFace(undefined);
                  startRotation([bodyId]);
                } else
                  changeRotation({
                    pivot,
                    ...(axis ? { axis } : {}),
                    picking: undefined,
                  });
                setAwaitingStart(false);
              }}
              onRotationAngle={(angle) => {
                if (!lockRef.current.has('angle')) writeFields({ angle: inputNumber(angle) });
              }}
              onRotationAxis={(axis) => changeRotation({ axis, picking: undefined })}
              onStart={() => {
                if (compact) {
                  setPanelOpen(false);
                  setViewMenuOpen(false);
                }
                activityHistory.prepare(actionContext);
                if (tool === 'rotate') {
                  lockRef.current.delete('angle');
                  setLocked(new Set(lockRef.current));
                }
                gestureActive.current = true;
                setAwaitingStart(false);
              }}
              onMoveTarget={(id) => {
                if (selectedIds.length && !selectedIdSet.has(id)) return undefined;
                setSelected(id);
                if (!selectedIdSet.has(id)) {
                  const unit = selectionUnit(project, id, openedAssembly);
                  setSelectedIds(unit.ids);
                  setSelectedGroupId(unit.groupId);
                  setSelectedFace(undefined);
                  return unit.ids;
                }
                setSelectedFace(undefined);
                return selectedIds;
              }}
            />
            <AnimationTimeline state={animation} {...animationActions} />
            {!motion.open &&
              !animation.open &&
              (!panelOpen || touchReview) &&
              !(compact && touchReview) &&
              numericInput}
            {tool === 'select' && selectedGuide && !selectedIds.length && (
              <div className="guide-actions" role="toolbar" aria-label="Viivan toiminnot">
                <span>
                  <Ruler size={16} />
                  {selectedGuide.mode === 'guide' ? 'Apuviiva' : 'Mittaviiva'}
                </span>
                <button disabled={busy} onClick={() => editGuide(selectedGuide)}>
                  <Pencil size={15} /> Muokkaa
                </button>
                <button
                  disabled={busy}
                  onClick={() => rotateGuide()}
                  title="Kierrä mittaviivaa · R"
                >
                  <RotateCw size={15} /> Kierrä
                </button>
                <button
                  disabled={busy}
                  aria-pressed={!!selectedGuide.xray}
                  onClick={() =>
                    void editor.transact(
                      {
                        ...project,
                        guides: project.guides.map((g) =>
                          g.id === selectedGuide.id ? { ...g, xray: !g.xray } : g,
                        ),
                      },
                      'Viivan x-ray muutettu.',
                    )
                  }
                >
                  X-ray
                </button>
                <button disabled={busy} onClick={() => void removeGuide(selectedGuide.id)}>
                  <Trash2 size={15} /> Poista
                </button>
              </div>
            )}
            {['select', 'move'].includes(tool) &&
              selectedGuideIds.length > 0 &&
              (selectedGuideIds.length > 1 || selectedIds.length > 0) && (
                <div className="guide-actions" role="toolbar" aria-label="Viivojen valinta">
                  <span>
                    <Ruler size={16} />
                    {selectedGuideIds.length} viivaa
                    {selectedIds.length ? ` + ${selectedIds.length} osaa` : ''}
                  </span>
                  <button disabled={busy} onClick={() => void removeBody()}>
                    <Trash2 size={15} />
                    Poista valinta
                  </button>
                  <button disabled={busy} onClick={() => setSelectedGuideIds([])}>
                    Vapauta viivat
                  </button>
                </div>
              )}
            {!project.bodies.length &&
              !project.referenceImages?.length &&
              tool === 'select' &&
              !editing && (
                <div className="welcome">
                  <span className="eyebrow">TILAA AJATUKSILLE</span>
                  <h1>
                    Ideasta
                    <br />
                    <em>muotoon.</em>
                  </h1>
                  <p>
                    Piirrä ensimmäinen levy.
                    <br />
                    Tarkat mitat, selkeä kokonaisuus.
                  </p>
                  <button
                    className="button dark"
                    disabled={busy}
                    onClick={() => begin('rectangle')}
                  >
                    <Plus size={18} />
                    Piirrä suorakulmio
                  </button>
                  <button
                    className="welcome-example"
                    disabled={busy}
                    onClick={() => void example()}
                  >
                    Tai avaa esimerkkikaappi <span>↗</span>
                  </button>
                  <button
                    className="welcome-example"
                    disabled={busy}
                    onClick={() => void finishedExample()}
                  >
                    Viimeistelty kaappi · mitat ja materiaalit <span>↗</span>
                  </button>
                  <button
                    className="welcome-example"
                    disabled={busy}
                    onClick={() => void finishedExample(true)}
                  >
                    Käyräesimerkki · pullo ja kartio <span>↗</span>
                  </button>
                  <button
                    className="welcome-example"
                    disabled={busy}
                    onClick={() => void finishedExample('camera')}
                  >
                    Kamerakierros · tilaesimerkki <span>↗</span>
                  </button>
                  <div className="welcome-meta">
                    <span>01 — Piirrä</span>
                    <span>02 — Muotoile</span>
                    <span>03 — Mitoita</span>
                  </div>
                </div>
              )}
            <div className="canvas-corner">
              <span className="axis-chip x">X</span>
              <span className="axis-chip y">Y</span>
              <span className="axis-chip z">Z</span>
              <span>Millimetrit</span>
            </div>
            <div className="canvas-bottom-actions">
              <button
                aria-pressed={gridSnap}
                onClick={() => {
                  setGridSnap(!gridSnap);
                  setSnapLabel(
                    !gridSnap
                      ? `Ruudukko · ${project.settings.gridStep ?? 10} mm`
                      : 'Geometriatartunnat',
                  );
                }}
              >
                <Grid2X2 size={15} />
                {gridSnap ? `Ruudukko ${project.settings.gridStep ?? 10} mm` : 'Ruudukko pois'}
              </button>
            </div>
          </div>
          {mode === 'drawing' &&
            (drawingSheetOpen ? (
              <SheetWorkspace
                key={project.id}
                project={project}
                cad={editor.cad}
                busy={busy}
                selectedIds={selectedIds}
                selectedGroupId={selectedGroupId}
                onCommit={editor.transact}
                onBack={() => setDrawingSheetOpen(false)}
                onEditView={(view, scope) => {
                  setDrawingScopeOverride(scope);
                  if (view.kind === 'section') setDrawingSectionId(view.sectionId);
                  else {
                    setDrawingSectionId(undefined);
                    setDrawingView(view.view);
                  }
                  setDrawingSheetOpen(false);
                }}
              />
            ) : project.sections?.some((s) => s.id === drawingSectionId) ? (
              <SectionDrawing
                initialTarget={
                  drawingScopeOverride?.kind === 'group'
                    ? `group:${drawingScopeOverride.groupId}`
                    : drawingScopeOverride?.kind === 'parts'
                      ? 'selection'
                      : drawingScopeOverride
                        ? 'all'
                        : undefined
                }
                onSheets={() => setDrawingSheetOpen(true)}
                project={project}
                selectedIds={
                  drawingScopeOverride?.kind === 'parts' ? drawingScopeOverride.ids : selectedIds
                }
                section={project.sections.find((s) => s.id === drawingSectionId)!}
                cad={editor.cad}
                busy={busy}
                onCommit={editor.transact}
                onSection={setDrawingSectionId}
                onBack={() => setDrawingSectionId(undefined)}
              />
            ) : (
              <DrawingWorkspace
                initialView={drawingView}
                initialTarget={
                  drawingScopeOverride?.kind === 'group'
                    ? `group:${drawingScopeOverride.groupId}`
                    : drawingScopeOverride?.kind === 'parts'
                      ? 'selection'
                      : drawingScopeOverride
                        ? 'all'
                        : undefined
                }
                onSheets={() => setDrawingSheetOpen(true)}
                onSection={setDrawingSectionId}
                project={project}
                cad={editor.cad}
                meshes={editor.meshes}
                selectedIds={
                  drawingScopeOverride?.kind === 'parts' ? drawingScopeOverride.ids : selectedIds
                }
                selectedGroupId={selectedGroupId}
                busy={busy}
                onCommit={(next, message) => editor.transact(next, message)}
              />
            ))}

          {busy && (
            <div className="busy-badge" role="status">
              <LoaderCircle className="spin" size={16} />
              {ready ? 'Lasketaan geometriaa' : 'Avataan työtilaa'}
              <button onClick={editor.cancel}>Peru</button>
            </div>
          )}
          {editor.error && (
            <div className="error-toast" role="alert">
              <XCircle size={18} />
              <span>{editor.error}</span>
              <IconButton label="Sulje virheilmoitus" onClick={() => editor.setError('')}>
                <X size={16} />
              </IconButton>
            </div>
          )}
        </main>

        {panelOpen && mode === 'model' && loftOpen && (
          <aside className="inspector" aria-label="Ominaisuudet">
            {compact && (
              <button className="mobile-panel-close" onClick={() => setPanelOpen(false)}>
                <X size={18} /> Sulje ominaisuudet
              </button>
            )}
            {revolveOpen ? (
              <RevolvePanel
                key={revolveEditingId ?? 'new'}
                bodies={project.bodies}
                ids={loftIds}
                onIds={setLoftIds}
                existing={project.bodies.find((b) => b.id === revolveEditingId)}
                cad={editor.cad}
                busy={busy}
                onPreview={setLoftPreview}
                onPick={setRevolvePicking}
                onAxis={setRevolutionAxis}
                onRestoreProfile={() =>
                  void (async () => {
                    const existing = project.bodies.find((b) => b.id === revolveEditingId);
                    if (!existing) return;
                    let profileId = '';
                    activityHistory.prepare(actionContext);
                    const ok = await editor.transact(async () => {
                      const profile = {
                        ...(await editor.cad.revolveProfile(existing)),
                        groupId: existing.groupId,
                      };
                      profileId = profile.id;
                      return { ...project, bodies: [...project.bodies, profile] };
                    }, 'Profiilikopio palautettu. Muokkaa profiilia ja valitse se osan Muokkaa pyöräytystä -toiminnossa.');
                    if (!ok) return;
                    setLoftOpen(false);
                    setLoftPreview(undefined);
                    setRevolvePicking(undefined);
                    setRevolutionAxis(undefined);
                    select(profileId, undefined, false, true);
                  })()
                }
                onClose={() => {
                  if (busy) editor.cancel();
                  setLoftOpen(false);
                  setLoftPreview(undefined);
                  setRevolvePicking(undefined);
                  setRevolutionAxis(undefined);
                }}
                onCommit={async (result, ids, hide) => {
                  const existing = project.bodies.find((b) => b.id === revolveEditingId);
                  if (existing && bodyLocked(existing, project.groups)) {
                    editor.setError('Vapauta osan lukitus ennen muokkausta.');
                    return;
                  }
                  const next = {
                    ...result.body,
                    groupId: existing ? existing.groupId : openedAssembly,
                  };
                  activityHistory.prepare(actionContext);
                  const ok = await editor.transact(
                    {
                      ...project,
                      bodies: existing
                        ? project.bodies.map((b) =>
                            b.id === existing.id
                              ? next
                              : hide && ids.includes(b.id)
                                ? { ...b, hidden: true }
                                : b,
                          )
                        : [
                            ...project.bodies.map((b) =>
                              hide && ids.includes(b.id) ? { ...b, hidden: true } : b,
                            ),
                            next,
                          ],
                    },
                    existing
                      ? 'Pyöräytys päivitetty.'
                      : 'Pyörähdyskappale luotu. Lähtöprofiili säilyy mallissa.',
                  );
                  if (ok) {
                    setLoftOpen(false);
                    setLoftPreview(undefined);
                    setRevolvePicking(undefined);
                    setRevolutionAxis(undefined);
                    select(next.id, undefined, false, true);
                  }
                }}
              />
            ) : surfaceLevelsOpen ? (
              <SurfaceLevelsPanel
                key={levelEditingId ?? 'new'}
                bodies={project.bodies}
                ids={loftIds}
                onIds={setLoftIds}
                existing={project.bodies.find((b) => b.id === levelEditingId)}
                cad={editor.cad}
                busy={busy}
                onPreview={setLoftPreview}
                onClose={() => {
                  if (busy) editor.cancel();
                  setLoftOpen(false);
                  setLoftPreview(undefined);
                }}
                onCommit={async (result, ids, hide) => {
                  const existing = project.bodies.find((b) => b.id === levelEditingId);
                  if (existing && bodyLocked(existing, project.groups)) {
                    editor.setError(
                      'Kappale on kiinnitetty. Vapauta se ennen korkeuksien muokkaamista.',
                    );
                    return;
                  }
                  const next = {
                    ...result.body,
                    groupId: existing ? existing.groupId : openedAssembly,
                  };
                  activityHistory.prepare(actionContext);
                  const ok = await editor.transact(
                    {
                      ...project,
                      bodies: existing
                        ? project.bodies.map((b) => (b.id === existing.id ? next : b))
                        : [
                            ...project.bodies.map((b) =>
                              hide && ids.includes(b.id) ? { ...b, hidden: true } : b,
                            ),
                            next,
                          ],
                    },
                    existing
                      ? 'Pinnan korkeudet päivitetty.'
                      : 'Korkeusrajauksista luotu yhtenäinen pinta.',
                  );
                  if (ok) {
                    setLoftOpen(false);
                    setLoftPreview(undefined);
                    select(next.id, undefined, false, true);
                  }
                }}
              />
            ) : (
              <LoftPanel
                onHelp={() => setHelp(true)}
                bodies={project.bodies}
                ids={loftIds}
                onIds={setLoftIds}
                cad={editor.cad}
                busy={busy}
                onPreview={setLoftPreview}
                onClose={() => {
                  if (busy) editor.cancel();
                  setLoftOpen(false);
                  setLoftPreview(undefined);
                }}
                onCommit={async (result, ids, hide) => {
                  const next = { ...result.body, groupId: openedAssembly };
                  activityHistory.prepare(actionContext);
                  const ok = await editor.transact(
                    {
                      ...project,
                      bodies: [
                        ...project.bodies.map((b) =>
                          hide && ids.includes(b.id) ? { ...b, hidden: true } : b,
                        ),
                        next,
                      ],
                    },
                    sweepOpen
                      ? 'Polkua pitkin · kappale luotu. Lähtöpolku säilyy mallilistassa.'
                      : `Muotojen läpi · ${ids.length} profiilia. Lähtömuodot säilyvät mallilistassa.`,
                  );
                  if (ok) {
                    setLoftOpen(false);
                    setLoftPreview(undefined);
                    select(next.id, undefined, false, true);
                  }
                }}
              />
            )}
          </aside>
        )}
        {geometryActive && geometryBody && (
          <aside
            className="inspector precision-inspector"
            aria-label="Geometrian ominaisuudet"
            hidden={!panelOpen}
          >
            {compact && (
              <button className="mobile-panel-close" onClick={() => setPanelOpen(false)}>
                <X size={18} /> Sulje ominaisuudet
              </button>
            )}
            <GeometryEditor
              body={geometryBody}
              cad={editor.cad}
              busy={busy}
              error={editor.error}
              selection={geometrySelection}
              keyboardInput={tool !== 'select'}
              onInput={() => setPanelOpen(true)}
              operation={tool === 'rotate' ? 'rotate' : tool === 'scale' ? 'scale' : 'move'}
              session={geometrySession}
              onStage={setGeometryStage}
              onCommit={commitGeometry}
              gridSnap={gridSnap}
              gridStep={project.settings.gridStep ?? 10}
              linkedCount={
                geometryBody.component
                  ? project.bodies.filter((b) => b.component?.id === geometryBody.component?.id)
                      .length
                  : 1
              }
              lockedCopies={
                geometryBody.component
                  ? project.bodies.filter(
                      (b) =>
                        b.id !== geometryBody.id &&
                        b.component?.id === geometryBody.component?.id &&
                        bodyLocked(b, project.groups),
                    ).length
                  : 0
              }
            />
            {dimensionFields(geometryBody)}
          </aside>
        )}
        {panelOpen && <AnimationPanel state={animation} {...animationActions} />}
        {panelOpen && motion.panel}
        {showModelInspector && (
          <aside className="inspector" aria-label="Ominaisuudet">
            {compact && (
              <button className="mobile-panel-close" onClick={() => setPanelOpen(false)}>
                <X size={18} /> Sulje ominaisuudet
              </button>
            )}
            <div
              ref={inspectorDetails}
              className={`inspector-details ${activeTool ? 'tool-inspector' : ''}`}
            >
              {activeTool && (
                <ToolContext
                  title={`${toolTitle}${tool === 'move' && selectedIds.length > 1 ? ` · ${selectedIds.length} kappaletta` : ''}`}
                  context={toolContext}
                  instruction={toolStep}
                  status={[
                    axis ? `${axis.toUpperCase()}-akseli` : '',
                    copyMove && tool === 'move' ? 'Kopio' : '',
                    editing && !awaitingStart && !snapLabel.startsWith('Ruudukko') ? snapLabel : '',
                  ].filter(Boolean)}
                  onHelp={() => setHelp(true)}
                  onFinish={() => cancel(true)}
                />
              )}
              {['rectangle', 'circle', 'pen'].includes(tool) && (
                <div className="inspector-shape-mode" role="toolbar" aria-label="Muodon toiminnot">
                  <button
                    disabled={busy}
                    aria-pressed={!constructionLine}
                    onClick={() => setShapePurpose('model')}
                  >
                    <Square size={15} />
                    Kappale
                  </button>
                  <button
                    disabled={busy}
                    aria-pressed={constructionLine}
                    onClick={() => {
                      setShapePurpose('construction');
                      field('thickness', '0');
                    }}
                  >
                    <Ruler size={15} />
                    Mittaus/rakennusviiva
                  </button>
                </div>
              )}
              {!markupMode &&
                (editing || ['rectangle', 'circle'].includes(tool)) &&
                !['extrude', 'offset', 'rotate', 'detail'].includes(tool) &&
                (tool !== 'move' || !!axis) &&
                !(tool === 'measure' && measureMode === 'dimension') && (
                  <div className="inspector-reference">
                    {tool !== 'move' && (
                      <>
                        <button
                          aria-pressed={pickReference}
                          onClick={() => setPickReference(!pickReference)}
                        >
                          <Crosshair size={15} />
                          {pickReference ? 'Napauta viitepistettä' : 'Poimi viite'}
                        </button>
                        {reference && (
                          <button
                            data-testid="reference-lock"
                            onClick={() => setReference(undefined)}
                          >
                            Viite: {reference.label} <X size={14} />
                          </button>
                        )}
                      </>
                    )}
                    {(axis || penConstraint || penRotation) && (
                      <button
                        onClick={() => {
                          setAxis(undefined);
                          constraintRef.current = undefined;
                          setPenConstraint(undefined);
                          clearLocks();
                          setConstraintReset((value) => value + 1);
                        }}
                        aria-label="Vapauta suuntalukko"
                      >
                        {axis ? `${axis.toUpperCase()}-akseli` : 'Suunta lukittu'} · Vapauta{' '}
                        <X size={14} />
                      </button>
                    )}
                  </div>
                )}
              {activeTool && linkNotice}
              {activeTool && holdNotice}
              {tool === 'paint' && (
                <>
                  <div
                    className="material-tool-tabs paint-workspace-tabs"
                    role="group"
                    aria-label="Maalauksen työkalut"
                  >
                    <button
                      aria-pressed={paintMode === 'paint'}
                      onClick={() => {
                        setPaintMode('paint');
                        setLayerPlacing(false);
                      }}
                    >
                      Maalaa
                    </button>
                    <button
                      aria-pressed={paintMode === 'texture'}
                      onClick={() => {
                        setPaintMode('texture');
                        setLayerPlacing(false);
                        setPaintPick(false);
                      }}
                    >
                      Tekstuurin asettelu
                    </button>
                    <button
                      aria-pressed={paintMode === 'layers'}
                      onClick={() => {
                        setPaintMode('layers');
                        if (layerKind === 'decal') setLayerKind('dust');
                        setPaintPick(false);
                        setLayerTarget(undefined);
                      }}
                    >
                      Pintakerrokset
                    </button>
                    <button
                      aria-pressed={paintMode === 'decals'}
                      onClick={() => {
                        setPaintMode('decals');
                        setLayerKind('decal');
                        setPaintPick(false);
                        setLayerPlacing(false);
                        setWearBrush((b) => ({ ...b, layerId: undefined }));
                      }}
                    >
                      Tarrat ja kuviot
                    </button>
                    <button
                      aria-pressed={paintMode === 'light'}
                      onClick={() => {
                        setPaintMode('light');
                        setPaintPick(false);
                        setLayerPlacing(false);
                      }}
                    >
                      Valo
                    </button>
                  </div>
                  {paintMode === 'light' ? (
                    <LightPanel
                      light={light}
                      scope={paintScope}
                      onScope={setPaintScope}
                      linked={lightLinked}
                      onLinked={setLightLinked}
                    />
                  ) : paintMode === 'layers' || paintMode === 'decals' ? (
                    <SurfaceLayersPanel
                      draft={decalDraft}
                      onDraft={(next) =>
                        setDecalDraft((current) => patchSurfaceLayer(current, next, decalDraft))
                      }
                      assets={{ ...project.assets, ...pendingDecalAssets.current }}
                      onAsset={(id, asset) => {
                        pendingDecalAssets.current[id] = asset;
                      }}
                      brush={wearBrush}
                      onBrush={(brush) => {
                        setWearBrush(brush);
                        setLayerPlacing(false);
                      }}
                      name={
                        layerBody && (paintScope === 'body' || layerFace !== undefined)
                          ? `${layerBody.name}${layerFace !== undefined ? ' · pinta' : ''}`
                          : undefined
                      }
                      layers={shownLayers}
                      basePreset={
                        layerSurface &&
                        (layerSurface.appearance ?? defaultAppearance(layerSurface.material)).preset
                      }
                      onBase={(presetId) => {
                        if (busy || movementBlocked || !layerIds.length) return;
                        const preset = findPreset(presetId);
                        void editor.transact(
                          {
                            ...project,
                            bodies: project.bodies.map((b) =>
                              layerIds.includes(b.id)
                                ? {
                                    ...changeLayerBase(
                                      b,
                                      placeMaterial(
                                        faceMaterialBody(b, layerFace),
                                        defaultAppearance(preset.id),
                                        editor.meshes.find((m) => m.id === b.id),
                                        true,
                                      ),
                                      preset.color,
                                      layerFace,
                                    ),
                                    localMaterial: !paintLinked,
                                  }
                                : b,
                            ),
                          },
                          'Pohjamateriaali vaihdettu. Pintakerrokset säilyivät.',
                        );
                      }}
                      kind={layerKind}
                      onKind={setLayerKind}
                      scope={paintScope}
                      onScope={(scope) => {
                        setPaintScope(scope);
                        setLayerPlacing(false);
                        setLayerTarget(undefined);
                      }}
                      busy={busy || !!movementBlocked}
                      count={layerIds.length}
                      linked={paintLinked}
                      onLinked={setPaintLinked}
                      placing={!!layerPlacing}
                      onAdd={addLayer}
                      onPlace={() => {
                        setWearBrush((b) => ({ ...b, layerId: undefined }));
                        setLayerPlacing(layerPlacing ? false : 'new');
                      }}
                      onMove={setLayerPlacing}
                      onChange={(id, patch) =>
                        void updateLayers(
                          (layers) =>
                            layers.map((l) =>
                              l.id === id
                                ? patchSurfaceLayer(
                                    l,
                                    patch,
                                    shownLayers.find((old) => old.id === id),
                                  )
                                : l,
                            ),
                          'Pintakerros päivitetty.',
                        )
                      }
                      onDelete={(id) =>
                        void updateLayers(
                          (layers) => layers.filter((l) => l.id !== id),
                          'Pintakerros poistettu.',
                        )
                      }
                      onOrder={(id, offset) =>
                        void updateLayers((layers) => {
                          const index = layers.findIndex((l) => l.id === id),
                            next = [...layers];
                          if (index >= 0 && index + offset >= 0 && index + offset < next.length)
                            [next[index], next[index + offset]] = [
                              next[index + offset],
                              next[index],
                            ];
                          return next;
                        }, 'Pintakerrosten järjestys muutettu.')
                      }
                    />
                  ) : paintMode === 'paint' ? (
                    <PaintPanel
                      {...brush}
                      picking={paintPick}
                      onPick={() => setPaintPick((value) => !value)}
                      scope={paintScope}
                      onScope={(scope) => {
                        setPaintScope(scope);
                        setSelectionHovered(undefined);
                      }}
                      count={selectedIds.length}
                      all={paintAll}
                      linked={paintLinked}
                      onChange={(appearance, color) => {
                        if (appearance.preset !== brush.appearance.preset) setSampledBrush(false);
                        setBrush({ appearance, color });
                      }}
                      onAll={setPaintAll}
                      onLinked={setPaintLinked}
                    />
                  ) : (
                    <TexturePanel
                      texture={activeTexture?.texture}
                      name={textureBody?.name}
                      count={textureSelection.length}
                      disabled={busy || textureSelectionBlocked}
                      onChange={previewTexture}
                      onCommit={commitTexture}
                      onVary={varySelectedTextures}
                    />
                  )}
                </>
              )}
              {!touchReview && numericInput}
              {canRepeat && ['select', 'move'].includes(tool) && (
                <RepeatAction
                  copy={repeatStep.copy}
                  parts={repeatStep.ids.length}
                  offset={repeatLabel}
                  count={repeatCount}
                  busy={busy}
                  onCount={setRepeatCount}
                  onRepeat={() => void repeatLast()}
                />
              )}
              {canRepeatOpening && !faceTarget && (
                <section className="repeat-panel" aria-label="Toista aukko">
                  <button
                    className="button outlined full"
                    disabled={busy || openingBusy}
                    onClick={prepareRepeatedOpening}
                  >
                    Toista aukko…
                  </button>
                  <p className="muted">Tee samasta leikkauksesta sarja. Määrä, väli ja suunta.</p>
                </section>
              )}
              {tool === 'paint' ? null : markupMode ? (
                <section
                  className="markup-tool-panel"
                  aria-label={measureMode === 'area' ? 'Pinta-alatyökalu' : 'Huomautustyökalu'}
                >
                  {measureMode !== 'area' && (
                    <label>
                      Huomautuksen tyyppi
                      <select
                        aria-label="Huomautuksen tyyppi"
                        value={measureMode}
                        onChange={(e) => {
                          resetGesture();
                          setSelectedMarkupIds([]);
                          setMeasureMode(e.target.value as MeasureMode);
                        }}
                      >
                        <option value="note">Tekstilaatikko</option>
                        <option value="highlight">Korostussuorakulmio</option>
                      </select>
                    </label>
                  )}
                  {selectedMarkup && !markupDraft ? (
                    <MarkupProperties
                      key={selectedMarkup.id}
                      markup={selectedMarkup}
                      busy={busy}
                      onChange={changeMarkup}
                      onPreview={setMarkupAppearance}
                      focusRequest={
                        markupFocus?.id === selectedMarkup.id ? markupFocus.serial : undefined
                      }
                      onDelete={() => removeMarkup([selectedMarkup.id])}
                    />
                  ) : measureMode === 'highlight' ? (
                    <p>
                      Vedä suorakulmio korostettavan alueen ympärille tai napsauta sen kaksi kulmaa.
                      Säädä reunaa valmistumisen jälkeen.
                    </p>
                  ) : (
                    <>
                      <label>
                        {measureMode === 'area' ? 'Alueen nimi' : 'Huomautuksen teksti'}
                        <input
                          aria-label={
                            measureMode === 'area'
                              ? 'Uuden alueen nimi'
                              : 'Uuden huomautuksen teksti'
                          }
                          maxLength={measureMode === 'area' ? 120 : 600}
                          value={measureMode === 'area' ? areaName : noteText}
                          onChange={(e) =>
                            measureMode === 'area'
                              ? setAreaName(e.target.value)
                              : setNoteText(e.target.value)
                          }
                        />
                      </label>
                      {measureMode === 'note' && (
                        <label className="checkbox-label">
                          <input
                            type="checkbox"
                            checked={noteLeader}
                            onChange={(e) => setNoteLeader(e.target.checked)}
                          />
                          Kohdistusviiva
                        </label>
                      )}
                      {measureMode === 'area' && (
                        <>
                          <label>
                            Piirtotaso
                            <select
                              aria-label="Pinta-alan piirtotaso"
                              value={axis ?? ''}
                              onChange={(e) =>
                                setAxis((e.target.value || undefined) as Axis | undefined)
                              }
                            >
                              <option value="">Automaattinen · osoitettu pinta</option>
                              <option value="z">Lattia XY · Z</option>
                              <option value="y">Pysty XZ · Y</option>
                              <option value="x">Pysty YZ · X</option>
                            </select>
                          </label>
                          <label>
                            Alueen väri
                            <input
                              aria-label="Uuden alueen väri"
                              type="color"
                              value={areaColor}
                              onChange={(e) => setAreaColor(e.target.value)}
                            />
                          </label>
                          <strong className="area-total" data-testid="area-total">
                            {areaText(
                              markupDraft?.kind === 'area'
                                ? areaUnion(markupDraft.rectangles).area
                                : 0,
                            )}
                          </strong>
                        </>
                      )}
                      {markupDraft && (
                        <div className="annotation-buttons">
                          <button
                            disabled={
                              busy ||
                              !markupDraft ||
                              (markupDraft.kind === 'area' && !markupDraft.rectangles.length)
                            }
                            onClick={() =>
                              setMarkupCommand({ id: performance.now(), action: 'finish' })
                            }
                          >
                            {measureMode === 'area' ? 'Yhdistä alue · Enter' : 'Valmis · Enter'}
                          </button>
                          {measureMode === 'area' && (
                            <button
                              disabled={busy || !markupDraft}
                              onClick={() =>
                                setMarkupCommand({ id: performance.now(), action: 'back' })
                              }
                            >
                              Poista viimeinen suorakulmio
                            </button>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </section>
              ) : tool === 'select' && selectedMarkup && !selectedIds.length ? (
                <MarkupProperties
                  key={selectedMarkup.id}
                  markup={selectedMarkup}
                  busy={busy}
                  onChange={changeMarkup}
                  onPreview={setMarkupAppearance}
                  focusRequest={
                    markupFocus?.id === selectedMarkup.id ? markupFocus.serial : undefined
                  }
                  onDelete={() => removeMarkup([selectedMarkup.id])}
                />
              ) : tool === 'select' && selectedMarkupIds.length > 1 && !selectedIds.length ? (
                <section className="markup-properties">
                  <h2>{selectedMarkupIds.length} merkintää</h2>
                  <button onClick={() => void removeBody()} disabled={busy}>
                    Poista valitut merkinnät
                  </button>
                </section>
              ) : tool === 'measure' && measureMode === 'dimension' ? (
                <section className="dimension-tool-panel" aria-label="Dimensio">
                  <label className="modeling-field">
                    Mittatapa
                    <select
                      aria-label="Dimension mittatapa"
                      value={axis ?? 'distance'}
                      onChange={(e) =>
                        setAxis(
                          e.target.value === 'distance' ? undefined : (e.target.value as Axis),
                        )
                      }
                    >
                      <option value="distance">Todellinen pisteväli</option>
                      <option value="x">X-akselin suunta</option>
                      <option value="y">Y-akselin suunta</option>
                      <option value="z">Z-akselin suunta</option>
                    </select>
                  </label>
                  {dimensionDraft && (
                    <p>{formatLength(dimensionValue(project, dimensionDraft) ?? 0)} mm</p>
                  )}
                </section>
              ) : tool === 'knife' ? (
                <section className="knife-panel" aria-label="Veitsen asetukset">
                  <div className="fracture-buttons">
                    <button
                      className="button outlined"
                      aria-pressed={!knifePicking}
                      onClick={() => {
                        setKnifePicking(false);
                        setKnifeImpactPicking(false);
                      }}
                    >
                      Leikkaa
                    </button>
                    <button
                      className="button outlined"
                      aria-pressed={knifePicking && !knifeImpactPicking}
                      onClick={() => {
                        setKnifePicking(true);
                        setKnifeImpactPicking(false);
                        setEditingBodyId(undefined);
                        setSelectedFace(undefined);
                        setKnifeCommand({ id: performance.now(), action: 'clear' });
                      }}
                    >
                      Valitse pala
                    </button>
                    <button
                      className="button outlined"
                      aria-pressed={knifeImpactPicking}
                      onClick={() => {
                        setKnifeImpactPicking(true);
                        setKnifePicking(true);
                        setEditingBodyId(undefined);
                        setSelectedFace(undefined);
                        setKnifeCommand({ id: performance.now(), action: 'clear' });
                      }}
                    >
                      Räjähdys
                    </button>
                  </div>
                  {knifeImpactPicking ? (
                    <p className="tool-consequence">
                      Napsauta seinän tai muun osan pintaa. Säädä osumakohta ja palojen heittosuunta
                      esikatselussa.
                    </p>
                  ) : knifePicking ? (
                    <>
                      <p className="tool-consequence">
                        Napsauta yhtä palaa mallissa. Voit poistaa sen tai murentaa ja heittää sen
                        sirpaleina.
                      </p>
                      <p className="knife-targets">
                        {selectedIds.length === 1 ? body?.name : 'Valitse yksi osa'}
                      </p>
                      <button
                        className="button dark full"
                        disabled={
                          busy || !geometryTarget || bodyLocked(geometryTarget, project.groups)
                        }
                        onClick={openFracture}
                      >
                        Murenna ja heitä…
                      </button>
                      <button
                        className="button outlined full"
                        disabled={
                          busy ||
                          selectedIds.length !== 1 ||
                          !body ||
                          bodyLocked(body, project.groups)
                        }
                        onClick={() => void removeBody()}
                      >
                        Poista pala
                      </button>
                    </>
                  ) : (
                    <>
                      <p className="knife-targets">
                        {selectedIds.length ? 'Valitut osat' : 'Näkyvät osat'} ·{' '}
                        {knifeTargets.length} muokattavaa kohdetta
                      </p>
                      <label className="modeling-field">
                        Reitti
                        <select
                          aria-label="Veitsen reitti"
                          value={knifeMode}
                          onChange={(e) => setKnifeMode(e.target.value as typeof knifeMode)}
                        >
                          <option value="line">Suora</option>
                          <option value="polyline">Taitettu / siluetti</option>
                          <option value="curve">Bézier-kaari</option>
                          <option value="free">Vapaa viilto</option>
                        </select>
                      </label>
                      <p className="tool-consequence">Molemmat puolet säilyvät erillisinä osina.</p>
                      <label className="checkbox-label">
                        <input
                          type="checkbox"
                          checked={knifeUnique}
                          disabled={busy}
                          onChange={(e) => setKnifeUnique(e.target.checked)}
                        />
                        Tee kohteista uniikkeja · muuta vain valittuja
                      </label>
                      <button
                        className="button dark full"
                        disabled={busy}
                        onClick={() => setKnifeCommand({ id: performance.now(), action: 'finish' })}
                      >
                        Leikkaa reitti · Enter
                      </button>
                      <button
                        className="button outlined full"
                        disabled={busy}
                        onClick={() => setKnifeCommand({ id: performance.now(), action: 'clear' })}
                      >
                        Tyhjennä reitti
                      </button>
                    </>
                  )}
                </section>
              ) : tool === 'detail' ? (
                <EdgeDetailPanel
                  onCorners={detailCorners ? () => selectProfileCorners() : undefined}
                  onFullRound={
                    detailCorners?.halfWidth ? () => selectProfileCorners(true) : undefined
                  }
                  operation={detailOperation}
                  onOperation={(operation) => {
                    setDetailOperation(operation);
                    if (operation !== 'chamfer' || !detailTarget) return;
                    const expand = (target: EdgeDetailTarget) => {
                      const mesh = editor.meshes.find((m) => m.id === target.bodyId);
                      const edges = target.editing ? mesh?.sourceDetailEdges : mesh?.detailEdges;
                      return edges
                        ? { ...target, indices: chamferSelection(edges, target.indices) }
                        : target;
                    };
                    setDetailTarget({
                      ...expand(detailTarget),
                      others: detailTarget.others?.map(expand),
                    });
                  }}
                  count={detailSelections.reduce((n, t) => n + t.indices.length, 0)}
                  bodyName={
                    detailSelections.filter((t) => t.indices.length).length > 1
                      ? `${detailSelections.filter((t) => t.indices.length).length} osaa`
                      : detailSource?.name
                  }
                  canRecover={detailSource?.feature.type === 'brep' && detailSource.feature.solid}
                  retained={!!detailSource?.edgeTreatment}
                  editing={!!detailTarget?.editing}
                  onEditPrevious={() => {
                    if (!detailSource?.edgeTreatment) return;
                    setDetailTarget((old) => ({
                      ...old,
                      bodyId: detailSource.id,
                      indices: detailSource.edgeTreatment!.indices,
                      editing: true,
                    }));
                    writeFields({ offset: String(detailSource.edgeTreatment.size) });
                    setDetailOperation(detailSource.edgeTreatment.operation);
                  }}
                  onRemove={() => {
                    if (detailSource)
                      void editor
                        .transact(async () => {
                          requireMovable([detailSource], project.groups);
                          return {
                            ...project,
                            bodies: await Promise.all(
                              project.bodies.map((b) =>
                                b.id === detailSource.id ? editor.cad.removeDetail(b) : b,
                              ),
                            ),
                          };
                        }, 'Reunakäsittely poistettu.')
                        .then((ok) => {
                          if (ok) finishOperation(detailSource.id);
                        });
                  }}
                  onFinalize={() => {
                    if (detailSource)
                      setDetailTarget((old) => ({
                        ...old,
                        bodyId: detailSource.id,
                        indices: [],
                        editing: false,
                      }));
                  }}
                  busy={busy || (!!detailSource && bodyLocked(detailSource, project.groups))}
                  loading={detailPreview.loading}
                  error={detailBatch.error ?? detailPreview.error}
                  onAccept={() => void apply()}
                  onCancel={() => cancel()}
                  all={() => {
                    if (detailSource) {
                      setDetailTarget({
                        ...detailTarget,
                        bodyId: detailSource.id,
                        indices: (() => {
                          const mesh = editor.meshes.find((m) => m.id === detailSource.id);
                          return (
                            (detailTarget?.editing ? mesh?.sourceDetailEdges : undefined) ??
                            mesh?.detailEdges ??
                            []
                          ).map((e) => e.index);
                        })(),
                      });
                      setAwaitingStart(false);
                      gestureActive.current = true;
                    }
                  }}
                  clear={() =>
                    setDetailTarget((old) =>
                      old ? { ...old, indices: [], others: [] } : undefined,
                    )
                  }
                />
              ) : tool === 'scale' ? (
                <ScalingPanel
                  scaling={geometryActive ? undefined : scaling}
                  bodies={project.bodies}
                  busy={busy}
                  onChange={changeScaling}
                />
              ) : tool === 'rotate' ? (
                <RotationPanel
                  rotation={geometryActive ? undefined : rotation}
                  busy={busy}
                  onChange={changeRotation}
                  onCenter={() =>
                    rotationRef.current &&
                    changeRotation({
                      pivot: bodiesCenter(
                        project.bodies.filter((b) => rotationRef.current!.ids.includes(b.id)),
                      ),
                      picking: undefined,
                    })
                  }
                  onError={editor.setError}
                />
              ) : tool === 'boolean' ? (
                <BooleanPanel
                  bodies={project.bodies}
                  operation={booleanOperation}
                  onOperation={changeOperation}
                  targets={booleanTargets}
                  tools={booleanTools}
                  active={booleanActive}
                  onActive={setBooleanActive}
                  onToggle={toggleBoolean}
                  onSwap={() => {
                    setBooleanTargets(booleanTools);
                    setBooleanTools(booleanTargets);
                  }}
                  keepTools={keepTools}
                  onKeepTools={setKeepTools}
                  onAccept={() => void apply()}
                  onCancel={() => cancel()}
                  busy={busy}
                />
              ) : activeTool ? (
                <>
                  <div className="tool-fields">
                    {tool === 'offset' && faceTarget && (
                      <div className="pen-mode" role="group" aria-label="Offsetin suunta">
                        {(
                          [
                            ['Sisään', 1],
                            ['Ulospäin', -1],
                          ] as const
                        ).map(([label, sign]) => (
                          <button
                            key={label}
                            aria-pressed={offsetDistance * sign > 0}
                            disabled={
                              busy ||
                              (sign < 0 &&
                                !!project.bodies.find(
                                  (b) => b.id === faceTarget.bodyId && featureIsSolid(b.feature),
                                ))
                            }
                            title={
                              sign < 0
                                ? '2D-muodon ulkokehä; miinusmitta tarkoittaa ulospäin'
                                : 'Pinnan sisennys'
                            }
                            onClick={() => {
                              field(
                                'offset',
                                String(
                                  sign *
                                    (Number.isFinite(offsetDistance)
                                      ? Math.abs(offsetDistance)
                                      : 18),
                                ),
                              );
                              document
                                .querySelector<HTMLCanvasElement>('canvas[data-testid="viewport"]')
                                ?.focus();
                            }}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    )}
                    {tool === 'offset' && offsetPreview.error && (
                      <p role="status" className="muted">
                        {offsetPreview.error}
                      </p>
                    )}
                    {tool === 'move' && (
                      <>
                        <label className="checkbox-label">
                          <input
                            type="checkbox"
                            aria-label="Siirrä kopio"
                            checked={copyMove}
                            onChange={(e) => changeCopyMove(e.target.checked)}
                          />
                          Siirrä kopio · Ctrl vaihtaa
                        </label>
                        <details className="tool-advanced">
                          <summary>Siirtotapa</summary>
                          <label className="checkbox-label">
                            <CommitCheckbox
                              label="Vapaa siirto (XYZ)"
                              checked={project.settings.moveMode === 'free'}
                              onChange={(free) =>
                                editor.transact(
                                  {
                                    ...project,
                                    settings: {
                                      ...project.settings,
                                      moveMode: free ? 'free' : 'axis',
                                    },
                                  },
                                  'Siirtotapa vaihdettu.',
                                )
                              }
                            />
                            Vapaa siirto (XYZ)
                          </label>{' '}
                        </details>
                      </>
                    )}
                    {['rectangle', 'circle'].includes(tool) && (
                      <label className="modeling-field">
                        Piirtotaso
                        <select
                          aria-label="Piirtotaso"
                          value={axis ?? 'auto'}
                          onChange={(e) =>
                            setAxis(
                              e.target.value === 'auto' ? undefined : (e.target.value as Axis),
                            )
                          }
                        >
                          <option value="auto">Pinnan mukaan</option>
                          <option value="x">YZ-taso · X</option>
                          <option value="y">XZ-taso · Y</option>
                          <option value="z">XY-taso · Z</option>
                        </select>
                      </label>
                    )}
                    {tool === 'pen' && (
                      <div className="pen-mode" role="group" aria-label="Kynän tyyli">
                        <button
                          aria-pressed={penMode === 'line'}
                          onClick={() => {
                            resetGesture();
                            setPenMode('line');
                          }}
                        >
                          Suorat
                        </button>
                        <button
                          aria-pressed={penMode === 'bezier'}
                          onClick={() => {
                            resetGesture();
                            setPenMode('bezier');
                          }}
                        >
                          Bézier
                        </button>
                        {penMode === 'bezier' && (
                          <>
                            <label className="modeling-field">
                              Käyrän piirtotapa
                              <select
                                aria-label="Bézierin piirtotapa"
                                value={bezierStyle}
                                onChange={(e) => {
                                  resetGesture();
                                  setBezierStyle(e.target.value as typeof bezierStyle);
                                }}
                              >
                                <option value="smooth">Pisteiden kautta · helppo</option>
                                <option value="bezier">Ohjauspisteillä · tarkka</option>
                              </select>
                            </label>
                          </>
                        )}
                      </div>
                    )}
                    {tool === 'rectangle' && (
                      <div className="mode-switch shape-origin" aria-label="Suorakulmion aloitus">
                        {(['corner', 'center'] as const).map((origin) => (
                          <button
                            key={origin}
                            aria-pressed={rectangleOrigin === origin}
                            onClick={() => {
                              setRectangleOrigin(origin);
                              begin('rectangle');
                            }}
                          >
                            {origin === 'corner' ? 'Kulmasta' : 'Keskeltä'}
                          </button>
                        ))}
                      </div>
                    )}
                    {['rectangle', 'circle', 'pen'].includes(tool) && (
                      <ShapeProperties
                        tool={tool as 'rectangle' | 'circle' | 'pen'}
                        kind={shapeKind}
                        onKind={setShapeKind}
                        thickness={fields.thickness}
                        onField={field}
                        purpose={shapePurpose}
                        constructionLine={constructionLine}
                        onPurpose={setShapePurpose}
                        name={shapeName}
                        onName={setShapeName}
                        surfaceMode={surfaceMode}
                        onSurfaceMode={setSurfaceMode}
                        editingBodyName={editingBody?.name}
                        sides={shapeSides}
                        onSides={setShapeSides}
                        roundSides={roundSides}
                        onRoundSides={setRoundSides}
                        frameLabel={
                          sketchTarget
                            ? `Pinta: ${project.bodies.find((b) => b.id === sketchTarget.bodyId)?.name}`
                            : 'Valitse piste työtasolta tai kappaleen pinnalta'
                        }
                        onAccept={() => {
                          if (!awaitingStart) void apply();
                        }}
                      />
                    )}
                    {canDivideSurface && awaitingStart && surfaceActions}
                    {tool === 'extrude' && faceTarget && (
                      <div className="shape-properties">
                        <div className="extrusion-readout" data-testid="extrusion-readout">
                          {faceSpan ? (
                            <>
                              <span>
                                Nykyinen mitta <strong>{formatLength(faceSpan.depth)} mm</strong>
                              </span>
                            </>
                          ) : (
                            <span>{spanLoading ? 'Mitataan vastapintaa…' : spanError}</span>
                          )}
                        </div>

                        <button
                          className="button outlined full"
                          aria-pressed={pickDepth}
                          onClick={() => setPickDepth(!pickDepth)}
                        >
                          {pickDepth ? 'Osoita tavoitetta' : 'Poimi tavoitemitta'}
                        </button>
                        <button
                          className="button dark full"
                          onClick={() => {
                            const target = project.bodies.find((b) => b.id === faceTarget.bodyId)!;
                            writeFields({
                              height: String(
                                -Math.hypot(
                                  target.feature.width,
                                  target.feature.depth,
                                  target.feature.height,
                                ) - 1,
                              ),
                            });
                            extrusionModeRef.current = 'height';
                            setExtrusionMode('height');
                            void apply();
                          }}
                        >
                          Leikkaa läpi
                        </button>
                      </div>
                    )}
                    {tool === 'measure' && guideDraft && (
                      <>
                        <button
                          className="button outlined"
                          onClick={() => rotateGuide()}
                          disabled={!guideDraft}
                        >
                          <RotateCw size={16} />
                          Kierrä mittaviivaa · R
                        </button>

                        <details className="tool-advanced">
                          <summary>Kierto ja näkyvyys</summary>
                          <button
                            className="button outlined"
                            aria-pressed={freeRotate && guideRotationStep === 0}
                            disabled={!guideDraft}
                            onClick={() => rotateGuide(true)}
                          >
                            Vapaa kierto · Shift+R
                          </button>
                          {guideDraft && (
                            <label className="checkbox-label">
                              <input
                                type="checkbox"
                                checked={!!guideDraft.xray}
                                onChange={(e) => {
                                  guideRef.current = {
                                    ...guideRef.current!,
                                    xray: e.target.checked,
                                  };
                                  setGuideDraft(guideRef.current);
                                }}
                              />
                              Tämä apuviiva x-ray
                            </label>
                          )}
                        </details>
                      </>
                    )}
                    {tool === 'pen' && penPoints.length > 0 && (
                      <>
                        <p className="tool-point-count">{penPoints.length} pistettä</p>
                        <button
                          className="button outlined"
                          aria-pressed={!!penRotation}
                          onClick={rotatePen}
                        >
                          <RotateCw size={16} /> Kierrä viivan suuntaa · R
                        </button>
                        <button
                          className="button outlined"
                          disabled={
                            (penMode === 'bezier' && bezierStyle === 'bezier'
                              ? penPoints.length < 3 || penPoints.length % 3 !== 0
                              : penPoints.length < 3) || busy
                          }
                          onClick={() => void apply(true)}
                        >
                          Sulje muoto
                        </button>
                        <button
                          className="button outlined"
                          disabled={
                            (penMode === 'bezier' && bezierStyle === 'bezier'
                              ? penPoints.length < 4 || (penPoints.length - 1) % 3 !== 0
                              : penPoints.length < 2) || busy
                          }
                          onClick={() => {
                            clearLocks();
                            void apply();
                          }}
                        >
                          Valmis viiva
                        </button>
                        <button
                          className="button subtle"
                          disabled={!penPoints.length}
                          onClick={() => {
                            clearLocks();
                            penRef.current = penRef.current.slice(0, -1);
                            setPenPoints(penRef.current);
                          }}
                        >
                          Poista viimeinen piste
                        </button>
                      </>
                    )}
                    {['move', 'pen', 'measure'].includes(tool) && (
                      <>
                        <span className="field-caption">Lukitse vetosuunta</span>
                        <div className="axis-locks">
                          {(['x', 'y', 'z'] as const).map((a) => (
                            <button
                              key={a}
                              aria-label={`Lukitse ${a.toUpperCase()}-akseli`}
                              aria-pressed={axis === a}
                              onClick={() => {
                                setAxis(axis === a ? undefined : a);
                                setFreeRotate(false);
                              }}
                            >
                              {a.toUpperCase()}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                </>
              ) : (selectedDimension || selectedGuide) &&
                !selectedIds.length &&
                selectedDimensionIds.length + selectedGuideIds.length === 1 ? (
                <>
                  <div className="panel-title">
                    <h2>
                      {selectedDimension
                        ? 'Dimensio'
                        : selectedGuide?.mode === 'guide'
                          ? 'Apuviiva'
                          : 'Mittaviiva'}
                    </h2>
                    <Ruler size={20} />
                  </div>
                  <AnnotationProperties
                    annotation={(selectedDimension ?? selectedGuide)!}
                    onPreviewColor={(field, color) =>
                      previewAnnotationColor.current?.(
                        selectedDimension ? 'dimensions' : 'guides',
                        (selectedDimension ?? selectedGuide)!.id,
                        field,
                        color,
                      )
                    }
                    modelAppearance
                    rotatable={!!selectedDimension}
                    value={
                      selectedDimension
                        ? dimensionValue(project, selectedDimension)
                        : (() => {
                            const p = guideMeasurement(project.bodies, selectedGuide!);
                            return p ? Math.hypot(...p[1].map((n, i) => n - p[0][i])) : null;
                          })()
                    }
                    busy={busy}
                    focusKey={annotationFocus}
                    onChange={(patch) =>
                      patchAnnotation(
                        selectedDimension ? 'dimensions' : 'guides',
                        [(selectedDimension ?? selectedGuide)!.id],
                        patch,
                      )
                    }
                    onDelete={() => void removeBody()}
                  />
                  {distributionButton}
                </>
              ) : selectedDimensionIds.length + selectedGuideIds.length > 1 &&
                !selectedIds.length ? (
                <section className="annotation-properties">
                  <h2>{selectedDimensionIds.length + selectedGuideIds.length} merkintää</h2>
                  {distributionButton}
                  <button
                    disabled={busy}
                    onClick={() =>
                      void editor.transact(
                        {
                          ...project,
                          dimensions: project.dimensions.map((d) =>
                            selectedDimensionSet.has(d.id)
                              ? { ...d, hidden: !selectedAnnotationsHidden }
                              : d,
                          ),
                          guides: project.guides.map((g) =>
                            selectedGuideSet.has(g.id)
                              ? { ...g, hidden: !selectedAnnotationsHidden }
                              : g,
                          ),
                        },
                        selectedAnnotationsHidden
                          ? 'Valitut merkinnät palautettu näkyviin.'
                          : 'Valitut merkinnät piilotettu.',
                      )
                    }
                  >
                    {selectedAnnotationsHidden ? <Eye size={15} /> : <EyeOff size={15} />}{' '}
                    {selectedAnnotationsHidden
                      ? 'Näytä valitut merkinnät'
                      : 'Piilota valitut merkinnät'}
                  </button>
                  <button disabled={busy} onClick={() => void removeBody()}>
                    <Trash2 size={15} /> Poista valinta
                  </button>
                </section>
              ) : (
                <>
                  <div className="panel-title">
                    <div>
                      <span className="eyebrow">
                        {body || selectedGroup ? 'VALINTA' : 'PROJEKTI'}
                      </span>
                      <h2>
                        {selectedGroup ? (
                          <InlineName
                            key={selectedGroup.id}
                            name={selectedGroup.name}
                            label="Ryhmän nimi"
                            disabled={busy}
                            onChange={(name) => void patchGroup(selectedGroup.id, { name })}
                          />
                        ) : selectedIds.length > 1 ? (
                          <InlineName
                            name={`${selectedIds.length} kappaletta`}
                            label="Nimeä valitut"
                            disabled={busy || !!movementBlocked}
                            onChange={(name) =>
                              void editor.transact(
                                {
                                  ...project,
                                  bodies: project.bodies.map((b) => {
                                    const index = selectedIds.indexOf(b.id);
                                    return index < 0
                                      ? b
                                      : { ...b, name: `${name.slice(0, 108)} ${index + 1}` };
                                  }),
                                },
                                'Valitut osat nimetty.',
                              )
                            }
                          />
                        ) : body ? (
                          <InlineName
                            key={body.id}
                            name={body.name}
                            disabled={busy}
                            onChange={(name) => void patchBodies([body.id], { name })}
                          />
                        ) : (
                          'Valitse kappale'
                        )}
                      </h2>
                    </div>
                    {(() => {
                    const parametricGroup = findParametricGroup(
                      project,
                      selectedIds,
                      selectedGroupId,
                    );
                    if (!parametricGroup) return null;
                    return (
                      <DynamicComponentPanel
                        group={parametricGroup}
                        busy={busy}
                        onUpdate={async (groupId, patch) => {
                          const updated = updateParametricGroup(project, groupId, patch);
                          const ok = await editor.transact(
                            updated.project,
                            `${parametricGroup.name}: dynaamiset mitat päivitetty.`,
                          );
                          if (ok) {
                            setSelectedGroupId(groupId);
                            setSelectedIds(updated.bodies.map((b) => b.id));
                            setSelected(updated.bodies[0]?.id);
                          }
                          return ok;
                        }}
                      />
                    );
                  })()}
                  {body || selectedGroup ? (
                      <button
                        className="selection-menu-trigger"
                        aria-label="Valinnan toiminnot"
                        onClick={(e) => {
                          const r = e.currentTarget.getBoundingClientRect();
                          setActionMenu({ x: r.left, y: r.bottom });
                        }}
                      >
                        <MoreHorizontal size={20} />
                        <span>Toiminnot</span>
                      </button>
                    ) : (
                      <Box size={21} />
                    )}
                  </div>
                  {(body || selectedGroup) && (
                    <p className="selection-group-path">
                      {groupPath(
                        project.groups,
                        selectedGroup ? selectedGroup.parentId : body?.groupId,
                      ) || 'Päätaso'}
                      {selectedGroup?.kind === 'assembly' ? ' · Kokoonpano' : ''}
                    </p>
                  )}
                  {body && (
                    <>
                      {body.product && <ProductSource product={body.product} />}
                      <div className="selection-essentials">
                        <button
                          title={
                            movementBlocked
                              ? 'Vapauta valitut osat · G'
                              : 'Lukitse valitut osat · G'
                          }
                          aria-label="Hold-lukitus"
                          aria-pressed={!!movementBlocked}
                          disabled={busy}
                          onClick={holdSelected}
                        >
                          {movementBlocked ? (
                            <UnlockKeyhole size={15} />
                          ) : (
                            <LockKeyhole size={15} />
                          )}
                          {movementBlocked ? 'Vapauta' : 'Lukitse'}
                        </button>
                        <button
                          title="Piilota valinta · H · Palauta viimeksi piilotetut: Shift+H"
                          aria-label="Piilota valinta"
                          disabled={busy}
                          onClick={() => void hideSelected()}
                        >
                          <EyeOff size={15} /> Piilota
                        </button>
                        <button
                          title="Haamunäkymä valituille osille · Paina uudestaan palauttaaksesi pinnat"
                          aria-label="Valinnan haamunäkymä"
                          aria-pressed={
                            commonDisplayMode(project.settings.modelDisplay, selectedIds) ===
                            'ghost'
                          }
                          disabled={busy}
                          onClick={() =>
                            changeDisplay(
                              commonDisplayMode(project.settings.modelDisplay, selectedIds) ===
                                'ghost'
                                ? 'solid'
                                : 'ghost',
                            )
                          }
                        >
                          <Ghost size={15} /> Haamu
                        </button>
                      </div>
                      {!selectedGroup && (
                        <label className="selection-group-field">
                          Ryhmä
                          <select
                            aria-label="Kappaleen ryhmä"
                            disabled={busy || !!movementBlocked}
                            value={
                              new Set(
                                project.bodies
                                  .filter((b) => selectedIdSet.has(b.id))
                                  .map((b) => b.groupId ?? ''),
                              ).size > 1
                                ? '__mixed__'
                                : (body.groupId ?? '')
                            }
                            onChange={(e) =>
                              void patchBodies(selectedIds, {
                                groupId: e.target.value || undefined,
                              })
                            }
                          >
                            <option value="">Päätaso</option>
                            <option value="__mixed__" disabled>
                              Useita ryhmiä
                            </option>
                            <GroupOptions groups={project.groups} />
                          </select>
                        </label>
                      )}
                      <div className="selection-link-action">
                        <button
                          title={linkedSelection ? 'Tee valinnasta uniikki' : 'Linkitä osat'}
                          aria-label="Komponentin linkitys"
                          aria-pressed={linkedSelection}
                          disabled={busy || !!movementBlocked}
                          onClick={toggleLink}
                        >
                          <Link2 size={15} />
                          {linkedSelection ? 'Linkitetty' : 'Uniikki'}
                        </button>
                      </div>
                    </>
                  )}
                  {linkedSelection && body?.component && (
                    <small className="selection-link-count">
                      {project.bodies.filter((b) => b.component?.id === body.component?.id).length}{' '}
                      linkitettyä osaa · yhteinen muoto
                    </small>
                  )}
                  {holdNotice}
                  {distributionButton}
                  {!!selectedIds.length && (
                    <button
                      className="button outlined full"
                      disabled={busy || !!movementBlocked}
                      onClick={openAlignment}
                    >
                      Kohdista…
                    </button>
                  )}
                  {body?.feature.type === 'brep' &&
                    body.feature.revolution &&
                    selectedIds.length === 1 && (
                      <button
                        className="button outlined full"
                        disabled={busy || !!movementBlocked}
                        onClick={openRevolution}
                      >
                        Muokkaa pyöräytystä
                      </button>
                    )}
                  {geometryTarget && (
                    <button
                      className="button subtle full"
                      disabled={busy || bodyLocked(geometryTarget, project.groups)}
                      onClick={() => openGeometryEditing()}
                    >
                      Geometrian muokkaus
                    </button>
                  )}
                  {geometryTarget && (
                    <button
                      className="button subtle full"
                      disabled={busy || bodyLocked(geometryTarget, project.groups)}
                      onClick={openSurfaceWorkspace}
                    >
                      Verkko ja pinta
                    </button>
                  )}
                  {geometryTarget && (
                    <button
                      className="button subtle full"
                      disabled={busy || bodyLocked(geometryTarget, project.groups)}
                      onClick={openFracture}
                    >
                      Riko ja pudota…
                    </button>
                  )}
                  {canDivideSurface && surfaceActions}
                  {body?.feature.type === 'brep' &&
                    body.feature.surfaceLevels &&
                    selectedIds.length === 1 && (
                      <button
                        className="button subtle full"
                        disabled={busy || !!movementBlocked}
                        onClick={openSurfaceLevels}
                      >
                        Muokkaa pinnan korkeuksia
                      </button>
                    )}

                  {!!selectedIds.length && (
                    <QuantityProperties
                      key={selectedIds.join('|')}
                      project={project}
                      meshes={editor.meshes}
                      ids={selectedIds}
                      busy={busy}
                      onChange={editor.transact}
                      onSelect={selectQuantityParts}
                    />
                  )}
                  {body &&
                    selectedIds.length === 1 &&
                    !featureIsSolid(body.feature) &&
                    (body.curve || editor.meshes.find((m) => m.id === body.id)?.curveStations) && (
                      <CurvePointsPanel
                        key={`${body.id}:${JSON.stringify(body.curve)}:${body.origin.join(',')}`}
                        body={body}
                        disabled={busy || !!movementBlocked}
                        onSnaps={(curveSnaps) => void patchBodies([body.id], { curveSnaps })}
                        onCurve={async (points) => {
                          if (!body.curve || movementBlocked) return;
                          await editor.transact(async () => {
                            requireMovable([body], project.groups);
                            const updated = await editor.cad.bezier(
                              points,
                              body.name,
                              body.curve!.closed,
                              body.curve!.mode,
                              !editor.meshes.find((m) => m.id === body.id)?.faces.length,
                            );
                            return {
                              ...project,
                              bodies: project.bodies.map((b) =>
                                b.id === body.id
                                  ? {
                                      ...body,
                                      ...updated,
                                      id: body.id,
                                      name: body.name,
                                      color: body.color,
                                      appearance: body.appearance,
                                      purpose: body.purpose,
                                      groupId: body.groupId,
                                      component: body.component
                                        ? {
                                            ...body.component,
                                            offset: sub(
                                              add(body.origin, body.component.offset),
                                              updated.origin,
                                            ),
                                          }
                                        : undefined,
                                      textureFrame: body.textureFrame
                                        ? {
                                            ...body.textureFrame,
                                            offset: sub(
                                              add(body.origin, body.textureFrame.offset),
                                              updated.origin,
                                            ),
                                          }
                                        : undefined,
                                      curveSnaps: body.curveSnaps,
                                    }
                                  : b,
                              ),
                            };
                          }, 'Käyrän pisteet päivitetty.');
                        }}
                      />
                    )}
                  {selectedIds.length > 1 && !selectedGroup && (
                    <div className="selection-collection-actions">
                      <button
                        className="button outlined"
                        onClick={() => void createGroup(openedAssembly, true)}
                        disabled={busy}
                      >
                        Luo kokoonpano
                      </button>
                      <button
                        className="button subtle"
                        onClick={() => void createGroup(openedAssembly)}
                        disabled={busy}
                      >
                        Luo ryhmä
                      </button>
                    </div>
                  )}
                  {body ? (
                    <div className="selection-info">
                      <span className="selection-tag" data-face-selected={!!selectedFace}>
                        {selectedIds.length > 1
                          ? `Valinnan kokonaismitat · ${selectedIds.length} osaa`
                          : body.feature.type === 'mesh'
                            ? 'Kolmiomalli'
                            : featureIsSolid(body.feature)
                              ? 'CAD-kappale'
                              : editor.meshes
                                    .find((m) => m.id === body.id)
                                    ?.faces.some((f) => !f.planar)
                                ? 'CAD-pinta'
                                : 'Tasoluonnos'}
                        {selectedFace
                          ? ` · ${editingBodyId ? 'Valittu pinta · X / Delete' : (faceNames[selectedFace] ?? 'Valittu pinta')}`
                          : ''}
                      </span>
                      <div className="dimensions-grid">
                        <div>
                          <span>Leveys</span>
                          <strong>
                            {formatLength(
                              selectedIds.length > 1 ? selectionSize[0] : body.feature.width,
                            )}
                            <small>mm</small>
                          </strong>
                        </div>
                        <div>
                          <span>Syvyys</span>
                          <strong>
                            {formatLength(
                              selectedIds.length > 1 ? selectionSize[1] : body.feature.depth,
                            )}
                            <small>mm</small>
                          </strong>
                        </div>
                        <div>
                          <span>Korkeus · Z</span>
                          <strong data-testid="selected-height">
                            {formatLength(
                              selectedIds.length > 1 ? selectionSize[2] : body.feature.height,
                            )}
                            <small>mm</small>
                          </strong>
                        </div>
                      </div>
                      {selectedIds.length === 1 && mode === 'model' && dimensionFields(body)}
                      <p className="origin-readout">
                        {selectedIds.length > 1 ? 'Valinnan alakulma · ' : ''}X{' '}
                        {formatLength(
                          selectedIds.length > 1 ? selectionBox.min[0] : body.origin[0],
                        )}{' '}
                        · Y{' '}
                        {formatLength(
                          selectedIds.length > 1 ? selectionBox.min[1] : body.origin[1],
                        )}{' '}
                        · Z{' '}
                        {formatLength(
                          selectedIds.length > 1 ? selectionBox.min[2] : body.origin[2],
                        )}
                      </p>
                      {mode === 'model' && (
                        <>
                          <div className="selection-actions object-quick-actions">
                            <button
                              aria-label={selectedGroup ? 'Siirrä valinta' : 'Siirrä valittua'}
                              disabled={busy || !!movementBlocked}
                              onClick={() => begin('move')}
                            >
                              <Move3D size={15} /> Siirrä
                            </button>
                            <button
                              aria-label={selectedGroup ? 'Kopioi valinta' : 'Kopioi kappale'}
                              disabled={busy || !!movementBlocked}
                              onClick={() => void copyBody()}
                            >
                              <Copy size={15} /> Kopioi
                            </button>
                            <button
                              aria-label={editingBodyId ? 'Poista pinta' : 'Poista kappale'}
                              disabled={
                                busy || !!movementBlocked || (!!editingBodyId && !selectedFace)
                              }
                              onClick={() => void removeBody()}
                            >
                              <Trash2 size={15} /> {editingBodyId ? 'Poista pinta' : 'Poista'}
                            </button>
                          </div>
                          <div className="selection-actions object-quick-actions primary-object-actions">
                            <button
                              aria-label="Muokkaa osaa"
                              title={
                                selectedIds.length > 1
                                  ? 'Valitse yksi osa avataksesi sen muokkaustilaan.'
                                  : 'Avaa osan pinnat muokattaviksi'
                              }
                              onClick={() => openBodyEdit(body.id)}
                              disabled={
                                busy ||
                                !!movementBlocked ||
                                body.hidden ||
                                !!editingBodyId ||
                                selectedIds.length !== 1
                              }
                            >
                              {editingBodyId ? 'Muokkaustila avoinna' : 'Muokkaa osaa'}
                            </button>
                            <button
                              aria-label="Kierrä valittuja"
                              onClick={() => begin('rotate')}
                              disabled={busy || !!movementBlocked}
                            >
                              <RotateCw size={15} />
                              Kierrä
                            </button>
                            <button
                              aria-label="Skaalaa valittuja"
                              onClick={() => begin('scale')}
                              disabled={busy || !!movementBlocked}
                            >
                              <ScalingIcon size={15} /> Skaalaa
                            </button>
                          </div>
                          <div
                            className="selection-actions object-quick-actions"
                            aria-label="Peilaus"
                          >
                            <button
                              aria-label="Peilaa X-suunnassa"
                              title="Peilaa valinta X-suunnassa (vasen ↔ oikea)"
                              onClick={() => void mirrorSelected('x')}
                              disabled={busy || !!movementBlocked}
                            >
                              <FlipHorizontal2 size={15} /> Peilaa X
                            </button>
                            <button
                              aria-label="Peilaa Y-suunnassa"
                              title="Peilaa valinta Y-suunnassa (etu ↔ taka)"
                              onClick={() => void mirrorSelected('y')}
                              disabled={busy || !!movementBlocked}
                            >
                              <FlipHorizontal2 size={15} /> Peilaa Y
                            </button>
                            <button
                              aria-label="Peilaa Z-suunnassa"
                              title="Peilaa valinta Z-suunnassa (ylä ↔ ala)"
                              onClick={() => void mirrorSelected('z')}
                              disabled={busy || !!movementBlocked}
                            >
                              <FlipHorizontal2 size={15} /> Peilaa Z
                            </button>
                          </div>
                        </>
                      )}
                      {mode === 'model' &&
                        (planarSelection ? (
                          <button
                            className="button outlined full"
                            disabled={busy || !!movementBlocked}
                            onClick={() => void mergeSelected()}
                          >
                            <Merge size={15} /> Yhdistä muodot
                          </button>
                        ) : (
                          <details className="inspector-disclosure">
                            <summary>Muotoilutoiminnot</summary>
                            <div className="selection-actions object-quick-actions">
                              {mode === 'model' && (
                                <>
                                  <button
                                    className="button outlined"
                                    disabled={busy || !!movementBlocked}
                                    onClick={() => begin('boolean')}
                                  >
                                    <Scissors size={17} />
                                    Cut / Join
                                  </button>
                                  <button
                                    className="button outlined"
                                    disabled={busy || !!movementBlocked}
                                    onClick={() => begin('extrude')}
                                  >
                                    <ArrowUpFromLine size={17} />
                                    Muokkaa pintaa
                                  </button>
                                  <button
                                    className="button outlined"
                                    aria-label="Yhdistä valitut"
                                    disabled={
                                      busy ||
                                      selectedIds.length < 2 ||
                                      project.bodies
                                        .filter((b) => selectedIdSet.has(b.id))
                                        .some((b) => !featureIsSolid(b.feature))
                                    }
                                    onClick={() => void mergeSelected()}
                                  >
                                    <Merge size={15} />
                                    Yhdistä{' '}
                                    {selectedIds.length > 1 ? `(${selectedIds.length})` : ''}
                                  </button>
                                </>
                              )}
                            </div>
                          </details>
                        ))}
                      <ModelMaterials
                        key={`material:${colorContext}`}
                        onPreviewColor={(color) =>
                          previewColor(selectedIds.length ? selectedIds : [body.id], color)
                        }
                        bodies={project.bodies.filter((b) =>
                          selectedIds.length ? selectedIdSet.has(b.id) : b.id === body.id,
                        )}
                        assets={project.assets}
                        materials={project.materials}
                        busy={busy || !!movementBlocked}
                        onLayers={() => {
                          begin('paint');
                          setPaintMode('layers');
                          setPaintPick(false);
                          setLayerTarget(undefined);
                        }}
                        onChange={(...args) =>
                          changeAppearance(selectedIds.length ? selectedIds : [body.id], ...args)
                        }
                      />
                      {body.component && (
                        <details className="component-actions inspector-disclosure">
                          <summary>Materiaalin jakaminen</summary>
                          <label className="checkbox-label">
                            <CommitCheckbox
                              label="Esiintymäkohtainen materiaali"
                              checked={!!body.localMaterial}
                              disabled={busy || !!movementBlocked}
                              onChange={(localMaterial) =>
                                patchBodies(selectedIds, { localMaterial })
                              }
                            />{' '}
                            Materiaali vain tälle esiintymälle
                          </label>
                        </details>
                      )}
                      {objectActions}
                      {!featureIsSolid(body.feature) && mode === 'model' && (
                        <button
                          className="button outlined full"
                          disabled={busy}
                          onClick={() => begin('extrude')}
                        >
                          Anna paksuus
                        </button>
                      )}
                      <details className="inspector-disclosure">
                        <summary>Mitat ja mallinnus</summary>
                        <div className="disclosure-content">
                          <button
                            className="button outlined full"
                            disabled={
                              busy ||
                              !project.bodies.some(
                                (b) =>
                                  (selectedIds.length
                                    ? selectedIdSet.has(b.id)
                                    : b.id === body.id) && b.purpose !== 'construction',
                              )
                            }
                            onClick={() => void dimensionSelection()}
                          >
                            <Ruler size={16} /> Lisää kokonaismitat
                          </button>
                        </div>
                      </details>
                    </div>
                  ) : (
                    !selectedGroup && (
                      <p className="panel-description">
                        {project.bodies.length
                          ? 'Valitse kappale näkymästä tai listasta. Vedä kappale ryhmään järjestääksesi mallin.'
                          : 'Jokainen hyvä suunnitelma alkaa yhdestä muodosta.'}
                      </p>
                    )
                  )}

                  {selectedGroup && mode === 'model' && (
                    <GroupActions
                      sharedActions={!!body}
                      group={selectedGroup}
                      groups={project.groups}
                      count={selectedIds.length}
                      total={groupBodies(project, selectedGroup.id).length}
                      busy={busy}
                      onChange={(patch) => void patchGroup(selectedGroup.id, patch)}
                      onMove={() => begin('move')}
                      onCopy={copyBody}
                      onFit={() =>
                        setCameraCommand({
                          id: performance.now(),
                          type: 'fit',
                          ids: selectedIds,
                          locate: true,
                        })
                      }
                      onSubgroup={() => void createGroup(selectedGroup.id)}
                      onRemove={() => void removeGroup(selectedGroup.id)}
                      onMerge={() => void mergeSelected()}
                      onEdit={() => openAssembly(selectedGroup.id)}
                      onUnique={makeUnique}
                      canUnique={groupBodies(project, selectedGroup.id).some((b) => b.component)}
                      canMerge={canMergeSelection && !movementBlocked}
                      mergeLabel={planarSelection ? 'Yhdistä muodot' : undefined}
                    />
                  )}
                  <div className="panel-footer">
                    <span className="tiny-dot" />
                    <span>
                      {project.bodies.length} kappaletta · {project.dimensions.length} mittaa
                    </span>
                    <span>v{import.meta.env.VITE_APP_VERSION}</span>
                  </div>
                  {!body && !selectedGroup && (
                    <button
                      className="button outlined full"
                      onClick={() => {
                        openParts();
                        setPartsInitialTab('quantities');
                      }}
                    >
                      Projektin määrät
                    </button>
                  )}
                </>
              )}
            </div>
          </aside>
        )}
      </div>

      {alignmentDraft && (
        <AlignmentPanel
          project={project}
          ids={alignmentDraft.ids}
          targetId={alignmentDraft.targetId}
          onTarget={(id) => setAlignmentDraft((d) => (d ? { ...d, targetId: id } : d))}
          cad={editor.cad}
          busy={busy}
          onPreview={setAlignmentOffset}
          onApply={(offset) => void acceptAlignment(offset)}
          onClose={() => {
            setAlignmentDraft(undefined);
            setAlignmentOffset(undefined);
          }}
        />
      )}
      {distributionDraft && (
        <DistributionDialog
          key={distributionDraft.series.id}
          project={project}
          initial={distributionDraft.series}
          selection={distributionDraft.selection}
          groupId={distributionDraft.groupId}
          openedAssembly={openedAssembly}
          editing={distributionDraft.editing}
          busy={busy}
          error={editor.error}
          onApply={(series, cut) => void acceptDistribution(series, cut)}
          onClose={closeDistribution}
          onRelease={() => void releaseDistribution()}
        />
      )}
      {booleanLinkPrompt && tool === 'boolean' && (
        <SelectionDialog title="Linkitettyjen kohteiden leikkaus" onClose={closeBooleanLinkPrompt}>
          <p>Tehdäänkö leikattavista kappaleista uniikkeja?</p>
          <p className="tool-consequence">
            Vain valitut kohteet irrotetaan linkityksestä. Muut kopiot ja työstökappaleiden
            linkitykset säilyvät. Peru palauttaa myös kohteiden linkitykset.
          </p>
          {editor.error && <p role="alert">{editor.error}</p>}
          {busy && <p role="status">Leikataan kohteita…</p>}
          <button
            className="button dark full"
            disabled={busy}
            onClick={() => void applyBooleanOperation('unique')}
          >
            Tee uniikeiksi ja leikkaa
          </button>
          <button
            className="button outlined full"
            disabled={busy}
            onClick={() => void applyBooleanOperation('shared')}
          >
            Säilytä linkitys ja leikkaa
          </button>
          <p className="tool-consequence">
            Linkitetty leikkaus päivittää myös muut kopiot. Saman komponentin kopioiden erilliset
            leikkaukset tarvitsevat uniikit kohteet.
          </p>
          <button className="button outlined full" onClick={closeBooleanLinkPrompt}>
            {busy ? 'Keskeytä laskenta' : 'Takaisin valintoihin'}
          </button>
        </SelectionDialog>
      )}
      {surfaceSplitDraft && (
        <SelectionDialog
          side
          title="Jaa pinta"
          onClose={() => !busy && setSurfaceSplitDraft(undefined)}
        >
          <p>
            Piirros jakaa valittujen osien pinnat muokattaviksi alueiksi. Osia ei tarvitse avata.
            Muokkaus päivittyy myös kohteiden linkitettyihin kopioihin. Hold estää niiden
            muokkaamisen.
          </p>
          <div className="opening-targets">
            {surfaceSplitDraft.results.map(({ body }) => (
              <label key={body.id}>
                <input
                  type="checkbox"
                  checked={surfaceSplitDraft.included.includes(body.id)}
                  disabled={busy}
                  onChange={(e) =>
                    setSurfaceSplitDraft({
                      ...surfaceSplitDraft,
                      included: e.target.checked
                        ? [...surfaceSplitDraft.included, body.id]
                        : surfaceSplitDraft.included.filter((id) => id !== body.id),
                    })
                  }
                />
                {body.name}
              </label>
            ))}
          </div>
          {project.bodies.some((b) => surfaceSplitDraft.included.includes(b.id) && b.component) && (
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={!!surfaceSplitDraft.unique}
                disabled={busy}
                onChange={(e) =>
                  setSurfaceSplitDraft({ ...surfaceSplitDraft, unique: e.target.checked })
                }
              />
              Tee kohteista uniikkeja · muuta vain valittuja
            </label>
          )}
          <button
            className="button primary"
            disabled={busy || !surfaceSplitDraft.included.length}
            onClick={() => void acceptSurfaceSplit(surfaceSplitDraft)}
          >
            Jaa valitut pinnat
          </button>
        </SelectionDialog>
      )}
      {openingDraft && (
        <SelectionDialog
          side
          interactive
          title="Leikkaa aukko"
          onClose={() => !busy && cancelOpening()}
          onAccept={() => void acceptOpening()}
        >
          <OpeningPatternFields
            value={openingDraft.pattern}
            center={bodiesCenter(
              openingDraft.included.length
                ? openingDraft.candidates.filter((b) => openingDraft.included.includes(b.id))
                : openingDraft.candidates,
            )}
            busy={busy}
            onChange={(pattern) => {
              openingRequest.current++;
              setOpeningDraft({ ...openingDraft, pattern, pending: true, error: undefined });
            }}
          />
          <p>
            Napsauta osaa mallissa tai listassa lisätäksesi tai poistaaksesi sen kohteista. Sininen
            = kohde, punainen = leikkausmuoto.
          </p>
          <p className="muted">
            Myös kohteiden linkitetyt kopiot muuttuvat. Hold estää muokkaamisen.
          </p>
          {openingDraft.pending && <p role="status">Päivitetään aukkosarjaa…</p>}
          {openingDraft.error && <p role="alert">{openingDraft.error}</p>}
          {!openingDraft.pending && !openingDraft.error && !openingDraft.affected.length && (
            <p>Muuta väliä tai suuntaa: sarja ei osu kohteeseen.</p>
          )}
          <div className="opening-targets">
            {openingDraft.affected.map((id) => (
              <label key={id}>
                <input
                  type="checkbox"
                  checked={openingDraft.included.includes(id)}
                  disabled={busy}
                  onChange={() => toggleOpeningTarget(id)}
                />
                {project.bodies.find((b) => b.id === id)?.name}
              </label>
            ))}
          </div>
          {project.bodies.some((b) => openingDraft.included.includes(b.id) && b.component) && (
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={!!openingDraft.unique}
                disabled={busy}
                onChange={(e) => setOpeningDraft({ ...openingDraft, unique: e.target.checked })}
              />
              Tee kohteista uniikkeja · muuta vain valittuja
            </label>
          )}
          {!openingDraft.transient && (
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={openingDraft.keep}
                disabled={busy}
                onChange={(e) => setOpeningDraft({ ...openingDraft, keep: e.target.checked })}
              />
              Säilytä piirretty muoto
            </label>
          )}
          <div className="object-quick-actions">
            <button
              className="button primary"
              disabled={
                busy ||
                openingDraft.pending ||
                !!openingDraft.error ||
                !openingDraft.included.length
              }
              onClick={() => void acceptOpening()}
            >
              {openingDraft.pattern.depth !== undefined || openingDraft.pattern.count > 1
                ? 'Leikkaa aukot'
                : 'Leikkaa läpi'}{' '}
              · {openingDraft.included.length} osaa
            </button>
            <button className="button subtle" disabled={busy} onClick={cancelOpening}>
              Peruuta
            </button>
          </div>
        </SelectionDialog>
      )}
      {groupMove && (
        <SelectionDialog title="Siirrä ryhmään" onClose={() => setGroupMove(undefined)}>
          {selectedGroup && (
            <label className="modeling-field">
              Siirrettävä
              <select
                aria-label="Siirrettävä kokonaisuus"
                value={groupMove.kind}
                onChange={(e) => {
                  setGroupMove(
                    e.target.value === 'group'
                      ? { kind: 'group', id: selectedGroup.id }
                      : { kind: 'bodies', ids: [...selectedIds] },
                  );
                  setGroupDestination(
                    e.target.value === 'group'
                      ? (selectedGroup.parentId ?? '')
                      : (body?.groupId ?? ''),
                  );
                }}
              >
                <option value="group">Koko ryhmä sisältöineen</option>
                <option value="bodies" disabled={!selectedIds.length}>
                  Valitut osat ({selectedIds.length})
                </option>
              </select>
            </label>
          )}
          <p>
            {groupMove.kind === 'group'
              ? 'Ryhmä siirtyy sisältöineen.'
              : `${groupMove.ids.length} valittua osaa. Sijainnit säilyvät.`}
          </p>
          <label className="modeling-field">
            Kohderyhmä
            <select
              aria-label="Kohderyhmä"
              value={groupDestination}
              onChange={(e) => setGroupDestination(e.target.value)}
            >
              <option value="">Päätaso</option>
              <GroupOptions
                groups={project.groups}
                movingGroupId={groupMove.kind === 'group' ? groupMove.id : undefined}
              />
            </select>
          </label>
          {groupMove.kind === 'group' && (
            <p className="muted">
              Ryhmää ei voi siirtää itsensä tai oman alaryhmänsä sisään. Valitut osat voi siirtää
              mihin tahansa ryhmään.
            </p>
          )}
          <div className="object-quick-actions">
            <button
              className="button primary"
              disabled={
                busy ||
                (groupMove.kind === 'group' &&
                  !!groupDestination &&
                  groupContains(project.groups, groupMove.id, groupDestination))
              }
              onClick={() => {
                void arrangeTree(groupMove, groupDestination || undefined);
                setGroupMove(undefined);
              }}
            >
              Siirrä
            </button>
            <button className="button subtle" onClick={() => setGroupMove(undefined)}>
              Peruuta
            </button>
          </div>
        </SelectionDialog>
      )}
      {compact && touchReview && numericInput}
      {revisionsOpen && (
        <Suspense
          fallback={
            <div className="busy-badge" role="status">
              Avataan vertailua…
            </div>
          }
        >
          <RevisionReview
            key={project.id}
            project={project}
            meshes={editor.meshes}
            onClose={() => setRevisionsOpen(false)}
          />
        </Suspense>
      )}
      {shareOpen && <ProjectShare project={project} onClose={() => setShareOpen(false)} />}
      {mobileStart && (
        <MobileStart
          supported={fullscreenSupported}
          onFullscreen={toggleFullscreen}
          onClose={() => setMobileStart(false)}
        />
      )}
      {fullscreen && (
        <div className="fullscreen-hint">
          {escapeCaptured
            ? 'Esc · peruuta toiminto. Poistu koko näytöstä yläpalkin painikkeella tai pidä Esc pohjassa.'
            : 'Esc · poistu koko näytöstä. Työkalu säilyy.'}
        </div>
      )}
      {libraryOpen && (
        <ProjectLibrary
          cloud={cloud}
          cad={editor.cad}
          activeId={project.id}
          revision={libraryRevision}
          onOpen={openProjectSession}
          onAdd={addProject}
          onNew={newProject}
          onRenameActive={async (name) => {
            if (await editor.transact({ ...project, name }, 'Projekti nimetty.'))
              await editor.flushSave();
          }}
          onImport={chooseImport}
          onClose={() => setLibraryOpen(false)}
        />
      )}
      {importFiles && (
        <ImportDialog
          files={importFiles}
          mode={importMode.current}
          cad={editor.cad}
          onClose={() => setImportFiles(undefined)}
          onAccept={(incoming, place) =>
            importMode.current === 'add'
              ? addProject(incoming, place)
              : openProjectSession({ project: incoming })
          }
        />
      )}
      {exportOpen && (
        <ExportDialog
          initialLods={exportOpen === 'lod'}
          visibleIds={visibleBodyIds}
          project={project}
          ids={selectedIds}
          meshes={editor.meshes}
          cad={editor.cad}
          onClose={() => setExportOpen(false)}
        />
      )}
      {linkDialog && (
        <SelectionDialog title="Linkitä osa" onClose={() => setLinkDialog(false)}>
          <label>
            Muoto ja materiaali osasta
            <select
              aria-label="Linkityksen lähtöosa"
              value={linkSourceId}
              disabled={busy}
              onChange={(e) => setLinkSourceId(e.target.value)}
            >
              <option value="">Valitse osa…</option>
              {project.bodies
                .filter((b) => !selectedIdSet.has(b.id) && !bodyLocked(b, project.groups))
                .map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
            </select>
          </label>
          <p className="muted">
            Valittu osa ottaa lähtöosan muodon. Sijainti ja kierto säilyvät. Myöhemmät muokkaukset
            jaetaan.
          </p>
          <div className="dialog-actions">
            <button
              className="button dark"
              disabled={busy || !linkSourceId}
              onClick={() => void linkSelected(linkSourceId)}
            >
              Linkitä
            </button>
            <button disabled={busy} onClick={() => setLinkDialog(false)}>
              Peruuta
            </button>
          </div>
        </SelectionDialog>
      )}
      {savePartName !== undefined && (
        <SelectionDialog
          title="Tallenna valinta kirjastoon"
          onAccept={() => void saveSelectionToLibrary()}
          onClose={() => setSavePartName(undefined)}
        >
          <label>
            Nimi
            <input
              autoFocus
              aria-label="Kirjasto-osan nimi"
              maxLength={120}
              value={savePartName}
              onChange={(e) => setSavePartName(e.target.value)}
            />
          </label>
          <p className="muted">
            {selectedIds.length} osaa. Ryhmät, materiaalit ja valinnan sisäiset linkitykset
            säilyvät.
          </p>
          <div className="dialog-actions">
            <button
              className="button dark"
              disabled={!savePartName.trim() || busy}
              onClick={() => void saveSelectionToLibrary()}
            >
              Tallenna kirjastoon
            </button>
            <button onClick={() => setSavePartName(undefined)}>Peruuta</button>
          </div>
        </SelectionDialog>
      )}
      {actionMenu && (
        <ContextActions
          {...actionMenu}
          title={
            actionMenu.visibilityOnly
              ? 'Näkyvyys'
              : selectedGuide
                ? 'Apuviiva'
                : (selectedGroup?.name ??
                  (selectedIds.length > 1
                    ? `${selectedIds.length} osaa`
                    : (body?.name ?? 'Valinta')))
          }
          actions={
            actionMenu.visibilityOnly
              ? visibilityActions
              : organizeActions([
                  ...quickActions,
                  { label: 'Valitse toinen', run: chooseOther, disabled: busy },
                ])
          }
          onClose={() => setActionMenu(undefined)}
        />
      )}
      {commandOpen && <CommandSearch commands={commands} onClose={() => setCommandOpen(false)} />}
      {pickList && (
        <OverlapPicker
          {...pickList}
          candidates={pickCandidates}
          onPreview={setPickHovered}
          onClose={() => {
            setPickList(undefined);
            setPickHovered(undefined);
          }}
          onSelect={(candidate) => {
            const unit = selectionUnit(project, candidate.bodyId, openedAssembly);
            activityHistory.prepare(actionContext);
            resetGesture();
            setSelected(candidate.bodyId);
            setSelectedIds(unit.ids);
            setSelectedGroupId(unit.groupId);
            setSelectedFace(undefined);
            pickedFaceRef.current = candidate.face
              ? { bodyId: candidate.bodyId, face: candidate.face }
              : undefined;
            setMultiSelect(false);
            setAwaitingStart(true);
            setTool('select');
            setPanelOpen(true);
          }}
        />
      )}
      {openingOpen && (
        <OpeningBuilder
          project={project}
          source={selectedIds.length === 1 && !selectedGroupId ? body : undefined}
          busy={busy}
          onClose={() => setOpeningOpen(false)}
          onCreateDoor={async (options, cutWallId) => {
            let baseProject = project;
            if (cutWallId) {
              const wall = project.bodies.find((b) => b.id === cutWallId);
              if (wall) {
                const cutter = openingCutterBody(options);
                const cutResults = await editor.cad.boolean([wall], [cutter], 'cut');
                if (cutResults.length) {
                  baseProject = {
                    ...project,
                    bodies: [
                      ...project.bodies.filter((b) => b.id !== cutWallId),
                      ...cutResults,
                    ],
                  };
                }
              }
            }
            const next = insertDoor(baseProject, options);
            if (
              !(await editor.transact(
                next.project,
                `${options.name}: ovipaketti lisätty${cutWallId ? ' ja seinäaukko leikattu' : ''}.`,
              ))
            )
              return false;
            setEditingBodyId(undefined);
            setSurfaceMode('new');
            finishOperation();
            setSelectedGroupId(next.group.id);
            setSelectedIds(next.bodies.map((b) => b.id));
            setSelected(next.bodies[0]?.id);
            setTool('select');
            setPanelOpen(true);
            setTab('objects');
            return true;
          }}
          onCreateWindow={async (options, cutWallId) => {
            let baseProject = project;
            if (cutWallId) {
              const wall = project.bodies.find((b) => b.id === cutWallId);
              if (wall) {
                const cutter = openingCutterBody(options);
                const cutResults = await editor.cad.boolean([wall], [cutter], 'cut');
                if (cutResults.length) {
                  baseProject = {
                    ...project,
                    bodies: [
                      ...project.bodies.filter((b) => b.id !== cutWallId),
                      ...cutResults,
                    ],
                  };
                }
              }
            }
            const next = insertWindow(baseProject, options);
            if (
              !(await editor.transact(
                next.project,
                `${options.name}: ikkunapaketti lisätty${cutWallId ? ' ja seinäaukko leikattu' : ''}.`,
              ))
            )
              return false;
            setEditingBodyId(undefined);
            setSurfaceMode('new');
            finishOperation();
            setSelectedGroupId(next.group.id);
            setSelectedIds(next.bodies.map((b) => b.id));
            setSelected(next.bodies[0]?.id);
            setTool('select');
            setPanelOpen(true);
            setTab('objects');
            return true;
          }}
        />
      )}
      {interiorOpen && (
        <InteriorLibraryDialog
          project={project}
          busy={busy}
          onClose={() => setInteriorOpen(false)}
          onCreate={async (next) => {
            if (
              !(await editor.transact(
                next.project,
                `${next.group.name}: sisustuselementti lisätty (${next.bodies.length} osaa).`,
              ))
            )
              return false;
            setEditingBodyId(undefined);
            setSurfaceMode('new');
            finishOperation();
            setSelectedGroupId(next.group.id);
            setSelectedIds(next.bodies.map((b) => b.id));
            setSelected(next.bodies[0]?.id);
            setTool('select');
            setPanelOpen(true);
            setTab('objects');
            return true;
          }}
        />
      )}
      {cabinetOpen && (
        <CabinetBuilder
          project={project}
          source={selectedIds.length === 1 && !selectedGroupId ? body : undefined}
          busy={busy}
          onClose={() => setCabinetOpen(false)}
          onCreate={async (options, replaceId) => {
            const next = insertCabinet(project, options, replaceId);
            if (
              !(await editor.transact(
                next.project,
                `${options.name}: ${next.bodies.length} erillistä levyä luotu.`,
              ))
            )
              return false;
            setEditingBodyId(undefined);
            setSurfaceMode('new');
            finishOperation();
            setSelectedGroupId(next.group.id);
            setSelectedIds(next.bodies.map((b) => b.id));
            setSelected(next.bodies[0].id);
            setTool('select');
            setPanelOpen(true);
            setTab('objects');
            changeView('iso', true);
            return true;
          }}
        />
      )}

      {fractureSource && (
        <FractureWorkspace
          source={fractureSource.body}
          mesh={fractureSource.mesh}
          launchDirection={fractureSource.launchDirection}
          initialImpact={fractureSource.impact}
          meshes={editor.meshes}
          project={project}
          onClose={() => {
            if (fractureSource.launchDirection) {
              setTool('knife');
              setKnifePicking(true);
              setKnifeImpactPicking(!!fractureSource.impact);
            }
            setFractureSource(undefined);
          }}
          onSave={async (bodies) => {
            if (project.id !== fractureSource.projectId)
              throw new Error('Projekti on vaihtunut. Avaa rikkominen uudelleen.');
            const next = insertFragments(project, fractureSource.body, bodies);
            activityHistory.prepare(actionContext);
            const ok = await editor.transact(
              next.project,
              `${fractureSource.launchDirection ? 'Veitsi · murenna ja heitä' : 'Riko ja pudota'} · ${bodies.length} osaa`,
            );
            if (ok) {
              setEditingBodyId(undefined);
              setSurfaceMode('new');
              setSelected(next.bodies[0].id);
              setSelectedIds(next.bodies.map((b) => b.id));
              setSelectedGroupId(next.group.id);
              setSelectedFace(undefined);
              setPanelOpen(true);
            }
            return ok;
          }}
        />
      )}

      {surfaceSource && (
        <SurfaceWorkspace
          body={surfaceSource.body}
          project={project}
          meshes={editor.meshes}
          cad={editor.cad}
          onClose={() => setSurfaceSource(undefined)}
          onSave={async ({ body: next, assets, replacing, hideOriginal }) => {
            const source = project.bodies.find((b) => b.id === surfaceSource.body.id);
            if (
              !source ||
              project.id !== surfaceSource.projectId ||
              JSON.stringify(source) !== JSON.stringify(surfaceSource.body)
            ) {
              editor.setError(
                'Alkuperäinen osa on muuttunut. Avaa työversio uudelleen ennen tallentamista.',
              );
              return false;
            }
            requireMovable([source], project.groups);
            activityHistory.prepare(actionContext);
            const ok = await editor.transact(
              {
                ...project,
                assets: { ...project.assets, ...assets },
                bodies: replacing
                  ? project.bodies.map((b) => (b.id === source.id ? next : b))
                  : [
                      ...project.bodies.map((b) =>
                        b.id === source.id && hideOriginal ? { ...b, hidden: true } : b,
                      ),
                      next,
                    ],
              },
              `Verkko ja pinta · ${next.name}`,
            );
            if (ok) {
              setEditingBodyId(undefined);
              setSurfaceMode('new');
              setSelected(next.id);
              setSelectedIds([next.id]);
              setSelectedFace(undefined);
              setPanelOpen(true);
            }
            return ok;
          }}
        />
      )}

      {partsOpen && (
        <PartsWorkspace
          project={project}
          meshes={editor.meshes}
          selectedGroupId={selectedGroupId}
          initialTab={partsInitialTab}
          busy={busy}
          onChange={editor.transact}
          onSelect={selectQuantityParts}
          onCutSettings={(cutting) =>
            editor.transact(setCuttingSettings(project, cutting), 'Leikkauslista päivitetty.')
          }
        />
      )}

      {renderOpen && (
        <RenderStage
          selectedPointId={selectedPointId}
          selectPoint={setSelectedPointId}
          compact={compact}
          colorPreview={colorPreview}
          onPreviewColor={previewColor}
          onStartRender={renderJob.start}
          renderJobActive={renderJob.job?.state === 'working'}
          bodies={renderBodies}
          meshes={visibleMeshes}
          selectedIds={selectedIds}
          settings={project.settings.render ?? renderDefaults}
          views={project.renderViews}
          onViews={(renderViews) =>
            editor.transact({ ...project, renderViews }, 'Kuvakulmat tallennettu projektiin.')
          }
          name={project.name}
          busy={busy}
          error={editor.error}
          onClose={closeRender}
          assets={project.assets}
          materials={project.materials}
          onAppearance={changeAppearance}
          onPaint={(id, face, appearance, color, sampled) =>
            paintParts([id], appearance, color, face, sampled)
          }
          onSaveMaterial={(name, appearance, color) =>
            editor.transact(
              {
                ...project,
                materials: [...(project.materials ?? []), { id: uid(), name, appearance, color }],
              },
              'Oma materiaali tallennettu projektiin.',
            )
          }
          onMaterial={(ids, material) =>
            void editor.transact(
              {
                ...project,
                bodies: project.bodies.map((b) =>
                  ids.includes(b.id) ? { ...b, material, appearance: undefined } : b,
                ),
              },
              'Materiaali päivitetty.',
            )
          }
          onColor={(ids, color) =>
            void editor.transact(
              {
                ...project,
                bodies: project.bodies.map((b) => (ids.includes(b.id) ? { ...b, color } : b)),
              },
              'Osaväri päivitetty.',
            )
          }
          onSettings={(render) =>
            editor.transact(
              { ...project, settings: { ...project.settings, render } },
              'Renderöinnin asetukset tallennettu.',
            )
          }
        />
      )}
      <footer className="status-bar">
        {renderJob.job && (
          <RenderJobCard
            job={renderJob.job}
            onCancel={renderJob.cancel}
            onDismiss={renderJob.dismiss}
          />
        )}
        <div>
          <span className="status-icon">
            {busy ? <LoaderCircle className="spin" size={14} /> : <CheckCircle2 size={14} />}
          </span>
          <span role="status">
            {partsOpen
              ? 'Osat · määrät, räjäytyskuva ja leikkauslista · Esc palaa malliin'
              : renderOpen
                ? 'Renderöinti · materiaalit ja valo · Esc palaa malliin'
                : markupMode
                  ? measureMode === 'highlight'
                    ? 'Korostusalue'
                    : measureMode === 'area'
                      ? 'Napsauta suorakulmioiden kulmat · Enter yhdistää · Esc peruu.'
                      : noteLeader
                        ? 'Napsauta kohdepiste ja tekstilaatikon paikka · Valitse-työkalulla voit siirtää laatikkoa.'
                        : 'Napsauta tekstilaatikon paikka ja kirjoita huomautus.'
                  : editing || tool === 'navigate' || tool === 'boolean'
                    ? toolStep
                    : editor.message}
          </span>
        </div>
        <ActivityHistory
          entries={activityHistory.entries}
          current={actionContext}
          busy={busy}
          undoCount={editor.undoCount}
          redoCount={editor.redoCount}
          memoryLimited={editor.historyMemoryLimited}
          canRestoreOperation={(entry) =>
            !!entry.operation &&
            (entry.actionId
              ? editor.canRestoreAction(entry.actionId)
              : project.bodies.some((b) => b.id === entry.operation!.profileId))
          }
          onRestoreOperation={(entry) => void restoreOpening(entry)}
          onRestore={(context) => {
            const existing = new Set(
              project.bodies.filter((b) => bodyVisible(b, project.groups)).map((b) => b.id),
            );
            const ids = context.ids.filter((id) => existing.has(id));
            const guideIds = (context.guideIds ?? []).filter(
              (id) =>
                project.guides.some((g) => g.id === id && !g.hidden) &&
                !project.settings.measurementsHidden,
            );
            const dimensionIds = (context.dimensionIds ?? []).filter(
              (id) =>
                project.dimensions.some((d) => d.id === id && !d.hidden) &&
                !project.settings.measurementsHidden,
            );
            const markupIds = (context.markupIds ?? []).filter(
              (id) =>
                project.annotations?.some((m) => m.id === id && !m.hidden) &&
                !project.settings.markupsHidden,
            );
            if (!ids.length && !guideIds.length && !dimensionIds.length && !markupIds.length) {
              editor.setMessage('Valinnan kohteet on poistettu tai piilotettu.');
              return;
            }
            resetGesture();
            setIsolated(undefined);
            setTool(tool === 'move' ? 'move' : 'select');
            setSelectedIds(ids);
            setSelected(
              context.primary && ids.includes(context.primary) ? context.primary : ids[0],
            );
            setSelectedGroupId(
              project.groups.some((g) => g.id === context.groupId) ? context.groupId : undefined,
            );
            const editing = project.bodies.find((b) => b.id === context.editingBodyId);
            const editId =
              editing && existing.has(editing.id) && !bodyLocked(editing, project.groups)
                ? editing.id
                : undefined;
            setEditingBodyId(editId);
            setSurfaceMode(editId ? 'region' : 'new');
            setOpenedAssembly(
              project.groups.some((g) => g.id === context.openedAssembly)
                ? context.openedAssembly
                : undefined,
            );
            setSelectedFace(undefined);
            setSelectedGuideIds(guideIds);
            setSelectedDimensionIds(dimensionIds);
            setSelectedMarkupIds(markupIds);
            if (markupIds.length) setTab('markups');
            if (dimensionIds.length && !ids.length) setTab('dimensions');
            if (guideIds.length && !ids.length) setTab('guides');
            setAwaitingStart(true);
            editor.setMessage(
              `Valinta palautettu · ${selectionDescription({ ids, guideIds, dimensionIds, markupIds })}.`,
            );
          }}
        />
        <MeshStatistics
          bodies={project.bodies}
          meshes={editor.meshes}
          visible={visibleBodies}
          selected={selectedIds}
          busy={busy || !!surfaceSource || !!fractureSource || !!geometrySession.current?.pending}
          onOpen={() => setExportOpen('lod')}
        />
        <span className="status-right">
          {partsOpen
            ? 'Osat / määrät / leikkauslista'
            : renderOpen
              ? 'Esityskuva'
              : mode === 'model'
                ? 'Z ylöspäin'
                : 'A4 · Ortografinen'}
          <span className="status-divider" />1 yksikkö = 1 mm
        </span>
      </footer>

      {help && (
        <GuideBoundary onClose={() => setHelp(false)}>
          <Suspense
            fallback={
              <div className="guide-loading" role="status">
                Avataan ohjetta…<button onClick={() => setHelp(false)}>Sulje</button>
              </div>
            }
          >
            <ToolGuide
              initial={
                workspace.panel === 'section'
                  ? 'section'
                  : workspace.panel === 'image'
                    ? 'reference'
                    : guideForTool(tool, {
                        shape: shapeKind,
                        pen: penMode,
                        measure: measureMode,
                        paint: paintMode,
                        detail: detailOperation,
                        operation: booleanOperation,
                        loft: loftOpen,
                      })
              }
              onClose={() => setHelp(false)}
            />
          </Suspense>
        </GuideBoundary>
      )}
    </div>
  );
  return (
    <RenderArchiveContext.Provider value={cloud.media.save}>{shell}</RenderArchiveContext.Provider>
  );
}
