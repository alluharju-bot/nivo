import {
  bounds,
  type Body,
  type BodyGroup,
  type ParametricSpec,
  type Project,
  type Vec3,
} from './project';
import { cabinetBodies, cabinetPlan, type CabinetOptions } from './cabinet';
import {
  doorPlan,
  openingBodies,
  windowPlan,
  type DoorOptions,
  type WindowOptions,
} from './openings';
import { interiorBodies, interiorPlan, type InteriorOptions } from './interiorElements';
import { bodyLocked, groupBodies } from './groups';
import type { Motion } from './motion';

type SavedRoleStyle = Pick<Body, 'color' | 'material' | 'appearance' | 'faceMaterials'>;

function captureRoleStyles(bodies: Body[]): Map<string, SavedRoleStyle> {
  const styles = new Map<string, SavedRoleStyle>();
  for (const body of bodies) {
    const role = body.parametricRole;
    if (!role || styles.has(role)) continue;
    styles.set(role, {
      color: body.color,
      material: body.material,
      appearance: body.appearance,
      faceMaterials: body.faceMaterials,
    });
  }
  return styles;
}

function applyRoleStyles(bodies: Body[], styles: Map<string, SavedRoleStyle>): Body[] {
  return bodies.map((body) => {
    const saved = body.parametricRole ? styles.get(body.parametricRole) : undefined;
    if (!saved) return body;
    return {
      ...body,
      color: saved.color,
      material: saved.material,
      appearance: saved.appearance,
      faceMaterials: saved.faceMaterials,
    };
  });
}

/** Find the parametric group owning the current selection (either a selected group or parts inside one). */
export function findParametricGroup(
  project: Project,
  selectedIds: string[],
  selectedGroupId?: string,
): BodyGroup | undefined {
  if (selectedGroupId) {
    const g = project.groups.find((item) => item.id === selectedGroupId);
    if (g?.parametric) return g;
  }
  if (!selectedIds.length) return undefined;
  const firstBody = project.bodies.find((b) => b.id === selectedIds[0]);
  if (!firstBody?.groupId) return undefined;
  const group = project.groups.find((g) => g.id === firstBody.groupId);
  if (!group?.parametric) return undefined;
  // Require every selected part to belong to this same parametric group.
  const memberIds = new Set(groupBodies(project, group.id).map((b) => b.id));
  if (selectedIds.every((id) => memberIds.has(id))) return group;
  return undefined;
}

/** Compute the current world anchor of a parametric group so resizing after moving stays in place. */
function currentAnchor(existing: Body[], fallbackOrigin: Vec3, spec: ParametricSpec): Vec3 {
  if (!existing.length) return fallbackOrigin;
  // For doors/windows with trim/sill extending past frame, anchor on the main frame parts if present.
  const frameOnly =
    spec.kind === 'door' || spec.kind === 'window'
      ? existing.filter((b) => b.parametricRole === 'frame')
      : existing;
  const basis = frameOnly.length ? frameOnly : existing;
  return bounds(basis).min;
}

/** Re-solve a dynamic parametric group (cabinet, door, window, or interior element) while
 * preserving board/frame thicknesses, gaps, current world location, user materials, and hinge motions. */
export function updateParametricGroup(
  project: Project,
  groupId: string,
  patch: Record<string, unknown>,
): { project: Project; bodies: Body[] } {
  const group = project.groups.find((g) => g.id === groupId);
  if (!group?.parametric) throw new Error('Valittu ryhmä ei ole dynaaminen komponentti.');
  const existing = groupBodies(project, groupId);
  if (existing.some((b) => bodyLocked(b, project.groups))) {
    throw new Error('Vapauta dynaamisen komponentin Hold-lukitus ennen mittojen muuttamista.');
  }

  const existingIds = new Set(existing.map((b) => b.id));
  const savedStyles = captureRoleStyles(existing);
  const rawOrigin = (group.parametric.params.origin as Vec3 | undefined) ?? [0, 0, 0];
  const anchor = currentAnchor(existing, rawOrigin, group.parametric);
  const mergedParams: Record<string, unknown> = {
    ...group.parametric.params,
    ...patch,
    origin: (patch.origin as Vec3 | undefined) ?? anchor,
  };

  let nextBodies: Body[] = [];
  let nextMotions: Motion[] = [...(project.motions ?? [])];

  if (group.parametric.kind === 'cabinet') {
    const opts = mergedParams as unknown as CabinetOptions;
    nextBodies = cabinetBodies(cabinetPlan(opts), groupId);
  } else if (group.parametric.kind === 'door') {
    const opts = mergedParams as unknown as DoorOptions;
    const { parts, hingePivot, hingeAngle } = doorPlan(opts);
    const built = openingBodies(parts, groupId);
    nextBodies = built.bodies;
    // Update or recreate any hinge motion attached to this door assembly.
    nextMotions = nextMotions.filter(
      (m) => !existingIds.has(m.anchorId) && !m.movingIds.some((id) => existingIds.has(id)),
    );
    if (opts.includeMotion && built.movingIds.length && built.anchorId) {
      nextMotions.push({
        id: project.motions?.find((m) => existingIds.has(m.anchorId))?.id ?? crypto.randomUUID(),
        name: `${opts.name.trim()} · avaus`,
        kind: 'hinge',
        anchorId: built.anchorId,
        movingIds: built.movingIds,
        pivot: hingePivot,
        axis: [0, 0, 1],
        amount: hingeAngle,
        duration: 1.2,
        easing: 'smooth',
      });
    }
  } else if (group.parametric.kind === 'window') {
    const opts = mergedParams as unknown as WindowOptions;
    nextBodies = openingBodies(windowPlan(opts), groupId).bodies;
  } else if (group.parametric.kind === 'interior') {
    const opts = mergedParams as unknown as InteriorOptions;
    nextBodies = interiorBodies(interiorPlan(opts), groupId);
  }

  nextBodies = applyRoleStyles(nextBodies, savedStyles);
  const nextGroup: BodyGroup = {
    ...group,
    name: String(mergedParams.name || group.name).trim() || group.name,
    parametric: {
      kind: group.parametric.kind,
      params: mergedParams as ParametricSpec['params'],
    },
  };

  return {
    bodies: nextBodies,
    project: {
      ...project,
      groups: project.groups.map((g) => (g.id === groupId ? nextGroup : g)),
      bodies: [...project.bodies.filter((b) => !existingIds.has(b.id)), ...nextBodies],
      motions: nextMotions,
    },
  };
}
