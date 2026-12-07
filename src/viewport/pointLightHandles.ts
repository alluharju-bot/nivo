import { Camera, Matrix4, Vector2, Vector3 } from 'three';
import { anchorFrame } from '../model/motion';
import {
  axisIndex,
  type Axis,
  type Body,
  type RenderPointLight,
  type Vec3,
} from '../model/project';
import { resolvePointLights } from '../render/lights';

export type PointLightEditing = {
  points: RenderPointLight[];
  bodies: Body[];
  selectedId: string;
  axis?: Axis;
  select: (id: string) => void;
  commit: (id: string, position: Vec3) => void;
};

const axes = ['x', 'y', 'z'] as const;

/** Limit travel along the whole line when a fixture-local coordinate reaches its limit. */
function moveOnAxis(start: Vec3, axis: Axis, distance: number, inverse: Matrix4): Vec3 {
  const offset = new Vector3().setComponent(axisIndex[axis], 1).transformDirection(inverse);
  for (const component of axes) {
    if (Math.abs(offset[component]) < 1e-12) offset[component] = 0;
  }
  offset.multiplyScalar(Math.round(distance * 100) / 100);
  let fraction = 1;
  for (let i = 0; i < 3; i++) {
    const step = offset.getComponent(i);
    if (step > 0) fraction = Math.min(fraction, (100000 - start[i]) / step);
    if (step < 0) fraction = Math.min(fraction, (-100000 - start[i]) / step);
  }
  return start.map((n, i) => n + fraction * offset.getComponent(i)) as Vec3;
}

