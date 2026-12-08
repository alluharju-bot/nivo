import { extrusionPreview } from './extrusionPreview';
import { layerUVKey } from '../render/layerUV';
import { createAnimationPreview } from './animation';
import {
  evaluateCamera,
  type AnimationCameraBridge,
  type CameraPose,
} from '../model/cameraAnimation';
import { defaultModelFov, setCameraLens } from '../render/cameraLens';
import { createCameraRoute } from './cameraRoute';
import { createMotionPreview } from './motions';
import { createLightHelper } from './lightEditing';
import { layerDomain } from '../render/layers';
import { installGeometryStage } from './GeometryStage';
import { createLocateHighlight } from './locateHighlight';
import { scalingPreview } from './scalingPreview';
import { createHoldLabels } from './holdLabels';
import { markupSvg, updateMarkupSvg } from './markupSvg';
import { createOpeningPreview } from './openingPreview';
import { installKnife } from './knife';
import { captureModelView, modelCaptureScale, type CaptureFormat } from './capture';
import { createGuideAnnotation } from './guideAnnotation';
import { installPointLightHandles } from './pointLightHandles';
import type { PreviewAnnotationColor } from '../model/annotationStyle';
import { previewDimensionColor } from './dimensionAppearance';
import { installTextureEditing } from './textureEditing';
import { bodyDisplayMode, bodyGhostOpacity } from '../model/display';
import { sampleBezier, throughPoints } from '../model/bezier';
import { pointMarker } from './pointMarker';
import { createWorkspaceViews } from './workspaceViews';
import { prioritizeSurface } from './surfaceDepth';
import {
  createMaterialLibrary,
  materialUV,
  disposeMaterial,
  updateMaterialPlacement,
  setMaterialColor,
} from '../render/materials';
import { createPointDimensions } from './pointDimensions';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { add, scale } from '../model/geometry';
import { bounds, featureIsSolid, type Vec3, type View } from '../model/project';
import { formatLength } from '../model/units';
import { installInteractions } from './interactions';
import type { ViewportProps as Props, CameraCommand } from './types';
import type { BodyMesh } from '../cad/protocol';
import { profilePoints, frameV } from '../model/sketch';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { rotationHandles } from '../model/rotationHandles';
import { rotationRadius } from '../model/transforms';
import { viewHandleRadius } from './handleSize';
import { createRotationGripResolver } from '../model/rotationGrip';
import { rotatePoint } from '../model/transforms';
import { dot, unit } from '../model/geometry';
import { createWorkspaceGrid } from './workspaceGrid';
import { createNavigationGlass } from './navigationGlass';
import { createNavigationGeometry } from './navigationGeometry';
import { createBodyBatches, type ModelMaterial } from './bodyBatches';
import { BodySpatialIndex, intersectModel } from './spatialIndex';
import { createModelDimensions } from './modelDimensions';
import { installCameraNavigation, rebuildOrbitControls, rotateInView } from './cameraNavigation';
import { mirrorFaceGroups, mirrorBacking } from '../render/mirror';
import { createViewCube } from './viewCube';
import { createAnnotationOcclusion } from './annotationOcclusion';
import { surfaceFaceRanges } from './faceRanges';
import { faceColors, selectedFaceMaterial } from './faceFeedback';
import { faceMaterialBody } from '../model/faceMaterials';
import { createTriangleIndex } from './triangleIndex';
import { createRenderer, watchGraphicsContext, contextLostMessage } from './graphicsContext';
export type { Tool, CameraCommand } from './types';
interface SceneApi {
  pointHandles: () => void;
  previewAnnotationColor: PreviewAnnotationColor;
  animationCamera: AnimationCameraBridge;
  lens: () => void;
  light: () => void;
  motion: () => void;
  animation: () => void;
  geometry: () => void;
  capture: (format?: CaptureFormat) => Promise<Blob>;
  color: () => void;
  texture: () => void;
  sync: () => void;
  workspaceViews: () => void;
  preview: () => void;
  command: (command: CameraCommand) => void;
  annotations: () => void;
  penAnnotations: () => void;
  interactionSync: () => void;
  dimensionDisplay: () => void;
  markupDisplay: () => void;
  dispose: () => void;
}

