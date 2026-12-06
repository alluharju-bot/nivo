import { gunzipSync, strFromU8 } from 'fflate';
import { Matrix4 } from 'three';
import { transformMesh } from '../exchange/mesh';
import { parseProject, uid, type BodyGroup, type Project, type Vec3 } from './project';
import { reidentifyProject } from './projectImport';
import officeCatalog from './officeCatalog.json';

export { officeCatalog };
export type OfficeItem = (typeof officeCatalog)[number];

export function setDeskHeight(template: Project, height: number): Project {
  if (!Number.isFinite(height) || height < 720 || height > 1100)
    throw new Error('Valitse kannen korkeus väliltä 720–1 100 mm.');
  const delta = height - 1100;
  if (!delta) return template;
  return {
    ...template,
    bodies: template.bodies.map((body) => {
      if (body.parametricRole === 'cable') {
        const top = body.origin[2] + body.feature.height;
        return transformMesh(body, new Matrix4().makeScale(1, 1, (top + delta) / top));
      }
      const dz =
        body.parametricRole === 'top' ? delta : body.parametricRole === 'middle' ? delta / 2 : 0;
      return { ...body, origin: [body.origin[0], body.origin[1], body.origin[2] + dz] };
    }),
  };
}

export async function loadOfficeModel(item: OfficeItem, signal: AbortSignal): Promise<Project> {
  const url = `${import.meta.env.BASE_URL}interiors/office/${item.id}.nivo.gz`;
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error('Kalustemallia ei saatu ladattua.');
  const bytes = new Uint8Array(await response.arrayBuffer());
  // Some static hosts already expand .gz responses through Content-Encoding.
  return parseProject(
    strFromU8(bytes[0] === 0x1f && bytes[1] === 0x8b ? gunzipSync(bytes) : bytes),
  );
}

export function insertOfficeModel(project: Project, template: Project, origin: Vec3) {
  const assets = project.assets ?? {};
  // Editions of a shared texture normally have different content-based IDs. Preserve
  // locally edited assets too, including projects imported from outside the catalog.
  const conflict = Object.entries(template.assets ?? {}).some(
    ([id, asset]) => assets[id] && assets[id].dataUrl !== asset.dataUrl,
  );
  const source = conflict ? reidentifyProject(template) : template;
  const group: BodyGroup = {
    id: uid(),
    name: source.name,
    hidden: false,
    locked: false,
    kind: 'assembly',
  };
  const bodies = source.bodies.map((body) => ({
    ...body,
    id: uid(),
    groupId: group.id,
    origin: body.origin.map((v, i) => v + origin[i]) as Vec3,
  }));
  if (
    bodies.some((body) => body.origin.some((v) => !Number.isFinite(v) || Math.abs(v) > 100_000))
  ) {
    throw new Error('Sijainnin tulee olla mallin sallitulla alueella (±100 000 mm).');
  }
  return {
    group,
    bodies,
    project: {
      ...project,
      groups: [...project.groups, group],
      bodies: [...project.bodies, ...bodies],
      assets: { ...assets, ...source.assets },
    },
  };
}
