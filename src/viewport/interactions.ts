import { faceMaterialBody } from '../model/faceMaterials';
import { installWearBrush } from './wearBrush';
import { scaleHandles, factorsFor, scaleAxes, scalingFactor, type Scaling } from '../model/scaling';
import { faceColors } from './faceFeedback';
import { markupInteractions } from './markupInteractions';
import { memoryMaySnap, nearestRememberedMeasure } from '../model/measureMemory';
import { bodyDisplayMode } from '../model/display';
import { dimensionAt, dimensionBoxSelection } from './dimensionPicking';
import type { GuideEndpoint } from '../model/guideEditing';
import { pointMarker } from './pointMarker';
import { onCurve } from '../model/curveSnap';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { rotationAngle, rotationDirection, rotationReferenceAngle } from '../model/rotationSnap';
import { createRotationGripResolver } from '../model/rotationGrip';
import { moveDirections, moveGridPoint, worldAxis } from '../model/moveDirections';
import { rotatePoint } from '../model/transforms';
import { sectionDistance } from '../model/sections';
import { BodySpatialIndex, intersectModel } from './spatialIndex';
import {
  cameraSnapPenalty,
  cylinderHit,
  contextualFace,
  directionFromScreen,
  projectedSegmentPoint,
  screenProjector,
  sameScreenProjection,
} from './picking';
import {
  projectSelectionBounds,
  projectGuideSelectionBounds,
  insideSelectionRect,
  type ScreenBounds,
} from './boxSelection';
import { isPointDimension, uid, axisIndex, type PointDimension } from '../model/project';
import { chamferSelection } from '../model/edgeSelections';
import { anchorBodyId, pointDimensionGeometry } from '../model/dimensions';
import { offsetDirection } from '../model/faceBoundary';
import { dragSize, type SizeDrag } from '../model/sizeDrag';
import { faceDepthSnap, pointDepthSnap, snapExtrusionDistance } from '../model/extrusion';
import { formatLength } from '../model/units';
import * as THREE from 'three';
import type { BodyMesh, FaceTarget, BoundaryTarget } from '../cad/protocol';
import {
  featureIsSolid,
  type Anchor,
  type Axis,
  type Vec3,
  type WorkPlane,
} from '../model/project';
import {
  planeAxes,
  resolveAnchor,
  referenceAnchor,
  guidePoints,
  guideVector,
  guidePlaneNormal,
  angleBetween,
  guideDirection,
  lineIntersection,
} from '../model/guides';
import {
  add,
  sub,
  scale,
  dot,
  unit,
  axisVector,
  projectOnLine,
  planeForDirection,
} from '../model/geometry';
import {
  modelSnapPoints,
  snapPriority,
  snapRanks,
  snapScore,
  onSnapLine,
  closestOnSnapLine,
  guideEdgeIntersection,
  guideEdgeProjection,
  gridLength,
  snapPoint,
  snapOnSketchPlane,
  type ReferencePoint,
  type Snap,
} from '../model/snap';
import { sketchFrame, toUV, fromUV, type SketchFrame } from '../model/sketch';
import { rotationHandles } from '../model/rotationHandles';
import { rotationRadius } from '../model/transforms';
import { viewHandleRadius } from './handleSize';
import { cross } from '../model/transforms';
import { penAxisHint, penAngle, penAngleDirection } from '../model/penInput';
import { edgeIntersectionPoints } from './edgeIntersections';
import { surfaceIntersections } from './surfaceIntersections';
import { pointerRay } from './pointerRay';
import type { ViewportProps } from './types';