function makeScene(container: HTMLDivElement, current: () => Props): SceneApi {
  const markupOverlay = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  markupOverlay.classList.add('model-markups');
  markupOverlay.setAttribute('aria-label', 'Pinta-alueet ja huomautukset');
  let lastMarkupContent = '';
  const scene = new THREE.Scene();
  const bodyBatches = createBodyBatches(scene);
  const moveBatches = createBodyBatches(scene, true);
  scene.background = new THREE.Color('#eaece6');
  const renderer = createRenderer({
    antialias: true,
    alpha: false,
    logarithmicDepthBuffer: true,
  });
  container.append(markupOverlay);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.localClippingEnabled = true;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;
  let metalEnvironment: THREE.WebGLRenderTarget | undefined;
  const metalReflections = () => {
    if (!metalEnvironment) {
      const room = new RoomEnvironment();
      const generator = new THREE.PMREMGenerator(renderer);
      metalEnvironment = generator.fromScene(room, 0.04);
      metalEnvironment.texture.userData.nivoSharedEnvironment = true;
      room.dispose();
      generator.dispose();
    }
    return metalEnvironment.texture;
  };
  renderer.domElement.setAttribute('aria-label', '3D-mallinnusalue');
  renderer.domElement.setAttribute('data-testid', 'viewport');
  renderer.domElement.tabIndex = 0;
  container.append(renderer.domElement);
  const pointDimensions = createPointDimensions(container);
  const modelDimensions = createModelDimensions(container);
  const holdLabels = createHoldLabels(container);
  const perspective = new THREE.PerspectiveCamera(
    current().modelFov ?? defaultModelFov,
    1,
    0.1,
    1_000_000,
  );
  const orthographic = new THREE.OrthographicCamera(-900, 900, 700, -700, 0.1, 1_000_000);
  perspective.up.set(0, 0, 1);
  orthographic.up.set(0, 0, 1);
  perspective.position.set(1350, -1550, 1250);
  let camera: THREE.PerspectiveCamera | THREE.OrthographicCamera = perspective;
  const pointHandles = installPointLightHandles(
    container,
    () => camera,
    () => current().pointEditing,
  );
  let halfHeight = 700;
  let controls = new OrbitControls<THREE.PerspectiveCamera | THREE.OrthographicCamera>(
    camera,
    renderer.domElement,
  );
  controls.target.set(230, 180, 170);
  controls.enableDamping = false;
  controls.minDistance = 2;
  controls.maxDistance = 250_000;
  controls.screenSpacePanning = true;
  const navigationSurfaces = () => [
    bodies,
    ...ghost.children.filter((object) => object.userData.orbitSurface),
    ...facePreview.surfaces(),
  ];
  let navigation = installCameraNavigation(controls, renderer.domElement, navigationSurfaces);
  let viewCube: ReturnType<typeof createViewCube> | undefined;
  let geometryEditor: ReturnType<typeof installGeometryStage> | undefined;
  let editingGeometry: Props['geometryEditing'];
  let textureEditor: ReturnType<typeof installTextureEditing> | undefined;
  let reportedView: View | undefined;
  let rotationRings: THREE.Group | undefined;
  let rotationModelRadius = 1;
  const labels: { element: HTMLDivElement; point: THREE.Vector3; xray: boolean }[] = [];
  const extrusionLabels: typeof labels = [];
  let labelOccluded: ((point: THREE.Vector3) => boolean) | undefined;
  const clippingSphere = new THREE.Sphere(new THREE.Vector3(300, 200, 200), 1000);
  let workspaceGrid: ReturnType<typeof createWorkspaceGrid> | undefined;
  let renderFrame = 0;
  let disposed = false;
  const render = () => {
    if (!disposed && !renderFrame)
      renderFrame = requestAnimationFrame(() => {
        renderFrame = 0;
        renderNow();
      });
  };
  const navigationGlass = createNavigationGlass(scene, render);
  const navigationGeometry = createNavigationGeometry(render);
  const cameraChanged = () => {
    navigationGlass.cameraChanged();
    navigationGeometry.cameraChanged();
    render();
  };
  const locateHighlight = createLocateHighlight(scene, renderer.domElement, render);
  const updateMarkups = () => {
    const markupProps = current();
    const markupList = [
      ...(markupProps.markups ?? []).filter((m) => m.id !== markupProps.markupDraft?.id),
      ...(markupProps.markupDraft ? [markupProps.markupDraft] : []),
    ];
    markupOverlay.setAttribute('viewBox', `0 0 ${container.clientWidth} ${container.clientHeight}`);
    const markupContent = markupSvg(
      markupList,
      markupProps.markupBodies ?? markupProps.bodies,
      (p) => {
        const v = new THREE.Vector3(...p).project(camera);
        return [
          ((v.x + 1) * container.clientWidth) / 2,
          ((1 - v.y) * container.clientHeight) / 2,
          v.z,
        ];
      },
      markupProps.selectedMarkupIds,
    );
    if (lastMarkupContent !== markupContent) {
      updateMarkupSvg(markupOverlay, markupContent);
      lastMarkupContent = markupContent;
    }
  };
  const renderNow = () => {
    if (disposed || renderer.getContext().isContextLost()) return;
    textureEditor?.update();
    motionPreview.update(camera);
    lightHelper.update(camera);
    const rotating = current().rotation;
    if (rotationRings && rotating) {
      const radius = viewHandleRadius(
        camera,
        rotating.pivot,
        container.clientHeight,
        rotationModelRadius,
      );
      rotationRings.scale.setScalar(radius);
      renderer.domElement.dataset.rotationRadius = String(radius);
    }
    // Keep useful depth precision at CAD scales instead of a fixed 1:10,000,000 range.
    const distance = camera.position.distanceTo(clippingSphere.center),
      extent = Math.max(clippingSphere.radius * 1.8, 100);
    const near = Math.max(
        0.1,
        Math.min(distance - extent, camera.position.distanceTo(controls.target) * 0.001),
      ),
      far = Math.max(2_000_000, distance + extent);
    if (camera.near !== near || camera.far !== far) {
      camera.near = near;
      camera.far = far;
      camera.updateProjectionMatrix();
    }
    workspaceGrid?.update(
      camera,
      camera.position.distanceTo(controls.target),
      current().axisStyle,
      current().axisLabels,
      current().gridStep,
    );
    bodyBatches.updateVisibility();
    moveBatches.updateVisibility();
    for (const marker of [...guides.children, ...penGuides.children]) {
      if (!marker.userData.annotationPoint) continue;
      const p = marker.position.clone().project(camera);
      marker.visible =
        Math.abs(p.z) <= 1 && (marker.userData.xray || !labelOccluded?.(marker.position));
    }
    scalePreview.resize(camera, container.clientHeight);
    geometryEditor?.cameraChanged();
    const hidden: { object: THREE.Object3D; visible: boolean }[] = [];
    const editingNode =
      current().geometryEditing && bodyNodes.get(current().geometryEditing!.bodyId);
    if (geometryEditor && editingNode)
      for (const object of [editingNode.mesh, editingNode.outline, editingNode.boundary]) {
        if (object) {
          hidden.push({ object, visible: object.visible });
          object.visible = false;
        }
      }
    navigationGlass.prepareFrame();
    if (renderer.shadowMap.needsUpdate) renderer.render(scene, camera);
    else navigationGeometry.render(() => renderer.render(scene, camera));
    pointHandles.update();
    hidden.forEach(({ object, visible }) => {
      object.visible = visible;
    });
    viewCube?.update();
    const facing = camera.getWorldDirection(new THREE.Vector3()).negate();
    const actualView: View | undefined =
      facing.z > 0.99999
        ? 'top'
        : facing.y < -0.99999
          ? 'front'
          : facing.x > 0.99999
            ? 'right'
            : camera === perspective
              ? 'iso'
              : undefined;
    if (reportedView !== actualView) {
      reportedView = actualView;
      current().onCameraView?.(actualView);
    }
    renderer.domElement.dataset.triangles = String(renderer.info.render.triangles);
    renderer.domElement.dataset.drawCalls = String(renderer.info.render.calls);
    renderer.domElement.dataset.camera = JSON.stringify({
      position: camera.position.toArray(),
      quaternion: camera.quaternion.toArray(),
      projection: camera.projectionMatrix.toArray(),
      target: controls.target.toArray(),
      zoom: camera.zoom,
    });
    updateMarkups();
    holdLabels.update(camera, container.clientWidth, container.clientHeight);
    pointDimensions.update(
      current().bodies,
      current().dimensions,
      current().selectedIds,
      current().dimensionDisplay,
      camera,
      current().selectedDimensionIds,
      current().dimensionLineStyle,
    );
    modelDimensions.update(
      current().bodies,
      current().dimensions,
      current().selectedIds,
      current().dimensionDisplay,
      camera,
      current().groups,
      current().selectedDimensionIds,
      current().dimensionLineStyle,
    );
    container
      .querySelectorAll<SVGGElement>('.model-dimensions [data-dimension]')
      .forEach((group) =>
        group.classList.toggle(
          'is-hovered',
          current().tool === 'select' &&
            group.dataset.dimension === renderer.domElement.dataset.dimensionHover,
        ),
      );
    for (const label of [...labels, ...extrusionLabels]) {
      const p = label.point.clone().project(camera);
      label.element.hidden = Math.abs(p.z) > 1 || (!label.xray && !!labelOccluded?.(label.point));
      label.element.style.left = `${((p.x + 1) * container.clientWidth) / 2}px`;
      label.element.style.top = `${((1 - p.y) * container.clientHeight) / 2}px`;
    }
    renderer.domElement.dataset.occlusionBuilds = String(annotationOcclusion.builds);
  };
  let workspaceViews: ReturnType<typeof createWorkspaceViews> | undefined;
  const materialLibrary = createMaterialLibrary(render);
  controls.addEventListener('change', cameraChanged);
  controls.update();
  const resize = () => {
    const width = container.clientWidth,
      height = container.clientHeight;
    if (width < 1 || height < 1) return;
    renderer.setSize(width, height);
    perspective.aspect = width / height;
    perspective.updateProjectionMatrix();
    orthographic.left = (-halfHeight * width) / height;
    orthographic.right = -orthographic.left;
    orthographic.top = halfHeight;
    orthographic.bottom = -halfHeight;
    orthographic.updateProjectionMatrix();
    render();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  scene.add(new THREE.HemisphereLight('#fffdf4', '#798b78', 2.5));
  const key = new THREE.DirectionalLight('#fff5df', 3.2);
  key.position.set(-600, -1000, 1800);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, {
    left: -2000,
    right: 2000,
    top: 2000,
    bottom: -2000,
    near: 10,
    far: 6000,
  });
  key.shadow.bias = -0.00002;
  key.shadow.normalBias = 2;
  scene.add(key);
  const fill = new THREE.DirectionalLight('#e4edff', 1.5);
  fill.position.set(800, 600, 1200);
  scene.add(fill);
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(200000, 200000),
    new THREE.ShadowMaterial({ opacity: 0.12, depthWrite: false }),
  );
  floor.position.z = -0.3;
  floor.receiveShadow = true;
  scene.add(floor);
  workspaceGrid = createWorkspaceGrid(scene, container);
  const bodies = new THREE.Group(),
    ghost = new THREE.Group();
  const pickPreview = new THREE.Group();
  scene.add(bodies, ghost, pickPreview);
  const openingPreview = createOpeningPreview(scene);
  let pickPreviewKey = '';

  const labelRay = new THREE.Raycaster();
  const triangles = createTriangleIndex();
  bodies.userData.triangleIndex = triangles;
  const annotationOcclusion = createAnnotationOcclusion(triangles);
  labelOccluded = (point) => {
    const projected = point.clone().project(camera);
    labelRay.setFromCamera(new THREE.Vector2(projected.x, projected.y), camera);
    return annotationOcclusion.test(
      labelRay.ray,
      bodies,
      labelRay.ray.origin.distanceTo(point) - 0.05,
    );
  };
  const disposeGroup = (group: THREE.Group) => {
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.Points) {
        if (!obj.userData.sharedGeometry) obj.geometry.dispose();
        (Array.isArray(obj.material) ? obj.material : [obj.material]).forEach(disposeMaterial);
      }
    });
    group.clear();
  };
  type BodyNode = {
    data: BodyMesh;
    style: string;
    uv: string;
    shape: string;
    assets: Props['assets'];
    mesh: THREE.Mesh<THREE.BufferGeometry, ModelMaterial[]>;
    outline: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
    boundary?: THREE.Box3Helper;
  };
  let bodyNodes = new Map<string, BodyNode>();
  const motionPreview = createMotionPreview(
    container,
    scene,
    () => current().motion,
    () => bodyNodes,
    () => {
      renderer.shadowMap.needsUpdate = true;
      render();
    },
  );
  const cameraRoute = createCameraRoute(scene, {
    canvas: renderer.domElement,
    camera: () => camera,
    state: () => current().animation,
    controls: (enabled) => {
      controls.enabled = enabled;
    },
    render,
  });
  let cameraHome:
    | {
        camera: THREE.PerspectiveCamera | THREE.OrthographicCamera;
        target: THREE.Vector3;
        min: number;
        max: number;
      }
    | undefined;
  let previousCameraTrack: import('../model/cameraAnimation').CameraTrack | undefined;
  let previousCameraTime = NaN;
  const rememberAnimationCamera = () => {
    if (!cameraHome)
      cameraHome = {
        camera: camera.clone(),
        target: controls.target.clone(),
        min: controls.minDistance,
        max: controls.maxDistance,
      };
  };
  const showAnimationCamera = (view: CameraPose) => {
    if (current().animation) rememberAnimationCamera();
    setProjection('perspective');
    if (!camera.up.equals(new THREE.Vector3(0, 0, 1))) setCameraUp([0, 0, 1]);
    perspective.position.set(...view.position);
    controls.target.set(...view.target);
    const distance = perspective.position.distanceTo(controls.target);
    controls.minDistance = Math.min(controls.minDistance, distance / 2);
    controls.maxDistance = Math.max(controls.maxDistance, distance * 2);
    setCameraLens(perspective, view.focalLength);
    perspective.lookAt(controls.target);
    controls.update();
  };
  const animationPreview = createAnimationPreview(
    () => current().animation,
    () => bodyNodes,
    renderer.domElement,
    () => {
      renderer.shadowMap.needsUpdate = true;
      if (!current().animation?.renderPreview) render();
    },
    (time, matrices, state) => {
      cameraRoute.sync(
        state?.clip?.camera,
        !!state?.showRoute && !state.playing,
        state?.cameraKeyId,
      );
      const follow = !!state?.cameraEnabled && !!state.clip?.camera?.keys.length;
      if (follow) rememberAnimationCamera();
      if (!follow && cameraHome) {
        if (!camera.up.equals(cameraHome.camera.up)) setCameraUp(cameraHome.camera.up.toArray());
        setProjection(
          cameraHome.camera instanceof THREE.PerspectiveCamera ? 'perspective' : 'orthographic',
        );
        if (
          camera instanceof THREE.PerspectiveCamera &&
          cameraHome.camera instanceof THREE.PerspectiveCamera
        )
          camera.copy(cameraHome.camera);
        else if (
          camera instanceof THREE.OrthographicCamera &&
          cameraHome.camera instanceof THREE.OrthographicCamera
        )
          camera.copy(cameraHome.camera);
        controls.target.copy(cameraHome.target);
        controls.minDistance = cameraHome.min;
        controls.maxDistance = cameraHome.max;
        camera.updateProjectionMatrix();
        controls.update();
        cameraHome = undefined;
        previousCameraTrack = undefined;
        previousCameraTime = NaN;
        controls.enabled = true;
      }
      if (follow) controls.enabled = !state?.playing && !state?.renderPreview;
      if (state?.renderPreview) previousCameraTime = NaN;
      if (
        follow &&
        !state?.renderPreview &&
        (state?.playing ||
          state?.clip?.camera !== previousCameraTrack ||
          time !== previousCameraTime)
      ) {
        const view = evaluateCamera(state!.clip?.camera, time);
        if (view) showAnimationCamera(view);
        previousCameraTrack = state?.clip?.camera;
        previousCameraTime = time;
      }
      state?.onSample(time, matrices);
    },
  );
  const workingBodies = () => current().animation?.bodies ?? current().bodies;
  const workingMeshes = () => current().animation?.meshes ?? current().meshes;
  let geometryBuilds = 0;
  const lightHelper = createLightHelper(
    container,
    renderer.domElement,
    scene,
    () => current().lightEditing,
  );
  const removeNode = (node: BodyNode, keepGeometry = false) => {
    bodies.remove(node.mesh, node.outline);
    if (!keepGeometry) {
      node.mesh.geometry.dispose();
      node.outline.geometry.dispose();
    }
    node.mesh.material.forEach(disposeMaterial);
    node.outline.material.dispose();
    if (node.boundary) {
      bodies.remove(node.boundary);
      node.boundary.geometry.dispose();
      (node.boundary.material as THREE.Material).dispose();
    }
  };
  const jsonKeyCache = new WeakMap<object, string>();
  const nativeShapeIds = new WeakMap<number[], number>();
  let nextShapeId = 0;
  const nativeShapeKey = (data: BodyMesh) => {
    let id = nativeShapeIds.get(data.triangles);
    if (id === undefined) {
      id = ++nextShapeId;
      nativeShapeIds.set(data.triangles, id);
    }
    return 'mesh:' + id;
  };
  const cachedKey = (value: unknown): string => {
    if (value === null || value === undefined) return '';
    if (typeof value !== 'object') return String(value);
    let key = jsonKeyCache.get(value);
    if (key === undefined) {
      key = JSON.stringify(value);
      jsonKeyCache.set(value, key);
    }
    return key;
  };
  let lastDisplayBodies: Props['bodies'] | undefined;
  let lastModelDisplay: Props['modelDisplay'] | undefined;
  let lastShadowContext = '';
  const sync = () => {
    navigationGlass.invalidate();
    const props = current();
    holdLabels.sync(props.bodies, props.heldSelectionIds ?? []);
    openingPreview.sync(props.opening?.cutters);
    renderer.domElement.dataset.openingTargets = JSON.stringify(props.opening?.targets ?? []);
    renderer.domElement.dataset.openingCutters = String(props.opening?.cutters.length ?? 0);
    renderer.domElement.dataset.meshCount = String(props.meshes.length);
    if (lastDisplayBodies !== props.bodies || lastModelDisplay !== props.modelDisplay) {
      lastDisplayBodies = props.bodies;
      lastModelDisplay = props.modelDisplay;
      renderer.domElement.dataset.displayModes = JSON.stringify(
        Object.fromEntries(
          props.bodies.map((body) => [body.id, bodyDisplayMode(props.modelDisplay, body.id)]),
        ),
      );
      renderer.domElement.dataset.ghostOpacities = JSON.stringify(
        Object.fromEntries(
          props.bodies.map((body) => [body.id, bodyGhostOpacity(props.modelDisplay, body.id)]),
        ),
      );
    }
    navigation.sync(workingBodies(), props.selectedIds, props.editingBodyId);
    renderer.domElement.dataset.selectionKind = props.selectedFace
      ? 'face'
      : props.selectedIds.length
        ? 'object'
        : '';
    renderer.domElement.dataset.selectedFace = props.selectedFace ?? '';
    renderer.domElement.dataset.editingBody = props.editingBodyId ?? '';
    bodies.userData.editingBodyId = props.editingBodyId;
    const box = bounds(props.bodies),
      min = new THREE.Vector3(...box.min),
      max = new THREE.Vector3(...box.max);
    clippingSphere.center.copy(min).add(max).multiplyScalar(0.5);
    clippingSphere.radius = Math.max(100, min.distanceTo(max) / 2);
    const bodyById = new Map(props.bodies.map((body) => [body.id, body]));
    const surfaceOrder = new Map(props.bodies.map((body, i) => [body.id, i + 1]));
    const activeMotion = props.motion?.motions.find((m) => m.id === props.motion?.activeId);
    const animatedIds = new Set([
      ...(props.motion?.motions.flatMap((m) => m.movingIds) ?? []),
      ...(props.animation
        ? props.animation.data.nodes.flatMap((n) => (n.bodyId ? [n.bodyId] : []))
        : []),
    ]);
    const selectedIds = new Set(props.selectedIds);
    const heldIds = new Set(props.heldSelectionIds);
    const previewIds = new Set(props.colorPreview?.ids);
    const moveHoveredIds = new Set([
      ...(props.moveHoveredIds ?? []),
      ...(props.selectionHoveredIds ?? []),
    ]);
    renderer.domElement.dataset.selectionHovered = JSON.stringify(props.selectionHoveredIds ?? []);
    renderer.domElement.dataset.moveHovered = JSON.stringify(props.moveHoveredIds ?? []);
    const scopeIds = props.scopeIds && new Set(props.scopeIds);
    const nextNodes = new Map<string, BodyNode>();
    for (const data of props.meshes) {
      const body = bodyById.get(data.id);
      if (!body) continue;
      const selected = selectedIds.has(data.id);
      const held = heldIds.has(data.id);
      const display = bodyDisplayMode(props.modelDisplay, data.id);
      const moveHovered = moveHoveredIds.has(data.id);
      const context = data.id === props.editingBodyId;
      const reference =
        (!!props.editingBodyId && !context) || (!!scopeIds && !scopeIds.has(data.id));
      const target =
          activeMotion?.anchorId === data.id ||
          (props.tool === 'boolean' && props.booleanTargets.includes(data.id)) ||
          !!props.opening?.targets.includes(data.id),
        cutter = props.tool === 'boolean' && props.booleanTools.includes(data.id),
        auxiliary = body.purpose === 'construction' || body.purpose === 'drawing',
        constructionLine = body.purpose === 'construction' && !featureIsSolid(body.feature);
      const surfacePriority = !featureIsSolid(body.feature) ? surfaceOrder.get(body.id)! : 0;
      // A sketch stays on its exact CAD plane. The supporting solid is depth-biased
      // away instead; depth testing still hides the sketch behind real foreground parts.
      const surfaceRenderOrder = surfacePriority ? 1 + surfacePriority / (surfacePriority + 1) : 0;
      const old = bodyNodes.get(body.id);
      const uv = layerUVKey(body);
      const style =
        `${body.color}|${previewIds.has(body.id) ? 1 : 0}|${body.material ?? ''}|` +
        `${cachedKey(body.appearance)}|${cachedKey(body.faceMaterials)}|` +
        `${body.locked ? 1 : 0}|${held ? 1 : 0}|${body.purpose}|${display}|` +
        `${selected ? 1 : 0}|${selected && ['paint', 'extrude', 'offset'].includes(props.tool) ? 1 : 0}|` +
        `${moveHovered ? 1 : 0}|${context ? 1 : 0}|${reference ? 1 : 0}|` +
        `${target ? 1 : 0}|${cutter ? 1 : 0}|${selected ? (props.selectedGroupId ?? '') : ''}|` +
        `${selected ? (props.selectedFace ?? '') : ''}|${props.editingTexture?.id === body.id ? body.id : ''}`;
      if (
        old &&
        old.data === data &&
        old.style === style &&
        old.uv === uv &&
        old.assets === props.assets
      ) {
        // Changing translucency never rebuilds geometry or material maps.
        if (display === 'ghost' && !auxiliary && !cutter)
          old.mesh.material.forEach((material) => {
            material.opacity = bodyGhostOpacity(props.modelDisplay, body.id);
          });
        old.mesh.userData.surfacePriority = surfacePriority;
        old.mesh.renderOrder = surfaceRenderOrder;
        old.outline.renderOrder = surfacePriority ? surfaceRenderOrder + 0.1 : 0;
        old.outline.userData.surfacePriority = surfacePriority;
        nextNodes.set(body.id, old);
        continue;
      }
      const keepGeometry = old?.data === data && old.uv === uv;
      const shape = keepGeometry
        ? old.shape
        : `${body.feature.type === 'mesh' ? nativeShapeKey(data) : cachedKey(body.feature)}|${uv}`;
      const geometry = keepGeometry ? old.mesh.geometry : new THREE.BufferGeometry();
      const edges = keepGeometry ? old.outline.geometry : new THREE.BufferGeometry();
      if (old) removeNode(old, keepGeometry);
      if (!keepGeometry) {
        geometryBuilds++;
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(data.vertices, 3));
        geometry.setAttribute('normal', new THREE.Float32BufferAttribute(data.normals, 3));
        geometry.setIndex(data.triangles);
        const sourceIndex = geometry.index;
        materialUV(geometry, body, data.faces);
        if (data.navigationIndices && sourceIndex === geometry.index)
          geometry.userData.navigationIndices = data.navigationIndices;
        edges.setAttribute('position', new THREE.Float32BufferAttribute(data.edges, 3));
      }
      geometry.clearGroups();
      const baseMaterial: ModelMaterial =
        display === 'solid' && !(target && props.opening)
          ? materialLibrary.create(
              body,
              props.assets,
              body.appearance?.layers?.length ? layerDomain(geometry) : undefined,
            )
          : new THREE.MeshBasicMaterial({ toneMapped: false });
      // CAD face indices remain in userData for picking; uniform surfaces share one draw call.
      const mirror = body.appearance?.preset === 'mirror' && display === 'solid';
      const faceRanges = surfaceFaceRanges(
        data,
        selected ? props.selectedFace : undefined,
        mirror,
        body.faceMaterials,
      );
      const materialFaces = faceRanges.flatMap((face) => {
        const source = faceMaterialBody(body, face.paintIndex);
        return display === 'solid' && source.appearance?.preset === 'mirror'
          ? mirrorFaceGroups(geometry, source, face.start, face.count).map((group) => ({
              ...group,
              ref: face.ref,
              paintIndex: face.paintIndex,
              source,
            }))
          : [{ ...face, reflective: true, source }];
      });
      const materials = materialFaces.map((face, index) => {
        geometry.addGroup(face.start, face.count, index);
        const faceSelected =
          selected &&
          face.ref === props.selectedFace &&
          !!props.selectedFace &&
          !reference &&
          !target &&
          !cutter;
        const material = faceSelected
          ? selectedFaceMaterial()
          : face.paintIndex !== undefined && display === 'solid' && !(target && props.opening)
            ? materialLibrary.create(
                face.source,
                props.assets,
                face.source.appearance?.layers?.length
                  ? layerDomain(geometry, face.start, face.count)
                  : undefined,
              )
            : baseMaterial.clone();
        if (!face.reflective && material instanceof THREE.MeshPhysicalMaterial)
          mirrorBacking(material);
        const color = material.userData.mirrorBacking ? '#69706e' : face.source.color;
        material.setValues({
          color: faceSelected
            ? faceColors.selected
            : reference
              ? new THREE.Color(color).lerp(new THREE.Color('#eaece6'), 0.45)
              : target
                ? '#65a9ee'
                : cutter
                  ? '#e6654e'
                  : auxiliary
                    ? body.purpose === 'construction'
                      ? '#1289c6'
                      : '#9865b4'
                    : moveHovered
                      ? new THREE.Color(color).lerp(new THREE.Color('#37b99a'), 0.6)
                      : selected &&
                          !props.selectedFace &&
                          !['paint', 'extrude', 'offset'].includes(props.tool)
                        ? new THREE.Color(color).lerp(
                            new THREE.Color(props.selectedGroupId ? '#7c5cff' : '#56a58b'),
                            props.selectedGroupId ? 0.38 : 0.3,
                          )
                        : color,
          side: THREE.DoubleSide,
          polygonOffset: true,
          polygonOffsetFactor: surfacePriority ? -1 : 1,
          polygonOffsetUnits: surfacePriority ? -1 : 1,
          transparent: auxiliary || cutter || display === 'ghost',
          opacity: constructionLine
            ? 0
            : cutter
              ? 0.22
              : auxiliary
                ? 0.035
                : display === 'ghost'
                  ? bodyGhostOpacity(props.modelDisplay, body.id)
                  : 1,
          depthWrite: !auxiliary && !cutter && display !== 'ghost' && display !== 'wireframe',
          depthTest: !cutter,
          visible: display !== 'wireframe',
        });
        if (material instanceof THREE.MeshStandardMaterial) {
          if (material.metalness > 0) {
            material.envMap = metalReflections();
            material.envMapIntensity = 0.7;
          }
          material.userData.baseEmissive = material.emissive.getHex();
          material.userData.baseEmissiveIntensity = material.emissiveIntensity;
        }
        if (surfacePriority) prioritizeSurface(material);
        material.userData.originalColor = material.color.getHex();
        if (material.userData.layerColor)
          setMaterialColor(material, material.color.clone(), face.source.color);
        material.userData.facePaintIndex = face.paintIndex;
        material.userData.surfaceColor = face.source.color;
        return material;
      });
      baseMaterial.dispose();
      const mesh = new THREE.Mesh(geometry, materials);
      mesh.castShadow = !auxiliary && !reference && display === 'solid';
      // Self-shadow acne on broad coplanar CAD faces caused view-dependent striping.
      // Parts still cast a ground shadow; their own surfaces use stable direct lighting.
      mesh.receiveShadow = false;
      mesh.userData = {
        id: body.id,
        faces: data.faces,
        purpose: body.purpose,
        surfacePriority,
        modelDisplay: display,
      };
      mesh.renderOrder = surfaceRenderOrder;
      if (constructionLine) mesh.raycast = () => {};
      bodies.add(mesh);
      const outline = new THREE.LineSegments(
        edges,
        new THREE.LineBasicMaterial({
          color:
            selected && held
              ? '#a96f24'
              : context
                ? '#267e65'
                : moveHovered
                  ? '#116c53'
                  : reference
                    ? '#819087'
                    : target
                      ? '#0066bf'
                      : cutter
                        ? '#cc3d28'
                        : selected && !data.faces.length
                          ? '#237b65'
                          : auxiliary
                            ? body.purpose === 'construction'
                              ? '#1289c6'
                              : '#9865b4'
                            : selected
                              ? props.selectedGroupId
                                ? '#4f2cc9'
                                : '#237b65'
                              : body.locked
                                ? '#637168'
                                : '#766851',
          transparent: true,
          opacity:
            display === 'wireframe'
              ? 0.9
              : display === 'ghost'
                ? selected
                  ? 0.8
                  : 0.28
                : reference
                  ? 0.65
                  : selected || context || target || cutter || auxiliary
                    ? 1
                    : 0.5,
          depthTest: !cutter,
        }),
      );
      if (constructionLine) {
        outline.material.dispose();
        outline.material = new THREE.LineDashedMaterial({
          color: selected ? '#267e65' : '#487b91',
          dashSize: 8,
          gapSize: 4,
        });
        outline.computeLineDistances();
      }
      outline.userData = {
        id: body.id,
        constructionLine,
        wireOnly: !data.faces.length,
        surfacePriority,
        modelDisplay: display,
      };
      outline.renderOrder = surfacePriority ? surfaceRenderOrder + 0.1 : 0;
      if (surfacePriority) prioritizeSurface(outline.material, true);
      bodies.add(outline);
      let boundary: THREE.Box3Helper | undefined;
      if (context) {
        const editBounds = bounds([body]);
        const box = new THREE.Box3(
          new THREE.Vector3(...editBounds.min),
          new THREE.Vector3(...editBounds.max),
        );
        box.expandByScalar(2);
        boundary = new THREE.Box3Helper(box, '#267e65');
        (boundary.material as THREE.LineBasicMaterial).transparent = true;
        (boundary.material as THREE.LineBasicMaterial).opacity = 0.45;
        bodies.add(boundary);
      }
      nextNodes.set(body.id, {
        data,
        style,
        uv,
        shape,
        assets: props.assets,
        mesh,
        outline,
        boundary,
      });
    }
    for (const [id, node] of bodyNodes) if (!nextNodes.has(id)) removeNode(node);
    const geometryChanged =
      nextNodes.size !== bodyNodes.size ||
      [...nextNodes].some(([id, node]) => node.data !== bodyNodes.get(id)?.data);
    const shadowContext = `${props.editingBodyId ?? ''}|${props.scopeIds?.join(',') ?? ''}|${cachedKey(props.modelDisplay)}`;
    if (geometryChanged || shadowContext !== lastShadowContext) {
      lastShadowContext = shadowContext;
      renderer.shadowMap.needsUpdate = true;
    }
    if (geometryChanged) locateHighlight.clear();
    bodyNodes = nextNodes;
    if (geometryChanged || !bodies.userData.spatialIndex)
      bodies.userData.spatialIndex = new BodySpatialIndex(props.bodies);
    bodies.userData.pickNodes = new Map(
      [...bodyNodes].map(([id, node]) => [id, [node.mesh, node.outline]]),
    );
    renderer.domElement.dataset.instanceBatches = String(
      bodyBatches.sync(
        [...bodyNodes]
          .filter(([id]) => !animatedIds.has(id))
          .map(([id, node]) => {
            const body = bodyById.get(id)!;
            return {
              id,
              shape: node.shape,
              style: node.style,
              origin: body.origin,
              mesh: node.mesh,
              outline: node.outline,
            };
          }),
      ),
    );
    renderer.domElement.dataset.mergedBatches = String(bodyBatches.stats().mergedBatches);
    navigationGeometry.sync(
      props.meshes.reduce((sum, mesh) => sum + mesh.triangles.length / 3, 0),
      [
        ...Array.from(bodyNodes.values(), (node) => node.mesh),
        ...bodyBatches.group.children.filter(
          (o): o is THREE.InstancedMesh => o instanceof THREE.InstancedMesh,
        ),
      ],
    );
    motionPreview.sync();
    animationPreview.sync();
    // Picker preview is explicit and may show an occluded part. Reuse model edge
    // geometry; no retessellation, material cloning or model hit-test changes.
    const pickKey = (props.pickHoveredIds ?? []).join('|');
    if (pickKey !== pickPreviewKey || geometryChanged) {
      for (const object of pickPreview.children)
        if (object instanceof THREE.LineSegments || object instanceof THREE.Mesh)
          (object.material as THREE.Material).dispose();
      pickPreview.clear();
      pickPreviewKey = pickKey;
      for (const id of props.pickHoveredIds ?? []) {
        const node = bodyNodes.get(id);
        if (!node) continue;
        const outline = new THREE.LineSegments(
          node.outline.geometry,
          new THREE.LineBasicMaterial({
            color: '#2463a6',
            depthTest: false,
            depthWrite: false,
          }),
        );
        outline.userData.sharedGeometry = true;
        outline.renderOrder = 120;
        const surface = new THREE.Mesh(
          node.mesh.geometry,
          new THREE.MeshBasicMaterial({
            color: '#3685bc',
            transparent: true,
            opacity: 0.16,
            depthTest: false,
            depthWrite: false,
            side: THREE.DoubleSide,
          }),
        );
        surface.userData.sharedGeometry = true;
        surface.renderOrder = 119;
        pickPreview.add(surface, outline);
      }
    }
    renderer.domElement.dataset.pickHovered = JSON.stringify(props.pickHoveredIds ?? []);
    workspaceViews?.sync();
    renderer.domElement.dataset.geometryBuilds = String(geometryBuilds);
    const editing = [
      'knife',
      'erase',
      'detail',
      'rotate',
      'scale',
      'rectangle',
      'circle',
      'boolean',
      'move',
      'extrude',
      'offset',
      'measure',
      'pen',
      'paint',
    ].includes(props.tool);
    controls.mouseButtons.LEFT = editing || props.tool === 'select' ? null! : THREE.MOUSE.ROTATE;
    controls.mouseButtons.RIGHT = THREE.MOUSE.ROTATE;
    controls.mouseButtons.MIDDLE = THREE.MOUSE.PAN;
    controls.touches.ONE = props.tool === 'navigate' ? THREE.TOUCH.ROTATE : null!;
    controls.touches.TWO = THREE.TOUCH.DOLLY_PAN;
    render();
  };
  let movePreviewKey = '';
  const scalePreview = scalingPreview(scene);
  const facePreview = extrusionPreview(scene);
  const resolveRotationGrip = createRotationGripResolver();
  const preview = () => {
    if (current().tool !== 'extrude' || !current().faceTarget) facePreview.clear();
    rotationRings = undefined;
    const scaling = current().scaling;
    scalePreview.update(scaling, workingBodies(), bodyNodes, current().animation?.matrices);
    const rotation = current().rotation;
    const placement = current().placementPreview;
    const placed = placement && workingBodies().find((b) => b.id === placement.ids[0]);
    const moving =
      placed && placement
        ? { ...placed, origin: add(placed.origin, placement.offset) }
        : current().tool === 'move'
          ? current().preview
          : undefined;
    const source = moving && workingBodies().find((b) => b.id === moving.id);
    const selectedIds = new Set(placement?.ids ?? current().selectedIds);
    const moved =
      moving && source && moving.origin.some((n, i) => Math.abs(n - source.origin[i]) > 1e-6);
    const nextMoveKey = moved
      ? [...selectedIds]
          .map(
            (id) =>
              `${id}:${bodyNodes.get(id)?.mesh.geometry.uuid}:${current().animation?.matrices.get(id)?.elements.join(',') ?? ''}`,
          )
          .join('|') +
        ':' +
        !!current().selectedGroupId
      : '';
    const reuseMove = !!nextMoveKey && movePreviewKey === nextMoveKey;
    if (!reuseMove) {
      moveBatches.sync([]);
      disposeGroup(ghost);
      ghost.position.set(0, 0, 0);
    }
    movePreviewKey = nextMoveKey;
    for (const object of bodies.children) {
      const wasVisible = object.visible;
      object.visible = !(
        (scaling &&
          scaling.factors.some((f) => Math.abs(f - 1) > 1e-10) &&
          scaling.ids.includes(object.userData.id)) ||
        (current().tool === 'detail' &&
          current().detailPreviews?.some((p) => p.body.id === object.userData.id)) ||
        current().surfacePreview?.body.id === object.userData.id ||
        (current().surfacePreview &&
          current().surfacePreviewSources?.includes(object.userData.id)) ||
        (moved && !current().copyMove && selectedIds.has(object.userData.id)) ||
        (rotation &&
          !rotation.copy &&
          !rotation.picking &&
          Math.abs(rotation.angle % 360) > 1e-8 &&
          rotation.ids.includes(object.userData.id))
      );
      if (wasVisible !== object.visible) renderer.shadowMap.needsUpdate = true;
    }
    renderer.domElement.dataset.copyMove = String(current().copyMove);
    renderer.domElement.dataset.movePreview = String(!!moved);
    renderer.domElement.dataset.copyRotation = String(!!rotation?.copy);
    renderer.domElement.dataset.rotationPivot = rotation ? JSON.stringify(rotation.pivot) : '';
    renderer.domElement.dataset.rotationAxis = rotation ? JSON.stringify(rotation.axis) : '';
    renderer.domElement.dataset.rotationGrip = '';
    renderer.domElement.dataset.rotationGripPreview = '';
    renderer.domElement.dataset.detailPreview = current().detailPreview?.body.id ?? '';
    renderer.domElement.dataset.detailPreviewSize = current().detailPreviewSize?.toString() ?? '';
    renderer.domElement.dataset.offsetPreview = current().offsetOutline
      ? String(current().offsetPreviewDistance)
      : '';
    if (current().spherePreview && current().preview?.feature.type === 'profile-extrusion') {
      const preview = current().preview!;
      const feature = preview.feature;
      if (feature.type === 'profile-extrusion' && feature.profile.kind === 'circle') {
        const ball = new THREE.Mesh(
          new THREE.SphereGeometry(
            feature.profile.radius,
            current().sphereSegments ?? 32,
            current().sphereSegments ? Math.max(2, Math.round(current().sphereSegments! / 2)) : 20,
          ).rotateX(Math.PI / 2),
          new THREE.MeshStandardMaterial({
            color: '#5d9782',
            transparent: true,
            opacity: 0.5,
            depthWrite: false,
          }),
        );
        ball.position.set(...(preview.origin.map((n, i) => n + feature.frame.origin[i]) as Vec3));
        ghost.add(ball);
      }
    }
    if (current().tool === 'offset' && current().offsetOutline) {
      // meshEdges returns disconnected segment pairs, not a connected polyline.
      const outline = new LineSegments2(
        new LineSegmentsGeometry().setPositions(current().offsetOutline!),
        new LineMaterial({
          color: 0x168ab8,
          linewidth: 2.5,
          depthTest: false,
          depthWrite: false,
          toneMapped: false,
          resolution: new THREE.Vector2(container.clientWidth, container.clientHeight),
        }),
      );
      outline.renderOrder = 96;
      ghost.add(outline);
    }
    const revolutionAxis = current().revolutionAxis;
    if (revolutionAxis && Math.hypot(...revolutionAxis.direction) > 1e-8) {
      const result = current().surfacePreview?.body;
      const size = result
        ? Math.max(result.feature.width, result.feature.depth, result.feature.height, 10) * 0.75
        : 150;
      const direction = unit(revolutionAxis.direction);
      const geometry = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(...add(revolutionAxis.origin, scale(direction, -size))),
        new THREE.Vector3(...add(revolutionAxis.origin, scale(direction, size))),
      ]);
      const line = new THREE.Line(
        geometry,
        new THREE.LineDashedMaterial({
          color: '#c45aa0',
          dashSize: size / 15,
          gapSize: size / 25,
          depthTest: false,
          depthWrite: false,
          toneMapped: false,
        }),
      );
      line.computeLineDistances();
      line.renderOrder = 120;
      ghost.add(line, pointMarker(revolutionAxis.origin, '#c45aa0', 12));
    }
    renderer.domElement.dataset.surfacePreview = current().surfacePreview ? 'true' : 'false';
    if ((current().tool === 'detail' && current().detailPreview) || current().surfacePreview) {
      const previews = current().surfacePreview
        ? [current().surfacePreview!]
        : (current().detailPreviews ?? [current().detailPreview!]);
      for (const { mesh: data, body } of previews) {
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(data.vertices, 3));
        geometry.setAttribute('normal', new THREE.Float32BufferAttribute(data.normals, 3));
        geometry.setIndex(data.triangles);
        const surface = new THREE.Mesh(
          geometry,
          new THREE.MeshStandardMaterial({
            color: body.color,
            roughness: 0.8,
            side: THREE.DoubleSide,
            polygonOffset: true,
            polygonOffsetFactor: 1,
            polygonOffsetUnits: 1,
          }),
        );
        surface.userData.orbitSurface = true;
        ghost.add(surface);
        // Smooth detail previews show the surface and the explicit orange selection.
        // CAD seam/radius lines remain available in the part's editing view.
        if (current().surfacePreview || current().editingBodyId === body.id) {
          const outline = new THREE.BufferGeometry();
          outline.setAttribute('position', new THREE.Float32BufferAttribute(data.edges, 3));
          ghost.add(
            new THREE.LineSegments(outline, new THREE.LineBasicMaterial({ color: '#267aa8' })),
          );
        }
      }
      render();
      return;
    }
    if (rotation) {
      const transform = new THREE.Matrix4()
        .makeTranslation(...rotation.pivot)
        .multiply(
          new THREE.Matrix4().makeRotationAxis(
            new THREE.Vector3(...unit(rotation.axis)),
            THREE.MathUtils.degToRad(rotation.angle),
          ),
        )
        .multiply(new THREE.Matrix4().makeTranslation(...(rotation.pivot.map((n) => -n) as Vec3)));
      if (!rotation.picking && Math.abs(rotation.angle % 360) > 1e-8) {
        for (const data of workingMeshes().filter((m) => rotation.ids.includes(m.id))) {
          const body = current().bodies.find((b) => b.id === data.id)!;
          const geometry = new THREE.BufferGeometry();
          geometry.setAttribute('position', new THREE.Float32BufferAttribute(data.vertices, 3));
          geometry.setAttribute('normal', new THREE.Float32BufferAttribute(data.normals, 3));
          geometry.setIndex(data.triangles);
          geometry.applyMatrix4(transform);
          const surface = new THREE.Mesh(
            geometry,
            new THREE.MeshStandardMaterial({
              color: body.color,
              roughness: 0.8,
              side: THREE.DoubleSide,
              polygonOffset: true,
              polygonOffsetFactor: 1,
              polygonOffsetUnits: 1,
            }),
          );
          surface.userData.orbitSurface = true;
          ghost.add(surface);
          const outline = new THREE.BufferGeometry();
          outline.setAttribute('position', new THREE.Float32BufferAttribute(data.edges, 3));
          outline.applyMatrix4(transform);
          ghost.add(
            new THREE.LineSegments(outline, new THREE.LineBasicMaterial({ color: '#26765b' })),
          );
        }
      }
      rotationModelRadius = rotationRadius(
        workingBodies().filter((b) => rotation.ids.includes(b.id)),
      );
      rotationRings = new THREE.Group();
      rotationRings.position.set(...rotation.pivot);
      ghost.add(rotationRings);
      for (const handle of rotationHandles({ ...rotation, pivot: [0, 0, 0] }, workingBodies(), 1)) {
        const ring = new Line2(
          new LineGeometry().setPositions(handle.points.flat()),
          new LineMaterial({
            color: new THREE.Color(handle.color).getHex(),
            linewidth: Math.abs(dot(handle.axis, rotation.axis)) > 0.999 ? 3 : 1.8,
            depthTest: false,
            transparent: true,
            opacity: rotation.picking ? 0.25 : 0.8,
            toneMapped: false,
            resolution: new THREE.Vector2(container.clientWidth, container.clientHeight),
          }),
        );
        ring.renderOrder = 96;
        rotationRings.add(ring);
      }
      const grip = resolveRotationGrip(rotation, workingBodies(), workingMeshes()),
        movingGrip = rotatePoint(grip, rotation.pivot, rotation.axis, rotation.angle);
      renderer.domElement.dataset.rotationGrip = JSON.stringify(grip);
      renderer.domElement.dataset.rotationGripPreview = JSON.stringify(movingGrip);
      const line = new Line2(
        new LineGeometry().setPositions([...rotation.pivot, ...movingGrip]),
        new LineMaterial({
          color: 0x398ac6,
          linewidth: 2,
          depthTest: false,
          depthWrite: false,
          transparent: true,
          opacity: 0.8,
          toneMapped: false,
          resolution: new THREE.Vector2(container.clientWidth, container.clientHeight),
        }),
      );
      line.renderOrder = 98;
      ghost.add(
        line,
        pointMarker(rotation.pivot, '#e39145', 14),
        pointMarker(movingGrip, '#398ac6', 14),
      );
    }
    extrusionLabels.forEach((label) => label.element.remove());
    extrusionLabels.length = 0;
    const target = current().faceTarget;
    renderer.domElement.dataset.toolFace = target ? `${target.bodyId}:${target.face}` : '';
    if (current().tool === 'extrude' && target) {
      const data = current().meshes.find((m) => m.id === target.bodyId),
        face = data?.faces.find((f) => f.ref === target.face);
      if (data && face) {
        facePreview.update(
          data,
          face,
          target,
          current().faceDistance,
          !(
            current().selected === target.bodyId &&
            current().selectedFace === target.face &&
            Math.abs(current().faceDistance) < 1e-6
          ),
        );
        const span = current().faceSpan;
        if (span) {
          const distance = current().faceDistance;
          const start = new THREE.Vector3(...span.start),
            base = new THREE.Vector3(...span.end),
            end = start.clone().addScaledVector(new THREE.Vector3(...target.normal), distance);
          const final = span.solid ? Math.max(0, span.depth + distance) : Math.abs(distance);
          const cameraDirection = new THREE.Vector3();
          camera.getWorldDirection(cameraDirection);
          const side = new THREE.Vector3(...target.normal).cross(cameraDirection);
          if (side.lengthSq() < 1e-8) side.set(1, 0, 0).cross(new THREE.Vector3(...target.normal));
          const pixels =
            camera instanceof THREE.OrthographicCamera
              ? (2 * halfHeight) / camera.zoom / container.clientHeight
              : (2 *
                  camera.position.distanceTo(start) *
                  Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) /
                container.clientHeight;
          side.normalize().multiplyScalar(pixels * 5);
          const dimension = (
            a: THREE.Vector3,
            b: THREE.Vector3,
            text: string,
            kind: string,
            color: string,
          ) => {
            const coordinates = [
              ...a.toArray(),
              ...b.toArray(),
              ...a.clone().sub(side).toArray(),
              ...a.clone().add(side).toArray(),
              ...b.clone().sub(side).toArray(),
              ...b.clone().add(side).toArray(),
            ];
            ghost.add(
              new THREE.LineSegments(
                new THREE.BufferGeometry().setAttribute(
                  'position',
                  new THREE.Float32BufferAttribute(coordinates, 3),
                ),
                new THREE.LineBasicMaterial({ color, depthTest: false, depthWrite: false }),
              ),
            );
            const element = document.createElement('div');
            element.className = `extrusion-label ${kind}`;
            element.dataset.testid = `extrusion-${kind}`;
            element.textContent = text;
            container.append(element);
            extrusionLabels.push({
              element,
              point: a.clone().add(b).multiplyScalar(0.5),
              xray: true,
            });
          };
          dimension(
            base,
            final > 0 ? end : base,
            `Toteutuva kokonaismitta ${formatLength(final)} mm`,
            'remaining',
            '#137d52',
          );
          if (Math.abs(distance) >= 0.001)
            dimension(
              start,
              end,
              `${distance > 0 ? '+' : ''}${formatLength(distance)} mm`,
              'delta',
              distance < 0 ? '#bd5a30' : '#1268b2',
            );
        }
      } else facePreview.clear();
      render();
      return;
    }
    if (moving && source) {
      // Whole-part hover already colors the real part. A coincident transparent
      // copy doubles the triangles and adds overdraw before a move even starts.
      if (!moved) {
        render();
        return;
      }
      ghost.position.copy(
        new THREE.Vector3(...moving.origin).sub(new THREE.Vector3(...source.origin)),
      );
      if (!reuseMove) {
        const material = new THREE.MeshStandardMaterial({
          forceSinglePass: true,
          color: current().selectedGroupId ? '#7c5cff' : '#3b967a',
          transparent: true,
          opacity: 0.32,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const edgeMaterial = new THREE.LineBasicMaterial({
          color: current().selectedGroupId ? '#4f2cc9' : '#17755d',
          depthTest: false,
        });
        for (const id of selectedIds) {
          const node = bodyNodes.get(id);
          if (!node) continue;
          const mesh = new THREE.Mesh(node.mesh.geometry, [material.clone()]);
          mesh.userData = { orbitSurface: true, sharedGeometry: true };
          const outline = new THREE.LineSegments(node.outline.geometry, edgeMaterial.clone());
          outline.userData.sharedGeometry = true;
          const animationMatrix = current().animation?.matrices.get(id);
          if (animationMatrix)
            for (const object of [mesh, outline]) {
              object.matrixAutoUpdate = false;
              object.matrix.copy(animationMatrix);
            }
          ghost.add(mesh, outline);
        }
        material.dispose();
        edgeMaterial.dispose();
        const bodyById = new Map(current().bodies.map((b) => [b.id, b]));
        moveBatches.sync(
          (current().animation ? [] : [...selectedIds]).flatMap((id, index) => {
            const body = bodyById.get(id),
              mesh = ghost.children[index * 2],
              outline = ghost.children[index * 2 + 1];
            if (!body || !(mesh instanceof THREE.Mesh) || !(outline instanceof THREE.LineSegments))
              return [];
            return [
              {
                id,
                shape: bodyNodes.get(id)!.shape,
                style: 'move',
                origin: body.origin,
                mesh,
                outline,
              },
            ];
          }),
        );
      }
      moveBatches.group.position.copy(ghost.position);
      render();
      return;
    }
    const body = current().preview;
    renderer.domElement.dataset.shapePreview =
      body && ['rectangle', 'circle'].includes(current().tool) ? 'true' : 'false';
    if (body) {
      const constructionLine = body.purpose === 'construction' && !featureIsSolid(body.feature);
      const { width, depth, height } = body.feature;
      let geometry: THREE.BufferGeometry;
      const position = new THREE.Vector3(...body.origin);
      if (body.feature.type === 'profile-extrusion') {
        const { profile, frame, distance } = body.feature;
        const shape = new THREE.Shape(profilePoints(profile).map((p) => new THREE.Vector2(...p)));
        geometry = distance
          ? new THREE.ExtrudeGeometry(shape, {
              depth: Math.abs(distance),
              bevelEnabled: false,
              steps: 1,
            })
          : new THREE.ShapeGeometry(shape);
        if (distance < 0) geometry.translate(0, 0, distance);
        const matrix = new THREE.Matrix4().makeBasis(
          new THREE.Vector3(...frame.u),
          new THREE.Vector3(...frameV(frame)),
          new THREE.Vector3(...frame.normal),
        );
        matrix.setPosition(...frame.origin);
        geometry.applyMatrix4(matrix);
      } else if (body.feature.type === 'polygon-extrusion') {
        const shape = new THREE.Shape(body.feature.points.map((p) => new THREE.Vector2(...p)));
        geometry = height
          ? new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false, steps: 1 })
          : new THREE.ShapeGeometry(shape);
      } else if (
        body.feature.type === 'union' ||
        body.feature.type === 'brep' ||
        body.feature.type === 'planar-polygon'
      ) {
        const data = current().meshes.find((m) => m.id === body.id),
          source = current().bodies.find((b) => b.id === body.id);
        if (!data || !source) return;
        geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(data.vertices, 3));
        geometry.setIndex(data.triangles);
        position.sub(new THREE.Vector3(...source.origin));
      } else {
        geometry = new THREE.BoxGeometry(width, depth, Math.max(height, 0.1));
        position.add(new THREE.Vector3(width / 2, depth / 2, height / 2));
      }
      const mesh = new THREE.Mesh(
        geometry,
        new THREE.MeshBasicMaterial({
          color: '#3b967a',
          transparent: true,
          opacity: constructionLine ? 0 : 0.22,
          depthWrite: false,
          side: THREE.DoubleSide,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        }),
      );
      mesh.position.copy(position);
      mesh.userData.orbitSurface = !constructionLine;
      ghost.add(mesh);
      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(geometry),
        constructionLine
          ? new THREE.LineDashedMaterial({
              color: '#487b91',
              dashSize: 8,
              gapSize: 4,
              depthTest: false,
            })
          : new THREE.LineBasicMaterial({ color: '#17755d', depthTest: false }),
      );
      edges.position.copy(position);
      if (constructionLine) edges.computeLineDistances();
      ghost.add(edges);
    }
    render();
  };
  const guides = new THREE.Group();
  scene.add(guides);
  const penGuides = new THREE.Group();
  scene.add(penGuides);
  const annotationCount = () => {
    renderer.domElement.dataset.annotationPoints = String(
      [...guides.children, ...penGuides.children].filter(
        (object) => object.userData.annotationPoint,
      ).length,
    );
  };
  const guideAnnotations = new Map<string, ReturnType<typeof createGuideAnnotation>>();
  let annotatedMeshes: Props['meshes'] | undefined;
  let annotatedSelection = '';
  let savedPenMarkers: ReturnType<typeof pointMarker>[] = [];
  const annotations = () => {
    const props = current(),
      all = props.guides.filter((g) => !g.hidden && g.id !== props.guidePreview?.id);
    if (props.guidePreview) all.push(props.guidePreview);
    const ids = new Set(all.map((g) => g.id));
    for (const [id, entry] of guideAnnotations)
      if (!ids.has(id)) {
        entry.dispose();
        guideAnnotations.delete(id);
      }
    labels.length = 0;
    for (const guide of all) {
      let entry = guideAnnotations.get(guide.id);
      if (!entry) {
        entry = createGuideAnnotation(container, guides);
        guideAnnotations.set(guide.id, entry);
      }
      if (
        entry.update(
          guide,
          props.bodies,
          props.selectedGuideIds.includes(guide.id),
          props.guideXray || !!guide.xray,
        )
      )
        labels.push(entry.label);
      else {
        entry.dispose();
        guideAnnotations.delete(guide.id);
      }
    }
    // Finished open pen paths keep their actual CAD vertices visible too.
    // Avoid tessellation points on circles, fillets and solid model edges.
    const selection = props.selectedIds.join('|');
    if (annotatedMeshes !== props.meshes || annotatedSelection !== selection) {
      for (const marker of savedPenMarkers) {
        guides.remove(marker);
        marker.geometry.dispose();
        disposeMaterial(marker.material);
      }
      savedPenMarkers = [];
      for (const mesh of props.meshes) {
        if (mesh.faces.length && !(mesh.curveStations && props.selectedIds.includes(mesh.id)))
          continue;
        for (const vertex of mesh.verticesCAD) {
          const marker = pointMarker(vertex.point, '#237b65', 12);
          marker.userData = { annotationPoint: true, xray: false };
          guides.add(marker);
          savedPenMarkers.push(marker);
        }
      }
      annotatedMeshes = props.meshes;
      annotatedSelection = selection;
    }
    annotationCount();
    render();
  };
  // Keep guide geometry, labels, textures and GPU programs alive while the
  // pointer moves. Only the active pen path changes, never the saved guides.
  const penPath = new Line2(
    new LineGeometry(),
    new LineMaterial({
      color: '#237b65',
      linewidth: 2.5,
      depthTest: false,
      depthWrite: false,
    }),
  );
  penPath.renderOrder = 90;
  penPath.visible = false;
  const penHandles = new Line2(
    new LineGeometry(),
    new LineMaterial({
      color: '#df741f',
      linewidth: 1,
      dashed: true,
      dashSize: 8,
      gapSize: 5,
      depthTest: false,
    }),
  );
  penHandles.renderOrder = 91;
  penHandles.visible = false;
  penGuides.add(penPath, penHandles);
  const penMarkers: ReturnType<typeof pointMarker>[] = [];
  const penAnnotations = () => {
    const props = current();
    renderer.domElement.dataset.penPoints = JSON.stringify(props.penPoints);
    renderer.domElement.dataset.penHover = JSON.stringify(props.penHover ?? null);
    const points = [...props.penPoints];
    if (points.length && props.penHover) points.push(props.penHover);
    penPath.visible = points.length > 1;
    penHandles.visible =
      points.length > 1 && props.penMode === 'bezier' && props.bezierStyle === 'bezier';
    if (penPath.visible) {
      penPath.geometry.dispose();
      penPath.geometry = new LineGeometry().setPositions(
        (props.penMode === 'bezier'
          ? sampleBezier(props.bezierStyle === 'smooth' ? throughPoints(points) : points)
          : points
        ).flat(),
      );
      penPath.material.resolution.set(container.clientWidth, container.clientHeight);
    }
    if (penHandles.visible) {
      penHandles.geometry.dispose();
      penHandles.geometry = new LineGeometry().setPositions(points.flat());
      penHandles.computeLineDistances();
      penHandles.material.resolution.set(container.clientWidth, container.clientHeight);
    }
    while (penMarkers.length > props.penPoints.length) {
      const marker = penMarkers.pop()!;
      penGuides.remove(marker);
      marker.geometry.dispose();
      disposeMaterial(marker.material);
    }
    props.penPoints.forEach((p, i) => {
      if (!penMarkers[i]) {
        const marker = pointMarker(p, i === 0 ? '#f0a12c' : '#237b65', i === 0 ? 14 : 12);
        marker.userData = { annotationPoint: true, xray: true };
        penMarkers.push(marker);
        penGuides.add(marker);
      }
      penMarkers[i].position.set(...p);
    });
    annotationCount();
    render();
  };
  const setProjection = (projection: 'perspective' | 'orthographic') => {
    if ((projection === 'perspective') === (camera === perspective)) return;
    const direction = camera.position.clone().sub(controls.target).normalize();
    const next = projection === 'perspective' ? perspective : orthographic;
    next.up.copy(camera.up);
    if (next === orthographic) {
      halfHeight =
        camera.position.distanceTo(controls.target) *
        Math.tan(THREE.MathUtils.degToRad(perspective.fov / 2));
      orthographic.zoom = 1;
      next.position.copy(camera.position);
    } else {
      const visibleHalf = halfHeight / orthographic.zoom;
      next.position
        .copy(controls.target)
        .addScaledVector(
          direction,
          visibleHalf / Math.tan(THREE.MathUtils.degToRad(perspective.fov / 2)),
        );
    }
    camera = next;
    controls.object = camera;
    resize();
    controls.update();
  };
  const setCameraUp = (up: Vec3) => {
    // Named views use a different up vector at the poles. Refresh the cached
    // controls frame whenever changing view; orbit itself keeps world Z upright.
    camera.up.set(...up);
    navigation.dispose();
    controls = rebuildOrbitControls(controls, camera);
    navigation = installCameraNavigation(controls, renderer.domElement, navigationSurfaces);
    const target = controls.target.clone();
    navigation.sync(workingBodies(), current().selectedIds, current().editingBodyId);
    controls.target.copy(target);
    controls.addEventListener('change', cameraChanged);
    controls.addEventListener('change', knife.clear);
  };
  const orientCamera = (
    normal: Vec3,
    up: Vec3,
    projection: 'perspective' | 'orthographic' = 'orthographic',
  ) => {
    // Change direction around the current working center without fitting the model.
    setProjection(projection);
    const distance = camera.position.distanceTo(controls.target);
    setCameraUp(up);
    camera.position
      .copy(controls.target)
      .addScaledVector(new THREE.Vector3(...normal).normalize(), distance);
    controls.update();
    render();
  };
  const command = (command: CameraCommand) => {
    if (command.locate) {
      const ids = command.ids ?? current().selectedIds;
      locateHighlight.show(
        ids.flatMap((id) => {
          const node = bodyNodes.get(id);
          return node ? [{ id, mesh: node.mesh, outline: node.outline }] : [];
        }),
      );
    }
    if (command.type === 'view') {
      const view = command.view!;
      const normal = { iso: [1, -1.4, 1], front: [0, -1, 0], right: [1, 0, 0], top: [0, 0, 1] }[
        view
      ] as Vec3;
      orientCamera(
        normal,
        view === 'top' ? [0, 1, 0] : [0, 0, 1],
        view === 'iso' ? 'perspective' : 'orthographic',
      );
      if (command.fit) {
        const props = current(),
          box = bounds(props.bodies);
        const min = new THREE.Vector3(...box.min),
          max = new THREE.Vector3(...box.max);
        const radius =
          Math.max(max.distanceTo(min) * 0.65, 100) /
          Math.min(container.clientWidth / Math.max(container.clientHeight, 1), 1);
        controls.target.copy(min).add(max).multiplyScalar(0.5);
        camera.position
          .copy(controls.target)
          .addScaledVector(
            new THREE.Vector3(...normal).normalize(),
            radius / Math.tan(THREE.MathUtils.degToRad(perspective.fov / 2)),
          );
        halfHeight = radius;
        orthographic.zoom = 1;
        resize();
        controls.update();
      }
      return;
    }
    if (command.type === 'frame' && command.frame) {
      setProjection('orthographic');
      const frame = command.frame;
      const center = new THREE.Vector3(...frame.origin)
        .addScaledVector(new THREE.Vector3(...frame.u), (command.width ?? 0) / 2)
        .addScaledVector(new THREE.Vector3(...frameV(frame)), (command.height ?? 0) / 2);
      controls.target.copy(center);
      setCameraUp(frameV(frame));
      halfHeight =
        Math.max(
          command.height ?? 600,
          ((command.width ?? 600) * container.clientHeight) / container.clientWidth,
        ) * 0.6;
      orthographic.zoom = 1;
      camera.position
        .copy(center)
        .addScaledVector(new THREE.Vector3(...frame.normal), Math.max(1000, halfHeight * 3));
      resize();
      controls.update();
      render();
      return;
    }
    if (command.type === 'origin') {
      camera.position.sub(controls.target);
      controls.target.set(0, 0, 0);
      controls.update();
      render();
      return;
    }
    if (command.type === 'projection') setProjection(command.projection!);
    else {
      const props = current();
      const ids = command.ids ?? props.selectedIds;
      const items =
        command.type === 'fit' && ids.length
          ? workingBodies().filter((b) => ids.includes(b.id))
          : workingBodies();
      const box = bounds(items),
        min = new THREE.Vector3(...box.min),
        max = new THREE.Vector3(...box.max);
      const center = min.clone().add(max).multiplyScalar(0.5);
      const aspect = container.clientWidth / Math.max(container.clientHeight, 1);
      const radius = Math.max(max.distanceTo(min) * 0.65, 100) / Math.min(aspect, 1);
      const direction = camera.position.clone().sub(controls.target).normalize();
      controls.target.copy(center);
      camera.position
        .copy(center)
        .addScaledVector(
          direction,
          radius / Math.tan(THREE.MathUtils.degToRad(perspective.fov / 2)),
        );
      halfHeight = radius;
      orthographic.zoom = 1;
      resize();
      controls.update();
    }
    render();
  };
  workspaceViews = createWorkspaceViews(
    scene,
    renderer.domElement,
    current,
    () => camera,
    bodies,
    [bodies, ghost, bodyBatches.group, moveBatches.group, pickPreview],
    render,
    () => {
      renderer.shadowMap.needsUpdate = true;
    },
  );
  const knife = installKnife(renderer.domElement, container, () => camera, current);
  let cubePole = 0,
    cubePitchSign: number | undefined;
  viewCube = createViewCube(
    container,
    () => camera,
    (normal, up) => {
      knife.clear();
      orientCamera(normal, up);
      current().onCameraProjection?.('orthographic');
    },
    (dx, dy, first) => {
      if (first) {
        const facing = camera.getWorldDirection(new THREE.Vector3()).z;
        cubePole = Math.abs(facing) > 1 - 1e-8 ? -Math.sign(facing) : 0;
        cubePitchSign = undefined;
      }
      if (cubePitchSign === undefined && Math.abs(dy) > 1e-9)
        cubePitchSign = cubePole ? -cubePole * Math.sign(dy) : 1;
      rotateInView(controls, dx, dy * (cubePitchSign ?? 1));
      render();
    },
  );
  controls.addEventListener('change', knife.clear);
  let previewedTexture: string | undefined;
  const color = () => {
    const preview = current().colorPreview;
    const ids = new Set(preview?.ids);
    const colors = new Map(current().bodies.map((body) => [body.id, body.color]));
    for (const [id, node] of bodyNodes) {
      for (const material of node.mesh.material) {
        if (material.userData.faceSelection) continue;
        // Show the actual tint while editing; keep selection visible in the outline.
        if (
          ids.has(id) &&
          !material.userData.mirrorBacking &&
          material.userData.facePaintIndex === undefined
        )
          setMaterialColor(material, preview!.color);
        else
          setMaterialColor(
            material,
            material.userData.originalColor,
            material.userData.facePaintIndex !== undefined
              ? material.userData.surfaceColor
              : (colors.get(id) ?? material.userData.originalColor),
          );
      }
    }
    bodyBatches.refreshColors();
    render();
  };
  const texture = () => {
    const editing = current().editingTexture;
    for (const id of new Set([previewedTexture, editing?.id])) {
      if (!id) continue;
      const placement =
        editing?.id === id
          ? editing.texture
          : current().bodies.find((b) => b.id === id)?.appearance?.texture;
      if (placement)
        bodyNodes.get(id)?.mesh.material.forEach((material) => {
          if (material instanceof THREE.MeshPhysicalMaterial)
            if (material.userData.facePaintIndex === undefined)
              updateMaterialPlacement(material, placement);
        });
    }
    previewedTexture = editing?.id;
    textureEditor?.update();
    render();
  };
  textureEditor = installTextureEditing({
    host: container,
    canvas: renderer.domElement,
    camera: () => camera,
    hitAt: (ray) => {
      const hit = intersectModel(ray, bodies, 'selection')[0];
      return hit?.face
        ? {
            bodyId: hit.object.userData.id,
            point: hit.point,
            normal: hit.face.normal.clone().transformDirection(hit.object.matrixWorld),
          }
        : undefined;
    },
    current: () => {
      const props = current(),
        editing = props.editingTexture;
      const body = props.bodies.find((b) => b.id === editing?.id);
      return editing && body && !body.locked && !props.modalOpen
        ? {
            body,
            texture: editing.texture,
            change: (value) => props.onTexture?.(value),
            commit: () => current().onTextureCommit?.(),
          }
        : undefined;
    },
    enableCamera: (enabled) => {
      controls.enabled = enabled;
    },
  });
  let interactionSource: Props | undefined;
  let interactionProps: Props;
  const interactions = installInteractions({
    container,
    canvas: renderer.domElement,
    scene,
    bodies,
    guides,
    camera: () => camera,
    current: () => {
      const props = current();
      // Reference picking reads current state thousands of times. Adapt an immutable
      // React snapshot once, not once per edge, point and visibility test.
      if (props !== interactionSource) {
        interactionSource = props;
        interactionProps = {
          ...props,
          bodies: props.animation?.bodies ?? props.bodies,
          meshes: props.animation?.meshes ?? props.meshes,
          modalOpen: props.modalOpen || props.geometryActive || props.animation?.playing,
        };
      }
      return interactionProps;
    },
    render,
  });
  const syncGeometry = () => {
    const next = current().geometryEditing;
    if (editingGeometry?.geometry !== next?.geometry || editingGeometry?.bodyId !== next?.bodyId) {
      geometryEditor?.dispose();
      geometryEditor = undefined;
      if (next)
        geometryEditor = installGeometryStage({
          container,
          canvas: renderer.domElement,
          scene,
          camera: () => camera,
          controls: () => controls,
          current: () => current().geometryEditing!,
          render,
          referenceAt: interactions.pickReferencePoint,
        });
    }
    editingGeometry = next;
    geometryEditor?.update();
    renderer.domElement.dataset.geometryEditing = next?.bodyId ?? '';
    render();
  };
  const result: SceneApi = {
    pointHandles: pointHandles.update,
    animationCamera: {
      capture: () => {
        setProjection('perspective');
        return {
          position: camera.position.toArray(),
          target: controls.target.toArray(),
          focalLength: perspective.getFocalLength(),
        };
      },
      show: (view) => {
        showAnimationCamera(view);
        render();
      },
    },
    geometry: syncGeometry,
    capture: async (format = 'screen') => {
      await materialLibrary.ready();
      if (disposed) throw new Error('Mallinnusnäkymä on suljettu.');
      navigationGlass.finish();
      navigationGeometry.finish();
      const pixelRatio = renderer.getPixelRatio();
      const size = renderer.getSize(new THREE.Vector2());
      const gl = renderer.getContext();
      const maxDimension = Math.min(
        4096,
        renderer.capabilities.maxTextureSize,
        gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) as number,
      );
      const scale = modelCaptureScale(
        renderer.domElement.width,
        renderer.domElement.height,
        maxDimension,
      );
      try {
        if (format === 'screen') renderer.setPixelRatio(pixelRatio * scale);
        // captureModelView copies the pixels and overlays synchronously before decoding SVGs.
        // Do not await it here: restore the interactive buffer before the next browser frame.
        return captureModelView(
          renderer.domElement,
          container,
          (ctx, width, height) => {
            renderNow();
            const hidden = [
              pickPreview,
              locateHighlight.group,
              scene.getObjectByName('interaction-overlays'),
              scene.getObjectByName('geometry-editing-overlays'),
              scene.getObjectByName('wear-brush-overlays'),
              scene.getObjectByName('section-handles'),
              scene.getObjectByName('light-direction-helper'),
            ]
              .filter((object): object is THREE.Object3D => !!object)
              .map((object) => ({ object, visible: object.visible }));
            try {
              hidden.forEach(({ object }) => {
                object.visible = false;
              });
              if (format === 'screen') {
                renderer.render(scene, camera);
                ctx.drawImage(renderer.domElement, 0, 0);
              } else {
                // A3 can exceed the GPU's maximum single drawing buffer. Render
                // each part of the same view at print resolution using a private camera.
                const printCamera = camera.clone();
                const printRatio = width / container.clientWidth;
                const tile = Math.min(2048, maxDimension);
                if (tile < 1) throw new Error('Grafiikkalaite ei ole valmis A3-vientiin.');
                for (let y = 0; y < height; y += tile) {
                  for (let x = 0; x < width; x += tile) {
                    const w = Math.min(tile, width - x),
                      h = Math.min(tile, height - y);
                    // Keep screen-space line widths proportional to the page. Three floors the
                    // physical buffer size after multiplying by the pixel ratio.
                    renderer.setDrawingBufferSize(
                      (w + 1e-7) / printRatio,
                      (h + 1e-7) / printRatio,
                      printRatio,
                    );
                    if (
                      gl.drawingBufferWidth !== w ||
                      gl.drawingBufferHeight !== h ||
                      gl.isContextLost()
                    )
                      throw new Error('Grafiikkalaitteen muisti ei riitä A3-kuvaan.');
                    printCamera.setViewOffset(width, height, x, y, w, h);
                    renderer.render(scene, printCamera);
                    ctx.drawImage(renderer.domElement, x, y);
                  }
                }
              }
            } finally {
              hidden.forEach(({ object, visible }) => {
                object.visible = visible;
              });
              render();
            }
          },
          format,
        );
      } finally {
        renderer.setDrawingBufferSize(size.x, size.y, pixelRatio);
        render();
      }
    },
    motion: motionPreview.sync,
    animation: () => {
      animationPreview.sync();
      bodies.userData.spatialIndex = new BodySpatialIndex(workingBodies());
      navigation.sync(workingBodies(), current().selectedIds, current().editingBodyId);
      interactions.sync();
    },
    lens: () => {
      if (cameraHome) return;
      const fov = current().modelFov ?? defaultModelFov;
      if (perspective.fov === fov) return;
      perspective.fov = fov;
      perspective.updateProjectionMatrix();
      if (camera === perspective) cameraChanged();
    },
    light: render,
    texture,
    color,
    sync,
    workspaceViews: workspaceViews.sync,
    annotations,
    penAnnotations,
    interactionSync: () => {
      interactions.sync();
      knife.sync();
    },
    dimensionDisplay: render,
    previewAnnotationColor(kind, id, field, color) {
      if (kind === 'dimensions') previewDimensionColor(container, id, field, color);
      else if (guideAnnotations.get(id)?.previewColor(field, color)) render();
    },
    markupDisplay: updateMarkups,
    preview: () => {
      preview();
      interactions.movePreview();
      workspaceViews?.sync();
    },
    command: (next) => {
      knife.clear();
      command(next);
    },
    dispose() {
      disposed = true;
      pointHandles.dispose();
      navigationGlass.finish();
      navigationGeometry.finish();
      motionPreview.dispose();
      animationPreview.dispose();
      cameraRoute.dispose();
      lightHelper.dispose();
      geometryEditor?.dispose();
      cancelAnimationFrame(renderFrame);
      observer.disconnect();
      navigation.dispose();
      viewCube?.dispose();
      textureEditor?.dispose();
      controls.dispose();
      knife.dispose();
      interactions.dispose();
      guideAnnotations.forEach((entry) => entry.dispose());
      guideAnnotations.clear();
      disposeGroup(guides);
      disposeGroup(penGuides);
      labels.forEach((l) => l.element.remove());
      extrusionLabels.forEach((l) => l.element.remove());
      locateHighlight.dispose();
      disposeGroup(pickPreview);
      openingPreview.dispose();
      scalePreview.dispose();
      facePreview.dispose();
      disposeGroup(bodies);
      disposeGroup(ghost);
      workspaceViews?.dispose();
      moveBatches.dispose();
      bodyBatches.dispose();
      workspaceGrid?.dispose();
      modelDimensions.dispose();
      holdLabels.dispose();
      markupOverlay.remove();
      pointDimensions.dispose();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.Points) {
          obj.geometry.dispose();
          (Array.isArray(obj.material) ? obj.material : [obj.material]).forEach((m) => m.dispose());
        }
      });
      materialLibrary.dispose();
      metalEnvironment?.dispose();
      key.shadow.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
  try {
    resize();
    sync();
    return result;
  } catch (error) {
    result.dispose();
    throw error;
  }
}

