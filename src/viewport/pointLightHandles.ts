import { Camera, Matrix4, Vector3 } from 'three';
import { anchorFrame } from '../model/motion';
import type { Body, RenderPointLight, Vec3 } from '../model/project';
import { resolvePointLights } from '../render/lights';

export type PointLightEditing = {
  points: RenderPointLight[];
  bodies: Body[];
  selectedId: string;
  select: (id: string) => void;
  commit: (id: string, position: Vec3) => void;
};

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
        heightOnly: boolean;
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
          node.append(button('☼'), button('Z'));
          layer.append(node);
          nodes.set(point.id, node);
        }
        const [grip, height] = Array.from(node.children) as HTMLButtonElement[];
        const name = `Siirrä pistevaloa ${index}`;
        if (grip.title !== name) {
          grip.title = name;
          grip.setAttribute('aria-label', name);
          height.title = `Säädä pistevalon ${index} korkeutta`;
          height.setAttribute('aria-label', height.title);
        }
        const selected = point.id === state.selectedId;
        node.classList.toggle('selected', selected);
        height.hidden = !selected;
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
  const move = (e: PointerEvent) => {
    if (!drag || drag.pointer !== e.pointerId) return;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    const world = drag.origin.clone();
    if (drag.heightOnly) world.z -= dy * drag.down.length();
    else world.addScaledVector(drag.right, dx).addScaledVector(drag.down, dy);
    const local = world.applyMatrix4(drag.inverse);
    drag.position =
      dx === 0 && dy === 0
        ? drag.original.position
        : (local
            .toArray()
            .map((n) => Math.max(-100000, Math.min(100000, Math.round(n * 100) / 100))) as Vec3);
    drag.world.set(...drag.position).applyMatrix4(drag.fixtureFrame);
    if (!frame) frame = requestAnimationFrame(repaint);
  };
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
    const events = new AbortController();
    drag = {
      id: point.id,
      pointer: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      heightOnly: grip === grip.parentElement!.lastElementChild,
      origin,
      world: origin.clone(),
      original: point,
      position: point.position,
      fixtureFrame,
      inverse: fixtureFrame.clone().invert(),
      right: right.unproject(view).sub(origin),
      down: down.unproject(view).sub(origin),
      events,
    };
    layer.setPointerCapture(e.pointerId);
    state.select(point.id);
    interaction?.(true);
    window.addEventListener(
      'keydown',
      (event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopImmediatePropagation();
          finish(false);
        }
      },
      { capture: true, signal: events.signal },
    );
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
      finish(false);
      layer.remove();
    },
  };
}