export function installInteractions({
  container,
  canvas,
  scene,
  bodies,
  guides,
  camera,
  current,
  render,
}: {
  container: HTMLDivElement;
  canvas: HTMLCanvasElement;
  scene: THREE.Scene;
  bodies: THREE.Group;
  guides: THREE.Group;
  camera: () => THREE.PerspectiveCamera | THREE.OrthographicCamera;
  current: () => ViewportProps;
  render: () => void;
}) {
  const selectableBody = (id: string) =>
    id === current().editingBodyId || bodyDisplayMode(current().modelDisplay, id) !== 'ghost';
  const occludingBody = (id: string) =>
    !['ghost', 'wireframe'].includes(bodyDisplayMode(current().modelDisplay, id));
  const raycaster = new THREE.Raycaster();
  const hint = document.createElement('div');
  hint.className = 'snap-hint';
  hint.dataset.testid = 'snap-hint';
  hint.hidden = true;
  container.append(hint);
  const selectionBox = document.createElement('div');
  selectionBox.className = 'selection-box';
  selectionBox.dataset.testid = 'selection-box';
  selectionBox.hidden = true;
  const selectionCount = document.createElement('span');
  selectionBox.append(selectionCount);
  container.append(selectionBox);
  let selectionBounds: ScreenBounds[] | undefined;
  let guideSelectionBounds: { window: ScreenBounds[]; crossing: ScreenBounds[] } | undefined;
  const clearSelectionBox = () => {
    selectionBox.hidden = true;
    selectionBounds = undefined;
    guideSelectionBounds = undefined;
  };
  const boxSelection = (event: PointerEvent) => {
    if (!drag) return { ids: [], guideIds: [], dimensionIds: [], markupIds: [] };
    const rect = canvas.getBoundingClientRect(),
      x1 = drag.screenX - rect.left,
      y1 = drag.screenY - rect.top,
      x2 = Math.max(0, Math.min(rect.width, event.clientX - rect.left)),
      y2 = Math.max(0, Math.min(rect.height, event.clientY - rect.top));
    if (!selectionBounds) {
      const props = current();
      selectionBounds = projectSelectionBounds(
        props.meshes.filter(
          (m) =>
            selectableBody(m.id) &&
            (!props.editingBodyId || m.id === props.editingBodyId) &&
            (!props.scopeIds || props.scopeIds.includes(m.id)),
        ),
        camera(),
        rect.width,
        rect.height,
        props.section ? (point) => sectionDistance(props.section!, point) : undefined,
      );
    }
    if (!guideSelectionBounds) {
      const props = current();
      const eligible = props.tool === 'boolean' ? [] : props.guides;
      const section = props.section
        ? (point: Vec3) => sectionDistance(props.section!, point)
        : undefined;
      guideSelectionBounds = {
        window: projectGuideSelectionBounds(
          props.bodies,
          eligible,
          camera(),
          rect.width,
          rect.height,
          false,
          section,
        ),
        crossing: projectGuideSelectionBounds(
          props.bodies,
          eligible,
          camera(),
          rect.width,
          rect.height,
          true,
          section,
        ),
      };
    }
    const crossing = x2 < x1;
    const ids = insideSelectionRect(selectionBounds, x1, y1, x2, y2, crossing);
    const guideIds = insideSelectionRect(
      guideSelectionBounds[crossing ? 'crossing' : 'window'],
      x1,
      y1,
      x2,
      y2,
      crossing,
    );
    selectionBox.classList.toggle('crossing', crossing);
    selectionBox.dataset.mode = crossing ? 'crossing' : 'window';
    selectionBox.hidden = false;
    Object.assign(selectionBox.style, {
      left: `${Math.min(x1, x2)}px`,
      top: `${Math.min(y1, y2)}px`,
      width: `${Math.abs(x2 - x1)}px`,
      height: `${Math.abs(y2 - y1)}px`,
    });
    const markupIds =
      current().tool === 'boolean'
        ? []
        : [...container.querySelectorAll<SVGGElement>('.model-markups [data-markup]')]
            .filter((el) => {
              const b = el.getBoundingClientRect(),
                l = Math.min(drag!.screenX, event.clientX),
                r = Math.max(drag!.screenX, event.clientX),
                t = Math.min(drag!.screenY, event.clientY),
                bottom = Math.max(drag!.screenY, event.clientY);
              return crossing
                ? b.right >= l && b.left <= r && b.bottom >= t && b.top <= bottom
                : b.left >= l && b.right <= r && b.top >= t && b.bottom <= bottom;
            })
            .map((el) => el.dataset.markup!);
    const dimensionIds =
      current().tool === 'boolean'
        ? []
        : dimensionBoxSelection(
            container,
            drag.screenX,
            drag.screenY,
            event.clientX,
            event.clientY,
            crossing,
          );
    selectionCount.textContent = `${[ids.length ? `${ids.length} osaa` : '', guideIds.length ? `${guideIds.length} viivaa` : '', dimensionIds.length ? `${dimensionIds.length} dimensiota` : '', markupIds.length ? `${markupIds.length} merkintää` : ''].filter(Boolean).join(' + ') || '0 kohdetta'} · ${crossing ? 'alueeseen osuvat' : 'kokonaan sisällä'}${drag.extendSelection || event.shiftKey ? ' · lisää valintaan' : ''}`;
    return { ids, guideIds, dimensionIds, markupIds };
  };
  const overlay = new THREE.Group();
  const moveAxisLine = new THREE.Mesh(
    new THREE.CylinderGeometry(1, 1, 1, 8),
    new THREE.MeshBasicMaterial({
      depthTest: false,
      depthWrite: false,
      transparent: true,
      opacity: 0.64,
    }),
  );
  moveAxisLine.visible = false;
  moveAxisLine.renderOrder = 95;
  overlay.add(moveAxisLine);
  const moveAxisLabel = document.createElement('div');
  moveAxisLabel.className = 'move-axis-label';
  moveAxisLabel.hidden = true;
  container.appendChild(moveAxisLabel);
  const showMoveAxis = (direction?: Vec3, start?: Vec3, end?: Vec3) => {
    const axis = direction && worldAxis(direction);
    moveAxisLine.visible = !!direction && !!start && !!end;
    moveAxisLabel.hidden = !moveAxisLine.visible;
    canvas.dataset.visibleMoveAxis = axis ?? (direction ? 'local' : '');
    if (!direction || !start || !end) return;
    const color = axis ? { x: '#b7534e', y: '#388960', z: '#427dba' }[axis] : '#ba409e',
      pixel = worldPerPixel(start);
    moveAxisLine.position.set(...start);
    moveAxisLine.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(...direction),
    );
    moveAxisLine.scale.set(
      pixel * 1.15,
      pixel * Math.max(canvas.clientWidth, canvas.clientHeight) * 5,
      pixel * 1.15,
    );
    (moveAxisLine.material as THREE.MeshBasicMaterial).color.set(color);
    const distance = dot(sub(end, start), direction);
    moveAxisLabel.style.color = color;
    moveAxisLabel.textContent = `${axis ? `${axis.toUpperCase()} lukittu` : 'Reunan suunta'} · ${formatLength(Math.abs(distance))} mm`;
  };
  overlay.name = 'interaction-overlays';
  scene.add(overlay);
  const makeMarker = (color: string) => {
    const marker = pointMarker([0, 0, 0], color, 14);
    marker.renderOrder = 100;
    marker.visible = false;
    overlay.add(marker);
    return marker;
  };
  const marker = makeMarker('#c98434'),
    referenceMarker = makeMarker('#207c76'),
    hoverMarker = makeMarker('#e4a948');
  const line = new THREE.LineSegments(
    new THREE.BufferGeometry(),
    new THREE.LineDashedMaterial({
      color: '#4d9c88',
      dashSize: 12,
      gapSize: 8,
      depthTest: false,
    }),
  );
  line.renderOrder = 99;
  overlay.add(line);
  const edgeHighlight = new THREE.Mesh(
    new THREE.CylinderGeometry(1, 1, 1, 8),
    new THREE.MeshBasicMaterial({ color: '#f0a12c', depthTest: false }),
  );
  edgeHighlight.visible = false;
  edgeHighlight.renderOrder = 98;
  overlay.add(edgeHighlight);
  const boundaryHighlight = new THREE.LineSegments(
    new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({ color: '#cc672b', depthTest: false }),
  );
  boundaryHighlight.renderOrder = 100;
  boundaryHighlight.visible = false;
  overlay.add(boundaryHighlight);
  const makeDetailLine = (color: string, width: number) => {
    const line = new LineSegments2(
      new LineSegmentsGeometry(),
      new LineMaterial({
        color,
        linewidth: width,
        toneMapped: false,
        depthTest: false,
        depthWrite: false,
        resolution: new THREE.Vector2(container.clientWidth, container.clientHeight),
      }),
    );
    line.visible = false;
    line.renderOrder = 100;
    overlay.add(line);
    return line;
  };
  const detailSelected = makeDetailLine('#b87424', 3.5);
  const detailHover = makeDetailLine('#f0a12c', 4.5);
  detailHover.renderOrder = 101;
  const highlightEdge = (edge?: { start: Vec3; end: Vec3 }) => {
    edgeHighlight.visible = !!edge;
    canvas.dataset.hoverEdge = edge ? JSON.stringify([edge.start, edge.end]) : '';
    if (edge) {
      const a = new THREE.Vector3(...edge.start),
        b = new THREE.Vector3(...edge.end);
      edgeHighlight.position.copy(a).add(b).multiplyScalar(0.5);
      edgeHighlight.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        b.clone().sub(a).normalize(),
      );
      const radius = worldPerPixel(edgeHighlight.position.toArray() as Vec3) * 1.8;
      edgeHighlight.scale.set(radius, a.distanceTo(b), radius);
    }
    render();
  };
  let lastSnap: Snap | undefined,
    acquired: ReferencePoint | undefined,
    hoveredReference: ReferencePoint | undefined,
    acquiredAt = 0,
    heldReference: ReferencePoint | undefined,
    shift = false;
  let epoch = current().epoch,
    tool = current().tool;
  let externalReference = current().reference;
  let measureSession:
    | {
        anchor: Anchor;
        plane: WorkPlane;
        direction?: Vec3;
        end?: Vec3;
        edgeLength?: number;
        editing?: boolean;
        frame?: SketchFrame;
        rotationFrame?: SketchFrame;
        adjacent?: BodyMesh['faces'];
        surfaceChosen?: boolean;
        pointerOffset?: Vec3;
        pointerStart?: [number, number];
      }
    | undefined;
  let selectionPointerInside = false;
  let lastEvent: PointerEvent | undefined,
    shiftDirection: Vec3 | undefined,
    lastPenPoint: Vec3 | undefined;
  let penShiftPending = false;
  let measureShiftPending = false;
  let previousAxis = current().axis,
    previousPenCount = current().penPoints.length;
  let previousConstraintReset = current().constraintReset;
  let drawingPlane: SketchFrame | undefined;
  let drawingTarget: FaceTarget | undefined;
  let penPressPoint: Vec3 | undefined;
  let penPointerOffset: Vec3 | undefined;
  type Drag = {
    start: Vec3;
    origin: Vec3;
    screenX: number;
    screenY: number;
    height: number;
    plane: WorkPlane;
    second: boolean;
    moved?: boolean;
    face?: FaceTarget;
    sketch?: SketchFrame;
    bodyId?: string;
    extendSelection?: boolean;
    selection?: boolean;
    selectionBodyId?: string;
    movingIds?: string[];
    moveDirections?: Vec3[];
    moveDirection?: Vec3;
    pointerOffset?: Vec3;
    end?: Vec3;
  };
  let detailSession:
    | (SizeDrag & {
        edge: { bodyId: string; index: number; indices: number[]; point: Vec3 };
        pointerId: number;
        started: boolean;
      })
    | undefined;
  const cancelDetailDrag = () => {
    if (detailSession?.started) current().onDetailDragCancel();
    detailSession = undefined;
    canvas.dataset.detailDragging = '';
  };
  let shapeSession: Drag | undefined;
  let offsetSession: { target: FaceTarget; direction: Vec3; initial: number } | undefined;
  let extrudeSession:
    | {
        target: FaceTarget;
        x: number;
        y: number;
        dx: number;
        dy: number;
        baseDistance: number;
        distance: number;
      }
    | undefined;
  const startOffset = (target: FaceTarget) => {
    const mesh = current().meshes.find((m) => m.id === target.bodyId);
    if (!mesh) return;
    offsetSession = {
      target,
      direction: offsetDirection(mesh, target),
      initial: Number.isFinite(current().offsetDistance) ? current().offsetDistance : 18,
    };
  };
  const updateOffset = (event: PointerEvent) => {
    if (!offsetSession) return;
    const { target, direction, initial } = offsetSession;
    const point = framePoint(event, sketchFrame(target.point, target.normal));
    if (!point) return;
    const rawDistance = gridLength(
      initial + dot(sub(point, target.point), direction),
      current().gridStep,
      current().gridSnap,
    );
    const source = current().bodies.find((b) => b.id === target.bodyId);
    const distance =
      source && !featureIsSolid(source.feature)
        ? rawDistance
        : Math.max(current().gridSnap ? current().gridStep : 0.1, rawDistance);
    current().onGesture({ type: 'offset', distance });
    highlightFace(target);
  };
  let scaleDrag:
    | {
        mode: Scaling['mode'];
        x: number;
        y: number;
        dx: number;
        dy: number;
        denominator: number;
        initial: number;
      }
    | undefined;
  let rotationDrag:
    | {
        pivot: Vec3;
        axis: Vec3;
        reference: Vec3;
        gripDirection: Vec3;
        initial: number;
        total: number;
        last: number;
        x: number;
        y: number;
        tangentX: number;
        tangentY: number;
        pixelsPerRadian: number;
        edgeOn: boolean;
      }
    | undefined;
  let drag: Drag | undefined,
    blocked = false;
  let emptySelectionClicks = 0;
  const pointers = new Set<number>();
  const screen = (point: Vec3) => {
    const p = new THREE.Vector3(...point).project(camera());
    return {
      x: ((p.x + 1) * container.clientWidth) / 2,
      y: ((1 - p.y) * container.clientHeight) / 2,
      z: p.z,
    };
  };
  const worldPerPixel = (point: Vec3) => {
    const cam = camera();
    return cam instanceof THREE.OrthographicCamera
      ? (cam.top - cam.bottom) / cam.zoom / container.clientHeight
      : (2 *
          cam.position.distanceTo(new THREE.Vector3(...point)) *
          Math.tan(THREE.MathUtils.degToRad(cam.fov / 2))) /
          container.clientHeight;
  };
  const memoryEnabled = (event: PointerEvent, key = canvas.dataset.snapKey ?? '') =>
    !event.shiftKey && !event.altKey && memoryMaySnap(key) && !!current().recentMeasures?.length;
  const memoryValue = (value: number, position: (n: number) => Vec3) => {
    const raw = screen(position(value));
    return nearestRememberedMeasure(value, current().recentMeasures ?? [], (n) => {
      const candidate = screen(position(n));
      return Math.hypot(candidate.x - raw.x, candidate.y - raw.y);
    });
  };
  const showMemory = (point: Vec3, values: number[], start: Vec3) =>
    show({
      point,
      key: 'recent-measure',
      label: `${values.map(formatLength).join(' × ')} mm · mittamuisti`,
      line: [start, point],
    });
  const rememberLine = (
    start: Vec3,
    point: Vec3,
    event: PointerEvent,
    raw = point,
    key?: string,
  ): Vec3 => {
    if (
      !memoryEnabled(event, key) ||
      current().dimensionLocks?.size ||
      (current().tool === 'pen' && current().penMode !== 'line')
    )
      return point;
    const delta = sub(point, start);
    if (Math.hypot(...delta) < 1e-6) return point;
    const direction = unit(delta);
    // Evaluate the unsnapped pointer distance, so a 10 mm grid cannot hide 98 mm.
    const value = dot(sub(raw, start), direction);
    const position = (n: number) => add(start, scale(direction, n));
    const remembered = memoryValue(value, position);
    if (remembered === undefined) return point;
    const end = position(remembered);
    showMemory(end, [remembered], start);
    return end;
  };
  const rememberRectangle = (
    start: Vec3,
    point: Vec3,
    raw: Vec3,
    frame: SketchFrame,
    event: PointerEvent,
  ): Vec3 => {
    if (!memoryEnabled(event)) return point;
    const relative = { ...frame, origin: start },
      delta = toUV(point, relative),
      unsnapped = toUV(raw, relative);
    const values: number[] = [];
    for (const i of [0, 1] as const) {
      if (current().dimensionLocks?.has(i === 0 ? 'width' : 'depth')) continue;
      const factor =
        current().rectangleOrigin === 'center' && current().tool === 'rectangle' ? 2 : 1;
      const sign = Math.sign(unsnapped[i]) || 1;
      const remembered = memoryValue(Math.abs(unsnapped[i]) * factor, (n) => {
        const uv: [number, number] = [...delta];
        uv[i] = (sign * n) / factor;
        return fromUV(uv, relative);
      });
      if (remembered !== undefined) {
        delta[i] = (sign * remembered) / factor;
        values.push(remembered);
      }
    }
    const end = fromUV(delta, relative);
    if (values.length) showMemory(end, values, start);
    return end;
  };
  const startExtrusion = (target: FaceTarget, event: PointerEvent, distance = 0) => {
    // Fix the drag mapping for the gesture. A moving perspective ray can become
    // parallel to the normal and make closest-line calculations jump or go dead.
    const pixels = worldPerPixel(target.point),
      a = screen(target.point),
      b = screen(add(target.point, scale(target.normal, pixels))),
      dx = b.x - a.x,
      dy = b.y - a.y,
      lengthSq = dx * dx + dy * dy;
    extrudeSession = {
      target,
      x: event.clientX,
      y: event.clientY,
      dx: lengthSq < 0.04 ? 0 : (dx * pixels) / lengthSq,
      dy: lengthSq < 0.04 ? -pixels : (dy * pixels) / lengthSq,
      baseDistance: distance,
      distance,
    };
  };
  const withRay = <T>(event: PointerEvent, query: () => T): T => {
    setRay(event);
    return query();
  };
  const setRay = pointerRay(canvas, scene, camera, raycaster);
  const normalPlane = (normal: Vec3): WorkPlane => {
    const [x, y, z] = normal.map(Math.abs);
    return z >= x && z >= y ? 'XY' : y >= x ? 'XZ' : 'YZ';
  };
  const workPlane = (): WorkPlane => {
    const d = camera().getWorldDirection(new THREE.Vector3());
    return Math.abs(d.z) > 0.5 ? 'XY' : Math.abs(d.y) > Math.abs(d.x) ? 'XZ' : 'YZ';
  };
  const emptyDrawingPlane = (): WorkPlane => {
    const direction = camera().getWorldDirection(new THREE.Vector3());
    // A tilted perspective view does not imply a vertical plane through the
    // origin. Start in the visible ground grid; exact side views use their plane.
    return Math.abs(direction.z) < 1e-6 ? workPlane() : 'XY';
  };
  const planePoint = (event: PointerEvent, plane: WorkPlane, origin: Vec3): Vec3 | undefined => {
    setRay(event);
    const normal = new THREE.Vector3();
    normal.setComponent(planeAxes[plane][2], 1);
    if (Math.abs(raycaster.ray.direction.dot(normal)) < 1e-8) return;
    const result = raycaster.ray.intersectPlane(
      new THREE.Plane(normal, -origin[planeAxes[plane][2]]),
      new THREE.Vector3(),
    );
    return result?.toArray() as Vec3 | undefined;
  };
  const framePoint = (event: PointerEvent, frame: SketchFrame): Vec3 | undefined => {
    setRay(event);
    if (Math.abs(dot(raycaster.ray.direction.toArray() as Vec3, frame.normal)) < 1e-8) return;
    return raycaster.ray
      .intersectPlane(
        new THREE.Plane(new THREE.Vector3(...frame.normal), -dot(frame.normal, frame.origin)),
        new THREE.Vector3(),
      )
      ?.toArray() as Vec3 | undefined;
  };
  const frameSnap = (point: Vec3, frame: SketchFrame, start?: Vec3, event?: PointerEvent) => {
    const p = current(),
      extra = p.penPoints.slice(0, -1).map((point, i) => ({
        point,
        key: `pen:${i}`,
        label: i === 0 ? 'Aloituspiste' : 'Kynän piste',
      }));
    if (event) {
      const projectReference =
        (event.shiftKey || shift) && ['rectangle', 'circle'].includes(p.tool);
      const accepts = (point: Vec3) =>
        (projectReference || Math.abs(dot(sub(point, frame.origin), frame.normal)) < 1e-5) &&
        (p.tool !== 'pen' || !start || Math.hypot(...sub(point, start)) > 1e-6);
      const picked = referenceAt(event, accepts, true);
      if (picked) {
        if (projectReference) {
          const projected = fromUV(toUV(picked.point, frame), frame);
          show({
            ...picked,
            point: projected,
            label: `${picked.label} · Shift-viite`,
            line: [picked.point, projected],
          });
          referenceMarker.visible = true;
          referenceMarker.position.set(...picked.point);
          referenceMarker.material.size = 16;
          return projected;
        }
        show(picked);
        return picked.point;
      }
    }
    if (p.tool === 'pen' && start) {
      const axis = penAxisHint(start, point, frame.normal);
      if (axis) {
        const index = axisIndex[axis.axis];
        axis.point[index] =
          start[index] + gridLength(axis.point[index] - start[index], p.gridStep, p.gridSnap);
        show({
          point: axis.point,
          key: 'axis-hint',
          label: `${axis.axis.toUpperCase()} · akselin suunta`,
          line: [start, axis.point],
        });
        return event ? rememberLine(start, axis.point, event, point) : axis.point;
      }
    }
    const snapped = snapOnSketchPlane(
      point,
      frame,
      p.bodies,
      p.meshes,
      event ? [] : p.guides,
      worldPerPixel(point) * 12,
      p.gridSnap,
      reference(),
      start,
      event ? [] : extra,
      p.gridStep,
      p.tool === 'rectangle' ? 'coordinates' : 'length',
      event ? [] : undefined,
      p.tool === 'pen' ? 5 : Infinity,
    );
    show(snapped);
    return p.tool === 'pen' && start && event
      ? rememberLine(start, snapped.point, event, point)
      : snapped.point;
  };
  // Occlusion tolerance is physical: zooming out must not expose rear corners of a thin board.
  const occlusionTolerance = (point: Vec3) =>
    Math.max(0.01, ...point.map((n) => Math.abs(n) * 1e-7));
  const visiblePoint = (point: Vec3, ignoreBody?: string) => {
    if (bodies.userData.acceptPoint && !bodies.userData.acceptPoint(new THREE.Vector3(...point)))
      return false;
    const p = new THREE.Vector3(...point),
      q = p.clone().project(camera()),
      ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(q.x, q.y), camera());
    const hit = intersectModel(ray, bodies, 'occlusion').find(
      (h) => h.object instanceof THREE.Mesh && h.object.userData.id !== ignoreBody,
    );
    const distance = ray.ray.origin.distanceTo(p),
      tolerance = occlusionTolerance(point);
    if (hit && hit.distance < distance - tolerance) return false;
    // A triangle raycast may miss its exact silhouette by floating-point error.
    // CAD boundary segments still occlude a rear anchor at the same pixel.
    const onRay = new THREE.Vector3();
    refreshLookup();
    const index = bodies.userData.spatialIndex as BodySpatialIndex | undefined;
    const rayMeshes = index
      ? index
          .ray(ray.ray, tolerance)
          .map((id) => meshById.get(id)!)
          .filter(Boolean)
      : current().meshes;
    for (const mesh of rayMeshes) {
      if (mesh.id === ignoreBody || !occludingBody(mesh.id)) continue;
      const body = bodyById.get(mesh.id);
      if (body?.purpose === 'construction' && !featureIsSolid(body.feature)) continue;
      for (const edge of mesh.edgesCAD) {
        const separation = ray.ray.distanceSqToSegment(
          new THREE.Vector3(...edge.start),
          new THREE.Vector3(...edge.end),
          onRay,
        );
        if (
          (!bodies.userData.acceptPoint || bodies.userData.acceptPoint(onRay)) &&
          separation <= tolerance * tolerance &&
          ray.ray.origin.distanceTo(onRay) < distance - tolerance
        )
          return false;
      }
    }
    return true;
  };
  let indexedMeshes: ReturnType<typeof current>['meshes'] | undefined;
  let meshById = new Map<string, ReturnType<typeof current>['meshes'][number]>();
  let indexedBodies: ReturnType<typeof current>['bodies'];
  let bodyById = new Map<string, ReturnType<typeof current>['bodies'][number]>();
  let surfacePriorityById = new Map<string, number>();
  const refreshLookup = () => {
    if (indexedMeshes !== current().meshes) {
      indexedMeshes = current().meshes;
      meshById = new Map(indexedMeshes.map((mesh) => [mesh.id, mesh]));
    }
    if (indexedBodies !== current().bodies) {
      indexedBodies = current().bodies;
      bodyById = new Map(indexedBodies.map((body) => [body.id, body]));
      surfacePriorityById = new Map(
        indexedBodies.map((body, i) => [body.id, featureIsSolid(body.feature) ? 0 : i + 1]),
      );
    }
  };
  const snapRadius = (event: PointerEvent, kind: 'point' | 'mid' | 'line') =>
    (event.pointerType === 'touch'
      ? { point: 28, mid: 22, line: 18 }
      : { point: 20, mid: 16, line: 12 })[kind];
  const nearby = (event: PointerEvent) => {
    refreshLookup();
    const rect = canvas.getBoundingClientRect();
    const index = bodies.userData.spatialIndex as BodySpatialIndex | undefined;
    const ids = index?.screen(
      camera(),
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      1 - ((event.clientY - rect.top) / rect.height) * 2,
      (2 * snapRadius(event, 'point')) / rect.width,
      (2 * snapRadius(event, 'point')) / rect.height,
    );
    return ids
      ? ids.map((id) => meshById.get(id)).filter((m): m is NonNullable<typeof m> => !!m)
      : current().meshes;
  };
  type ReferenceEdge = {
    mesh: BodyMesh;
    edge: BodyMesh['edgesCAD'][number];
    synthetic?: boolean;
    curve?: boolean;
    key: string;
  };
  const referenceEdgeCache = new WeakMap<BodyMesh, ReferenceEdge[]>();
  // All tools see the same CAD edges and trimmed surface-surface intersections.
  // Scope limits edits, never the availability of visible reference geometry.
  const referenceEdges = (event: PointerEvent, excluded: string[] = []): ReferenceEdge[] => {
    const meshes = nearby(event).filter((m) => !excluded.includes(m.id));
    const edges: ReferenceEdge[] = meshes.flatMap((mesh) => {
      let cached = referenceEdgeCache.get(mesh);
      if (!cached) {
        cached = [
          ...mesh.edgesCAD.map((edge, i) => ({ mesh, edge, key: `${mesh.id}:edge:${i}` })),
          ...(mesh.curveEdges ?? []).map((edge, i) => ({
            mesh,
            edge,
            curve: true,
            key: `${mesh.id}:curve-edge:${i}`,
          })),
        ];
        referenceEdgeCache.set(mesh, cached);
      }
      return cached;
    });
    const props = current(),
      towardCamera = camera().getWorldDirection(new THREE.Vector3()).negate().toArray() as Vec3;
    for (let i = 0; i < meshes.length; i++)
      for (let j = i + 1; j < meshes.length; j++) {
        const a = meshes[i],
          b = meshes[j];
        surfaceIntersections(a, b).forEach((line, index) => {
          const preferred =
            props.editingBodyId ??
            (props.tool === 'move'
              ? props.selectedIds.find((id) => id === a.id || id === b.id)
              : undefined);
          const owner =
            preferred === a.id
              ? a
              : preferred === b.id
                ? b
                : dot(line.faces[0].normal, towardCamera) >= dot(line.faces[1].normal, towardCamera)
                  ? a
                  : b;
          const body = bodyById.get(owner.id);
          if (!body) return;
          edges.push({
            mesh: owner,
            synthetic: true,
            key: `${owner.id}:surface-intersection:${owner === a ? b.id : a.id}:${index}`,
            edge: {
              start: line.start,
              end: line.end,
              from: referenceAnchor(body, line.start),
              to: referenceAnchor(body, line.end),
            },
          });
        });
      }
    return edges;
  };
  const intersectionPoints = (event: PointerEvent, edges: ReferenceEdge[]): ReferencePoint[] => {
    const rect = canvas.getBoundingClientRect();
    return [
      ...edgeIntersectionPoints(
        edges,
        camera(),
        rect.width,
        rect.height,
        event.clientX - rect.left,
        event.clientY - rect.top,
        snapRadius(event, 'point'),
      ),
      ...edges
        .filter((e) => e.synthetic)
        .flatMap(({ edge, key }) => [
          { point: edge.start, key: `${key}:start`, label: 'Pintojen risteyspiste' },
          { point: edge.end, key: `${key}:end`, label: 'Pintojen risteyspiste' },
          {
            point: scale(add(edge.start, edge.end), 0.5),
            key: `${key}:mid:`,
            label: 'Pintojen risteys · keskipiste',
          },
        ]),
    ];
  };
  const nearest = (
    event: PointerEvent,
    verticesOnly = false,
    accepts: (point: Vec3, key: string) => boolean = () => true,
    surfaceOnly = false,
  ) => {
    const props = current(),
      rect = canvas.getBoundingClientRect(),
      x = event.clientX - rect.left,
      y = event.clientY - rect.top;
    const project = screenProjector(camera(), rect.width, rect.height);
    const nearMeshes = nearby(event);
    const nearBodies = nearMeshes.map((mesh) => bodyById.get(mesh.id)!).filter(Boolean);
    const points = verticesOnly
      ? nearMeshes.flatMap((m) =>
          m.verticesCAD.map((v) => ({
            point: v.point,
            key: `${m.id}:${v.anchor.key}`,
            label: 'Verteksi',
            anchor: v.anchor,
          })),
        )
      : [
          ...modelSnapPoints(
            nearBodies.filter(
              (b) => props.tool !== 'move' || props.copyMove || !props.selectedIds.includes(b.id),
            ),
            props.meshes,
            'surface',
          ),
          ...intersectionPoints(event, referenceEdges(event)),
          ...(props.tool === 'pen'
            ? props.penPoints.slice(0, -1).map((point, i) => ({
                point,
                key: `pen:${i}`,
                label: i === 0 ? 'Aloituspiste' : 'Kynän piste',
              }))
            : []),
        ];
    const ranked = points
      .filter((p) => accepts(p.point, p.key) && (!surfaceOnly || !p.key.endsWith(':center')))
      .map((p) => {
        const q = project(p.point);
        return {
          ...p,
          distance: Math.hypot(q.x - x, q.y - y),
          depth: q.z,
          priority: snapPriority(p),
        };
      })
      .filter(
        (p) =>
          p.distance < snapRadius(event, p.priority === snapRanks.midpoint ? 'mid' : 'point') &&
          p.depth >= -1 &&
          p.depth <= 1,
      );
    const proximity = cameraSnapPenalty(ranked, camera());
    return ranked
      .sort(
        (a, b) =>
          snapScore(a.distance, a.priority) +
            proximity(a.point) -
            snapScore(b.distance, b.priority) -
            proximity(b.point) ||
          (Math.abs(a.distance - b.distance) < 1 ? a.depth - b.depth : a.distance - b.distance),
      )
      .find((p) =>
        visiblePoint(
          p.point,
          p.key.endsWith(':center')
            ? props.bodies.find((b) => p.key.startsWith(`${b.id}:`))?.id
            : undefined,
        ),
      );
  };
  const vertexAt = (event: PointerEvent) => {
    const p = nearest(event, true);
    if (!p) return;
    for (const mesh of nearby(event)) {
      const vertex = mesh.verticesCAD.find((v) => `${mesh.id}:${v.anchor.key}` === p.key);
      if (vertex) return vertex;
    }
  };
  const wireAt = (event: PointerEvent) => {
    setRay(event);
    raycaster.params.Line.threshold = worldPerPixel(current().bodies[0]?.origin ?? [0, 0, 0]) * 6;
    const hits = intersectModel(raycaster, bodies, 'selection'),
      wire = hits.find((h) => h.object.userData.wireOnly),
      face = hits.find((h) => h.object instanceof THREE.Mesh);
    return wire &&
      (!face || wire.distance <= face.distance + worldPerPixel(wire.point.toArray() as Vec3) * 2)
      ? wire
      : undefined;
  };
  const faceAt = (event: PointerEvent, reference = false) => {
    setRay(event);
    raycaster.params.Line.threshold = worldPerPixel(current().bodies[0]?.origin ?? [0, 0, 0]) * 6;
    const hits = intersectModel(raycaster, bodies, reference ? 'reference' : 'selection');
    let hit = hits.find((h) => h.object instanceof THREE.Mesh);
    // A flat construction shape is selectable by its outline; its interior
    // remains transparent to face picking, including E/O and sketch planes.
    if (['select', 'move'].includes(current().tool)) {
      const outline = hits.find((h) => h.object.userData.constructionLine);
      if (
        outline &&
        (!hit || outline.distance <= hit.distance + worldPerPixel(outline.point.toArray() as Vec3))
      ) {
        const surface = bodies.children.find(
          (object) =>
            object instanceof THREE.Mesh && object.userData.id === outline.object.userData.id,
        );
        if (surface) hit = { ...outline, object: surface, faceIndex: 0 };
      }
    }
    if (!hit) return;
    const data = current().meshes.find((m) => m.id === hit.object.userData.id),
      index = (hit.faceIndex ?? 0) * 3;
    const face = data?.faces.find((f) => index >= f.start && index < f.start + f.count);
    const curved = face?.cylinder
      ? cylinderHit(raycaster.ray, face.cylinder, hit.point)
      : undefined;
    const localNormal = hit.normal ?? hit.face?.normal;
    const normal =
      curved?.normal ??
      (!face?.planar && localNormal
        ? (localNormal.clone().transformDirection(hit.object.matrixWorld).toArray() as Vec3)
        : face?.normal);
    return face && data
      ? {
          hit,
          face,
          target: {
            bodyId: data.id,
            face: face.ref,
            normal: normal!,
            point:
              curved?.point ??
              (face.planar
                ? sub(
                    hit.point.toArray() as Vec3,
                    scale(
                      face.normal,
                      dot(sub(hit.point.toArray() as Vec3, face.center), face.normal),
                    ),
                  )
                : (hit.point.toArray() as Vec3)),
          },
        }
      : undefined;
  };
  const editBlocked = (event: PointerEvent, bodyId: string) => {
    const props = current();
    if (
      (!props.editingBodyId || props.editingBodyId === bodyId) &&
      (!props.scopeIds || props.scopeIds.includes(bodyId))
    )
      return false;
    const rect = container.getBoundingClientRect();
    props.onEditBlocked({
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    });
    return true;
  };
  const editableFaceAt = (event: PointerEvent, explain = false) => {
    const picked = faceAt(event);
    if (picked && explain && editBlocked(event, picked.target.bodyId)) return;
    return picked &&
      !current().bodies.find((b) => b.id === picked.target.bodyId)?.locked &&
      (!current().editingBodyId || current().editingBodyId === picked.target.bodyId)
      ? picked
      : undefined;
  };
  const sketchSurfaceAt = (event: PointerEvent): FaceTarget | undefined => {
    const hit = faceAt(event, true),
      point = nearest(event, false, () => true, true);
    const edge = point ? undefined : edgeAt(event);
    const anchor = point?.point ?? edge?.point;
    const bodyId = point
      ? current().bodies.find((b) => point.key.startsWith(`${b.id}:`))?.id
      : edge?.mesh.id;
    // A reference identifies a position, not the owner of the new geometry.
    // A coplanar sketch/part may be drawn in front of the active face. Keep its
    // exact anchors, but resolve the support in the explicitly edited part.
    const edited = ['rectangle', 'circle', 'pen'].includes(current().tool)
      ? current().meshes.find((m) => m.id === current().sketchEditingBodyId)
      : undefined;
    if (edited) {
      // The ray has already resolved an interior hit; avoid a second triangle
      // scan of a potentially large face when there is no competing anchor.
      if (!anchor && hit?.target.bodyId === edited.id) return hit.target;
      setRay(event);
      for (const position of [anchor, hit?.target.point]) {
        if (!position) continue;
        const face = contextualFace(
          edited,
          position,
          raycaster.ray.direction.clone().negate().toArray() as Vec3,
        );
        if (face)
          return { bodyId: edited.id, face: face.ref, normal: face.normal, point: position };
      }
    }
    if (anchor && bodyId) {
      setRay(event);
      const mesh = current().meshes.find((m) => m.id === bodyId)!;
      // A standalone wire can own the exact anchor while the cursor ray falls
      // just outside the supporting face. Recover that face from the anchor;
      // the wire must not turn an on-surface stroke into an unrelated drawing.
      const candidates = [
        mesh,
        ...(!mesh.faces.length
          ? nearby(event)
              .filter((m) => m.id !== bodyId)
              .sort(
                (a, b) =>
                  Number(b.id === current().editingBodyId) -
                  Number(a.id === current().editingBodyId),
              )
          : []),
      ];
      for (const source of candidates) {
        const face = contextualFace(
          source,
          anchor,
          raycaster.ray.direction.clone().negate().toArray() as Vec3,
        );
        if (face) return { bodyId: source.id, face: face.ref, normal: face.normal, point: anchor };
      }
    }
    return hit?.target;
  };
  const referenceImageAt = (event: PointerEvent) => {
    setRay(event);
    const hits = (current().referenceImages ?? [])
      .filter((image) => !image.hidden)
      .flatMap((image) => {
        const point = raycaster.ray.intersectPlane(
          new THREE.Plane().setFromNormalAndCoplanarPoint(
            new THREE.Vector3(...image.frame.normal),
            new THREE.Vector3(...image.frame.origin),
          ),
          new THREE.Vector3(),
        );
        if (!point) return [];
        const uv = toUV(point.toArray() as Vec3, image.frame);
        if (uv[0] < 0 || uv[0] > image.width || uv[1] < 0 || uv[1] > image.height) return [];
        return [
          {
            point: point.toArray() as Vec3,
            normal: image.frame.normal,
            distance: point.distanceTo(raycaster.ray.origin),
          },
        ];
      });
    return hits.sort((a, b) => a.distance - b.distance)[0];
  };
  const sketchStartAt = (event: PointerEvent) => {
    const props = current(),
      target = sketchSurfaceAt(event);
    const editSurface =
      target?.bodyId === props.sketchEditingBodyId &&
      props.meshes.find((m) => m.id === target?.bodyId)?.faces.find((f) => f.ref === target?.face)
        ?.planar;
    const projectReference = !!editSurface && (event.shiftKey || shift);
    const picked = pickReference(
      event,
      (p) =>
        !editSurface ||
        projectReference ||
        Math.abs(dot(sub(p, target!.point), target!.normal)) < 1e-5,
      true,
    );
    const guide = picked.guide;
    let exact: Snap | undefined =
      picked.point ??
      guide ??
      (picked.edge && {
        point: picked.edge.point,
        key: picked.edge.key,
        label: picked.edge.label,
        line: [picked.edge.edge.start, picked.edge.edge.end] as [Vec3, Vec3],
      });
    if (exact && projectReference) {
      const reference = exact.point,
        point = sub(
          reference,
          scale(target!.normal, dot(sub(reference, target!.point), target!.normal)),
        );
      exact = {
        ...exact,
        point,
        label: `${exact.label} · Shift-viite`,
        line: [reference, point],
      };
    }
    const guideOwnsPlane =
      !editSurface &&
      guide &&
      (!target || Math.abs(dot(sub(guide.point, target.point), target.normal)) > 1e-5);
    const image = target || guide ? undefined : referenceImageAt(event);
    const explicit = ['rectangle', 'circle'].includes(props.tool) ? props.axis : undefined;
    const normal = explicit
      ? axisVector(explicit)
      : ((guideOwnsPlane ? guidePlaneNormal(guide.guide) : target?.normal) ??
        image?.normal ??
        axisVector((['x', 'y', 'z'] as const)[planeAxes[emptyDrawingPlane()][2]]));
    const anchor = exact?.point ??
      target?.point ??
      nearest(event, false, () => true, true)?.point ??
      image?.point ?? [0, 0, 0];
    const curved =
      target &&
      !props.meshes.find((m) => m.id === target.bodyId)?.faces.find((f) => f.ref === target.face)
        ?.planar;
    const frame = sketchFrame(curved ? anchor : scale(normal, dot(normal, anchor)), normal);
    if (!exact && !target && !guide && !image) {
      setRay(event);
      if (Math.abs(dot(raycaster.ray.direction.toArray() as Vec3, normal)) < 0.02) {
        show();
        return;
      }
    }
    const raw = exact?.point ?? framePoint(event, frame);
    if (!raw) return;
    const point =
      exact?.point ?? (curved && !explicit ? anchor : frameSnap(raw, frame, undefined, event));
    if (exact) show(exact);
    else if (curved) show({ point, key: 'surface-tangent', label: 'Pinnan tangenttitaso' });
    const matchesSurface =
      target &&
      !curved &&
      Math.abs(Math.abs(dot(normal, target.normal)) - 1) < 1e-5 &&
      Math.abs(dot(sub(anchor, target.point), normal)) < 1e-5;
    canvas.dataset.sketchPlane = JSON.stringify(frame.normal);
    return {
      point,
      frame,
      target: matchesSurface && selectableBody(target.bodyId) ? target : undefined,
    };
  };
  const hoverFace = new THREE.Mesh(
    new THREE.BufferGeometry(),
    new THREE.MeshBasicMaterial({
      color: faceColors.hover,
      toneMapped: false,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  hoverFace.visible = false;
  hoverFace.renderOrder = 4;
  overlay.add(hoverFace);
  let hoverKey = '';
  let hoverRole = '';
  const highlightFace = (target?: FaceTarget, reference = false) => {
    if (
      !reference &&
      (current().bodies.find((b) => b.id === target?.bodyId)?.locked ||
        (current().editingBodyId && target?.bodyId !== current().editingBodyId))
    )
      target = undefined;
    current().onFaceHover(reference ? undefined : target);
    const mesh = target && current().meshes.find((m) => m.id === target.bodyId);
    const face = mesh && mesh.faces.find((f) => f.ref === target!.face);
    const key = face ? `${target!.bodyId}:${face.ref}` : '';
    const selected =
      !reference &&
      !!target &&
      current().selected === target.bodyId &&
      current().selectedFace === target.face;
    const role = !face
      ? ''
      : selected
        ? 'selected'
        : reference
          ? 'reference'
          : current().tool === 'extrude'
            ? 'push-pull'
            : current().tool === 'offset'
              ? 'offset'
              : 'hover';
    const toolTarget = role === 'push-pull' || role === 'offset';
    let changed = role !== hoverRole;
    hoverRole = role;
    hoverFace.material.color.set(toolTarget ? faceColors.tool : faceColors.hover);
    hoverFace.material.opacity = toolTarget ? 0.42 : 0.18;
    hoverFace.visible = !!face && !selected;
    // One overlay is enough; moving across the same face does not allocate geometry.
    if (key !== hoverKey || (mesh && hoverFace.userData.source !== mesh)) {
      changed = true;
      hoverKey = key;
      hoverFace.userData.source = mesh;
      hoverFace.geometry.dispose();
      hoverFace.geometry = new THREE.BufferGeometry();
      if (face && mesh) {
        hoverFace.geometry.setAttribute(
          'position',
          new THREE.Float32BufferAttribute(mesh.vertices, 3),
        );
        hoverFace.geometry.setIndex(mesh.triangles.slice(face.start, face.start + face.count));
      }
    }
    if (changed) render();
    canvas.dataset.hoverFace = target?.face ?? '';
    canvas.dataset.faceFeedback = role;
  };
  const highlightBoundary = (target?: BoundaryTarget) => {
    (boundaryHighlight.material as THREE.LineBasicMaterial).color.set('#cc672b');
    highlightFace();
    boundaryHighlight.visible = !!target;
    boundaryHighlight.geometry.dispose();
    boundaryHighlight.geometry = new THREE.BufferGeometry();
    boundaryHighlight.geometry.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(target?.lines ?? [], 3),
    );
    if (target) {
      const mesh = current().meshes.find((m) => m.id === target.bodyId);
      if (mesh) {
        hoverKey = `boundary:${target.bodyId}:${target.faces.join(',')}`;
        hoverFace.visible = true;
        (hoverFace.material as THREE.MeshBasicMaterial).color.set('#ce8d4a');
        hoverFace.material.opacity = 0.22;
        hoverFace.geometry.dispose();
        hoverFace.geometry = new THREE.BufferGeometry();
        hoverFace.geometry.setAttribute(
          'position',
          new THREE.Float32BufferAttribute(mesh.vertices, 3),
        );
        hoverFace.geometry.setIndex(
          mesh.faces
            .filter((f) => target.faces.includes(f.ref))
            .flatMap((f) => mesh.triangles.slice(f.start, f.start + f.count)),
        );
      }
    }
    canvas.dataset.eraseBoundary = target
      ? JSON.stringify({ bodyId: target.bodyId, faces: target.faces })
      : '';
    render();
  };
  const boundaryAt = (event: PointerEvent): BoundaryTarget | undefined => {
    const props = current(),
      rect = canvas.getBoundingClientRect();
    const cursor = new THREE.Vector2(event.clientX - rect.left, event.clientY - rect.top);
    const activeCamera = camera();
    const projection = new THREE.Matrix4().multiplyMatrices(
      activeCamera.projectionMatrix,
      activeCamera.matrixWorldInverse,
    );
    const candidates: {
      target: BoundaryTarget;
      point: THREE.Vector3;
      distance: number;
      depth: number;
    }[] = [];
    for (const mesh of nearby(event)) {
      if (!selectableBody(mesh.id) || (props.editingBodyId && props.editingBodyId !== mesh.id))
        continue;
      if (props.bodies.find((b) => b.id === mesh.id)?.locked) continue;
      for (const boundary of mesh.boundaries) {
        for (let i = 0; i < boundary.lines.length; i += 6) {
          const start = boundary.lines.slice(i, i + 3) as Vec3,
            end = boundary.lines.slice(i + 3, i + 6) as Vec3;
          const pick = projectedSegmentPoint(
            start,
            end,
            activeCamera,
            rect.width,
            rect.height,
            cursor.x,
            cursor.y,
            projection,
          );
          if (!pick || pick.distance > 12) continue;
          candidates.push({
            target: { ...boundary, bodyId: mesh.id },
            ...pick,
            point: new THREE.Vector3(...pick.point),
          });
        }
      }
    }
    candidates.sort((a, b) =>
      Math.abs(a.distance - b.distance) < 1 ? a.depth - b.depth : a.distance - b.distance,
    );
    return candidates.find(({ point }) => {
      if (bodies.userData.acceptPoint && !bodies.userData.acceptPoint(new THREE.Vector3(...point)))
        return false;
      const projected = point.clone().project(camera()),
        ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2(projected.x, projected.y), camera());
      const hit = intersectModel(ray, bodies, 'occlusion').find(
        (h) => h.object instanceof THREE.Mesh,
      );
      return (
        !hit ||
        hit.distance >=
          ray.ray.origin.distanceTo(point) - worldPerPixel(point.toArray() as Vec3) * 0.5
      );
    })?.target;
  };
  const detailEdgesFor = (mesh: BodyMesh) => {
    const target = current().detailTarget;
    const selection = [target, ...(target?.others ?? [])].find((t) => t?.bodyId === mesh.id);
    return (selection?.editing ? mesh.sourceDetailEdges : undefined) ?? mesh.detailEdges ?? [];
  };
  const detailEdgeAt = (event: PointerEvent) => {
    const props = current(),
      rect = container.getBoundingClientRect();
    const x = event.clientX - rect.left,
      y = event.clientY - rect.top;
    const activeCamera = camera();
    const projection = new THREE.Matrix4().multiplyMatrices(
      activeCamera.projectionMatrix,
      activeCamera.matrixWorldInverse,
    );
    const candidates: {
      bodyId: string;
      index: number;
      point: Vec3;
      distance: number;
      depth: number;
    }[] = [];
    for (const mesh of nearby(event)) {
      if (
        !selectableBody(mesh.id) ||
        (props.editingBodyId && props.editingBodyId !== mesh.id) ||
        props.bodies.find((b) => b.id === mesh.id)?.locked
      )
        continue;
      for (const edge of detailEdgesFor(mesh))
        for (let i = 0; i < edge.lines.length; i += 6) {
          const a = edge.lines.slice(i, i + 3) as Vec3,
            b = edge.lines.slice(i + 3, i + 6) as Vec3;
          const pick = projectedSegmentPoint(
            a,
            b,
            activeCamera,
            rect.width,
            rect.height,
            x,
            y,
            projection,
          );
          if (pick && pick.distance < snapRadius(event, 'line'))
            candidates.push({ bodyId: mesh.id, index: edge.index, ...pick });
        }
    }
    candidates.sort((a, b) =>
      Math.abs(a.distance - b.distance) < 0.25 ? a.depth - b.depth : a.distance - b.distance,
    );
    const hitEdge = candidates.find(({ point }) => {
      const p = new THREE.Vector3(...point),
        projected = p.clone().project(camera());
      const ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2(projected.x, projected.y), camera());
      const hit = intersectModel(ray, bodies, 'occlusion').find(
        (h) => h.object instanceof THREE.Mesh,
      );
      return !hit || hit.distance >= ray.ray.origin.distanceTo(p) - worldPerPixel(point) * 0.5;
    });
    if (!hitEdge) return;
    const mesh = props.meshes.find((m) => m.id === hitEdge.bodyId)!;
    const indices =
      props.detailOperation === 'chamfer'
        ? chamferSelection(detailEdgesFor(mesh), [hitEdge.index])
        : [hitEdge.index];
    return { ...hitEdge, indices };
  };
  const highlightDetail = (hover?: { bodyId: string; index: number; indices: number[] }) => {
    const target = current().detailTarget;
    const selected = target ? [target, ...(target.others ?? [])] : [];
    canvas.dataset.detailSelection = JSON.stringify(
      selected.map(({ bodyId, indices, editing }) => ({ bodyId, indices, editing: !!editing })),
    );
    for (const [line, matches] of [
      [
        detailSelected,
        (id: string, index: number) =>
          selected.some((t) => t.bodyId === id && t.indices.includes(index)),
      ],
      [
        detailHover,
        (id: string, index: number) => id === hover?.bodyId && hover.indices.includes(index),
      ],
    ] as const) {
      const positions = current().meshes.flatMap((m) =>
        detailEdgesFor(m)
          .filter((e) => matches(m.id, e.index))
          .flatMap((e) => e.lines),
      );
      line.geometry.dispose();
      line.geometry = new LineSegmentsGeometry();
      if (positions.length) line.geometry.setPositions(positions);
      line.visible = positions.length > 0;
    }
    canvas.dataset.detailHover = hover ? `${hover.bodyId}:${hover.index}` : '';
    render();
  };
  const showDetailSize = (size = current().detailSize) => {
    if (!detailSession?.started) return;
    const label = current().detailOperation === 'fillet' ? 'Säde' : 'Viiste';
    show({
      point: detailSession.edge.point,
      key: 'edge-detail',
      label: `${label} ${Number.isFinite(size) ? formatLength(size) + ' mm' : '—'}${current().detailSizeLocked ? ' · lukittu' : ''}`,
    });
    highlightDetail(detailSession.edge);
  };
  const updateDetail = (event: PointerEvent) => {
    const active = detailSession;
    if (!active || event.pointerId !== active.pointerId) return;
    const size = dragSize(active, event.clientX, event.clientY);
    if (size === undefined) return;
    const starting = !active.started;
    if (starting) {
      active.started = true;
      current().onDetailEdge(active.edge.bodyId, active.edge.indices, true);
    }
    canvas.dataset.detailDragging = active.edge.bodyId;
    current().onGesture({ type: 'detail', size });
    showDetailSize(!starting && current().detailSizeLocked ? current().detailSize : size);
  };
  const edgeAt = (
    event: PointerEvent,
    accepts: (point: Vec3, bodyId: string) => boolean = () => true,
    acceptsEdge: (edge: ReferenceEdge) => boolean = () => true,
  ) => {
    setRay(event);
    const rect = canvas.getBoundingClientRect(),
      x = event.clientX - rect.left,
      y = event.clientY - rect.top;
    const project = screenProjector(camera(), rect.width, rect.height);
    const candidates = referenceEdges(event)
      .filter(acceptsEdge)
      .map(({ mesh, edge, synthetic, curve, key }) => {
        const point = new THREE.Vector3();
        raycaster.ray.distanceSqToSegment(
          new THREE.Vector3(...edge.start),
          new THREE.Vector3(...edge.end),
          undefined,
          point,
        );
        if (edge.circle) point.set(...onCurve(point.toArray() as Vec3, edge));
        const projected = project(point.toArray() as Vec3);
        return {
          edge,
          mesh,
          synthetic,
          curve,
          key,
          point: point.toArray() as Vec3,
          depth: projected.z,
          distance: Math.hypot(x - projected.x, y - projected.y),
        };
      })
      .filter((e) => e.distance < snapRadius(event, 'line') && e.depth >= -1 && e.depth <= 1)
      .sort((a, b) =>
        // Neighbouring segments of a rounded edge must follow the pointer,
        // not walk toward the camera by a pixel on every acquisition.
        Math.abs(a.distance - b.distance) < (a.mesh.id === b.mesh.id ? 1e-4 : 1)
          ? a.depth - b.depth
          : a.distance - b.distance,
      );
    const found = candidates.find(
      (candidate) => accepts(candidate.point, candidate.mesh.id) && visiblePoint(candidate.point),
    );
    if (!found) return;
    const p = found.point;
    const delta = sub(found.edge.end, found.edge.start),
      length = Math.hypot(...delta),
      t = Math.max(0, Math.min(1, dot(sub(p, found.edge.start), delta) / (length * length)));
    return {
      ...found,
      point: p,
      direction: unit(delta),
      length,
      label: found.synthetic ? 'Pintojen risteys' : found.curve ? 'Käyrä' : 'Reuna',
      anchor:
        found.synthetic || found.curve
          ? referenceAnchor(bodyById.get(found.mesh.id)!, p)
          : ({
              edge: { from: found.edge.from, to: found.edge.to, t },
            } as Anchor),
    };
  };
  const motionHit = (event: PointerEvent) => {
    const mode = current().animation?.picking ? 'pivot' : current().motion?.picking;
    const face = faceAt(event, true)?.target;
    if (mode === 'anchor' || mode === 'moving')
      return face ? { point: face.point, bodyId: face.bodyId } : undefined;
    if (mode !== 'pivot' && mode !== 'axis') return;
    const guide = guideAt(event);
    const edge = edgeAt(event);
    const point = nearest(event);
    if (guide && !point) return { point: guide.point, label: guide.label };
    if (point)
      return {
        point: point.point,
        bodyId: face?.bodyId,
        label: point.label,
        axis:
          edge && !edge.curve && point.label === 'Reunan keskipiste' ? edge.direction : undefined,
      };
    if (edge)
      return {
        point: edge.point,
        bodyId: edge.mesh.id,
        axis: edge.curve ? undefined : edge.direction,
        label: edge.label,
      };
    if (face) return { point: face.point, bodyId: face.bodyId, label: 'Pinta' };
  };
  const guideEndpointsAt = (event: PointerEvent): GuideEndpoint[] => {
    const props = current(),
      rect = container.getBoundingClientRect();
    const candidates = props.guides
      .filter((g) => g.mode === 'free')
      .flatMap((guide) => {
        const points = guidePoints(props.bodies, guide);
        return points
          ? ([0, 1] as const).flatMap((end) => {
              const point = points[end],
                p = screen(point);
              const distance = Math.hypot(
                p.x - (event.clientX - rect.left),
                p.y - (event.clientY - rect.top),
              );
              return p.z >= -1 &&
                p.z <= 1 &&
                distance <= snapRadius(event, 'point') &&
                (guide.xray || props.guideXray || visiblePoint(point))
                ? [{ guideId: guide.id, end, point, distance }]
                : [];
            })
          : [];
      })
      .sort((a, b) => a.distance - b.distance);
    const nearest = candidates[0];
    return nearest
      ? candidates
          .filter((c) => Math.hypot(...sub(c.point, nearest.point)) < 1e-6)
          .map(({ guideId, end }) => ({ guideId, end }))
      : [];
  };
  const guideAt = (
    event: PointerEvent,
    excludedBodies: string[] = [],
    accepts: (point: Vec3) => boolean = () => true,
  ) => {
    const props = current(),
      rect = container.getBoundingClientRect();
    const x = event.clientX - rect.left,
      y = event.clientY - rect.top;
    const project = screenProjector(camera(), rect.width, rect.height);
    const distance = (point: Vec3) => {
      const p = project(point);
      return p.z >= -1 && p.z <= 1 ? Math.hypot(p.x - x, p.y - y) : Infinity;
    };
    const visible = (point: Vec3, xray: boolean) => {
      if (xray || props.guideXray) return true;
      const p = new THREE.Vector3(...point),
        projected = p.clone().project(camera());
      const ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2(projected.x, projected.y), camera());
      const hit = intersectModel(ray, bodies, 'occlusion').find(
        (h) => h.object instanceof THREE.Mesh,
      );
      return !hit || hit.distance >= ray.ray.origin.distanceTo(p) - worldPerPixel(point) * 0.5;
    };
    type Candidate = {
      guide: (typeof props.guides)[number];
      point: Vec3;
      key: string;
      label: string;
      kind: 'start' | 'end' | 'mid' | 'line' | 'intersection';
      priority: number;
      intersection: boolean;
      anchor: Anchor;
      line?: [Vec3, Vec3];
    };
    const candidates: Candidate[] = [];
    const near = props.guides
      .filter(
        (g) =>
          g.id !== props.guidePreview?.id &&
          !excludedBodies.includes(anchorBodyId(g.anchor) ?? '') &&
          (!g.endAnchor || !excludedBodies.includes(anchorBodyId(g.endAnchor) ?? '')),
      )
      .flatMap((guide) => {
        const points = guidePoints(props.bodies, guide);
        if (!points || Math.hypot(...sub(points[1], points[0])) < 1e-8) return [];
        const source = { id: guide.id, points, mode: guide.mode };
        const point = closestOnSnapLine(
          linePoint(event, points[0], unit(sub(points[1], points[0]))),
          source,
        );
        if (distance(point) > snapRadius(event, 'point')) return [];
        const name = guide.mode === 'free' ? 'Mittaviiva' : 'Apuviiva';
        const append = (
          point: Vec3,
          kind: 'start' | 'end' | 'mid' | 'line',
          priority: number,
          label: string,
        ) => {
          if (
            accepts(point) &&
            distance(point) <=
              snapRadius(event, kind === 'line' ? 'line' : kind === 'mid' ? 'mid' : 'point') &&
            visible(point, !!guide.xray)
          )
            candidates.push({
              guide,
              point,
              kind,
              priority,
              key: `${guide.id}:${kind}`,
              label,
              intersection: false,
              anchor: { point },
              line: kind === 'line' ? points : undefined,
            });
        };
        append(points[0], 'start', snapRanks.vertex, `${name} · alku`);
        append(points[1], 'end', snapRanks.vertex, `${name} · pää`);
        append(
          scale(add(points[0], points[1]), 0.5),
          'mid',
          snapRanks.midpoint,
          `${name} · keskipiste`,
        );
        append(point, 'line', snapRanks.edge, name);
        return [{ guide, points, source }];
      });
    for (let i = 0; i < near.length; i++)
      for (let j = i + 1; j < near.length; j++) {
        const point = lineIntersection(near[i].points, near[j].points);
        if (
          point &&
          onSnapLine(point, near[i].source) &&
          onSnapLine(point, near[j].source) &&
          accepts(point) &&
          distance(point) <= snapRadius(event, 'point') &&
          visible(point, !!near[i].guide.xray && !!near[j].guide.xray)
        )
          candidates.push({
            guide: near[i].guide,
            point,
            key: `${near[i].guide.id}:${near[j].guide.id}:intersection`,
            label:
              near[i].guide.mode === 'free' || near[j].guide.mode === 'free'
                ? 'Mittaviivojen risteys'
                : 'Apuviivojen risteys',
            kind: 'intersection',
            priority: snapRanks.intersection,
            intersection: true,
            anchor: { point },
          });
      }
    if (near.length) {
      const view = camera();
      const projection = new THREE.Matrix4().multiplyMatrices(
        view.projectionMatrix,
        view.matrixWorldInverse,
      );
      const radius = snapRadius(event, 'point');
      for (const { mesh, edge, synthetic, curve, key } of referenceEdges(event, excludedBodies)) {
        // Every straight-edge crossing (including Shift's projected reference)
        // lies on that real segment. Cull distant segments before testing guides.
        // An analytic arc can extend beyond its endpoint chord: keep those exact.
        if (!edge.circle) {
          const pick = projectedSegmentPoint(
            edge.start,
            edge.end,
            view,
            rect.width,
            rect.height,
            x,
            y,
            projection,
          );
          if (!pick || pick.distance > radius + 1) continue;
        }
        for (const guide of near) {
          const crossing = guideEdgeIntersection(guide.source, edge);
          const projected =
            !crossing && shift && (props.tool === 'pen' || props.tool === 'measure')
              ? guideEdgeProjection(guide.source, edge, guidePlaneNormal(guide.guide))
              : undefined;
          const point = crossing ?? projected;
          if (
            !point ||
            !accepts(point) ||
            distance(point) > snapRadius(event, 'point') ||
            !visiblePoint(point)
          )
            continue;
          const delta = sub(edge.end, edge.start);
          candidates.push({
            guide: guide.guide,
            point,
            key: `${guide.guide.id}:${key}:intersection`,
            label: projected
              ? 'Reunan projektio · Shift-viite'
              : synthetic
                ? 'Mittaviivan ja pintojen risteys'
                : guide.guide.mode === 'free'
                  ? 'Mittaviivan ja reunan risteys'
                  : 'Apuviivan ja reunan risteys',
            kind: 'intersection',
            priority: snapRanks.intersection,
            intersection: true,
            anchor:
              synthetic || curve
                ? referenceAnchor(bodyById.get(mesh.id)!, point)
                : {
                    edge: {
                      from: edge.from,
                      to: edge.to,
                      t: Math.max(
                        0,
                        Math.min(1, dot(sub(point, edge.start), delta) / dot(delta, delta)),
                      ),
                    },
                  },
          });
        }
      }
    }
    return candidates
      .map((c) => ({ ...c, distance: distance(c.point) }))
      .sort(
        (a, b) =>
          snapScore(a.distance, a.priority) - snapScore(b.distance, b.priority) ||
          (Math.hypot(...sub(a.point, b.point)) < 1e-5
            ? Number(b.intersection) - Number(a.intersection)
            : distance(a.point) - distance(b.point)),
      )
      .at(0);
  };
  const pickReference = (
    event: PointerEvent,
    accepts: (point: Vec3) => boolean,
    surfaceOnly = false,
  ) => {
    const edge = edgeAt(event, accepts);
    // A larger acquisition radius must not pull an exactly aimed edge onto
    // the other side of a thin board. Prefer points on that edge in this case.
    const onAimedEdge = (point: Vec3) =>
      !edge ||
      edge.distance > 2 ||
      Math.hypot(...sub(point, projectOnLine(point, edge.edge.start, edge.direction))) < 1e-5;
    let point = nearest(event, false, accepts, surfaceOnly);
    if (point && point.priority >= 0 && point.distance > 6 && !onAimedEdge(point.point))
      point = nearest(event, false, (p) => accepts(p) && onAimedEdge(p), surfaceOnly);
    const guide = guideAt(event, [], accepts);
    // An old guide crossing can be several pixels beside an exactly aimed
    // surface center. Acquisition priority must not override that precise aim.
    const pointIsAimed =
      point && point.distance <= 2 && guide && guide.distance > point.distance + 2;
    if (
      guide &&
      !pointIsAimed &&
      (!edge ||
        snapScore(guide.distance, guide.priority) <= snapScore(edge.distance, snapRanks.edge)) &&
      (!point ||
        snapScore(guide.distance, guide.priority) < snapScore(point.distance, point.priority))
    ) {
      highlightEdge();
      return { guide };
    }
    if (
      point &&
      (!edge ||
        snapScore(point.distance, point.priority) <= snapScore(edge.distance, snapRanks.edge))
    ) {
      highlightEdge();
      return { point };
    }
    highlightEdge(edge?.edge);
    return { edge };
  };
  // Both endpoints use the same screen-space candidates. Filter before choosing
  // the nearest point so an off-plane corner cannot mask an eligible midpoint.
  const measureTargetAt = (
    event: PointerEvent,
    accepts: (point: Vec3) => boolean,
  ):
    | (Snap & {
        anchor?: Anchor;
        sourceEdge?: ReturnType<typeof edgeAt>;
        sourceGuide?: ReturnType<typeof guideAt>;
      })
    | undefined => {
    const { point, edge, guide } = pickReference(event, accepts);
    if (point) {
      const vertex = current()
        .meshes.flatMap((m) => m.verticesCAD)
        .find((v) => v.point.every((n, i) => Math.abs(n - point.point[i]) < 1e-6));
      const edgeMatch = current()
        .meshes.flatMap((m) => m.edgesCAD)
        .find((e) => {
          const delta = sub(e.end, e.start),
            t = dot(sub(point.point, e.start), delta) / dot(delta, delta);
          return (
            t >= 0 &&
            t <= 1 &&
            Math.hypot(...sub(point.point, add(e.start, scale(delta, t)))) < 1e-6
          );
        });
      const body = current().bodies.find((b) => point.key.startsWith(`${b.id}:`));
      const anchor =
        vertex?.anchor ??
        (edgeMatch
          ? {
              edge: {
                from: edgeMatch.from,
                to: edgeMatch.to,
                t:
                  dot(sub(point.point, edgeMatch.start), sub(edgeMatch.end, edgeMatch.start)) /
                  dot(sub(edgeMatch.end, edgeMatch.start), sub(edgeMatch.end, edgeMatch.start)),
              },
            }
          : body
            ? referenceAnchor(body, point.point)
            : { point: point.point });
      const sourceEdge =
        point.priority > 0 && !point.key.endsWith(':center') && !point.key.includes(':face:')
          ? edgeAt(
              event,
              (p) =>
                Math.hypot(...sub(p, point.point)) < worldPerPixel(p) * snapRadius(event, 'mid'),
            )
          : undefined;
      return {
        ...point,
        anchor,
        sourceEdge: sourceEdge ? { ...sourceEdge, point: point.point } : undefined,
      };
    }
    if (edge)
      return {
        point: edge.point,
        key: 'edge-target',
        label: edge.label,
        anchor: edge.anchor,
        sourceEdge: edge,
      };
    if (guide) return { ...guide, sourceGuide: guide };
  };
  // Drawing and reference picking share the same visible, screen-space targets.
  // A guide intersection wins over an arbitrary point on a nearby edge.
  const referenceAt = (
    event: PointerEvent,
    accepts: (point: Vec3) => boolean = () => true,
    surfaceOnly = false,
  ): Snap | undefined => {
    const { point, guide, edge } = pickReference(event, accepts, surfaceOnly);
    return (
      point ??
      guide ??
      (edge
        ? {
            point: edge.point,
            key: edge.key,
            label: edge.label,
            line: [edge.edge.start, edge.edge.end],
          }
        : undefined)
    );
  };
  const penSurfaceEdge = (reference: ReferenceEdge) => {
    const target = drawingTarget;
    return (
      !!target &&
      reference.mesh.id === target.bodyId &&
      [reference.edge.start, reference.edge.end].every(
        (point) => Math.abs(dot(sub(point, target.point), target.normal)) < 1e-5,
      ) &&
      (!reference.edge.circle ||
        Math.abs(dot(reference.edge.circle.normal, target.normal)) > 1 - 1e-6)
    );
  };
  const onPenEdge = (point: Vec3, edge: ReferenceEdge['edge']) =>
    Math.hypot(
      ...sub(
        point,
        edge.circle
          ? onCurve(point, edge)
          : closestOnSnapLine(point, { id: 'edge', points: [edge.start, edge.end], mode: 'free' }),
      ),
    ) < 1e-5;
  const penBoundaryAt = (
    event: PointerEvent,
    start: Vec3,
    direction: Vec3,
    reference?: Vec3,
  ): Snap | undefined => {
    if (
      !drawingTarget ||
      Math.abs(dot(direction, drawingTarget.normal)) > 1e-6 ||
      Math.abs(dot(sub(start, drawingTarget.point), drawingTarget.normal)) > 1e-5
    )
      return;
    const rect = canvas.getBoundingClientRect();
    const candidates = referenceEdges(event)
      .filter(penSurfaceEdge)
      .flatMap(({ edge, key }) => {
        if (reference && !onPenEdge(reference, edge)) return [];
        const point = guideEdgeIntersection(
          { id: 'pen-direction', points: [start, add(start, direction)] },
          edge,
        );
        if (!point || Math.hypot(...sub(point, start)) < 1e-6) return [];
        const p = screen(point),
          distance = Math.hypot(p.x - event.clientX + rect.left, p.y - event.clientY + rect.top);
        return p.z >= -1 && p.z <= 1 && distance <= snapRadius(event, 'line') && visiblePoint(point)
          ? [{ point, distance, edge, key }]
          : [];
      })
      .sort((a, b) => a.distance - b.distance);
    const picked = candidates[0];
    if (!picked) return;
    highlightEdge(picked.edge);
    return {
      point: picked.point,
      key: `${picked.key}:pen-boundary`,
      label: 'Pinnan reuna · suunnan risteys',
      line: [picked.edge.start, picked.edge.end],
    };
  };
  /** On-surface drawing prefers its own boundary before nearby off-plane references.
   * Shift remains a deliberate 3D reference search; without a nearby surface
   * candidate the pen can still draw freely to a real off-plane anchor. */
  const penReferenceAt = (event: PointerEvent, start: Vec3): Snap | undefined => {
    const accepts = (point: Vec3) => Math.hypot(...sub(point, start)) > 1e-6;
    if (
      !drawingTarget ||
      Math.abs(dot(sub(start, drawingTarget.point), drawingTarget.normal)) > 1e-5 ||
      shift ||
      current().axis ||
      current().penRotation
    )
      return referenceAt(event, accepts);
    const onPlane = (point: Vec3) =>
      accepts(point) &&
      Math.abs(dot(sub(point, drawingTarget!.point), drawingTarget!.normal)) < 1e-5;
    const edge = edgeAt(event, (point) => onPlane(point), penSurfaceEdge);
    const planar = referenceAt(event, onPlane);
    if (edge) {
      const onEdge = planar && onPenEdge(planar.point, edge.edge);
      const p = planar && screen(planar.point),
        rect = canvas.getBoundingClientRect();
      const deliberatelyAimed =
        p &&
        Math.hypot(p.x - event.clientX + rect.left, p.y - event.clientY + rect.top) <= 2 &&
        edge.distance > 6;
      if (planar && (onEdge || deliberatelyAimed)) return planar;
      highlightEdge(edge.edge);
      return {
        point: edge.point,
        key: edge.key,
        label: 'Pinnan reuna',
        line: [edge.edge.start, edge.edge.end],
      };
    }
    return planar ?? referenceAt(event, accepts);
  };
  let dimensionSession:
    | {
        dimension: PointDimension;
        stage: 'end' | 'place';
        editing?: boolean;
        grab?: Vec3;
        initialOffset?: Vec3;
      }
    | undefined;
  let dimensionPress:
    { x: number; y: number; stage: 'start' | 'end' | 'place'; id: number } | undefined;
  // Move uses one screen-space picker for hover, press and drop. Geometry always wins over grid.
  const moveSnapAt = (
    event: PointerEvent,
    source: boolean,
    options: { accepts?: (point: Vec3) => boolean; surfaceCenters?: boolean } = {},
  ) => {
    const props = current(),
      rect = container.getBoundingClientRect();
    // Dense curved boundaries can contain tens of thousands of segments. Read
    // layout once for this pick, never once per projected endpoint/candidate.
    const cam = camera(),
      width = container.clientWidth,
      height = container.clientHeight,
      projectedPoint = new THREE.Vector3();
    const project = (point: Vec3) => {
      projectedPoint.fromArray(point).project(cam);
      return {
        x: ((projectedPoint.x + 1) * width) / 2,
        y: ((1 - projectedPoint.y) * height) / 2,
        z: projectedPoint.z,
      };
    };
    const x = event.clientX - rect.left,
      y = event.clientY - rect.top;
    const excluded = source ? [] : (drag?.movingIds ?? props.selectedIds);
    const selected = new Set(props.selectedIds);
    const eligible = nearby(event)
      .map((mesh) => bodyById.get(mesh.id)!)
      .filter(Boolean)
      .filter(
        (b) =>
          !excluded.includes(b.id) &&
          (!source || selectableBody(b.id) || selected.has(b.id)) &&
          (!source || !selected.size || selected.has(b.id)) &&
          (!source || (!b.locked && (!props.editingBodyId || b.id === props.editingBodyId))),
      );
    const visible = (point: Vec3, center = false, bodyId?: string) => {
      if (bodies.userData.acceptPoint && !bodies.userData.acceptPoint(new THREE.Vector3(...point)))
        return false;
      const p = new THREE.Vector3(...point),
        projected = p.clone().project(camera()),
        ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2(projected.x, projected.y), camera());
      const obstruction = intersectModel(ray, bodies, 'occlusion').find(
        (h) =>
          h.object instanceof THREE.Mesh &&
          !excluded.includes(h.object.userData.id) &&
          !(center && h.object.userData.id === bodyId),
      );
      return (
        !obstruction ||
        obstruction.distance >= ray.ray.origin.distanceTo(p) - occlusionTolerance(point)
      );
    };
    const candidates: (Snap & {
      bodyId?: string;
      priority: number;
      distance: number;
      depth: number;
      surfacePriority?: number;
      edge?: { start: Vec3; end: Vec3 };
    })[] = [];
    const allEdges = referenceEdges(event, excluded);
    const crossings = intersectionPoints(event, allEdges);
    for (const body of eligible) {
      const bodyEdges = allEdges.filter((e) => e.mesh.id === body.id);
      for (const p of [
        ...modelSnapPoints([body], props.meshes, options.surfaceCenters ? 'surface' : 'body'),
        ...crossings.filter((p) => p.key.startsWith(`${body.id}:`)),
      ]) {
        const q = project(p.point),
          distance = Math.hypot(q.x - x, q.y - y);
        const priority = snapPriority(p);
        if (
          distance < snapRadius(event, priority === snapRanks.midpoint ? 'mid' : 'point') &&
          Math.abs(q.z) <= 1 &&
          (!options.accepts || options.accepts(p.point))
        )
          candidates.push({
            ...p,
            bodyId: body.id,
            surfacePriority: surfacePriorityById.get(body.id),
            priority,
            distance,
            depth: q.z,
          });
      }
      setRay(event);
      for (const { edge, synthetic, key } of bodyEdges) {
        const point = new THREE.Vector3();
        raycaster.ray.distanceSqToSegment(
          new THREE.Vector3(...edge.start),
          new THREE.Vector3(...edge.end),
          undefined,
          point,
        );
        if (edge.circle) point.set(...onCurve(point.toArray() as Vec3, edge));
        const p = point.toArray() as Vec3,
          q = project(p),
          distance = Math.hypot(q.x - x, q.y - y);
        if (
          distance < snapRadius(event, 'line') &&
          Math.abs(q.z) <= 1 &&
          (!options.accepts || options.accepts(p))
        )
          candidates.push({
            point: p,
            key,
            label: synthetic ? 'Pintojen risteys' : 'Reuna',
            bodyId: body.id,
            surfacePriority: surfacePriorityById.get(body.id),
            priority: snapRanks.edge,
            distance,
            depth: q.z,
            edge,
          });
      }
    }
    if (!source) {
      const guide = guideAt(event, excluded, options.accepts);
      if (guide) {
        const p = project(guide.point),
          distance = Math.hypot(p.x - x, p.y - y);
        if (distance <= snapRadius(event, guide.kind === 'line' ? 'line' : 'point'))
          candidates.push({
            ...guide,
            priority: guide.priority,
            distance,
            depth: p.z,
          });
      }
    }
    // Rank first, then test visibility until the first usable anchor. Checking
    // every tessellated edge before ranking scales badly on perforated parts.
    // Guides already perform their own visibility/x-ray checks in guideAt.
    const proximity = cameraSnapPenalty(candidates, camera());
    const found = candidates
      .sort(
        (a, b) =>
          // Camera preference may choose between bodies, but must not walk
          // along neighbouring segments of the same rounded boundary.
          (a.edge && b.edge && a.bodyId === b.bodyId && Math.abs(a.distance - b.distance) > 1e-4
            ? a.distance - b.distance
            : 0) ||
          snapScore(a.distance, a.priority) +
            proximity(a.point) -
            snapScore(b.distance, b.priority) -
            proximity(b.point) ||
          (Math.hypot(...sub(a.point, b.point)) <= 1e-5
            ? (b.surfacePriority ?? 0) - (a.surfacePriority ?? 0)
            : 0) ||
          (Math.abs(a.distance - b.distance) < 0.75 ? a.depth - b.depth : a.distance - b.distance),
      )
      .find((p) => !p.bodyId || visible(p.point, p.key.endsWith(':center'), p.bodyId));
    highlightEdge(found?.edge);
    return found;
  };
  const dimensionPick = (event: PointerEvent) => {
    const target = measureTargetAt(event, () => true);
    if (target) {
      show(target);
      return {
        point: target.point,
        anchor: target.anchor ?? { point: target.point },
      };
    }
    show();
    highlightEdge();
    const face = faceAt(event, true),
      body = current().bodies.find((b) => b.id === face?.target.bodyId);
    const point = face?.target.point ?? planePoint(event, workPlane(), [0, 0, 0]);
    return point
      ? {
          point,
          anchor: body ? referenceAnchor(body, point) : ({ point } as Anchor),
        }
      : undefined;
  };
  const markups = markupInteractions({
    current,
    host: container,
    canvas,
    pick: dimensionPick,
    start: (event) =>
      withRay(event, () => {
        const props = current(),
          hit = faceAt(event, true);
        // A directly aimed floor/wall owns the drawing plane. A nearby corner of
        // another face must not silently turn an area onto a vertical plane.
        const target = hit?.face.planar ? hit.target : undefined;
        const picked = pickReference(
          event,
          (p) =>
            !!props.axis || !target || Math.abs(dot(sub(p, target.point), target.normal)) < 1e-5,
          true,
        );
        const exact =
          picked.point ??
          picked.guide ??
          (picked.edge && {
            point: picked.edge.point,
            key: picked.edge.key,
            label: picked.edge.label,
          });
        const image = target || exact ? undefined : referenceImageAt(event);
        const owner =
          picked.edge?.mesh ??
          (picked.point
            ? current().meshes.find((m) => picked.point!.key.startsWith(`${m.id}:`))
            : undefined);
        const adjacent =
          !target && owner && exact
            ? contextualFace(
                owner,
                exact.point,
                camera().getWorldDirection(new THREE.Vector3()).negate().toArray() as Vec3,
              )
            : undefined;
        const automaticNormal =
          target?.normal ??
          (picked.guide ? guidePlaneNormal(picked.guide.guide) : adjacent?.normal) ??
          image?.normal ??
          axisVector((['x', 'y', 'z'] as const)[planeAxes[emptyDrawingPlane()][2]]);
        const normal = props.axis ? axisVector(props.axis) : automaticNormal;
        const anchor = exact?.point ?? target?.point ?? image?.point ?? [0, 0, 0];
        const frame = sketchFrame(scale(normal, dot(normal, anchor as Vec3)), normal);
        const raw = exact?.point ?? framePoint(event, frame);
        if (!raw) {
          show();
          return;
        }
        const uv = toUV(raw, frame),
          point =
            exact?.point ??
            fromUV(
              uv.map((v) => gridLength(v, props.gridStep, props.gridSnap)) as [number, number],
              frame,
            );
        show(exact ?? { point, key: 'area-start', label: 'Alueen kulma' });
        canvas.dataset.sketchPlane = JSON.stringify(normal);
        return { point, frame, automaticNormal };
      }),
    pointOnFrame: (event, frame, grid) =>
      withRay(event, () => {
        if (grid) {
          // One screen-space reference query, filtered before scoring. No semantic
          // anchor or second world-space snap search is needed for an area corner.
          const target = referenceAt(
            event,
            (p) => event.shiftKey || Math.abs(dot(sub(p, frame.origin), frame.normal)) < 1e-5,
          );
          if (target) {
            show(target);
            return fromUV(toUV(target.point, frame), frame);
          }
        }
        const point = framePoint(event, frame);
        if (!point) {
          if (grid) {
            show();
            current().onSnap(
              'Piirtotaso on sivuttain näkymään. Käännä näkymää tai vaihda tasoa X/Y/Z.',
            );
          }
          return;
        }
        const uv = toUV(point, frame),
          p = grid
            ? fromUV(
                uv.map((v) => gridLength(v, current().gridStep, current().gridSnap)) as [
                  number,
                  number,
                ],
                frame,
              )
            : point;
        if (grid) show({ point: p, key: 'grid', label: 'Alueen kulma' });
        return p;
      }),
    rectanglePoint: (event, frame, corner, point) =>
      rememberRectangle(corner, point, framePoint(event, frame) ?? point, frame, event),
    viewNormal: () => camera().getWorldDirection(new THREE.Vector3()).negate().toArray() as Vec3,
  });
  let markupCommandId: number | undefined;
  const dimensionHit = (event: PointerEvent) => {
    const props = current();
    if (props.dimensionDisplay === 'hidden') return;
    const id = dimensionAt(container, event.clientX, event.clientY);
    return props.dimensions.find((d) => d.id === id && !d.hidden);
  };
  const updateDimension = (event: PointerEvent) => {
    if (!dimensionSession) {
      dimensionPick(event);
      return;
    }
    const d = dimensionSession.dimension;
    if (
      dimensionSession.editing &&
      dimensionPress &&
      Math.hypot(event.clientX - dimensionPress.x, event.clientY - dimensionPress.y) < 4
    )
      return;
    if (!dimensionSession.editing) d.axis = current().axis ?? 'distance';
    if (dimensionSession.stage === 'end') {
      const picked = dimensionPick(event);
      if (picked) {
        d.end = picked.anchor;
        d.fallback[1] = picked.point;
      }
    } else {
      const g = pointDimensionGeometry(current().bodies, d);
      const point = framePoint(event, sketchFrame(g.start, d.normal));
      if (point)
        d.offset =
          dimensionSession.grab && dimensionSession.initialOffset
            ? add(dimensionSession.initialOffset, sub(point, dimensionSession.grab))
            : sub(point, g.start);
      show();
      highlightEdge();
    }
    current().onDimensionPreview({ ...d, fallback: [...d.fallback] });
    canvas.dataset.dimensionStage = dimensionSession.stage;
  };
  const dimensionDown = (event: PointerEvent) => {
    const hit = current().tool === 'select' ? dimensionHit(event) : undefined;
    if (hit) {
      current().onSelectDimension?.(hit.id, event.shiftKey || event.ctrlKey || event.metaKey);
      if (!isPointDimension(hit) || event.shiftKey || event.ctrlKey || event.metaKey) {
        pointers.delete(event.pointerId);
        return;
      }
    }
    if (hit)
      dimensionSession = {
        dimension: structuredClone(hit),
        stage: 'place',
        editing: true,
        initialOffset: [...hit.offset],
        grab: framePoint(
          event,
          sketchFrame(pointDimensionGeometry(current().bodies, hit).start, hit.normal),
        ),
      };
    if (!dimensionSession) {
      const picked = dimensionPick(event);
      if (!picked) return;
      const normal = camera().getWorldDirection(new THREE.Vector3()).negate().toArray() as Vec3;
      dimensionSession = {
        dimension: {
          id: uid(),
          kind: 'points',
          start: picked.anchor,
          end: picked.anchor,
          fallback: [picked.point, picked.point],
          axis: current().axis ?? 'distance',
          offset: [0, 0, 0],
          normal,
        },
        stage: 'end',
      };
      dimensionPress = {
        x: event.clientX,
        y: event.clientY,
        id: event.pointerId,
        stage: 'start',
      };
    } else {
      if (dimensionSession.stage === 'end') {
        updateDimension(event);
        const g = pointDimensionGeometry(current().bodies, dimensionSession.dimension);
        if (g.value < 0.1) return;
        // Pick a plane containing the measurement direction and facing the camera.
        const direction = unit(sub(g.end, g.start)),
          view = camera().getWorldDirection(new THREE.Vector3()).toArray() as Vec3;
        const normal = sub(view, scale(direction, dot(view, direction)));
        const eligible = [0, 1, 2]
          .filter((i) => Math.abs(direction[i]) < 1e-6)
          .sort((a, b) => Math.abs(view[b]) - Math.abs(view[a]));
        dimensionSession.dimension.normal = eligible.length
          ? axisVector((['x', 'y', 'z'] as const)[eligible[0]])
          : Math.hypot(...normal) > 1e-6
            ? unit(normal)
            : axisVector((['x', 'y', 'z'] as const)[planeAxes[workPlane()][2]]);
        dimensionSession.stage = 'place';
        dimensionPress = {
          x: event.clientX,
          y: event.clientY,
          id: event.pointerId,
          stage: 'end',
        };
      } else
        dimensionPress = {
          x: event.clientX,
          y: event.clientY,
          id: event.pointerId,
          stage: 'place',
        };
    }
    canvas.setPointerCapture(event.pointerId);
    canvas.focus({ preventScroll: true });
    updateDimension(event);
  };
  const selectableGuideAt = (event: PointerEvent) => {
    setRay(event);
    raycaster.params.Line.threshold = worldPerPixel(current().bodies[0]?.origin ?? [0, 0, 0]) * 7;
    (raycaster.params as { Line2?: { threshold: number } }).Line2 = {
      threshold: 10,
    };
    const hit = raycaster.intersectObjects(guides.children).find((h) => h.object.userData.guideId);
    const obstruction = faceAt(event)?.hit;
    return hit &&
      (!obstruction ||
        hit.object.userData.xray ||
        hit.distance <= obstruction.distance + worldPerPixel(hit.point.toArray() as Vec3) * 0.5)
      ? hit
      : undefined;
  };
  const highlightGuide = (id?: string) => {
    canvas.dataset.eraseGuide = id ?? '';
    for (const line of guides.children) {
      if (!line.userData.guideId || !(line instanceof THREE.Mesh)) continue;
      const material = line.material as THREE.Material & {
        color: THREE.Color;
        linewidth: number;
      };
      material.userData.originalColor ??= material.color.getHex();
      material.userData.originalWidth ??= material.linewidth;
      const active = line.userData.guideId === id;
      material.color.set(active ? '#b66e35' : material.userData.originalColor);
      material.linewidth = active ? 3 : material.userData.originalWidth;
    }
    render();
  };
  const linePoint = (event: PointerEvent, start: Vec3, direction: Vec3): Vec3 => {
    setRay(event);
    const d = new THREE.Vector3(...unit(direction)),
      r = raycaster.ray;
    const w = r.origin.clone().sub(new THREE.Vector3(...start)),
      rd = r.direction.dot(d),
      den = 1 - rd * rd;
    if (den < 0.005) {
      const p = screen(start),
        rect = canvas.getBoundingClientRect();
      return add(
        start,
        scale(direction, (p.y - (event.clientY - rect.top)) * worldPerPixel(start)),
      );
    }
    return add(start, scale(d.toArray() as Vec3, (w.dot(d) - w.dot(r.direction) * rd) / den));
  };
  const reference = () => heldReference ?? current().reference;
  const show = (snap?: Snap, plane: WorkPlane = workPlane(), picked?: Snap) => {
    const ref = reference();
    const hovered =
      !ref && !shiftDirection && !current().axis && current().tool !== 'measure'
        ? hoveredReference
        : undefined;
    hoverMarker.visible = !!hovered;
    if (hovered) {
      hoverMarker.position.set(...hovered.point);
      hoverMarker.material.size = 16;
    }
    marker.visible = !!snap;
    canvas.dataset.moveReference =
      current().tool === 'move' && picked ? JSON.stringify(picked.point) : '';
    canvas.dataset.snapVisible = String(!!snap);
    if (!snap) canvas.dataset.snapPoint = '';
    canvas.dataset.snapKey = snap?.key ?? '';
    if (snap) {
      canvas.dataset.snapPoint = JSON.stringify(snap.point);
      marker.position.set(...snap.point);
      marker.material.size = snap.key === 'grid' || snap.key === 'free' ? 12 : 16;
      // A constrained move can end far from the pointer. Keep the acquired
      // reference and its label at the point the user is actually aiming at.
      const p = screen(picked?.point ?? snap.point);
      hint.hidden = false;
      hint.textContent = snap.label;
      hint.style.left = `${Math.min(container.clientWidth - 170, Math.max(8, p.x + 15))}px`;
      hint.style.top = `${Math.max(65, p.y - 30)}px`;
      current().onSnap(snap.label);
    } else hint.hidden = true;
    if (hovered) {
      const p = screen(hovered.point);
      hint.hidden = false;
      hint.textContent = `${hovered.label} · Shift: viite`;
      hint.style.left = `${Math.min(container.clientWidth - 200, Math.max(8, p.x + 15))}px`;
      hint.style.top = `${Math.max(65, p.y - 30)}px`;
    }
    referenceMarker.visible = !!picked || !!ref;
    const segments: number[] = [];
    if (picked) {
      referenceMarker.position.set(...picked.point);
      referenceMarker.material.size = 16;
    } else if (ref) {
      referenceMarker.position.set(...ref.point);
      referenceMarker.material.size = 16;
      const p = [...ref.point] as Vec3;
      if (snap) p[planeAxes[plane][2]] = snap.point[planeAxes[plane][2]];
      for (const axis of planeAxes[plane].slice(0, 2)) {
        const a = [...p],
          b = [...p];
        a[axis] -= 20000;
        b[axis] += 20000;
        segments.push(...a, ...b);
      }
    }
    if (snap?.line) segments.push(...snap.line.flat());
    line.material.color.set(
      current().tool === 'move' &&
        !current().axis &&
        drag?.moveDirection &&
        !worldAxis(drag.moveDirection)
        ? '#ba409e'
        : '#4d9c88',
    );
    line.geometry.dispose();
    line.geometry = new THREE.BufferGeometry();
    line.geometry.setAttribute('position', new THREE.Float32BufferAttribute(segments, 3));
    line.computeLineDistances();
    render();
  };
  const depthTargetAt = (event: PointerEvent, source: FaceTarget) => {
    let point = nearest(event, false, (p, key) => {
      const bodyId = current().bodies.find((b) => key.startsWith(`${b.id}:`))?.id;
      return (
        !(bodyId === source.bodyId && key.endsWith(':center')) &&
        !!pointDepthSnap(source, p, bodyId)
      );
    });
    const guideCandidate = guideAt(event, [source.bodyId], (p) => !!pointDepthSnap(source, p));
    const guide =
      guideCandidate &&
      (!point ||
        snapScore(guideCandidate.distance, guideCandidate.priority) <
          snapScore(point.distance, point.priority))
        ? guideCandidate
        : undefined;
    if (guide) point = undefined;
    const edge =
      point || guide
        ? undefined
        : edgeAt(event, (p, bodyId) => !!pointDepthSnap(source, p, bodyId));
    const anchor: Snap | undefined =
      point ?? (edge ? { point: edge.point, key: edge.key, label: edge.label } : guide);
    const picked = anchor ? undefined : faceAt(event, true);
    const match = anchor
      ? pointDepthSnap(source, anchor.point)
      : picked?.face.planar &&
          Math.abs(dot(picked.target.normal, raycaster.ray.direction.toArray() as Vec3)) > 1e-5 &&
          visiblePoint(picked.target.point)
        ? faceDepthSnap(source, picked.target)
        : undefined;
    const kind = point
      ? point.key.endsWith(':center')
        ? 'center'
        : point.priority === 0
          ? 'vertex'
          : 'midpoint'
      : edge
        ? 'edge'
        : guide
          ? 'guide'
          : match && 'parallel' in match
            ? match.parallel
              ? 'plane'
              : 'point'
            : '';
    canvas.dataset.depthTarget = match
      ? (anchor?.key ?? `${picked!.target.bodyId}:${picked!.target.face}`)
      : '';
    canvas.dataset.depthKind = kind;
    hoveredReference = undefined;
    highlightEdge(edge?.edge);
    if (!match) {
      highlightFace(source);
      show();
      return;
    }
    highlightFace(picked?.target ?? source, !!picked);
    const targetPoint = anchor?.point ?? picked!.target.point;
    const label =
      anchor?.label ??
      (kind === 'plane' ? 'Tavoitepinta · sama taso' : 'Tavoitepiste · vino pinta');
    show({
      point: targetPoint,
      key: anchor?.key ?? 'depth-target',
      label: `${label} · siirtymä ${formatLength(match.distance)} mm`,
      line: [targetPoint, add(source.point, scale(unit(source.normal), match.distance))],
    });
    return match;
  };
  const clearDepthTarget = () => {
    canvas.dataset.depthTarget = '';
    canvas.dataset.depthKind = '';
    highlightEdge();
  };
  const updateExtrusion = (event: PointerEvent) => {
    const session = extrudeSession;
    if (!session) return;
    const props = current();
    if (props.extrusionLocked) {
      clearDepthTarget();
      highlightFace(session.target);
      show();
      return;
    }
    let rawDistance = session.distance;
    if (shift) {
      const snap = depthTargetAt(event, session.target);
      // Searching is explicit: empty space or the source face leaves the last
      // depth intact, rather than unexpectedly falling back to free dragging.
      if (!snap) {
        props.onSnap('Shift · Osoita kulmaa, keskipistettä, reunaa tai pintaa tavoitteeksi.');
        return;
      }
      session.distance = snap.distance;
      rawDistance = snap.distance;
    } else {
      clearDepthTarget();
      highlightFace(session.target);
      show();
      const distance =
        session.baseDistance +
        (event.clientX - session.x) * session.dx +
        (event.clientY - session.y) * session.dy;
      rawDistance = distance;
      const thickness = props.faceSpan?.depth ?? 0;
      session.distance =
        distance === session.baseDistance
          ? distance
          : snapExtrusionDistance(distance, thickness, props.gridStep, props.gridSnap);
      props.onSnap(
        props.gridSnap ? `Kokonaismitta · ${props.gridStep} mm ruudukko` : 'Vapaa syvyys',
      );
    }
    props.onGesture({ type: 'extrude', distance: session.distance, rawDistance });
  };
  const snap = (raw: Vec3, plane: WorkPlane, anchor?: Vec3, inference?: Vec3) => {
    const props = current();
    lastSnap = snapPoint(
      raw,
      props.bodies,
      worldPerPixel(raw) * 14,
      lastSnap,
      props.tool === 'move' ? props.axis : undefined,
      anchor,
      props.gridSnap,
      {
        plane,
        gridStep: props.gridStep,
        meshes: props.meshes,
        guides: props.guides,
        reference: reference(),
        inferenceOrigin: inference,
        excludeId: props.tool === 'move' && !props.copyMove ? props.selected : undefined,
        excludeIds: props.tool === 'move' && !props.copyMove ? props.selectedIds : undefined,
        projectGuides: props.tool === 'move',
        forceDirection: shift && !reference() && ['move', 'pen', 'rectangle'].includes(props.tool),
      },
    );
    show(lastSnap, plane);
    return lastSnap.point;
  };
  let displayState = current().modelDisplay;
  let previousFaceTarget: FaceTarget | undefined;
  const movePreview = () => {
    if (current().tool !== 'move' || !drag) return;
    if (!current().axis && current().dimensionLocks?.has('length') && current().preview) {
      const end = add(drag.start, sub(current().preview!.origin, drag.origin));
      if (canvas.dataset.moveEnd !== JSON.stringify(end)) {
        canvas.dataset.moveEnd = JSON.stringify(end);
        show({
          point: end,
          key: 'move-distance',
          label: 'Reunan suunta · Annettu mitta',
          line: [drag.start, end],
        });
        showMoveAxis(drag.moveDirection ?? shiftDirection, drag.start, end);
      }
    }
  };
  const sync = () => {
    markups.sync();
    const command = current().markupCommand;
    if (command && command.id !== markupCommandId) {
      markupCommandId = command.id;
      markups.command(command.action);
    }
    canvas.style.cursor =
      current().paintPick || ['pen', 'measure', 'rectangle', 'circle'].includes(current().tool)
        ? 'crosshair'
        : '';
    if (displayState !== current().modelDisplay) {
      displayState = current().modelDisplay;
      clearSelectionBox();
      highlightFace();
      highlightEdge();
      current().onMoveHover?.(undefined);
      current().onSelectionHover?.(undefined);
    }
    if (current().tool !== 'move' || !drag) showMoveAxis();
    else movePreview();
    if (current().tool !== 'detail') {
      detailHover.visible = false;
      detailSelected.visible = false;
    }
    if (externalReference !== current().reference) {
      externalReference = current().reference;
      if (!externalReference) heldReference = undefined;
      show(lastSnap);
    }
    if (epoch !== current().epoch || tool !== current().tool) {
      current().onSelectionHover?.(undefined);
      clearSelectionBox();
      epoch = current().epoch;
      tool = current().tool;
      previousFaceTarget = undefined;
      drag = undefined;
      showMoveAxis();
      scaleDrag = undefined;
      rotationDrag = undefined;
      canvas.dataset.rotationTarget = '';
      offsetSession = undefined;
      detailSession = undefined;
      canvas.dataset.detailDragging = '';
      extrudeSession = undefined;
      shapeSession = undefined;
      canvas.dataset.depthTarget = '';
      canvas.dataset.depthKind = '';
      measureSession = undefined;
      measureShiftPending = false;
      dimensionSession = undefined;
      dimensionPress = undefined;
      canvas.dataset.dimensionStage = '';
      canvas.dataset.moveGrab = '';
      canvas.dataset.moveSnap = '';
      canvas.dataset.moveEnd = '';
      canvas.dataset.moveAxis = '';
      canvas.dataset.moveDirection = '';
      penPressPoint = undefined;
      penPointerOffset = undefined;
      lastSnap = undefined;
      heldReference = undefined;
      acquired = undefined;
      hoveredReference = undefined;
      shiftDirection = undefined;
      penShiftPending = false;
      drawingPlane = current().sketchFrame;
      drawingTarget = current().sketchTarget;
      lastPenPoint = undefined;
      previousPenCount = current().penPoints.length;
      current().onConstraint(undefined);
      highlightFace();
      highlightEdge();
      highlightBoundary();
      highlightGuide();
      pointers.clear();
      blocked = false;
      show();
      if (selectionPointerInside && lastEvent && tool === 'pen') updatePen(lastEvent);
      if (
        selectionPointerInside &&
        lastEvent &&
        tool === 'measure' &&
        current().measureMode === 'free'
      )
        sketchStartAt(lastEvent);
    }
    if (current().tool === 'offset' && current().faceTarget && !offsetSession)
      startOffset(current().faceTarget!);
    if (previousFaceTarget !== current().faceTarget) {
      previousFaceTarget = current().faceTarget;
      if (['extrude', 'offset'].includes(current().tool)) highlightFace(previousFaceTarget);
    }
    if (current().guidePreview && !measureSession)
      measureSession = {
        anchor: current().guidePreview!.anchor,
        plane: current().guidePreview!.plane,
        direction: current().guidePreview!.direction,
        edgeLength: current().guidePreview!.offset ? current().guidePreview!.length : undefined,
        editing: !!current().selectedGuideId,
      };
    if (current().measureStart && !measureSession) {
      const start = current().measureStart!;
      measureSession = { ...start, end: resolveAnchor(current().bodies, start.anchor) };
      measureShiftPending = shift && !current().axis;
    }
    if (previousPenCount !== current().penPoints.length) {
      penPointerOffset = undefined;
      if (previousPenCount > 0) penShiftPending = false;
      previousPenCount = current().penPoints.length;
      shiftDirection = undefined;
      lastPenPoint = current().penPoints.at(-1);
      if (drawingPlane && lastPenPoint) drawingPlane = { ...drawingPlane, origin: lastPenPoint };
      lastSnap = undefined;
      current().onConstraint(current().axis ? axisVector(current().axis!) : undefined);
    }
    if (previousAxis !== current().axis) {
      penPointerOffset = undefined;
      if (drag) drag.pointerOffset = undefined;
      if (measureSession) measureSession.pointerOffset = undefined;
      if (shapeSession) shapeSession.pointerOffset = undefined;
      previousAxis = current().axis;
      shiftDirection = undefined;
      penShiftPending = false;
      lastSnap = undefined;
      current().onConstraint(
        current().tool === 'pen' && previousAxis ? axisVector(previousAxis) : undefined,
      );
      if (lastEvent && ['rectangle', 'circle'].includes(current().tool)) {
        if (shapeSession) {
          const normal = previousAxis
            ? axisVector(previousAxis)
            : (drawingTarget?.normal ?? ([0, 0, 1] as Vec3));
          const frame = sketchFrame(shapeSession.start, normal);
          drawingPlane = shapeSession.sketch = frame;
          const target =
            drawingTarget && Math.abs(Math.abs(dot(normal, drawingTarget.normal)) - 1) < 1e-5
              ? drawingTarget
              : undefined;
          current().onSketchPlane(frame, target);
        }
        move(lastEvent);
      }
      if (lastEvent) {
        if (current().tool === 'move' && drag) move(lastEvent);
        if (current().tool === 'pen') updatePen(lastEvent);
        else if (dimensionSession) updateDimension(lastEvent);
        else if (current().tool === 'measure' && measureSession) updateMeasure(lastEvent);
      }
    }
    if (current().tool === 'detail') {
      if (detailSession?.started) showDetailSize();
      else highlightDetail(lastEvent ? detailEdgeAt(lastEvent) : undefined);
    }
    if (previousConstraintReset !== current().constraintReset) {
      previousConstraintReset = current().constraintReset;
      shiftDirection = undefined;
      penShiftPending = false;
      measureShiftPending = false;
      lastSnap = undefined;
      current().onConstraint(undefined);
      if (lastEvent && current().tool === 'pen') updatePen(lastEvent);
      if (lastEvent && measureSession) updateMeasure(lastEvent);
    }
  };
  const updatePen = (event: PointerEvent): Vec3 | undefined => {
    const props = current(),
      start = props.penPoints.at(-1);
    if (!start) {
      const picked = sketchStartAt(event);
      if (!picked) return;
      highlightFace(picked.target, true);
      props.onPenHover(picked.point);
      lastPenPoint = picked.point;
      return picked.point;
    }
    // An edge belongs to two faces. Resolve the intended face from this part's
    // surface/boundary before an unrelated guide can influence the drawing plane.
    if (props.penPoints.length === 1 && drawingTarget && !shiftDirection && !props.penRotation) {
      const targetId = drawingTarget.bodyId;
      const hit = faceAt(event);
      const sourcePoint = nearest(
        event,
        false,
        (point, key) => key.startsWith(`${targetId}:`) && Math.hypot(...sub(point, start)) > 1e-6,
        true,
      );
      const sourceEdge = sourcePoint
        ? undefined
        : edgeAt(event, (point, id) => id === targetId && Math.hypot(...sub(point, start)) > 1e-6);
      const through =
        sourcePoint?.point ??
        sourceEdge?.point ??
        (hit?.target.bodyId === targetId ? hit.target.point : undefined);
      const mesh = props.meshes.find((m) => m.id === targetId);
      if (through && mesh) {
        setRay(event);
        const face = contextualFace(
          mesh,
          start,
          raycaster.ray.direction.clone().negate().toArray() as Vec3,
          through,
        );
        if (
          face &&
          face.ref !== drawingTarget.face &&
          (!props.axis || Math.abs(dot(face.normal, axisVector(props.axis))) < 1e-6)
        ) {
          drawingTarget = { bodyId: mesh.id, face: face.ref, normal: face.normal, point: start };
          drawingPlane = sketchFrame(start, face.normal);
          canvas.dataset.sketchPlane = JSON.stringify(face.normal);
          props.onSketchPlane(drawingPlane, drawingTarget);
          highlightFace(drawingTarget, true);
        }
      }
    }
    const found = penReferenceAt(event, start);
    if (props.penRotation) {
      const rotation = props.penRotation;
      const raw = framePoint(event, rotation.frame);
      if (!raw) return lastPenPoint;
      const turning = rotation.choosing && !rotation.exact && !event.shiftKey;
      const angle = turning ? penAngle(rotation.frame, raw) : rotation.angle;
      if (turning) props.onPenAngle(angle);
      const direction = penAngleDirection({ ...rotation, angle });
      const boundary =
        !turning && (!event.shiftKey || found)
          ? penBoundaryAt(event, start, direction, event.shiftKey ? found?.point : undefined)
          : undefined;
      const picked = boundary ?? (event.shiftKey ? found : undefined);
      let distance = turning
        ? Math.hypot(...sub(raw, start))
        : dot(sub(picked?.point ?? linePoint(event, start, direction), start), direction);
      const rawPoint = add(start, scale(direction, distance));
      if (!picked && props.gridSnap)
        distance = Math.round(distance / props.gridStep) * props.gridStep;
      const point = add(start, scale(direction, distance));
      show({
        point,
        key: 'pen-angle',
        label: `${angle}°${picked ? ` · ${picked.label} · Pituus poimittu` : ' · R: kierrä suuntaa'}`,
        line: [start, point],
      });
      if (picked) {
        referenceMarker.visible = true;
        referenceMarker.position.set(...picked.point);
        render();
      }
      props.onPenHover(point, rawPoint);
      lastPenPoint = point;
      return point;
    }
    // A camera turn can put the original plane edge-on. Intersecting that
    // plane then freezes the pointer or sends it far away. Free drawing uses
    // a camera-facing plane through the last vertex until that plane is usable.
    let frame = drawingPlane;
    if (frame) {
      setRay(event);
      if (Math.abs(dot(raycaster.ray.direction.toArray() as Vec3, frame.normal)) < 0.05)
        frame = sketchFrame(
          start,
          axisVector((['x', 'y', 'z'] as const)[planeAxes[workPlane()][2]]),
        );
    }
    // Shift may be pressed before there is a direction to capture. In that case
    // acquire the first nonzero drawing direction, then keep it independent of
    // whichever off-axis reference the pointer visits afterwards.
    if (penShiftPending && !props.axis) {
      const raw = frame ? framePoint(event, frame) : planePoint(event, workPlane(), start);
      if (raw) {
        const point = frame
          ? frameSnap(raw, frame, start, event)
          : snap(raw, workPlane(), undefined, start);
        const delta = sub(point, start);
        if (Math.hypot(...delta) > 0.01) {
          shiftDirection = unit(delta);
          penShiftPending = false;
          props.onConstraint(shiftDirection);
        }
      }
    }
    const direction = props.axis ? axisVector(props.axis) : shiftDirection;
    if (start && direction) {
      const boundary =
        !shift || found
          ? penBoundaryAt(event, start, direction, shift ? found?.point : undefined)
          : undefined;
      const pickedReference = boundary ?? found;
      const picked = pickedReference?.point;
      let point = picked
        ? projectOnLine(picked, start, direction)
        : linePoint(event, start, direction);
      if (!picked && penPointerOffset)
        point = add(point, scale(direction, dot(penPointerOffset, direction)));
      const rawPoint = point;
      if (!picked && props.gridSnap)
        point = add(
          start,
          scale(
            direction,
            Math.round(dot(sub(point, start), direction) / props.gridStep) * props.gridStep,
          ),
        );
      show({
        point,
        key: 'constraint',
        label: `${props.axis ? props.axis.toUpperCase() : 'Suunta lukittu'} · ${picked ? `${pickedReference!.label} · Pituus poimittu` : 'Poimi pituus pisteestä tai reunasta'}`,
        line: [start, point],
      });
      if (picked) {
        referenceMarker.visible = true;
        referenceMarker.position.set(...picked);
        referenceMarker.material.size = 16;
        render();
      }
      if (!picked) point = rememberLine(start, point, event, rawPoint, 'axis');
      props.onPenHover(point, rawPoint);
      lastPenPoint = point;
      return point;
    }
    // Exact geometry anchors are not projected onto an old sketch plane.
    // Projection is only intentional while Shift or an explicit axis is held.
    if (found) {
      show(found);
      const raw =
        Math.hypot(...sub(found.point, start)) < 1e-8 && frame
          ? framePoint(event, frame)
          : undefined;
      props.onPenHover(found.point, raw ?? found.point);
      lastPenPoint = found.point;
      return found.point;
    }
    if (frame) {
      let raw = framePoint(event, frame);
      if (!raw) return;
      if (penPointerOffset) raw = add(raw, penPointerOffset);
      const point = frameSnap(raw, frame, start, event);
      props.onPenHover(point, raw);
      lastPenPoint = point;
      return point;
    }
    const plane = workPlane();
    let raw = planePoint(event, plane, start ?? [0, 0, 0]);
    if (!raw) return;
    if (penPointerOffset) raw = add(raw, penPointerOffset);
    const point = rememberLine(start, snap(raw, plane, undefined, start), event, raw);
    props.onPenHover(point, raw);
    lastPenPoint = point;
    return point;
  };
  const updateMeasure = (event: PointerEvent) => {
    if (!measureSession) return;
    const props = current(),
      start = resolveAnchor(props.bodies, measureSession.anchor);
    if (!start) return;
    let plane = measureSession.plane;
    const axis = props.axis ? axisVector(props.axis) : undefined;
    const existing = props.guidePreview;
    const base = add(start, existing?.offset ?? [0, 0, 0]);
    const isEdge = props.measureMode === 'guide' && measureSession.edgeLength !== undefined;
    if (props.freeRotate && existing) {
      const pivot = guidePoints(props.bodies, existing)?.[0];
      if (!pivot) return;
      const frame = (measureSession.rotationFrame ??= sketchFrame(
        pivot,
        guidePlaneNormal(existing),
      ));
      const raw = framePoint(event, frame);
      if (!raw) return;
      const uv = toUV(raw, frame);
      if (Math.hypot(...uv) < 0.01) return;
      const degrees = (Math.atan2(uv[1], uv[0]) * 180) / Math.PI;
      const angle = props.guideRotationStep
        ? Math.round(degrees / props.guideRotationStep) * props.guideRotationStep
        : degrees;
      const radians = (angle * Math.PI) / 180;
      const end = fromUV(
        [Math.cos(radians) * existing.length, Math.sin(radians) * existing.length],
        frame,
      );
      const direction = unit(sub(end, pivot));
      measureSession.end = end;
      show(
        {
          point: end,
          key: 'guide-rotation',
          label: `Kierto ${formatLength((angle + 360) % 360)}°${props.guideRotationStep ? ' · 22,5° askel' : ' · vapaa'} · Napsauta tai Enter`,
          line: [pivot, end],
        },
        plane,
      );
      props.onGesture({
        type: 'measure',
        anchor: measureSession.anchor,
        end,
        plane,
        freeAngle: true,
        direction,
        offset: existing.offset,
        edgeLength: existing.length,
      });
      return;
    }
    if (props.measureMode === 'free' && !props.freeRotate) {
      if (measureShiftPending && !axis) {
        const raw = measureSession.frame
          ? framePoint(event, measureSession.frame)
          : planePoint(event, plane, start);
        if (raw) {
          const normal = axisVector((['x', 'y', 'z'] as const)[planeAxes[plane][2]]);
          const first = frameSnap(
            raw,
            measureSession.frame ?? sketchFrame(start, normal),
            undefined,
            event,
          );
          const delta = sub(first, start);
          if (Math.hypot(...delta) > 0.01) {
            shiftDirection = unit(delta);
            measureShiftPending = false;
            props.onConstraint(shiftDirection);
          }
        }
      }
      const direction = axis ?? shiftDirection;
      if (direction) {
        // The reference may be anywhere in 3D. Only its coordinate along
        // the held direction is used; never attach the endpoint to the
        // off-axis source anchor or round its projected distance to the grid.
        const target = measureTargetAt(event, () => true);
        let projected = target
          ? projectOnLine(target.point, start, direction)
          : linePoint(event, start, direction);
        if (!target && measureSession.pointerOffset)
          projected = add(
            projected,
            scale(direction, dot(measureSession.pointerOffset, direction)),
          );
        const distance = dot(sub(projected, start), direction);
        let end = target
          ? projected
          : add(start, scale(direction, gridLength(distance, props.gridStep, props.gridSnap)));
        measureSession.end = end;
        show(
          {
            point: end,
            key: 'measure-constraint',
            label: `${props.axis ? props.axis.toUpperCase() : 'Suunta lukittu'} · ${target ? `${target.label} · Pituus poimittu` : 'Poimi pituus pisteestä tai reunasta'}`,
            line: target ? [end, target.point] : [start, end],
          },
          plane,
        );
        if (target) {
          referenceMarker.visible = true;
          referenceMarker.position.set(...target.point);
          referenceMarker.material.size = 16;
          render();
        }
        if (!target) end = rememberLine(start, end, event, projected, 'axis');
        measureSession.end = end;
        props.onGesture({
          type: 'measure',
          anchor: measureSession.anchor,
          end,
          plane,
          freeAngle: true,
          direction: distance < 0 ? scale(direction, -1) : direction,
          endAnchor: target
            ? Math.hypot(...sub(end, target.point)) < 1e-6
              ? target.anchor
              : { point: end }
            : undefined,
        });
        return;
      }
    }
    if (isEdge && !props.freeRotate) {
      const direction = existing?.direction ?? measureSession.direction;
      if (!direction) return;
      const screenStart = measureSession.pointerStart;
      if (
        !axis &&
        !measureSession.surfaceChosen &&
        screenStart &&
        Math.hypot(event.clientX - screenStart[0], event.clientY - screenStart[1]) > 4
      ) {
        // Choose an edge's working face from the *unrounded screen motion*.
        // Both adjacent faces are valid; the most camera-facing one alone
        // cannot tell whether the user means across the top or down the side.
        const adjacent = measureSession.adjacent ?? [];
        const a = screen(start),
          length = worldPerPixel(start) * 100;
        const candidates = adjacent.map((face) => {
          const b = screen(add(start, scale(unit(cross(direction, face.normal)), length)));
          return [b.x - a.x, b.y - a.y] as [number, number];
        });
        const chosen = directionFromScreen(
          [event.clientX - screenStart[0], event.clientY - screenStart[1]],
          candidates,
        );
        if (chosen !== undefined) {
          const face = adjacent[chosen];
          measureSession.frame = sketchFrame(start, face.normal);
          measureSession.plane = plane = normalPlane(face.normal);
          measureSession.surfaceChosen = true;
        }
        const hit = faceAt(event, true);
        const view = camera().getWorldDirection(new THREE.Vector3()).toArray() as Vec3;
        if (
          !measureSession.surfaceChosen &&
          hit?.face.planar &&
          Math.abs(dot(hit.face.normal, view)) >=
            0.5 * Math.abs(dot(measureSession.frame?.normal ?? hit.face.normal, view)) &&
          Math.abs(dot(sub(start, hit.face.center), hit.face.normal)) < 1e-5 &&
          Math.abs(dot(direction, hit.face.normal)) < 1e-5
        ) {
          measureSession.frame = sketchFrame(start, hit.face.normal);
          measureSession.plane = plane = normalPlane(hit.face.normal);
          measureSession.surfaceChosen = true;
        }
      }
      let raw = axis
        ? linePoint(event, start, axis)
        : measureSession.frame
          ? framePoint(event, measureSession.frame)
          : planePoint(event, plane, start);
      if (!raw) return;
      const normal =
        measureSession.frame?.normal ?? axisVector((['x', 'y', 'z'] as const)[planeAxes[plane][2]]);
      if (measureSession.pointerOffset)
        raw = add(
          raw,
          axis
            ? scale(axis, dot(measureSession.pointerOffset, axis))
            : measureSession.pointerOffset,
        );
      // An offset guide already has a fixed plane/direction. Sample the visible
      // reference in 3D, then transfer only its offset into that plane. A floor
      // center must remain available when the source edge is on top of a wall.
      const target = measureTargetAt(event, () => true);
      const unsnapped = raw;
      let snapKey = 'edge-offset';
      if (target)
        raw = axis
          ? projectOnLine(target.point, start, axis)
          : sub(target.point, scale(normal, dot(sub(target.point, start), normal)));
      else if (!axis && measureSession.frame) raw = frameSnap(raw, measureSession.frame);
      if (!axis && measureSession.frame && !target) snapKey = canvas.dataset.snapKey ?? '';
      let offset = axis ? sub(raw, start) : sub(raw, projectOnLine(raw, start, direction));
      const rawOffset = axis
        ? sub(unsnapped, start)
        : sub(unsnapped, projectOnLine(unsnapped, start, direction));
      if (axis && props.gridSnap && !target)
        offset = scale(axis, Math.round(dot(offset, axis) / props.gridStep) * props.gridStep);
      let end = add(start, offset);
      const offsetNormal = cross(direction, offset);
      if (Math.hypot(...offsetNormal) > 1e-8) plane = normalPlane(offsetNormal);
      show(
        {
          point: target?.point ?? end,
          key: target?.key ?? 'edge-offset',
          label:
            target?.label ??
            (axis
              ? `${props.axis!.toUpperCase()} · Siirtosuunta lukittu`
              : 'Reunan suuntainen apuviiva'),
          line:
            target && Math.abs(dot(sub(target.point, start), normal)) > 1e-5
              ? [end, target.point]
              : [start, end],
        },
        plane,
      );
      if (!target) {
        end = rememberLine(start, end, event, unsnapped, snapKey);
        offset = sub(end, start);
      }
      measureSession.end = end;
      props.onGesture({
        type: 'measure',
        anchor: measureSession.anchor,
        end,
        plane,
        freeAngle: false,
        direction,
        offset,
        offsetDirection:
          Math.hypot(...offset) > 1e-8
            ? unit(offset)
            : Math.hypot(...rawOffset) > 1e-8
              ? unit(rawOffset)
              : undefined,
        edgeLength: measureSession.edgeLength,
      });
      return;
    }
    if (axis && !isEdge) plane = planeForDirection(axis, plane);
    const target = measureTargetAt(
      event,
      (point) =>
        (props.measureMode === 'free' ||
          Math.abs(point[planeAxes[plane][2]] - start[planeAxes[plane][2]]) < 1e-5) &&
        (!axis || Math.hypot(...sub(point, projectOnLine(point, start, axis))) < 1e-5),
    );
    let raw =
      target?.point ??
      (axis && !isEdge
        ? linePoint(event, start, axis)
        : props.measureMode === 'free' && measureSession.frame
          ? framePoint(event, measureSession.frame)
          : planePoint(event, plane, base));
    if (!raw) return;
    if (!target && measureSession.pointerOffset)
      raw = add(
        raw,
        axis ? scale(axis, dot(measureSession.pointerOffset, axis)) : measureSession.pointerOffset,
      );
    const normal = axisVector((['x', 'y', 'z'] as const)[planeAxes[plane][2]]);
    let end =
      target?.point ??
      (axis
        ? add(
            start,
            scale(axis, gridLength(dot(sub(raw, start), axis), props.gridStep, props.gridSnap)),
          )
        : frameSnap(
            raw,
            props.measureMode === 'free' && measureSession.frame
              ? measureSession.frame
              : sketchFrame(start, normal),
            undefined,
            event,
          ));
    if (target) show(target, plane);
    else if (axis)
      show(
        {
          point: end,
          key: 'axis',
          label: `${props.axis!.toUpperCase()} · Siirtosuunta lukittu`,
        },
        plane,
      );
    const from = props.freeRotate ? base : start;
    if (!target && !props.freeRotate) end = rememberLine(from, end, event, raw);
    measureSession.end = end;
    const direction =
      (!isEdge && axis && (dot(sub(raw, from), axis) < 0 ? scale(axis, -1) : axis)) ||
      (props.measureMode === 'free' ? unit(sub(target ? end : raw, from)) : undefined) ||
      guideDirection(
        plane,
        angleBetween(
          from,
          target ? end : raw,
          plane,
          !!target || props.freeRotate || shift || props.measureMode === 'free',
        ),
      );
    props.onGesture({
      type: 'measure',
      anchor: measureSession.anchor,
      end,
      plane,
      freeAngle: shift || props.freeRotate,
      endAnchor: target?.anchor,
      direction,
      edgeLength: measureSession.edgeLength,
    });
  };
  const scaleHandleAt = (event: PointerEvent) => {
    const s = current().scaling;
    if (!s || s.picking) return;
    const rect = canvas.getBoundingClientRect(),
      x = event.clientX - rect.left,
      y = event.clientY - rect.top;
    return scaleHandles(s, current().bodies)
      .map((handle) => {
        const p = screen(handle.point);
        return { ...handle, z: p.z, distance: Math.hypot(x - p.x, y - p.y) };
      })
      .filter((h) => Math.abs(h.z) <= 1 && h.distance < (event.pointerType === 'touch' ? 20 : 13))
      .sort((a, b) => a.distance - b.distance || a.z - b.z)[0];
  };
  const updateScale = (event: PointerEvent) => {
    if (!scaleDrag) return;
    const d = scaleDrag;
    const factor = Number(
      Math.min(
        1000,
        Math.max(
          0.001,
          d.initial *
            (1 + ((event.clientX - d.x) * d.dx + (event.clientY - d.y) * d.dy) / d.denominator),
        ),
      ).toFixed(6),
    );
    current().onScaleChange({ mode: d.mode, factors: factorsFor(d.mode, factor) });
  };
  const rotationHandleAt = (event: PointerEvent) => {
    const rotation = current().rotation;
    if (!rotation || rotation.picking || rotationGripAt(event)) return;
    const rect = canvas.getBoundingClientRect(),
      x = event.clientX - rect.left,
      y = event.clientY - rect.top;
    return rotationHandles(
      rotation,
      current().bodies,
      viewHandleRadius(
        camera(),
        rotation.pivot,
        canvas.clientHeight,
        rotationRadius(current().bodies.filter((b) => rotation.ids.includes(b.id))),
      ),
    )
      .flatMap((handle) =>
        handle.points.slice(1).map((point, i) => {
          const a = screen(handle.points[i]),
            b = screen(point),
            dx = b.x - a.x,
            dy = b.y - a.y;
          const t = Math.max(
            0,
            Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)),
          );
          return {
            ...handle,
            point: add(handle.points[i], scale(sub(point, handle.points[i]), t)),
            distance: Math.hypot(x - a.x - t * dx, y - a.y - t * dy),
          };
        }),
      )
      .filter((h) => h.distance < 11)
      .sort((a, b) => a.distance - b.distance)[0];
  };
  const resolveRotationGrip = createRotationGripResolver();
  const rotationPivotAt = (event: PointerEvent): Snap | undefined => {
    const rotation = current().rotation;
    const accepts = (point: Vec3) =>
      rotation?.picking !== 'grip' || !!rotationDirection(point, rotation.pivot, rotation.axis);
    const snapped = referenceAt(event, accepts);
    if (snapped) return snapped;
    highlightEdge();
    const hit = faceAt(event, true);
    const point =
      hit?.target.point ??
      (rotation
        ? framePoint(event, sketchFrame(rotation.pivot, rotation.axis))
        : planePoint(event, workPlane(), [0, 0, 0]));
    return point && accepts(point)
      ? { point, key: 'free', label: hit ? 'Pinta' : 'Kiertotaso' }
      : undefined;
  };
  const rotationPoint = (event: PointerEvent) => rotationPivotAt(event)?.point;
  const rotationGripAt = (event: PointerEvent) => {
    const props = current(),
      rotation = props.rotation;
    if (!rotation || rotation.picking) return;
    const grip = resolveRotationGrip(rotation, props.bodies, props.meshes),
      point = rotatePoint(grip, rotation.pivot, rotation.axis, rotation.angle),
      p = screen(point),
      rect = canvas.getBoundingClientRect();
    if (
      Math.abs(p.z) <= 1 &&
      Math.hypot(p.x - event.clientX + rect.left, p.y - event.clientY + rect.top) <=
        snapRadius(event, 'point')
    )
      return { point, key: 'rotation-grip', label: 'Kiinnityspiste', bodyId: undefined };
  };
  const rotationSourceAt = (event: PointerEvent) => {
    const rotation = current().rotation;
    if (!rotation || rotation.picking) return;
    const grip = rotationGripAt(event);
    if (grip) return grip;
    if (Math.abs(rotation.angle) > 1e-8) return;
    return moveSnapAt(event, true, {
      accepts: (point) => !!rotationDirection(point, rotation.pivot, rotation.axis),
    });
  };
  const startRotationDrag = (event: PointerEvent, point: Vec3, axis: Vec3, radius: number) => {
    const props = current(),
      rotation = props.rotation!;
    const pivot = rotation.pivot,
      reference = rotationDirection(point, pivot, axis);
    if (!reference) return;
    const grip = resolveRotationGrip({ ...rotation, axis }, props.bodies, props.meshes),
      gripDirection = rotationDirection(grip, pivot, axis)!;
    const tangent = cross(axis, reference),
      a = screen(point),
      b = screen(add(point, scale(tangent, radius)));
    const pixelsPerRadian = Math.max(20, Math.hypot(b.x - a.x, b.y - a.y));
    setRay(event);
    rotationDrag = {
      pivot,
      axis,
      reference,
      gripDirection,
      initial: rotation.angle,
      total: 0,
      last: 0,
      x: event.clientX,
      y: event.clientY,
      tangentX: (b.x - a.x) / pixelsPerRadian,
      tangentY: (b.y - a.y) / pixelsPerRadian,
      pixelsPerRadian,
      edgeOn: Math.abs(dot(raycaster.ray.direction.toArray() as Vec3, axis)) < 0.08,
    };
    props.onRotationAxis(axis);
    props.onStart();
    highlightFace();
    show();
    drag = {
      start: pivot,
      origin: pivot,
      screenX: event.clientX,
      screenY: event.clientY,
      height: 0,
      plane: 'XY',
      second: false,
      movingIds: rotation.ids,
    };
    canvas.setPointerCapture(event.pointerId);
  };
  const updateRotation = (event: PointerEvent) => {
    const active = rotationDrag;
    if (!active) return;
    // Shift frees the angle detents, not exact reference picking. The selected
    // attachment must still align to a pointed guide/corner in either mode.
    const snapped = moveSnapAt(event, false, {
      accepts: (p) => !!rotationDirection(p, active.pivot, active.axis),
      surfaceCenters: true,
    });
    let angle: number;
    if (active.edgeOn)
      angle =
        active.initial +
        ((((event.clientX - active.x) * active.tangentX +
          (event.clientY - active.y) * active.tangentY) /
          active.pixelsPerRadian) *
          180) /
          Math.PI;
    else {
      const point = framePoint(event, sketchFrame(active.pivot, active.axis));
      const direction = point && rotationDirection(point, active.pivot, active.axis);
      if (!direction) return;
      const raw = rotationReferenceAngle(active.reference, direction, active.axis);
      active.total += ((raw - active.last + 540) % 360) - 180;
      active.last = raw;
      angle = active.initial + active.total;
    }
    if (snapped) {
      // The ring/click location only controls the drag delta. Exact alignment always
      // follows the independently chosen point on the part, in original coordinates.
      const target = rotationReferenceAngle(
        active.gripDirection,
        rotationDirection(snapped.point, active.pivot, active.axis)!,
        active.axis,
      );
      angle = target + Math.round((angle - target) / 360) * 360;
    }
    canvas.dataset.rotationTarget = snapped?.key ?? '';
    show(
      snapped
        ? {
            ...snapped,
            label: `${snapped.label} · kiinnityspisteen suunta`,
            line: [active.pivot, snapped.point],
          }
        : undefined,
    );
    if (!snapped) highlightEdge();
    current().onRotationAngle(snapped ? angle : rotationAngle(angle, shift));
  };
  let contextStart: { x: number; y: number } | undefined;
  const contextEvent = (event: MouseEvent) => event.preventDefault();
  const pickCandidatesAt = (event: PointerEvent) => {
    setRay(event);
    const seen = new Set<string>();
    return intersectModel(raycaster, bodies, 'selection').flatMap((hit) => {
      const id = hit.object.userData.id as string | undefined;
      const props = current();
      if (
        (!(hit.object instanceof THREE.Mesh) && !hit.object.userData.wireOnly) ||
        !id ||
        seen.has(id) ||
        (props.editingBodyId && id !== props.editingBodyId) ||
        (props.scopeIds && !props.scopeIds.includes(id))
      )
        return [];
      seen.add(id);
      const mesh = props.meshes.find((m) => m.id === id);
      const index = (hit.faceIndex ?? 0) * 3;
      return [
        {
          bodyId: id,
          face: mesh?.faces.find((f) => index >= f.start && index < f.start + f.count)?.ref,
        },
      ];
    });
  };
  let pickingOther = false;
  let openingPress: { id?: string; x: number; y: number; pointer: number } | undefined;
  const down = (event: PointerEvent) => {
    pickingOther = false;
    if (event.button === 2) contextStart = { x: event.clientX, y: event.clientY };
    lastEvent = event;
    sync();
    if (event.button !== 0) {
      emptySelectionClicks = 0;
      return;
    }
    pointers.add(event.pointerId);
    if (pointers.size > 1) {
      clearSelectionBox();
      cancelDetailDrag();
      if (dimensionSession) {
        dimensionSession = undefined;
        dimensionPress = undefined;
        current().onDimensionPreview(undefined);
      }
      emptySelectionClicks = 0;
      drag = undefined;
      extrudeSession = undefined;
      shapeSession = undefined;
      scaleDrag = undefined;
      rotationDrag = undefined;
      canvas.dataset.rotationTarget = '';
      blocked = true;
      show();
      return;
    }
    const props = current();
    if (props.busy || props.modalOpen) return;
    if (props.objectPick) {
      const hit = faceAt(event, true),
        wire = wireAt(event);
      const id = hit?.target.bodyId ?? wire?.object.userData.id;
      if (id) props.objectPick(id);
      canvas.focus({ preventScroll: true });
      return;
    }
    if (props.axisPicker) {
      if (props.axisPicker.mode === 'edge') {
        const edge = edgeAt(
          event,
          () => true,
          (e) => !e.curve && !e.edge.circle,
        );
        if (edge) props.axisPicker.onPick(edge.point, edge.direction);
        else props.onSnap('Valitse suora reuna kiertoakseliksi.');
      } else {
        const point = referenceAt(event)?.point ?? faceAt(event, true)?.target.point;
        if (point) props.axisPicker.onPick(point);
      }
      canvas.focus({ preventScroll: true });
      return;
    }
    if (props.lightEditing?.aiming) {
      const point = referenceAt(event)?.point ?? faceAt(event, true)?.target.point;
      if (point) props.lightEditing.onAim(point, true);
      canvas.focus({ preventScroll: true });
      return;
    }
    if (props.animation?.picking) {
      const hit = motionHit(event);
      if (hit) props.animation.onPick(hit.point);
      canvas.focus({ preventScroll: true });
      return;
    }
    if (props.motion) {
      const hit = motionHit(event);
      if (hit) props.motion.onPick(hit);
      canvas.focus({ preventScroll: true });
      return;
    }
    if (props.opening) {
      openingPress = {
        id: faceAt(event)?.target.bodyId,
        x: event.clientX,
        y: event.clientY,
        pointer: event.pointerId,
      };
      canvas.focus({ preventScroll: true });
      canvas.setPointerCapture(event.pointerId);
      return;
    }
    if (markups.down(event)) {
      // Placement can focus the text editor before the browser's default mousedown.
      // Preserve that focus; the markup controller focuses the canvas itself when drawing.
      event.preventDefault();
      pointers.delete(event.pointerId);
      return;
    }
    if (props.pickOthers) {
      // Opening on pointerdown must suppress the canvas default focus, which
      // otherwise steals keyboard focus back from the newly mounted picker.
      event.preventDefault();
      pickingOther = true;
      props.onPickCandidates?.({
        x: event.clientX,
        y: event.clientY,
        candidates: pickCandidatesAt(event),
      });
      pointers.delete(event.pointerId);
      return;
    }
    if (props.tool === 'navigate') return;
    // Idle tools share selection; active drawing, reference acquisition and
    // face gestures keep their own modifiers and empty-space semantics.
    const selectionTool =
      ['move', 'rotate', 'scale', 'offset', 'detail', 'erase', 'paint', 'boolean'].includes(
        props.tool,
      ) ||
      (props.tool === 'measure' && props.measureMode === 'guide');
    if (
      selectionTool &&
      !drag &&
      !offsetSession &&
      !measureSession &&
      !dimensionSession &&
      !props.pickReference &&
      !props.rotation?.picking &&
      !props.scaling?.picking
    ) {
      const hit = faceAt(event),
        wire = wireAt(event);
      const empty =
        !hit &&
        !wire &&
        !selectableGuideAt(event) &&
        !(props.tool === 'move' && moveSnapAt(event, true)) &&
        !(props.tool === 'scale' && scaleHandleAt(event)) &&
        !(props.tool === 'rotate' && (rotationHandleAt(event) || rotationSourceAt(event))) &&
        !(props.tool === 'detail' && detailEdgeAt(event)) &&
        !(props.tool === 'erase' && boundaryAt(event)) &&
        !(props.tool === 'measure' && (vertexAt(event) || edgeAt(event) || guideAt(event)));
      if (
        (empty || event.shiftKey) &&
        !(props.tool === 'scale' && scaleHandleAt(event)) &&
        !(props.tool === 'rotate' && (rotationHandleAt(event) || rotationGripAt(event)))
      ) {
        drag = {
          start: [0, 0, 0],
          origin: [0, 0, 0],
          screenX: event.clientX,
          screenY: event.clientY,
          height: 0,
          plane: 'XY',
          second: false,
          selection: true,
          selectionBodyId: wire?.object.userData.id ?? hit?.target.bodyId,
          extendSelection: event.shiftKey,
        };
        selectionBounds = undefined;
        guideSelectionBounds = undefined;
        canvas.setPointerCapture(event.pointerId);
        canvas.focus({ preventScroll: true });
        return;
      }
    }
    if (props.tool === 'paint') {
      const picked = faceAt(event);
      if (picked && (props.paintPick || !editBlocked(event, picked.target.bodyId)))
        props.onPaint(picked.target.bodyId, picked.face.index, picked.hit.uv?.toArray());
      return;
    }
    if (
      (props.tool === 'measure' && props.measureMode === 'dimension') ||
      (props.tool === 'select' && (dimensionSession || dimensionHit(event)))
    ) {
      dimensionDown(event);
      return;
    }
    if (props.tool === 'detail') {
      const edge = detailEdgeAt(event);
      highlightDetail(edge);
      detailSession = edge
        ? {
            edge,
            pointerId: event.pointerId,
            started: false,
            x: event.clientX,
            y: event.clientY,
            initial: Number.isFinite(props.detailSize) ? props.detailSize : 2,
            millimetersPerPixel: worldPerPixel(edge.point),
          }
        : undefined;
      drag = {
        start: [0, 0, 0],
        origin: [0, 0, 0],
        screenX: event.clientX,
        screenY: event.clientY,
        height: 0,
        plane: 'XY',
        second: false,
      };
      canvas.setPointerCapture(event.pointerId);
      canvas.focus({ preventScroll: true });
      return;
    }
    if (props.tool === 'erase') {
      const guide = selectableGuideAt(event);
      const target = !guide ? boundaryAt(event) : undefined;
      const wire = wireAt(event),
        face = faceAt(event);
      // Near a boundary endpoint the cursor can lie outside the part or over a
      // reference part. Scope follows the highlighted boundary, not that face.
      const bodyId = target?.bodyId ?? wire?.object.userData.id ?? face?.target.bodyId;
      if (!guide && bodyId && editBlocked(event, bodyId)) return;
      highlightBoundary(target);
      highlightGuide(guide?.object.userData.guideId);
      drag = {
        start: [0, 0, 0],
        origin: [0, 0, 0],
        screenX: event.clientX,
        screenY: event.clientY,
        height: 0,
        plane: 'XY',
        second: false,
      };
      canvas.setPointerCapture(event.pointerId);
      canvas.focus({ preventScroll: true });
      return;
    }
    if (props.pickReference) {
      const p = referenceAt(event);
      if (p) {
        props.onReference(p);
        props.onReferencePicked();
        if (props.tool === 'pen' && props.penPoints.length && lastPenPoint) {
          const delta = sub(lastPenPoint, props.penPoints.at(-1)!);
          if (!props.axis && Math.hypot(...delta) > 0.01) {
            shiftDirection = unit(delta);
            props.onConstraint(shiftDirection);
          }
          updatePen(event);
        } else if (props.tool === 'measure' && props.measureMode === 'free' && measureSession) {
          const start = resolveAnchor(props.bodies, measureSession.anchor);
          const delta = start && measureSession.end ? sub(measureSession.end, start) : undefined;
          if (!props.axis && delta && Math.hypot(...delta) > 0.01) {
            shiftDirection = unit(delta);
            props.onConstraint(shiftDirection);
          }
          updateMeasure(event);
        } else show({ ...p });
      }
      return;
    }
    if (props.tool === 'scale') {
      const s = props.scaling;
      if (s?.picking) {
        const point = rotationPoint(event);
        if (point) props.onScalePick(point);
      } else {
        const handle = scaleHandleAt(event);
        if (handle && s) {
          const mode = handle.mode;
          const axes = scaleAxes(mode);
          const directionPoint = s.pivot.map((n, i) =>
            axes.includes((['x', 'y', 'z'] as const)[i]) ? handle.point[i] : n,
          ) as Vec3;
          const pivot = screen(s.pivot),
            tip = screen(directionPoint),
            dx = tip.x - pivot.x,
            dy = tip.y - pivot.y;
          const denominator = dx * dx + dy * dy;
          if (denominator < 25) {
            props.onSnap('Valitse kauempana kiintopisteestä oleva kahva.');
            return;
          }
          // Explicit axis subsets apply to every visible handle. From the
          // unconstrained default, a side handle still offers single-axis scaling.
          const initial = s.mode === mode ? scalingFactor(s) : 1;
          props.onScaleChange({ mode, factors: factorsFor(mode, initial) });
          scaleDrag = { mode, x: event.clientX, y: event.clientY, dx, dy, denominator, initial };
          drag = {
            start: s.pivot,
            origin: s.pivot,
            screenX: event.clientX,
            screenY: event.clientY,
            height: 0,
            plane: 'XY',
            second: false,
          };
          canvas.setPointerCapture(event.pointerId);
        } else {
          const hit = editableFaceAt(event, true),
            wire = wireAt(event);
          const id = hit?.target.bodyId ?? wire?.object.userData.id;
          if (id) props.onSelect(id, undefined, event.shiftKey);
        }
      }
      canvas.focus({ preventScroll: true });
      return;
    }
    if (props.tool === 'rotate') {
      const rotation = props.rotation;
      if (rotation?.picking) {
        const edge = edgeAt(event);
        if (rotation.picking === 'edge') {
          if (edge) {
            props.onRotationPick(edge.point, edge.direction);
            highlightEdge();
          } else props.onSnap('Valitse suora reuna kiertoakseliksi.');
        } else {
          const point = rotationPoint(event);
          if (point) {
            if (rotation.picking === 'grip') props.onRotationGrip(point);
            else props.onRotationPick(point);
          } else if (rotation.picking === 'grip')
            props.onSnap('Valitse kiinnityspiste kiertoakselin ulkopuolelta.');
        }
        canvas.focus({ preventScroll: true });
        return;
      }
      const handle = rotationHandleAt(event);
      const source = !handle ? rotationSourceAt(event) : undefined;
      if (handle && rotation) {
        const point = framePoint(event, sketchFrame(rotation.pivot, handle.axis)) ?? handle.point;
        startRotationDrag(event, point, handle.axis, handle.radius);
      } else if (source && rotation) {
        startRotationDrag(
          event,
          source.point,
          rotation.axis,
          Math.hypot(...sub(source.point, rotation.pivot)),
        );
      } else {
        const hit = editableFaceAt(event, true);
        if (hit) {
          const body = props.bodies.find((b) => b.id === hit.target.bodyId);
          if (body?.locked) props.onSnap('Kappale on kiinnitetty. Vapauta se G-näppäimellä.');
          else if (rotation?.ids.includes(hit.target.bodyId))
            startRotationDrag(
              event,
              hit.target.point,
              rotation.axis,
              Math.hypot(...sub(hit.target.point, rotation.pivot)),
            );
          else props.onRotationPick(hit.target.point, undefined, hit.target.bodyId);
        }
      }
      canvas.focus({ preventScroll: true });
      return;
    }
    if (props.tool === 'offset') {
      const continuing = !!offsetSession;
      if (!offsetSession) {
        const picked = editableFaceAt(event, true);
        if (!picked?.face.planar) return;
        props.onFaceTarget(picked.target);
        props.onStart();
        startOffset(picked.target);
      }
      if (!offsetSession) return;
      drag = {
        start: offsetSession.target.point,
        origin: offsetSession.target.point,
        screenX: event.clientX,
        screenY: event.clientY,
        height: 0,
        plane: workPlane(),
        second: continuing,
      };
      canvas.setPointerCapture(event.pointerId);
      canvas.focus({ preventScroll: true });
      return;
    }
    if (props.tool === 'extrude') {
      shift = event.shiftKey;
      if (props.pickDepth && props.faceTarget) {
        const snap = depthTargetAt(event, props.faceTarget);
        if (snap) props.onDepthPicked(snap.distance);
        else props.onSnap('Osoita kulmaa, keskipistettä, reunaa tai pintaa tavoitteeksi.');
        return;
      }
      const continuing = !!extrudeSession || (props.extrusionLocked && !!props.faceTarget);
      const selectedTarget =
        props.faceTarget &&
        props.selected === props.faceTarget.bodyId &&
        props.selectedFace === props.faceTarget.face;
      if (!extrudeSession && (continuing || selectedTarget)) {
        startExtrusion(props.faceTarget!, event, props.faceDistance);
        if (!continuing) props.onStart();
      }
      if (!extrudeSession) {
        const picked = editableFaceAt(event, true);
        if (!picked?.face.planar) return;
        startExtrusion(picked.target, event);
        props.onFaceTarget(picked.target);
        highlightFace(picked.target);
        props.onStart();
      }
      if (!extrudeSession) return;
      drag = {
        start: extrudeSession.target.point,
        origin: extrudeSession.target.point,
        screenX: event.clientX,
        screenY: event.clientY,
        height: 0,
        plane: workPlane(),
        second: continuing,
        face: extrudeSession.target,
      };
      canvas.setPointerCapture(event.pointerId);
      canvas.focus({ preventScroll: true });
      return;
    }
    if (['rectangle', 'circle'].includes(props.tool) && shapeSession) {
      drag = {
        ...shapeSession,
        screenX: event.clientX,
        screenY: event.clientY,
        second: true,
      };
      canvas.setPointerCapture(event.pointerId);
      canvas.focus({ preventScroll: true });
      return;
    }
    if (
      props.tool === 'rectangle' ||
      props.tool === 'circle' ||
      (props.tool === 'pen' && !props.penPoints.length)
    ) {
      penPressPoint = undefined;
      const picked = sketchStartAt(event);
      if (picked) {
        drawingTarget = picked.target;
        drawingPlane = picked.frame;
        const start = picked.point,
          frame = { ...drawingPlane, origin: start };
        props.onSketchPlane(frame, drawingTarget);
        if (props.tool === 'pen') penPressPoint = start;
        if (props.tool !== 'pen') {
          props.onStart();
          drag = {
            start,
            origin: start,
            screenX: event.clientX,
            screenY: event.clientY,
            height: 0,
            plane: 'XY',
            second: false,
            sketch: drawingPlane,
          };
          shapeSession = drag;
          props.onGesture({
            type: 'profile',
            frame,
            width: 0,
            depth: 0,
            start,
            end: start,
          });
          canvas.setPointerCapture(event.pointerId);
          canvas.focus({ preventScroll: true });
          return;
        }
      }
    }
    if (props.tool === 'pen') {
      // Hover already resolves the actual sketch plane / exact reference. Do not
      // require an additional hit on the global origin plane: when that plane is
      // behind the camera it used to silently discard every otherwise valid click.
      const point = props.penPoints.length ? updatePen(event) : penPressPoint;
      if (!point) return;
      props.onStart();
      drag = {
        start: point,
        origin: point,
        screenX: event.clientX,
        screenY: event.clientY,
        height: 0,
        plane: drawingPlane ? normalPlane(drawingPlane.normal) : workPlane(),
        second: false,
      };
      canvas.setPointerCapture(event.pointerId);
      canvas.focus({ preventScroll: true });
      return;
    }
    const moveHit = props.tool === 'move' ? faceAt(event) : undefined;
    const moveSnap = props.tool === 'move' ? moveSnapAt(event, true) : undefined;
    const moveTarget = moveSnap?.bodyId ?? moveHit?.target.bodyId;
    if (
      props.tool === 'move' &&
      props.selectedIds.length &&
      (!moveTarget || !props.selectedIds.includes(moveTarget))
    ) {
      props.onSnap('Valinta säilyy. Tartu valittuun osaan tai lisää osa Shift-klikkauksella.');
      return;
    }
    if (
      props.tool === 'move' &&
      props.editingBodyId &&
      (moveTarget ?? props.selected) !== props.editingBodyId
    ) {
      if (moveTarget) editBlocked(event, moveTarget);
      return;
    }
    if (
      props.tool === 'move' &&
      props.bodies.find((b) => b.id === (moveTarget ?? props.selected))?.locked
    ) {
      props.onSnap('Kappale on kiinnitetty. Vapauta se G-näppäimellä.');
      return;
    }
    const moveIds = moveTarget ? props.onMoveTarget(moveTarget) : undefined;
    if (props.tool === 'move') props.onMoveHover?.(undefined);
    if (props.tool !== 'select') props.onStart();
    const selected = props.bodies.find((b) => b.id === (moveTarget ?? props.selected)),
      origin = selected?.origin ?? ([0, 0, 0] as Vec3);
    let plane = workPlane(),
      point = planePoint(
        event,
        plane,
        ['rectangle', 'pen'].includes(props.tool) ? [0, 0, 0] : origin,
      );
    if (props.tool === 'move' && selected) {
      const grab = moveSnap?.bodyId === selected.id ? moveSnap.point : moveHit?.target.point;
      if (!grab) {
        props.onSnap('Poimi siirrettävän osan kulma, reuna tai pinta.');
        return;
      }
      show(moveSnap ? { ...moveSnap, label: `Tartuntapiste · ${moveSnap.label}` } : undefined);
      canvas.dataset.moveGrab = JSON.stringify(grab);
      if (grab) point = grab;
      props.onCopyMove(event.ctrlKey || event.altKey || props.copyMove);
    }
    const second = !!measureSession;
    if (props.tool === 'measure') {
      if (!measureSession) {
        shiftDirection = undefined;
        measureShiftPending = props.measureMode === 'free' && event.shiftKey && !props.axis;
        const picked = measureTargetAt(event, () => true);
        const freeStart = props.measureMode === 'free' ? sketchStartAt(event) : undefined;
        const edge = picked?.sourceEdge;
        const guide = picked?.sourceGuide;
        if (props.measureMode === 'guide' && !picked) {
          props.onSnap('Valitse kappaleen piste, reuna, apuviiva tai niiden risteys.');
          return;
        }
        if (!picked && !(freeStart?.point ?? point)) return;
        if (props.measureMode === 'free' && !picked && !freeStart) return;
        const adjacent = edge?.mesh.faces.filter(
          (f) =>
            f.planar &&
            Math.abs(dot(sub(edge.edge.start, f.center), f.normal)) < 1e-5 &&
            Math.abs(dot(sub(edge.edge.end, f.center), f.normal)) < 1e-5,
        );
        const hit = faceAt(event, true);
        const viewDirection = camera().getWorldDirection(new THREE.Vector3()).toArray() as Vec3;
        const facing = (face: BodyMesh['faces'][number]) =>
          Math.abs(dot(face.normal, viewDirection));
        const hitFace = adjacent?.find((f) => f === hit?.face);
        const bestFace = adjacent?.slice().sort((a, b) => facing(b) - facing(a))[0];
        // A ray on a shared edge can numerically hit the edge-on side face.
        // Use its visible neighbor rather than a plane the pointer ray cannot intersect.
        const face =
          hitFace && facing(hitFace) >= 0.5 * (bestFace ? facing(bestFace) : 1)
            ? hitFace
            : bestFace;
        if (edge)
          plane = face ? normalPlane(face.normal) : planeForDirection(edge.direction, plane);
        if (guide) plane = normalPlane(guidePlaneNormal(guide.guide));
        if (freeStart) plane = normalPlane(freeStart.frame.normal);
        const parallelGuide =
          props.measureMode === 'guide' && guide && (guide.kind === 'line' || guide.kind === 'mid');
        measureSession = {
          pointerStart: [event.clientX, event.clientY],
          anchor: picked?.anchor ?? {
            point: picked?.point ?? freeStart?.point ?? snap(point!, plane),
          },
          plane,
          direction: edge?.direction ?? (parallelGuide ? guideVector(guide.guide) : undefined),
          edgeLength:
            props.measureMode === 'guide'
              ? (edge?.length ?? (parallelGuide ? guide.guide.length : undefined))
              : undefined,
          frame: freeStart
            ? { ...freeStart.frame, origin: picked?.point ?? freeStart.point }
            : edge && face
              ? sketchFrame(edge.point, face.normal)
              : parallelGuide
                ? sketchFrame(guide.point, guidePlaneNormal(guide.guide))
                : undefined,
          adjacent,
        };
      }
      plane = measureSession.plane;
      point = resolveAnchor(props.bodies, measureSession.anchor);
      updateMeasure(event);
    }
    if (
      !point &&
      !['extrude', 'select', 'boolean'].includes(props.tool) &&
      !(props.tool === 'move' && props.axis === 'z')
    )
      return;
    const start = props.tool === 'rectangle' ? snap(point!, plane) : (point ?? [0, 0, 0]);
    drag = {
      start,
      origin,
      screenX: event.clientX,
      screenY: event.clientY,
      height: selected?.feature.height ?? 0,
      plane,
      second,
      bodyId: props.tool === 'move' ? selected?.id : undefined,
      moveDirections:
        props.tool === 'move'
          ? moveDirections(props.meshes.find((mesh) => mesh.id === selected?.id))
          : undefined,
      movingIds:
        props.tool === 'move' && selected
          ? props.selectedIds.includes(selected.id)
            ? [...props.selectedIds]
            : (moveIds ?? [selected.id])
          : undefined,
      extendSelection:
        props.tool === 'select' && (event.shiftKey || event.ctrlKey || event.metaKey),
    };
    if (props.tool === 'select') {
      selectionBounds = undefined;
      guideSelectionBounds = undefined;
    }
    if (props.tool === 'rectangle')
      props.onGesture({
        type: 'rectangle',
        origin: start,
        width: props.preview?.feature.width ?? 600,
        depth: props.preview?.feature.depth ?? 400,
      });
    canvas.setPointerCapture(event.pointerId);
    canvas.focus({ preventScroll: true });
  };
  const hoverSelection = (event: PointerEvent, whole: boolean) => {
    const props = current();
    if (whole) {
      // Match click priority: a guide in front of the solid belongs to the guide selection.
      const id = selectableGuideAt(event)
        ? undefined
        : (wireAt(event)?.object.userData.id ?? faceAt(event)?.target.bodyId);
      highlightFace();
      highlightEdge();
      show();
      props.onSelectionHover?.(id);
      // Keep E/O's direct face target even though Select displays the whole part.
      const face = id ? editableFaceAt(event)?.target : undefined;
      props.onFaceHover(face?.bodyId === id ? face : undefined);
      return;
    }
    props.onSelectionHover?.(undefined);
    const wire = props.tool === 'select' ? wireAt(event) : undefined;
    const edge = wire ? edgeAt(event, (_point, id) => id === wire.object.userData.id) : undefined;
    highlightEdge(edge?.edge);
    if (wire) {
      highlightFace();
      show({
        point: wire.point.toArray() as Vec3,
        key: wire.object.userData.id,
        label: 'Piirrosviiva',
      });
    } else {
      highlightFace(editableFaceAt(event)?.target);
      show();
    }
  };
  let navigating = false;
  const gestureCamera = camera().matrixWorld.clone();
  const gestureProjection = camera().projectionMatrix.clone();
  const rebaseCameraGesture = (event: PointerEvent, force = false) => {
    const c = camera();
    c.updateMatrixWorld();
    if (
      !force &&
      gestureCamera.equals(c.matrixWorld) &&
      sameScreenProjection(gestureProjection, c.projectionMatrix)
    )
      return false;
    gestureCamera.copy(c.matrixWorld);
    gestureProjection.copy(c.projectionMatrix);
    const props = current();
    let rebased = false;
    if (extrudeSession) {
      startExtrusion(extrudeSession.target, event, props.faceDistance);
      rebased = true;
    }
    if (offsetSession) {
      const { target, direction } = offsetSession;
      const point = framePoint(event, sketchFrame(target.point, target.normal));
      if (point)
        offsetSession.initial = props.offsetDistance - dot(sub(point, target.point), direction);
      rebased = true;
    }
    if (props.tool === 'move' && drag && !drag.selection) {
      const direction = props.axis
        ? axisVector(props.axis)
        : (drag.moveDirection ?? shiftDirection);
      const raw = direction
        ? linePoint(event, drag.start, direction)
        : planePoint(event, drag.plane, drag.start);
      const end = props.preview
        ? add(drag.start, sub(props.preview.origin, drag.origin))
        : (drag.end ?? drag.start);
      if (raw) drag.pointerOffset = sub(end, raw);
      drag.screenX = event.clientX;
      drag.screenY = event.clientY;
      rebased = true;
    }
    if (shapeSession?.sketch && shapeSession.end) {
      const point = framePoint(event, shapeSession.sketch);
      if (point) shapeSession.pointerOffset = sub(shapeSession.end, point);
      rebased = true;
    }
    if (measureSession) {
      const start = resolveAnchor(props.bodies, measureSession.anchor);
      const end = props.guidePreview ? guidePoints(props.bodies, props.guidePreview) : undefined;
      const point =
        start &&
        (props.axis
          ? linePoint(event, start, axisVector(props.axis))
          : measureSession.frame
            ? framePoint(event, measureSession.frame)
            : planePoint(event, measureSession.plane, start));
      const destination =
        start && props.guidePreview?.offset
          ? add(start, props.guidePreview.offset)
          : (end?.[1] ?? measureSession.end);
      if (point && destination) measureSession.pointerOffset = sub(destination, point);
      rebased = true;
    }
    if (props.tool === 'pen' && props.penPoints.length && lastPenPoint && drawingPlane) {
      const start = props.penPoints.at(-1)!;
      // There is no preview segment to preserve immediately after placing a
      // point. Rebasing that zero-length segment swallowed the first direction
      // after orbit / a view change and prevented typed lengths from starting.
      if (Math.hypot(...sub(lastPenPoint, start)) > 1e-8) {
        const direction = props.axis ? axisVector(props.axis) : shiftDirection;
        const point = direction
          ? linePoint(event, start, direction)
          : framePoint(event, drawingPlane);
        if (point) penPointerOffset = sub(lastPenPoint, point);
        rebased = true;
      } else penPointerOffset = undefined;
    }
    if (rotationDrag && props.rotation) {
      const point = framePoint(event, sketchFrame(rotationDrag.pivot, rotationDrag.axis));
      const reference = point && rotationDirection(point, rotationDrag.pivot, rotationDrag.axis);
      if (reference) rotationDrag.reference = reference;
      const radius = viewHandleRadius(
        c,
        rotationDrag.pivot,
        canvas.clientHeight,
        rotationRadius(props.bodies.filter((b) => props.rotation!.ids.includes(b.id))),
      );
      const onRing = add(rotationDrag.pivot, scale(rotationDrag.reference, radius));
      const a = screen(onRing),
        b = screen(add(onRing, scale(cross(rotationDrag.axis, rotationDrag.reference), radius)));
      rotationDrag.pixelsPerRadian = Math.max(20, Math.hypot(b.x - a.x, b.y - a.y));
      rotationDrag.tangentX = (b.x - a.x) / rotationDrag.pixelsPerRadian;
      rotationDrag.tangentY = (b.y - a.y) / rotationDrag.pixelsPerRadian;
      rotationDrag.edgeOn =
        Math.abs(dot(raycaster.ray.direction.toArray() as Vec3, rotationDrag.axis)) < 0.08;
      rotationDrag.initial = props.rotation.angle;
      rotationDrag.last = rotationDrag.total = 0;
      rotationDrag.x = event.clientX;
      rotationDrag.y = event.clientY;
      rebased = true;
    }
    if (scaleDrag && props.scaling) {
      scaleDrag.initial = scalingFactor(props.scaling);
      scaleDrag.x = event.clientX;
      scaleDrag.y = event.clientY;
      rebased = true;
    }
    if (rebased) {
      lastSnap = undefined;
      show();
    }
    return rebased;
  };
  const move = (event: PointerEvent) => {
    selectionPointerInside = true;
    lastEvent = event;
    // Camera drags do not acquire modeling targets. In particular, Move's
    // edge/intersection picking and whole-assembly hover updates can otherwise
    // rebuild textured materials for every point crossed while orbiting.
    if (
      event.buttons & 6 ||
      pointers.size > 1 ||
      (current().tool === 'navigate' && event.buttons)
    ) {
      if (!navigating) {
        navigating = true;
        hoveredReference = undefined;
        current().onMoveHover?.(undefined);
        current().onSelectionHover?.(undefined);
        highlightFace();
        highlightEdge();
        show();
      }
      return;
    }
    const resumed = navigating;
    navigating = false;
    // Navigation only changes the camera. Resume from the current dimensions,
    // never reinterpret the whole old mouse stroke in the new camera frame.
    const rebased = rebaseCameraGesture(event, resumed);
    // A Shift depth reference is an absolute target, independent of the drag
    // baseline. Resolve it on this event even if navigation just rebased it.
    if (rebased && !(event.shiftKey && current().tool === 'extrude')) return;
    sync();
    if (drag && Math.hypot(event.clientX - drag.screenX, event.clientY - drag.screenY) > 4)
      drag.moved = true;
    const props = current();
    if (props.modalOpen) return;
    if (blocked || props.busy) return;
    if (props.objectPick) {
      const hit = faceAt(event, true),
        wire = wireAt(event);
      highlightFace();
      highlightEdge();
      show();
      props.onSelectionHover?.(hit?.target.bodyId ?? wire?.object.userData.id);
      return;
    }
    if (props.axisPicker) {
      highlightFace();
      if (props.axisPicker.mode === 'edge') {
        const edge = edgeAt(
          event,
          () => true,
          (e) => !e.curve && !e.edge.circle,
        );
        highlightEdge(edge?.edge);
        show(
          edge
            ? { point: edge.point, key: edge.key, label: 'Pyöräytysakseli · suora reuna' }
            : undefined,
        );
      } else {
        highlightEdge();
        const ref = referenceAt(event);
        const point = ref?.point ?? faceAt(event, true)?.target.point;
        show(
          point ? { point, key: 'revolve-axis', label: ref?.label ?? 'Akselin piste' } : undefined,
        );
      }
      return;
    }
    if (props.lightEditing?.aiming) {
      highlightFace();
      const reference = referenceAt(event);
      const point = reference?.point ?? faceAt(event, true)?.target.point;
      if (point) {
        show({ point, key: 'light-target', label: reference?.label ?? 'Valon kohde' });
        props.lightEditing.onAim(point, false);
      } else show();
      return;
    }
    if (props.animation?.picking) {
      highlightFace();
      highlightEdge();
      const hit = motionHit(event);
      if (hit)
        show({
          point: hit.point,
          key: 'animation-pivot',
          label: props.animation.pickLabel ?? hit.label ?? 'Pivot',
        });
      else show();
      return;
    }
    if (props.motion) {
      highlightFace();
      highlightEdge();
      const hit = motionHit(event);
      if (hit) show({ point: hit.point, key: 'pivot-pick', label: hit.label ?? 'Valitse osa' });
      else show();
      return;
    }
    if (props.opening) {
      highlightFace();
      highlightEdge();
      const target = faceAt(event)?.target;
      if (target)
        show({
          point: target.point,
          key: 'opening-target',
          label: props.opening.affected.includes(target.bodyId)
            ? props.opening.targets.includes(target.bodyId)
              ? 'Poista leikkauksen kohteista'
              : 'Lisää leikkauksen kohteisiin'
            : 'Leikkausmuoto ei osu tähän osaan',
        });
      else show();
      return;
    }
    if (drag?.selection) {
      if (drag.moved) boxSelection(event);
      highlightFace();
      show();
      return;
    }
    if (markups.move(event)) return;
    if (dimensionSession || (props.tool === 'measure' && props.measureMode === 'dimension')) {
      updateDimension(event);
      return;
    }
    const hoveredDimension = props.tool === 'select' ? dimensionHit(event)?.id : undefined;
    canvas.dataset.dimensionHover = hoveredDimension ?? '';
    container
      .querySelectorAll<SVGGElement>('.model-dimensions [data-dimension]')
      .forEach((g) => g.classList.toggle('is-hovered', g.dataset.dimension === hoveredDimension));
    if (hoveredDimension && !drag) {
      highlightFace();
      show();
      props.onSnap('Dimensio · napsauta valintaan, tuplaklikkaa tekstin muokkaukseen.');
      return;
    }

    if (props.tool === 'detail') {
      if (detailSession && drag) {
        updateDetail(event);
        return;
      }
      const edge = detailEdgeAt(event);
      highlightDetail(edge);
      props.onSnap(
        edge
          ? `${edge.indices.length > 1 ? 'Koko kehä' : 'Reuna'} · vedä kokoa tai napsauta valintaan.`
          : 'Valitse kappaleen reuna.',
      );
      return;
    }
    if (props.tool === 'erase') {
      const guide = selectableGuideAt(event);
      const target = !guide ? boundaryAt(event) : undefined;
      highlightBoundary(target);
      highlightGuide(guide?.object.userData.guideId);
      props.onSnap(
        guide
          ? 'Poista apuviiva · napsauta korostettua viivaa.'
          : target
            ? 'Poista rajaus · korostetut tasopinnat yhdistyvät.'
            : wireAt(event)
              ? 'Poista piirrosviiva · napsauta viivaa.'
              : 'Osoita jakoviivaa, piirrosviivaa tai apuviivaa.',
      );
      return;
    }
    if (props.tool === 'scale') {
      if (scaleDrag) {
        updateScale(event);
        return;
      }
      const s = props.scaling,
        handle = scaleHandleAt(event);
      canvas.dataset.scaleHandle = handle?.mode ?? '';
      if (s?.picking) {
        const point = rotationPoint(event);
        show(point ? { point, key: 'scale-pivot', label: 'Kiintopiste' } : undefined);
      } else {
        const hit = !handle ? faceAt(event) : undefined;
        props.onSelectionHover?.(hit?.target.bodyId);
        show(
          handle
            ? {
                point: handle.point,
                key: 'scale-handle',
                label:
                  handle.mode === 'uniform'
                    ? 'Skaalaa tasaisesti'
                    : `Skaalaa · ${handle.mode.toUpperCase()}`,
              }
            : undefined,
        );
      }
      return;
    }
    if (props.tool === 'rotate') {
      if (rotationDrag) {
        updateRotation(event);
        return;
      }
      const rotation = props.rotation;
      if (rotation?.picking) {
        highlightFace();
        props.onSelectionHover?.(undefined);
        if (rotation.picking === 'edge') {
          const edge = edgeAt(event);
          highlightEdge(edge?.edge);
          show(
            edge ? { point: edge.point, key: edge.key, label: 'Reuna · kiertoakseli' } : undefined,
          );
        } else {
          const snapped = rotationPivotAt(event);
          show(
            snapped
              ? {
                  ...snapped,
                  label: `${snapped.label} · ${rotation.picking === 'grip' ? 'aseta kiinnityspiste' : 'aseta ankkuri'}`,
                }
              : undefined,
          );
        }
      } else {
        const handle = rotationHandleAt(event),
          source = !handle ? rotationSourceAt(event) : undefined,
          face = !handle && !source ? faceAt(event) : undefined;
        canvas.dataset.rotationHandle = handle?.name ?? '';
        highlightFace();
        props.onSelectionHover?.(source?.bodyId ?? (face ? face.target.bodyId : undefined));
        show(
          handle
            ? { point: handle.point, key: 'rotation-handle', label: `Kierrä · ${handle.name}` }
            : source
              ? { ...source, label: `${source.label} · vedä kiertääksesi` }
              : face
                ? {
                    point: face.target.point,
                    key: 'rotation-body',
                    label: rotation?.ids.includes(face.target.bodyId)
                      ? 'Vedä tästä kiertääksesi'
                      : 'Valitse kierrettävä kappale',
                  }
                : undefined,
        );
      }
      return;
    }
    if (props.tool === 'offset' && offsetSession) {
      updateOffset(event);
      return;
    }
    if (props.tool === 'select' && drag?.moved) {
      props.onSelectionHover?.(undefined);
      boxSelection(event);
      highlightFace();
      show();
      return;
    }
    if (props.tool === 'paint') {
      const target = (props.paintPick ? faceAt(event) : editableFaceAt(event))?.target;
      if (props.paintPick || props.paintScope === 'face') {
        props.onSelectionHover?.(undefined);
        highlightFace(target, true);
      } else {
        highlightFace();
        props.onSelectionHover?.(target?.bodyId);
      }
      show();
      return;
    }
    if (props.tool === 'select' || props.tool === 'offset') {
      hoverSelection(event, props.tool === 'select' && event.shiftKey);
      return;
    }
    if (props.tool === 'extrude') {
      shift = event.shiftKey;
      if (props.pickDepth && props.faceTarget) {
        depthTargetAt(event, props.faceTarget);
      } else if (extrudeSession) {
        updateExtrusion(event);
      } else {
        const selectedTarget =
          props.faceTarget &&
          props.selected === props.faceTarget.bodyId &&
          props.selectedFace === props.faceTarget.face
            ? props.faceTarget
            : undefined;
        const face = selectedTarget ? undefined : editableFaceAt(event);
        const target = selectedTarget ?? (face?.face.planar ? face.target : undefined);
        highlightFace(target);
        if (target)
          show({
            point: target.point,
            key: 'face',
            label: selectedTarget ? 'Valittu pinta · vedä tai kirjoita mitta' : 'Vedä pintaa · E',
          });
        else show();
      }
      return;
    }
    if ((props.tool === 'rectangle' || props.tool === 'circle') && shapeSession?.sketch) {
      const sketch = shapeSession.sketch,
        start = shapeSession.start;
      let raw = framePoint(event, sketch);
      if (!raw) return;
      if (shapeSession.pointerOffset) raw = add(raw, shapeSession.pointerOffset);
      let end = frameSnap(raw, sketch, props.tool === 'rectangle' ? start : undefined, event);
      const relative = { ...sketch, origin: start };
      if (props.tool === 'rectangle') end = rememberRectangle(start, end, raw, sketch, event);
      let delta = toUV(end, relative);
      shapeSession.end = end;
      const centered = props.tool === 'rectangle' && props.rectangleOrigin === 'center';
      let width =
          props.tool === 'circle'
            ? 2 * (props.radialShape === 'ellipse' ? Math.abs(delta[0]) : Math.hypot(...delta))
            : Math.abs(delta[0]) * (centered ? 2 : 1),
        depth = (props.tool === 'circle' || centered ? 2 : 1) * Math.abs(delta[1]);
      if (props.tool === 'circle' && props.gridSnap && canvas.dataset.snapKey === 'grid') {
        width = gridLength(width, props.gridStep);
        depth = gridLength(depth, props.gridStep);
      }
      if (props.tool === 'circle' && memoryEnabled(event)) {
        const unsnapped = toUV(raw, relative),
          values: number[] = [];
        if (props.radialShape === 'ellipse') {
          for (const i of [0, 1] as const) {
            if (props.dimensionLocks?.has(i === 0 ? 'width' : 'depth')) continue;
            const sign = Math.sign(unsnapped[i]) || 1;
            const size = memoryValue(Math.abs(unsnapped[i]) * 2, (n) => {
              const uv: [number, number] = [...delta];
              uv[i] = (sign * n) / 2;
              return fromUV(uv, relative);
            });
            if (size !== undefined) {
              delta[i] = (sign * size) / 2;
              if (i === 0) width = size;
              else depth = size;
              values.push(size);
            }
          }
        } else if (!props.dimensionLocks?.has('width') && Math.hypot(...unsnapped) > 1e-6) {
          const diameter = 2 * Math.hypot(...unsnapped);
          const position = (n: number) =>
            fromUV([(unsnapped[0] * n) / diameter, (unsnapped[1] * n) / diameter], relative);
          const size = memoryValue(diameter, position);
          if (size !== undefined) {
            width = size;
            delta = toUV(position(size), relative);
            values.push(size);
          }
        }
        if (values.length) {
          end = fromUV(delta, relative);
          showMemory(end, values, start);
        }
      }

      props.onGesture({
        type: 'profile',
        frame: {
          ...sketch,
          origin:
            props.tool === 'rectangle'
              ? fromUV(
                  centered
                    ? [-width / 2, -depth / 2]
                    : [Math.min(0, delta[0]), Math.min(0, delta[1])],
                  relative,
                )
              : start,
        },
        width,
        depth: props.tool === 'circle' ? Math.max(0.1, depth) : depth,
        start,
        end,
      });
      return;
    }
    if (['rectangle', 'circle'].includes(props.tool) && !drag) {
      // A reference may be inside a body; the drawing anchor must still stay on its surface.
      // Preserve Shift acquisition without turning that reference into the actual start point.
      hoveredReference = referenceAt(event);
      if (hoveredReference) {
        acquired = hoveredReference;
        acquiredAt = performance.now();
      }
      const picked = sketchStartAt(event);
      highlightFace(picked?.target, true);
      return;
    }
    if (props.tool === 'move' && !drag) {
      hoveredReference = undefined;
      const target = moveSnapAt(event, true);
      const hit = faceAt(event);
      const id = target?.bodyId ?? hit?.target.bodyId;
      const eligible =
        id &&
        (!props.selectedIds.length || props.selectedIds.includes(id)) &&
        !bodyById.get(id)?.locked;
      const count = props.onMoveHover?.(eligible ? id : undefined) ?? props.selectedIds.length;
      const label =
        props.selectedIds.length > 1
          ? `Siirrä valintaa · ${props.selectedIds.length} kappaletta`
          : count > 1
            ? `Siirrä kokoonpanoa · ${count} kappaletta`
            : 'Siirrä osoitettua osaa';
      show(
        eligible
          ? target
            ? { ...target, label: `${label} · ${target.label}` }
            : hit
              ? { point: hit.target.point, key: 'move-face', label }
              : undefined
          : undefined,
      );
      if (id && !eligible) props.onSnap('Valinta säilyy · Lisää osa Shift-klikkauksella.');
      canvas.dataset.moveSnap = target ? target.key : '';
      return;
    }
    if (props.tool === 'measure' && !measureSession && !props.pickReference) {
      const target = measureTargetAt(event, () => true);
      if (!target && props.measureMode === 'free') {
        const picked = sketchStartAt(event);
        highlightFace(picked?.target, true);
        return;
      }
      show(
        target?.key === 'edge-target'
          ? { ...target, label: 'Reuna · vedä rinnakkainen apuviiva' }
          : target,
      );
      return;
    }
    // Move and Pen have their own contextual pickers below. A second generic
    // search costs another dense-mesh pass and can display an unrelated reference
    // over the actual pen endpoint.
    const hovered = ['move', 'pen'].includes(props.tool) ? undefined : referenceAt(event);
    hoveredReference = hovered;
    if (hovered) {
      acquired = hovered;
      acquiredAt = performance.now();
      if (!drag && !measureSession) show(hovered);
    } else if (!drag && !measureSession) show();
    if (props.pickReference) return;
    if (props.tool === 'measure' && measureSession) {
      if (!measureSession.editing || drag || props.freeRotate || props.guidePointEditing)
        updateMeasure(event);
      return;
    }
    if (props.tool === 'pen') {
      updatePen(event);
      return;
    }
    if (!drag || pointers.size > 1) return;
    if (props.tool === 'move') {
      const start = drag.start;
      if (!props.axis && props.moveMode !== 'free' && !drag.moveDirection) {
        const p = screen(start),
          length = worldPerPixel(start) * 100;
        const directions = drag.moveDirections ?? moveDirections();
        const axes = directions.map((direction) => {
          const q = screen(add(start, scale(direction, length)));
          return [q.x - p.x, q.y - p.y] as [number, number];
        });
        const index = directionFromScreen(
          [event.clientX - drag.screenX, event.clientY - drag.screenY],
          axes,
        );
        if (index !== undefined) drag.moveDirection = directions[index];
      }
      const direction = props.axis
        ? axisVector(props.axis)
        : props.moveMode !== 'free'
          ? drag.moveDirection
          : shiftDirection;
      const activeAxis = direction && worldAxis(direction);
      if (!direction && props.moveMode !== 'free') return;
      canvas.dataset.moveAxis = activeAxis ?? (direction ? 'local' : 'free');
      canvas.dataset.moveDirection = direction ? JSON.stringify(direction) : '';
      let raw = direction
        ? linePoint(event, start, direction)
        : planePoint(event, drag.plane, start);
      if (!raw) return;
      if (drag.pointerOffset)
        raw = add(
          raw,
          direction ? scale(direction, dot(drag.pointerOffset, direction)) : drag.pointerOffset,
        );
      // Use the visible surface center, not the solid's hidden volume center,
      // consistently with drawing, measurement and Push/Pull references.
      const target = moveSnapAt(event, false, { surfaceCenters: true });
      let end: Vec3;
      let indication: Snap;
      if (target) {
        end = direction ? projectOnLine(target.point, start, direction) : target.point;
        indication = {
          ...target,
          point: end,
          label: direction
            ? `${activeAxis?.toUpperCase() ?? 'Reunan suunta'} · ${shift ? 'Shift-viite' : 'Suunnan mitta'} · ${target.label}`
            : `${shift ? 'Shift-viite' : 'Tartunta'} · ${target.label}`,
          line: direction ? [target.point, end] : undefined,
        };
      } else {
        end = props.gridSnap ? moveGridPoint(start, raw, props.gridStep, direction) : raw;
        indication = {
          point: end,
          key: props.gridSnap ? 'move-grid' : 'move-free',
          label: `${activeAxis?.toUpperCase() ?? (direction ? 'Reunan suunta' : 'Vapaa')} · ${props.gridSnap ? `Siirtymä · ${props.gridStep} mm ruudukko` : 'Siirtymä'}`,
          line: direction ? [start, end] : undefined,
        };
      }
      if (direction && !activeAxis && props.dimensionLocks?.has('length') && props.preview) {
        end = add(start, sub(props.preview.origin, drag.origin));
        indication = {
          point: end,
          key: 'move-distance',
          label: 'Reunan suunta · Annettu mitta',
          line: [start, end],
        };
      }
      hoveredReference = undefined;
      show(indication, drag.plane, target);
      canvas.dataset.moveSnap = indication.key;
      canvas.dataset.moveEnd = JSON.stringify(end);
      drag.end = end;
      showMoveAxis(direction, start, end);
      props.onGesture({
        type: 'move',
        axis: activeAxis,
        direction,
        bodyId: drag.bodyId,
        rawDelta: sub(target && Math.hypot(...sub(end, start)) > 1e-8 ? end : raw, start),
        origin: add(drag.origin, sub(end, start)),
      });
      return;
    }
    const raw = planePoint(event, drag.plane, props.tool === 'rectangle' ? [0, 0, 0] : drag.origin);
    if (!raw) return;
    if (props.tool === 'rectangle') {
      const end = snap(raw, 'XY', undefined, drag.start);
      const width = Math.abs(end[0] - drag.start[0]),
        depth = Math.abs(end[1] - drag.start[1]);
      if (width >= 0.1 && depth >= 0.1)
        props.onGesture({
          type: 'rectangle',
          start: drag.start,
          origin: [Math.min(end[0], drag.start[0]), Math.min(end[1], drag.start[1]), 0],
          width,
          depth,
        });
    }
  };
  const up = (event: PointerEvent) => {
    if (current().opening) {
      if (
        openingPress?.pointer === event.pointerId &&
        !blocked &&
        !current().busy &&
        Math.hypot(event.clientX - openingPress.x, event.clientY - openingPress.y) < 5 &&
        openingPress.id
      )
        current().opening!.onToggle(openingPress.id);
      openingPress = undefined;
      contextStart = undefined;
      pointers.delete(event.pointerId);
      if (!pointers.size) blocked = false;
      return;
    }
    if (pickingOther || current().modalOpen || current().motion) {
      pickingOther = false;
      pointers.delete(event.pointerId);
      drag = undefined;
      scaleDrag = undefined;
      rotationDrag = undefined;
      canvas.dataset.rotationTarget = '';
      dimensionPress = undefined;
      detailSession = undefined;
      clearSelectionBox();
      if (!pointers.size) blocked = false;
      return;
    }
    if (event.button === 2) {
      if (
        contextStart &&
        Math.hypot(event.clientX - contextStart.x, event.clientY - contextStart.y) < 5 &&
        !current().busy
      ) {
        const targets = guideEndpointsAt(event);
        const markup = current().tool === 'select' ? markups.hit(event) : undefined;
        const dimension = current().tool === 'select' ? dimensionHit(event) : undefined;
        const guide = selectableGuideAt(event);
        const picked = faceAt(event);
        if (targets.length && !dimension && !markup)
          current().onGuidePointMenu({ x: event.clientX, y: event.clientY, targets });
        else
          current().onContextMenu({
            x: event.clientX,
            y: event.clientY,
            bodyId: picked?.target.bodyId,
            dimensionId: dimension?.id,
            markupId: markup?.id,
            guideId: guide?.object.userData.guideId,
            candidates: pickCandidatesAt(event),
          });
      }
      contextStart = undefined;
    }
    if (event.button !== 0) return;
    if (markups.up(event)) {
      pointers.delete(event.pointerId);
      return;
    }
    showMoveAxis();
    const props = current(),
      active = drag;
    rebaseCameraGesture(event, navigating);
    navigating = false;
    if (dimensionPress && event.pointerId === dimensionPress.id) {
      const pressed = dimensionPress;
      dimensionPress = undefined;
      pointers.delete(event.pointerId);
      if (
        dimensionSession?.editing &&
        Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) < 4
      ) {
        dimensionSession = undefined;
        props.onDimensionPreview(undefined);
        return;
      }
      if (
        dimensionSession?.stage === 'place' &&
        (pressed.stage === 'place' ||
          (pressed.stage === 'end' &&
            Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) > 4))
      ) {
        updateDimension(event);
        const d = dimensionSession.dimension;
        dimensionSession = undefined;
        if (pointDimensionGeometry(props.bodies, d).value >= 0.1) props.onDimensionCommit(d);
      }
      return;
    }
    const previousEmptyClicks = emptySelectionClicks;
    emptySelectionClicks = 0;
    if (active && !blocked && !props.busy) {
      const moved =
        active.moved ||
        Math.hypot(event.clientX - active.screenX, event.clientY - active.screenY) > 4;
      if (active.selection) {
        if (moved) {
          const selected = boxSelection(event);
          props.onSelectMany(
            selected.ids,
            !!active.extendSelection || event.shiftKey,
            selected.guideIds,
            selected.dimensionIds,
            selected.markupIds,
          );
        } else if (active.extendSelection && active.selectionBodyId)
          props.onSelect(active.selectionBodyId, undefined, true);
        // An empty click in a tool is not a request to discard a prepared selection.
      } else if (props.tool === 'detail') {
        if (event.button !== 0 || (detailSession && event.pointerId !== detailSession.pointerId))
          return;
        if (detailSession?.started) {
          // Keep the last pointer value or typed dimension, just like Offset.
          current().onAccept(false, event.pointerType);
        } else if (!moved) {
          const edge = detailEdgeAt(event);
          if (edge) props.onDetailEdge(edge.bodyId, edge.indices);
          else {
            const hit = faceAt(event);
            if (hit && props.bodies.find((b) => b.id === hit.target.bodyId)?.edgeTreatment)
              props.onDetailEdge(hit.target.bodyId, []);
          }
        }
        detailSession = undefined;
        canvas.dataset.detailDragging = '';
        show();
      } else if (props.tool === 'erase' && !moved) {
        const guide = selectableGuideAt(event);
        if (guide) props.onRemoveGuide(guide.object.userData.guideId);
        else {
          // Match the hover priority: erase what is highlighted even when a
          // separate drawing wire overlaps the same surface boundary.
          const target = boundaryAt(event);
          if (target) props.onRemoveBoundary(target);
          else {
            const wire = wireAt(event);
            if (wire) props.onRemoveWire(wire.object.userData.id);
          }
        }
      } else if (props.tool === 'scale' && scaleDrag) {
        if (moved) {
          updateScale(event);
          props.onAccept(false, event.pointerType);
        }
        scaleDrag = undefined;
      } else if (props.tool === 'rotate' && rotationDrag) {
        if (moved) {
          updateRotation(event);
          props.onAccept(false, event.pointerType);
        }
        scaleDrag = undefined;
        rotationDrag = undefined;
        canvas.dataset.rotationTarget = '';
      } else if (props.tool === 'offset') {
        if (moved || active.second) {
          // Use the last pointermove value. A click must not overwrite a typed dimension.
          props.onAccept(false, event.pointerType);
        }
      } else if (props.tool === 'extrude') {
        if (moved || active.second) {
          move(event);
          if (props.extrusionLocked || !shift || canvas.dataset.depthTarget)
            props.onAccept(false, event.pointerType);
        }
      } else if ((props.tool === 'rectangle' || props.tool === 'circle') && shapeSession) {
        if (moved || active.second) {
          move(event);
          props.onAccept(false, event.pointerType);
        }
      } else if (props.tool === 'boolean' && !moved) {
        const hit = faceAt(event);
        if (hit) props.onSelect(hit.target.bodyId);
      } else if (props.tool === 'select' && moved) {
        const { ids, guideIds, dimensionIds, markupIds } = boxSelection(event);
        clearSelectionBox();
        props.onSelectMany(
          ids,
          !!active.extendSelection || event.shiftKey || event.ctrlKey || event.metaKey,
          guideIds,
          dimensionIds,
          markupIds,
        );
      } else if (props.tool === 'select' && !moved) {
        if (props.onImpactPick) {
          const picked = faceAt(event);
          if (picked && !editBlocked(event, picked.target.bodyId))
            props.onImpactPick(picked.target);
          pointers.delete(event.pointerId);
          drag = undefined;
          return;
        }
        // Remember modifiers from press time too: releasing Shift just before the
        // mouse button must not replace the selection the user was extending.
        const extend = !!active.extendSelection || event.shiftKey || event.ctrlKey || event.metaKey;
        const guideHit = selectableGuideAt(event);
        if (guideHit) {
          props.onSelectGuide(guideHit.object.userData.guideId, extend);
          pointers.delete(event.pointerId);
          drag = undefined;
          return;
        }
        const wire = wireAt(event);
        if (wire) {
          if (!editBlocked(event, wire.object.userData.id))
            props.onSelect(wire.object.userData.id, undefined, extend);
          pointers.delete(event.pointerId);
          drag = undefined;
          return;
        }
        const hit = faceAt(event)?.hit;
        if (hit) {
          const faces = hit.object.userData.faces as BodyMesh['faces'],
            index = (hit.faceIndex ?? 0) * 3;
          if (!editBlocked(event, hit.object.userData.id))
            props.onSelect(
              hit.object.userData.id,
              faces.find((f) => index >= f.start && index < f.start + f.count)?.ref,
              extend,
            );
        } else {
          if (!extend && !event.altKey) emptySelectionClicks = Math.min(2, previousEmptyClicks + 1);
          props.onSelect(undefined, undefined, extend);
        }
      } else if (props.tool === 'pen') {
        const point = !props.penPoints.length && penPressPoint ? penPressPoint : updatePen(event);
        penPressPoint = undefined;
        if (point) {
          const first = props.penPoints[0],
            pos = first && screen(first),
            rect = canvas.getBoundingClientRect();
          const close =
            props.penPoints.length >= 3 &&
            Math.hypot(...sub(point, first)) < worldPerPixel(point) * 10 &&
            pos &&
            Math.hypot(pos.x - (event.clientX - rect.left), pos.y - (event.clientY - rect.top)) <
              18;
          props.onGesture({ type: 'pen', point, close: !!close });
        }
      } else if (props.tool === 'measure' && (moved || active.second)) {
        updateMeasure(event);
        props.onAccept(
          props.measureMode === 'free' && !measureSession?.editing && !props.guidePointEditing,
        );
        measureSession = undefined;
      } else if (moved && ['rectangle', 'circle', 'move'].includes(props.tool)) {
        move(event);
        props.onAccept(false, event.pointerType);
      }
    }
    if (detailSession) {
      cancelDetailDrag();
      show();
    }
    clearSelectionBox();
    pointers.delete(event.pointerId);
    drag = undefined;
    scaleDrag = undefined;
    rotationDrag = undefined;
    canvas.dataset.rotationTarget = '';
    if (!pointers.size) blocked = false;
  };
  const cancel = (event: PointerEvent) => {
    openingPress = undefined;
    clearSelectionBox();
    cancelDetailDrag();
    if (dimensionSession) {
      dimensionSession = undefined;
      dimensionPress = undefined;
      current().onDimensionPreview(undefined);
    }
    show();
    emptySelectionClicks = 0;
    pointers.delete(event.pointerId);
    drag = undefined;
    extrudeSession = undefined;
    shapeSession = undefined;
    canvas.dataset.depthTarget = '';
    canvas.dataset.depthKind = '';
    scaleDrag = undefined;
    rotationDrag = undefined;
    canvas.dataset.rotationTarget = '';
    if (!pointers.size) blocked = false;
  };
  let controlCopyBefore: boolean | undefined;
  let controlRotationBefore: boolean | undefined;
  const keydown = (event: KeyboardEvent) => {
    if (controlRotationBefore !== undefined && event.ctrlKey && event.key !== 'Control') {
      current().onCopyRotation(controlRotationBefore);
      controlRotationBefore = undefined;
    }
    if (controlCopyBefore !== undefined && event.ctrlKey && event.key !== 'Control') {
      current().onCopyMove(controlCopyBefore);
      controlCopyBefore = undefined;
    }
    if (
      current().motion ||
      current().modalOpen ||
      current().opening ||
      (event.target as HTMLElement).closest(
        'input,textarea,select,[contenteditable],[role=menu],[role=dialog]',
      )
    )
      return;
    if (
      event.key === 'Control' &&
      current().tool === 'rotate' &&
      current().rotation &&
      !current().busy
    ) {
      event.preventDefault();
      if (!event.repeat) {
        controlRotationBefore = !!current().rotation?.copy;
        current().onCopyRotation(!controlRotationBefore);
      }
      return;
    }
    if ((event.key === 'Control' || event.key === 'Alt') && current().tool === 'move') {
      event.preventDefault();
      if (!event.repeat) {
        if (event.key === 'Control') controlCopyBefore = current().copyMove;
        current().onCopyMove(!current().copyMove);
      }
      return;
    }
    // Axis shortcuts must not intercept application commands such as Ctrl/Cmd+Z.
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const props = current(),
      key = event.key.toLowerCase();
    if (markups.active()) {
      if (props.measureMode === 'area' && ['x', 'y', 'z'].includes(key) && !event.repeat) {
        event.preventDefault();
        props.onAxis(props.axis === key ? undefined : (key as Axis));
      }
      return;
    }
    if (['x', 'y', 'z'].includes(key) && props.tool === 'scale') {
      event.preventDefault();
      if (!scaleDrag)
        props.onScaleChange({
          mode: props.scaling?.mode === key ? 'uniform' : (key as 'x' | 'y' | 'z'),
        });
      return;
    }
    if (['x', 'y', 'z'].includes(key) && props.tool === 'rotate') {
      event.preventDefault();
      props.onRotationAxis(axisVector(key as Axis));
      return;
    }
    if (
      ['x', 'y', 'z'].includes(key) &&
      ['pen', 'measure', 'move', 'rectangle', 'circle'].includes(props.tool)
    ) {
      event.preventDefault();
      props.onAxis(props.axis === key ? undefined : (key as Axis));
      return;
    }
    if (event.key === 'Shift' && !event.repeat) {
      shift = true;
      if (
        props.tool === 'select' &&
        selectionPointerInside &&
        lastEvent &&
        !drag?.moved &&
        !props.busy
      ) {
        hoverSelection(lastEvent, true);
      }
      // In Select, Shift belongs exclusively to object multiselection.
      if (
        props.tool === 'select' ||
        drag?.selection ||
        (['move', 'rotate', 'scale', 'offset', 'detail', 'erase', 'paint', 'boolean'].includes(
          props.tool,
        ) &&
          !drag &&
          !offsetSession &&
          !props.rotation?.picking)
      )
        return;
      if (props.tool === 'rotate') {
        if (rotationDrag && lastEvent) updateRotation(lastEvent);
        return;
      }
      if (props.tool === 'move') {
        if (drag && lastEvent) {
          const p = planePoint(lastEvent, drag.plane, drag.start);
          if (p) {
            const d = sub(p, drag.start);
            shiftDirection = drag.moveDirection ?? (Math.hypot(...d) > 1e-6 ? unit(d) : undefined);
          }
          // Pressing Shift must acquire the reference immediately even when
          // the cursor is already over it and has not moved again.
          move(lastEvent);
        }
        return;
      }
      if (props.tool === 'extrude') {
        if (!props.busy && !props.pickDepth && lastEvent) {
          // E can already select the hovered face. Shift must also work before
          // an additional source click, just like typing a depth in that state.
          if (!extrudeSession && props.faceTarget) {
            startExtrusion(props.faceTarget, lastEvent, props.faceDistance);
            props.onStart();
          }
          updateExtrusion(lastEvent);
        }
        return;
      }
      if (props.tool === 'measure' && props.measureMode === 'free' && !props.freeRotate) {
        const start = measureSession && resolveAnchor(props.bodies, measureSession.anchor);
        const end = measureSession?.end;
        measureShiftPending = !props.axis;
        if (!props.axis && start && end && Math.hypot(...sub(end, start)) > 0.01) {
          shiftDirection = unit(sub(end, start));
          measureShiftPending = false;
          props.onConstraint(shiftDirection);
        }
        if (lastEvent && measureSession) updateMeasure(lastEvent);
        return;
      }
      if (props.tool === 'pen') {
        penShiftPending = !props.axis;
        if (props.penPoints.length && lastPenPoint && !props.axis) {
          const delta = sub(lastPenPoint, props.penPoints.at(-1)!);
          if (Math.hypot(...delta) > 0.01) {
            shiftDirection = unit(delta);
            penShiftPending = false;
            props.onConstraint(shiftDirection);
          }
        }
        if (props.penPoints.length && lastEvent) updatePen(lastEvent);
      } else if (
        current().tool !== 'measure' &&
        acquired &&
        performance.now() - acquiredAt < 2000
      ) {
        heldReference = acquired;
        current().onReference(acquired);
        show(acquired);
      }
    }
  };
  const keyup = (event: KeyboardEvent) => {
    if (event.key === 'Shift') current().onSelectionHover?.(undefined);
    if (event.key === 'Control') controlCopyBefore = undefined;
    if (event.key === 'Control') controlRotationBefore = undefined;
    if (current().modalOpen || current().opening || current().motion) {
      if (event.key === 'Shift') {
        shift = false;
        measureShiftPending = false;
        if (current().tool === 'measure' && current().measureMode === 'free') {
          shiftDirection = undefined;
          current().onConstraint(current().axis ? axisVector(current().axis!) : undefined);
        }
      }
      return;
    }
    if (event.key === 'Shift') {
      shift = false;
      if (
        current().tool === 'select' &&
        selectionPointerInside &&
        lastEvent &&
        !drag?.moved &&
        !current().busy
      ) {
        hoverSelection(lastEvent, false);
      }
      penShiftPending = false;
      measureShiftPending = false;
      if (current().tool === 'rotate' && rotationDrag && lastEvent) updateRotation(lastEvent);
      if (current().tool === 'extrude') {
        if (extrudeSession && lastEvent) {
          // Continue freely from the chosen depth, without undoing the snap
          // or jumping to the original cursor-to-distance mapping.
          extrudeSession.x = lastEvent.clientX;
          extrudeSession.y = lastEvent.clientY;
          extrudeSession.baseDistance = extrudeSession.distance;
        }
        if (!current().pickDepth) {
          clearDepthTarget();
          highlightFace(extrudeSession?.target ?? current().faceTarget);
          show();
        }
        return;
      }
      if (shiftDirection) {
        shiftDirection = undefined;
        current().onConstraint(current().axis ? axisVector(current().axis!) : undefined);
      }
      if (heldReference) {
        heldReference = undefined;
        current().onReference(undefined);
        show();
      }
      if (current().tool === 'pen' && lastEvent) updatePen(lastEvent);
      if (
        current().tool === 'measure' &&
        current().measureMode === 'free' &&
        measureSession &&
        lastEvent
      )
        updateMeasure(lastEvent);
    }
  };
  const blur = () => {
    selectionPointerInside = false;
    current().onSelectionHover?.(undefined);
    clearSelectionBox();
    cancelDetailDrag();
    if (dimensionSession) {
      dimensionSession = undefined;
      dimensionPress = undefined;
      current().onDimensionPreview(undefined);
    }
    emptySelectionClicks = 0;
    shift = false;
    penShiftPending = false;
    measureShiftPending = false;
    current().onCopyMove(false);
    offsetSession = undefined;
    extrudeSession = undefined;
    shapeSession = undefined;
    canvas.dataset.depthTarget = '';
    canvas.dataset.depthKind = '';
    if (heldReference) current().onReference(undefined);
    heldReference = undefined;
    shiftDirection = undefined;
    current().onConstraint(undefined);
    drag = undefined;
    scaleDrag = undefined;
    rotationDrag = undefined;
    canvas.dataset.rotationTarget = '';
    pointers.clear();
    blocked = false;
    show();
  };
  const leave = () => {
    delete canvas.dataset.dimensionHover;
    container
      .querySelectorAll('.model-dimensions .is-hovered')
      .forEach((el) => el.classList.remove('is-hovered'));
    selectionPointerInside = false;
    current().onSelectionHover?.(undefined);
    if (!drag) current().onMoveHover?.(undefined);
    if (current().tool === 'detail') {
      if (!detailSession?.started) highlightDetail();
      return;
    }
    if (!drag && !measureSession) {
      highlightGuide();
      highlightBoundary();
      highlightEdge();
      highlightFace();
      show();
    }
  };
  const doubleClick = (event: MouseEvent) => {
    if (current().objectPick || current().axisPicker) return;
    if (
      !['select', 'measure'].includes(current().tool) ||
      current().busy ||
      current().motion ||
      current().modalOpen ||
      current().opening ||
      event.button !== 0 ||
      event.shiftKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey
    )
      return;
    const markup = current().tool === 'select' ? markups.hit(event) : undefined;
    if (markup) {
      current().onMarkupSelect?.(markup.id);
      return;
    }
    const dimension = current().tool === 'select' ? dimensionHit(event as PointerEvent) : undefined;
    if (dimension) {
      current().onSelectDimension?.(dimension.id, false, true);
      return;
    }
    const targets = guideEndpointsAt(event as PointerEvent);
    if (targets.length) {
      if (targets.length === 1) current().onEditGuidePoint(targets[0]);
      else current().onGuidePointMenu({ x: event.clientX, y: event.clientY, targets });
      return;
    }
    if (current().tool !== 'select') return;
    const target = editableFaceAt(event as PointerEvent);
    if (target) current().onEditBody(target.target.bodyId);
    else if ((current().editingBodyId || current().scopeIds) && emptySelectionClicks === 2)
      current().onCloseBodyEdit();
    emptySelectionClicks = 0;
  };
  const wear = installWearBrush(
    canvas,
    scene,
    () => current().wearBrush,
    (event) => {
      const picked = faceAt(event);
      if (
        !picked?.hit.uv ||
        current().bodies.find((b) => b.id === picked.target.bodyId)?.locked ||
        (current().editingBodyId && current().editingBodyId !== picked.target.bodyId)
      )
        return;
      const body = current().bodies.find((b) => b.id === picked.target.bodyId)!;
      if (
        (body.feature.type === 'mesh' && body.feature.uv) ||
        (!picked.face.planar &&
          !faceMaterialBody(body, picked.face.index).appearance?.surfaceMapping)
      ) {
        if (event.type === 'pointerdown')
          current().wearBrush?.onUnavailable?.(
            'Kulumaa voi tässä versiossa maalata tasopinnoille ja sylinteripinnoille. UV-kartoitetulle verkolle käytä Verkko ja pinta -työtilaa.',
          );
        return;
      }
      const normal =
        picked.hit.face?.normal.clone().transformDirection(picked.hit.object.matrixWorld) ??
        new THREE.Vector3(0, 0, 1);
      return {
        id: picked.target.bodyId,
        face: picked.face.index,
        uv: picked.hit.uv.toArray(),
        point: picked.hit.point,
        normal,
      };
    },
    render,
  );
  canvas.addEventListener('contextmenu', contextEvent);
  canvas.addEventListener('dblclick', doubleClick);
  canvas.addEventListener('pointerleave', leave);
  const activePointers = new Set<number>();
  const trackDown = (event: PointerEvent) => {
    activePointers.add(event.pointerId);
    canvas.dataset.pointerActive = 'true';
  };
  const trackUp = (event: PointerEvent) => {
    activePointers.delete(event.pointerId);
    if (!activePointers.size) delete canvas.dataset.pointerActive;
  };
  const trackBlur = () => {
    activePointers.clear();
    delete canvas.dataset.pointerActive;
  };
  canvas.addEventListener('pointerdown', trackDown, true);
  window.addEventListener('pointerup', trackUp, true);
  window.addEventListener('pointercancel', trackUp, true);
  window.addEventListener('blur', trackBlur);
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', cancel);
  window.addEventListener('keydown', keydown, true);
  window.addEventListener('keyup', keyup);
  window.addEventListener('blur', blur);
  return {
    pickReferencePoint: (event: PointerEvent | MouseEvent) =>
      referenceAt(event as PointerEvent)?.point,
    sync: () => {
      sync();
      wear.sync();
    },
    movePreview,
    dispose() {
      wear.dispose();
      markups.dispose();
      canvas.removeEventListener('contextmenu', contextEvent);
      canvas.removeEventListener('dblclick', doubleClick);
      canvas.removeEventListener('pointerleave', leave);
      canvas.removeEventListener('pointerdown', trackDown, true);
      window.removeEventListener('pointerup', trackUp, true);
      window.removeEventListener('pointercancel', trackUp, true);
      window.removeEventListener('blur', trackBlur);
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', cancel);
      window.removeEventListener('keydown', keydown, true);
      window.removeEventListener('keyup', keyup);
      window.removeEventListener('blur', blur);
      moveAxisLabel.remove();
      hint.remove();
      selectionBox.remove();
      scene.remove(overlay);
      overlay.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.Line || o instanceof THREE.Points) {
          o.geometry.dispose();
          if (o instanceof THREE.Points) (o.material as THREE.PointsMaterial).map?.dispose();
          (o.material as THREE.Material).dispose();
        }
      });
    },
  };
}