/** Project editor controls into the viewport. The controls never enter a render scene. */
export function installPointLightHandles(
  host: HTMLElement,
  camera: () => Camera,
  current: () => PointLightEditing | undefined,
  preview?: (id: string, world: Vector3) => void,
  interaction?: (active: boolean) => void,
) {
  const layer = document.createElement('div');
  layer.className = 'point-light-handles';
  host.append(layer);
  const nodes = new Map<string, HTMLDivElement>();
  const button = (symbol: string) => {
    const node = document.createElement('button');
    node.type = 'button';
    node.textContent = symbol;
    return node;
  };
  let drag:
    | {
        id: string;
        pointer: number;
        x: number;
        y: number;
        axis?: Axis;
        delta: Vector2;
        travel: Record<Axis, Vector2>;
        origin: Vector3;
        original: RenderPointLight;
        world: Vector3;
        position: Vec3;
        fixtureFrame: Matrix4;
        inverse: Matrix4;
        right: Vector3;
        down: Vector3;
        events: AbortController;
      }
    | undefined;
  let frame = 0;
  const update = () => {
    const state = current();
    if (!state && !nodes.size && !drag) return;
    const keep = new Set<string>();
    if (state) {
      const positions = resolvePointLights(state.points, state.bodies);
      for (const point of positions) {
        keep.add(point.id);
        const index = state.points.findIndex((p) => p.id === point.id) + 1;
        let node = nodes.get(point.id);
        if (!node) {
          node = document.createElement('div');
          node.className = 'point-light-handle';
          node.dataset.pointId = point.id;
          node.append(button('☼'));
          for (const axis of axes) {
            const handle = button(axis.toUpperCase());
            handle.dataset.axis = axis;
            node.append(handle);
          }
          layer.append(node);
          nodes.set(point.id, node);
        }
        const [grip, ...handles] = Array.from(node.children) as HTMLButtonElement[];
        const name = `Siirrä pistevaloa ${index}`;
        if (grip.title !== name) {
          grip.title = name;
          grip.setAttribute('aria-label', name);
          for (const handle of handles) {
            handle.title =
              handle.dataset.axis === 'z'
                ? `Säädä pistevalon ${index} korkeutta`
                : `Siirrä pistevaloa ${index} ${handle.textContent}-akselilla`;
            handle.setAttribute('aria-label', handle.title);
          }
        }
        const selected = point.id === state.selectedId;
        node.classList.toggle('selected', selected);
        const activeAxis = drag?.id === point.id ? drag.axis : state.axis;
        for (const handle of handles) {
          handle.hidden = !selected;
          handle.classList.toggle('active-axis', selected && handle.dataset.axis === activeAxis);
        }
        const world = drag?.id === point.id ? drag.world : new Vector3(...point.position);
        const p = world.clone().project(camera());
        node.hidden = Math.abs(p.z) > 1 || Math.abs(p.x) > 1 || Math.abs(p.y) > 1;
        node.style.left = `${(1 + p.x) * 50}%`;
        node.style.top = `${(1 - p.y) * 50}%`;
      }
    }
    for (const [id, node] of nodes) {
      if (keep.has(id)) continue;
      node.remove();
      nodes.delete(id);
    }
    if (drag && !keep.has(drag.id)) finish(false);
  };
  const repaint = () => {
    frame = 0;
    if (drag) preview?.(drag.id, drag.world);
    update();
  };
  const finish = (save: boolean) => {
    const d = drag;
    if (!d) return;
    drag = undefined;
    d.events.abort();
    cancelAnimationFrame(frame);
    frame = 0;
    if (layer.hasPointerCapture(d.pointer)) layer.releasePointerCapture(d.pointer);
    const state = current();
    // Drop the temporary lighting override even if saving is rejected or cancelled.
    preview?.(d.id, d.origin);
    if (save && state) {
      const point = state.points.find((p) => p.id === d.id);
      if (
        point &&
        point.fixtureId === d.original.fixtureId &&
        point.position.every((v, i) => v === d.original.position[i]) &&
        d.position.some((v, i) => v !== point.position[i])
      ) {
        state.commit(d.id, d.position);
      }
    }
    interaction?.(false);
    update();
  };
  const applyDelta = () => {
    if (!drag) return;
    const { axis, delta, original } = drag;
    if (delta.x === 0 && delta.y === 0) drag.position = original.position;
    else if (axis) {
      drag.position = moveOnAxis(
        original.position,
        axis,
        delta.dot(drag.travel[axis]),
        drag.inverse,
      );
    } else {
      const local = drag.origin
        .clone()
        .addScaledVector(drag.right, delta.x)
        .addScaledVector(drag.down, delta.y)
        .applyMatrix4(drag.inverse);
      drag.position = local
        .toArray()
        .map((n) => Math.max(-100000, Math.min(100000, Math.round(n * 100) / 100))) as Vec3;
    }
    drag.world.set(...drag.position).applyMatrix4(drag.fixtureFrame);
    if (!frame) frame = requestAnimationFrame(repaint);
  };
  const move = (e: PointerEvent) => {
    if (!drag || drag.pointer !== e.pointerId) return;
    drag.delta.set(e.clientX - drag.x, e.clientY - drag.y);
    applyDelta();
  };
  // Register before the modelling shortcuts so a light drag owns its axis keys.
  const keydown = (event: KeyboardEvent) => {
    if (!drag || event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key.toLowerCase();
    if (key !== 'escape' && key !== 'x' && key !== 'y' && key !== 'z') return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.repeat) return;
    if (key === 'escape') finish(false);
    else {
      drag.axis = drag.axis === key ? undefined : key;
      applyDelta();
    }
  };
  window.addEventListener('keydown', keydown, true);
  layer.onpointerdown = (e) => {
    const grip = (e.target as HTMLElement).closest('button');
    const id = grip?.parentElement?.dataset.pointId;
    const state = current();
    const point = state?.points.find((item) => item.id === id);
    if (!grip || !state || !point || e.button !== 0 || drag) return;
    e.preventDefault();
    e.stopPropagation();
    const body = point.fixtureId && state.bodies.find((b) => b.id === point.fixtureId);
    if (point.fixtureId && !body) return;
    const fixtureFrame = body ? anchorFrame(body) : new Matrix4();
    const origin = new Vector3(...point.position).applyMatrix4(fixtureFrame);
    const view = camera();
    const screen = origin.clone().project(view);
    const rect = host.getBoundingClientRect();
    const right = screen.clone();
    right.x += 2 / rect.width;
    const down = screen.clone();
    down.y -= 2 / rect.height;
    right.unproject(view).sub(origin);
    down.unproject(view).sub(origin);
    const unitsPerPixel = down.length();
    const vertical = new Vector2(0, -unitsPerPixel);
    const projectedTravel = (axis: 'x' | 'y') => {
      const end = origin.clone();
      end[axis] += unitsPerPixel;
      end.project(view).sub(screen);
      const direction = new Vector2((end.x * rect.width) / 2, (-end.y * rect.height) / 2);
      // When looking along an axis its projection vanishes. Drag up to advance it.
      const lengthSq = direction.lengthSq();
      return lengthSq < 0.02 ? vertical : direction.multiplyScalar(unitsPerPixel / lengthSq);
    };
    const events = new AbortController();
    drag = {
      id: point.id,
      pointer: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      axis: (grip.dataset.axis as Axis | undefined) ?? state.axis,
      delta: new Vector2(),
      travel: { x: projectedTravel('x'), y: projectedTravel('y'), z: vertical },
      origin,
      world: origin.clone(),
      original: point,
      position: point.position,
      fixtureFrame,
      inverse: fixtureFrame.clone().invert(),
      right,
      down,
      events,
    };
    layer.setPointerCapture(e.pointerId);
    state.select(point.id);
    interaction?.(true);
    update();
    window.addEventListener('blur', () => finish(false), { signal: events.signal });
  };
  layer.onpointermove = move;
  layer.onpointerup = (e) => {
    if (drag?.pointer !== e.pointerId) return;
    move(e);
    finish(true);
  };
  layer.onpointercancel = layer.onlostpointercapture = (e) => {
    if (drag?.pointer === e.pointerId) finish(false);
  };
  layer.onclick = (e) => {
    const id = (e.target as HTMLElement).closest('button')?.parentElement?.dataset.pointId;
    if (e.detail === 0 && id) current()?.select(id);
  };
  return {
    update,
    dispose() {
      window.removeEventListener('keydown', keydown, true);
      finish(false);
      layer.remove();
    },
  };
}
