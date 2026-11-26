import { useEffect, useMemo, useRef, useState, type SetStateAction } from 'react';
import type { Body, BodyGroup } from '../model/project';
import { groupAncestors } from '../model/groups';

const storageKey = (id: string) => `nivo-tree-folds:${id}`;

/** Returns null when this project has never had fold state saved yet. */
function readSaved(id: string): Set<string> | null {
  try {
    const raw = localStorage.getItem(storageKey(id));
    if (raw === null) return null;
    const value: unknown = JSON.parse(raw);
    return new Set<string>(
      Array.isArray(value)
        ? value.filter((v): v is string => typeof v === 'string').slice(0, 1000)
        : [],
    );
  } catch {
    return null;
  }
}

/** Lives above the tree: changing tabs or hiding the browser must not reset folds.
 * Projects without saved fold state start with all groups collapsed so nested
 * trees stay tidy until the user opens them. */
export function useTreeExpansion(
  projectId: string,
  bodies: Body[],
  groups: BodyGroup[],
  selected: string[],
  primary?: string,
  selectedGroup?: string,
) {
  const initialFor = (id: string, groupList: BodyGroup[]) => {
    const saved = readSaved(id);
    return {
      collapsed: saved ?? new Set(groupList.map((g) => g.id)),
      hasSaved: saved !== null,
    };
  };

  const [state, setState] = useState(() => ({
    projectId,
    ...initialFor(projectId, groups),
  }));

  // When a project switches, initialize from localStorage (or all-collapsed if new).
  const activeState = useMemo(
    () => (state.projectId === projectId ? state : { projectId, ...initialFor(projectId, groups) }),
    [state, projectId, groups],
  );
  const collapsed = activeState.collapsed;

  // If a newly loaded project populates groups asynchronously before any user fold
  // action, keep those newly loaded groups collapsed by default.
  const knownGroupIds = useRef<Set<string>>(new Set(groups.map((g) => g.id)));
  useEffect(() => {
    if (state.projectId !== projectId) {
      knownGroupIds.current = new Set(groups.map((g) => g.id));
      setState({ projectId, ...initialFor(projectId, groups) });
      return;
    }
    if (!state.hasSaved && groups.length) {
      const added = groups.filter((g) => !knownGroupIds.current.has(g.id));
      if (added.length) {
        added.forEach((g) => knownGroupIds.current.add(g.id));
        setState((old) => {
          const next = new Set(old.collapsed);
          added.forEach((g) => next.add(g.id));
          return { ...old, collapsed: next };
        });
      }
    } else {
      groups.forEach((g) => knownGroupIds.current.add(g.id));
    }
  }, [projectId, groups, state.projectId, state.hasSaved]);

  const activeKey =
    selectedGroup ?? (primary && selected.includes(primary) ? primary : selected.at(-1));
  const parents = useMemo(
    () =>
      groupAncestors(
        groups,
        selectedGroup
          ? groups.find((g) => g.id === selectedGroup)?.parentId
          : bodies.find((b) => b.id === activeKey)?.groupId,
      ).map((g) => g.id),
    [groups, bodies, activeKey, selectedGroup],
  );
  const revealKey = activeKey ? JSON.stringify([projectId, activeKey, parents]) : '';
  const previous = useRef(revealKey);

  const setCollapsed = (update: SetStateAction<Set<string>>) =>
    setState((old) => {
      const base =
        old.projectId === projectId ? old.collapsed : initialFor(projectId, groups).collapsed;
      return {
        projectId,
        hasSaved: true,
        collapsed: typeof update === 'function' ? update(base) : update,
      };
    });

  useEffect(() => {
    if (state.projectId !== projectId || !state.hasSaved) return;
    try {
      localStorage.setItem(storageKey(projectId), JSON.stringify([...state.collapsed]));
    } catch {
      /* Storage can be unavailable; session state still works. */
    }
  }, [projectId, state]);

  useEffect(() => {
    if (previous.current === revealKey) return;
    previous.current = revealKey;
    if (parents.length)
      setCollapsed((old) => {
        if (!parents.some((id) => old.has(id))) return old;
        const next = new Set(old);
        parents.forEach((id) => next.delete(id));
        return next;
      });
  }, [revealKey]);

  return { collapsed, setCollapsed, activeKey, revealKey };
}