export function Viewport(props: Props) {
  const host = useRef<HTMLDivElement>(null),
    latest = useRef(props),
    api = useRef<SceneApi | undefined>(undefined);
  const hadGeometry = useRef(false);
  const [error, setError] = useState('');
  const [generation, retry] = useState(0);
  latest.current = props;
  useEffect(() => {
    let unwatch: (() => void) | undefined;
    try {
      setError('');
      api.current = makeScene(host.current!, () => latest.current);
      latest.current.onCaptureReady?.(api.current.capture);
      latest.current.onAnnotationColorReady?.(api.current.previewAnnotationColor);
      latest.current.onAnimationCameraReady?.(api.current.animationCamera);
      if (generation && latest.current.meshes.length) api.current.command({ id: 0, type: 'fit' });
      const canvas = host.current!.querySelector('canvas')!;
      unwatch = watchGraphicsContext(
        canvas,
        () => setError(contextLostMessage),
        () => {
          setError('');
          api.current?.sync();
          api.current?.preview();
        },
      );
    } catch (cause) {
      console.error('Nivo: 3D-näkymän alustus epäonnistui', cause);
      setError(cause instanceof Error ? cause.message : '3D-näkymän alustus epäonnistui.');
    }
    return () => {
      latest.current.onCaptureReady?.(undefined);
      latest.current.onAnnotationColorReady?.(undefined);
      latest.current.onAnimationCameraReady?.(undefined);
      unwatch?.();
      api.current?.dispose();
      api.current = undefined;
    };
  }, [generation]);
  useEffect(() => {
    api.current?.sync();
    api.current?.interactionSync();
    api.current?.texture();
    api.current?.color();
    if (props.meshes.length && !hadGeometry.current) api.current?.command({ id: 0, type: 'fit' });
    hadGeometry.current = props.meshes.length > 0;
  }, [
    props.bodies,
    props.modelDisplay,
    props.meshes,
    props.selectedIds,
    props.heldSelectionIds,
    props.moveHoveredIds,
    props.selectionHoveredIds,
    props.pickHoveredIds,
    props.selectedGroupId,
    props.selectedFace,
    props.editingBodyId,
    props.scopeIds,
    props.tool,
    props.epoch,
    props.booleanTargets,
    props.booleanTools,
    props.opening,
    props.motion?.motions,
    !!props.motion,
    !!props.animation,
    props.motion?.activeId,
    props.axisStyle,
    props.axisLabels,
    props.gridStep,
    props.assets,
    props.editingTexture?.id,
    props.colorPreview?.ids.join(','),
  ]);
  useEffect(() => {
    api.current?.geometry();
    api.current?.interactionSync();
  }, [props.geometryEditing, props.geometryActive]);
  useEffect(() => api.current?.motion(), [props.motion]);
  useEffect(() => {
    api.current?.animation();
    api.current?.preview();
  }, [props.animation]);
  useEffect(() => api.current?.lens(), [props.modelFov]);
  useEffect(() => api.current?.light(), [props.lightEditing]);
  useEffect(
    () => api.current?.pointHandles(),
    [
      props.pointEditing?.points,
      props.pointEditing?.bodies,
      props.pointEditing?.selectedId,
      props.pointEditing?.axis,
    ],
  );
  useEffect(() => api.current?.color(), [props.colorPreview]);
  useEffect(() => api.current?.texture(), [props.editingTexture]);
  useEffect(
    () => api.current?.workspaceViews(),
    [
      props.section,
      props.sectionResult,
      props.sectionControls,
      props.sectionExtent,
      props.referenceImages,
      props.calibration,
      props.assets,
    ],
  );
  useEffect(
    () => api.current?.dimensionDisplay(),
    [
      props.dimensions,
      props.dimensionDisplay,
      props.selectedDimensionIds,
      props.dimensionLineStyle,
    ],
  );
  useEffect(
    () => api.current?.markupDisplay(),
    [props.markups, props.markupDraft, props.selectedMarkupIds, props.markupBodies],
  );
  useEffect(
    () => api.current?.preview(),
    [
      props.preview,
      props.placementPreview,
      props.revolutionAxis,
      props.spherePreview,
      props.sphereSegments,
      props.detailPreview,
      props.detailPreviews,
      props.surfacePreview,
      props.surfacePreviewSources,
      props.detailPreviewSize,
      props.faceTarget,
      props.faceDistance,
      props.faceSpan,
      props.tool,
      props.rotation,
      props.scaling,
      props.meshes,
      props.copyMove,
      props.selectedIds,
      props.selectedGroupId,
      props.selectedFace,
      props.offsetOutline,
      props.offsetPreviewDistance,
    ],
  );
  useEffect(
    () => api.current?.interactionSync(),
    [
      props.markupCommand,
      props.knifeMode,
      props.knifeCommand,
      props.reference,
      props.axis,
      props.constraintReset,
      props.penPoints.length,
      props.freeRotate,
      props.guideRotationStep,
      props.detailTarget,
      props.detailSize,
      props.detailSizeLocked,
    ],
  );
  useEffect(
    () => api.current?.penAnnotations(),
    [props.penPoints, props.penMode, props.bezierStyle, props.penHover],
  );
  useEffect(
    () => api.current?.annotations(),
    [
      props.guides,
      props.guidePreview,
      props.bodies,
      props.meshes,
      props.guideXray,
      props.selectedGuideId,
      props.selectedGuideIds,
      props.selectedIds,
    ],
  );
  useEffect(() => {
    if (props.command) api.current?.command(props.command);
  }, [props.command]);
  return (
    <>
      <div className="viewport" ref={host} />
      {error && (
        <div className="viewport-error" role="alert">
          <p>{error}</p>
          <button className="button outlined" onClick={() => retry((n) => n + 1)}>
            Yritä 3D-näkymää uudelleen
          </button>
        </div>
      )}
    </>
  );
}
