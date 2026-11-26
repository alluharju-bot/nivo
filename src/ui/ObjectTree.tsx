import type { useTreeExpansion } from './useTreeExpansion';
import { TreeColorMenu, type TreeColorTarget } from './TreeColorMenu';
import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { VirtualTreeRows } from './VirtualTreeRows';
import { createPortal } from 'react-dom';
import {
  Palette,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Eye,
  EyeOff,
  FolderPlus,
  Folder,
  GripVertical,
  LockKeyhole,
  Unlock,
  Layers2,
  Boxes,
  Link2,
  Focus,
} from 'lucide-react';
import { groupAncestors, bodyLocked, type TreeMove } from '../model/groups';
import { bodyVisible } from '../model/transforms';
import type { Body, BodyGroup } from '../model/project';
import { useTreeDrag } from './useTreeDrag';

export function ObjectTree({
  expansion,
  onListColor,
  bodies,
  groups,
  selected,
  selectedGroupId,
  busy,
  arrangingDisabled,
  multiSelect,
  onMultiSelect,
  onSelect,
  onSelectGroup,
  onSelectRange,
  onFit,
  onBody,
  onGroup,
  onNewGroup,
  onMove,
}: {
  expansion: ReturnType<typeof useTreeExpansion>;
  onListColor: (ids: string[], groupId?: string, color?: string) => void;
  bodies: Body[];
  groups: BodyGroup[];
  selected: string[];
  selectedGroupId?: string;
  busy: boolean;
  arrangingDisabled: boolean;
  multiSelect: boolean;
  onMultiSelect: () => void;
  onSelect: (id: string, additive: boolean) => void;
  onSelectGroup: (id: string, additive: boolean) => void;
  onSelectRange: (ids: string[], additive: boolean) => void;
  onFit: (id: string) => void;
  onBody: (id: string, patch: Partial<Body>) => void;
  onGroup: (id: string, patch: Partial<BodyGroup>) => void;
  onNewGroup: () => void;
  onMove: (move: TreeMove, parentId?: string, bodyId?: string) => void;
}) {
  const rangeAnchor = useRef<string | undefined>(undefined);
  const { collapsed, setCollapsed, activeKey, revealKey } = expansion;
  const [colorMenu, setColorMenu] = useState<TreeColorTarget>();
  const rowStyle = (item: Body | BodyGroup) =>
    ({ '--tree-row-color': item.listColor }) as CSSProperties;
  const selectionParents = useMemo(() => {
    const chosen = new Set(selected);
    return new Set(
      bodies
        .filter((b) => chosen.has(b.id))
        .flatMap((b) => groupAncestors(groups, b.groupId).map((g) => g.id)),
    );
  }, [bodies, groups, selected]);
  const [renaming, setRenaming] = useState<string>();
  const { tree, drag, start, suppressClick } = useTreeDrag(
    groups,
    bodies,
    busy || arrangingDisabled,
    (move, parentId, bodyId) => {
      if (parentId)
        setCollapsed((old) => {
          const next = new Set(old);
          next.delete(parentId);
          return next;
        });
      onMove(move, parentId, bodyId);
    },
  );
  const selectedSet = useMemo(() => new Set(selected), [selected]);
  const { byGroup, children, groupCounts, groupBodyIds } = useMemo(() => {
    const byGroup = new Map<string | undefined, Body[]>();
    const children = new Map<string | undefined, BodyGroup[]>();
    const groupCounts = new Map<string, number>();
    const groupBodyIds = new Map<string, string[]>();
    for (const body of bodies) {
      const list = byGroup.get(body.groupId) ?? [];
      list.push(body);
      byGroup.set(body.groupId, list);
      for (const group of groupAncestors(groups, body.groupId)) {
        groupCounts.set(group.id, (groupCounts.get(group.id) ?? 0) + 1);
        const ids = groupBodyIds.get(group.id) ?? [];
        ids.push(body.id);
        groupBodyIds.set(group.id, ids);
      }
    }
    for (const group of groups) {
      const list = children.get(group.parentId) ?? [];
      list.push(group);
      children.set(group.parentId, list);
    }
    return { byGroup, children, groupCounts, groupBodyIds };
  }, [bodies, groups]);
  type FlatRow =
    | { kind: 'body'; body: Body; depth: number }
    | { kind: 'group'; group: BodyGroup; depth: number };
  const flatRows = useMemo(() => {
    const rows: FlatRow[] = [];
    const seen = new Set<string>();
    const append = (id?: string, depth = 0) => {
      for (const body of byGroup.get(id) ?? []) rows.push({ kind: 'body', body, depth });
      for (const group of children.get(id) ?? []) {
        if (seen.has(group.id)) continue;
        seen.add(group.id);
        rows.push({ kind: 'group', group, depth });
        if (!collapsed.has(group.id)) append(group.id, depth + 1);
      }
    };
    append();
    return rows;
  }, [byGroup, children, collapsed]);
  const rowKey = (item: FlatRow) => (item.kind === 'body' ? item.body.id : item.group.id);
  const selectRangeTo = (targetKey: string, additive: boolean) => {
    const anchorKey = rangeAnchor.current ?? activeKey ?? selected[0];
    const start = anchorKey ? flatRows.findIndex((r) => rowKey(r) === anchorKey) : -1;
    const end = flatRows.findIndex((r) => rowKey(r) === targetKey);
    if (start < 0 || end < 0) return false;
    if (!rangeAnchor.current) rangeAnchor.current = anchorKey;
    const slice = flatRows.slice(Math.min(start, end), Math.max(start, end) + 1);
    const ids = [
      ...new Set(
        slice.flatMap((r) =>
          r.kind === 'body' ? [r.body.id] : (groupBodyIds.get(r.group.id) ?? []),
        ),
      ),
    ];
    onSelectRange(ids, additive);
    return true;
  };
  const isGroupSelected = (groupId: string) => {
    if (selectedGroupId === groupId) return true;
    const ids = groupBodyIds.get(groupId);
    return !!ids?.length && ids.every((id) => selectedSet.has(id));
  };
  const lastRevealed = useRef(revealKey);
  useLayoutEffect(() => {
    if (lastRevealed.current === revealKey) return;
    lastRevealed.current = revealKey;
    if (!activeKey || bodies.length + groups.length > 400) return;
    const list = tree.current?.querySelector<HTMLElement>('.object-list');
    const row = tree.current?.querySelector<HTMLElement>(
      `[data-tree-key="${CSS.escape(activeKey)}"]`,
    );
    if (!list || !row) return;
    const view = list.getBoundingClientRect(),
      rect = row.getBoundingClientRect();
    if (rect.top < view.top) list.scrollTop += rect.top - view.top;
    else if (rect.bottom > view.bottom) list.scrollTop += rect.bottom - view.bottom;
  }, [activeKey, revealKey]);
  const dropClass = (id: string) =>
    drag?.drop?.id === id ? (drag.drop.allowed ? ' tree-drop-active' : ' tree-drop-invalid') : '';
  const rename = (item: Body | BodyGroup, kind: 'body' | 'group') => (
    <input
      className={kind === 'body' ? 'object-select object-rename' : 'object-rename group-rename'}
      autoFocus
      aria-label={kind === 'body' ? 'Kappaleen uusi nimi' : `Ryhmän nimi: ${item.name}`}
      defaultValue={item.name}
      maxLength={120}
      onFocus={(e) => e.target.select()}
      onBlur={(e) => {
        const name = e.target.value.trim();
        setRenaming(undefined);
        if (name && name !== item.name) (kind === 'body' ? onBody : onGroup)(item.id, { name });
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          e.currentTarget.blur();
        }
        if (e.key === 'Escape') {
          e.stopPropagation();
          e.currentTarget.value = item.name;
          setRenaming(undefined);
        }
      }}
    />
  );
  const row = (body: Body) => {
    const visible = bodyVisible(body, groups),
      held = bodyLocked(body, groups);
    const inheritedHold = groupAncestors(groups, body.groupId).some((g) => g.locked);
    const ids = selectedSet.has(body.id) ? selected : [body.id];
    return (
      <div
        key={body.id}
        data-tree-key={body.id}
        data-list-color={body.listColor}
        style={rowStyle(body)}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (!busy)
            setColorMenu({
              x: e.clientX,
              y: e.clientY,
              ids,
              name: ids.length > 1 ? `${ids.length} kappaletta` : body.name,
            });
        }}
        data-tree-drop={body.groupId ?? ''}
        data-tree-body={body.id}
        className={`object-row${dropClass(body.id)} ${held ? 'held' : ''} ${visible ? '' : 'hidden-body'} ${drag?.move.kind === 'bodies' && drag.move.ids.includes(body.id) ? 'tree-dragging' : ''}`}
      >
        {renaming === body.id ? (
          rename(body, 'body')
        ) : (
          <button
            data-testid={`body-${body.id}`}
            className={`object-select ${selectedSet.has(body.id) ? 'selected' : ''}`}
            disabled={busy}
            aria-pressed={selectedSet.has(body.id)}
            onPointerDown={(e) =>
              start(
                e,
                { kind: 'bodies', ids },
                ids.length > 1 ? `${ids.length} kappaletta` : body.name,
              )
            }
            onClick={(e) => {
              if (e.shiftKey && selectRangeTo(body.id, e.ctrlKey || e.metaKey)) return;
              rangeAnchor.current = body.id;
              onSelect(body.id, e.ctrlKey || e.metaKey);
            }}
            onDoubleClick={() => setRenaming(body.id)}
            onKeyDown={(e) => {
              if (e.key === 'F2') {
                e.preventDefault();
                setRenaming(body.id);
              }
            }}
            title={`${body.name} · vedä ryhmään tai toisen osan päälle · kaksoisnapsauta tai F2 nimeää`}
          >
            <span className="tree-drag-grip" aria-hidden="true">
              <GripVertical size={15} />
            </span>
            <span>{body.name}</span>
            {body.component && <Link2 size={12} aria-label="Linkitetty komponentti" />}
          </button>
        )}
        <button
          className="object-action"
          aria-label={`Keskitä: ${body.name}`}
          title="Paikanna osa · korosta 5 sekuntia myös muiden osien läpi"
          disabled={busy || !visible}
          onClick={() => onFit(body.id)}
        >
          <Focus size={14} />
        </button>
        <button
          className="object-action"
          disabled={busy || inheritedHold}
          aria-label={`${held ? 'Vapauta' : 'Kiinnitä'}: ${body.name}`}
          title={
            inheritedHold
              ? 'Yläryhmä on kiinnitetty'
              : body.locked
                ? 'Vapauta · G'
                : 'Kiinnitä paikalleen · G'
          }
          aria-pressed={held}
          onClick={() => onBody(body.id, { locked: !body.locked })}
        >
          {held ? <LockKeyhole size={14} /> : <Unlock size={14} />}
        </button>
        <button
          className="object-action"
          disabled={busy}
          aria-label={`${body.hidden ? 'Näytä' : 'Piilota'}: ${body.name}`}
          title={body.hidden ? 'Näytä kappale' : 'Piilota kappale'}
          onClick={() => onBody(body.id, { hidden: !body.hidden })}
        >
          {visible ? <Eye size={15} /> : <EyeOff size={15} />}
        </button>
      </div>
    );
  };
  const groupHeading = (group: BodyGroup) => {
    const ancestors = groupAncestors(groups, group.id);
    return (
      <div
        className={`object-group-heading${dropClass(group.id)}${selectionParents.has(group.id) ? ' contains-selection' : ''}`}
        data-tree-key={group.id}
        data-tree-drop={group.id}
        data-contains-selection={selectionParents.has(group.id)}
        data-list-color={group.listColor}
        style={rowStyle(group)}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (!busy)
            setColorMenu({
              x: e.clientX,
              y: e.clientY,
              ids: [],
              groupId: group.id,
              name: group.name,
            });
        }}
      >
        <button
          className="group-collapse"
          aria-label={`${collapsed.has(group.id) ? 'Avaa' : 'Sulje'} ryhmä: ${group.name}`}
          aria-expanded={!collapsed.has(group.id)}
          onClick={() =>
            setCollapsed((old) => {
              const next = new Set(old);
              if (next.has(group.id)) next.delete(group.id);
              else next.add(group.id);
              return next;
            })
          }
        >
          {collapsed.has(group.id) ? <ChevronRight size={15} /> : <ChevronDown size={15} />}
        </button>
        {renaming === group.id ? (
          rename(group, 'group')
        ) : (
          <button
            className="group-select"
            aria-label={`Valitse ryhmä: ${group.name}`}
            disabled={busy}
            aria-pressed={isGroupSelected(group.id)}
            onPointerDown={(e) => start(e, { kind: 'group', id: group.id }, group.name)}
            onClick={(e) => {
              if (e.shiftKey && selectRangeTo(group.id, e.ctrlKey || e.metaKey)) return;
              rangeAnchor.current = group.id;
              onSelectGroup(group.id, e.ctrlKey || e.metaKey);
            }}
            onDoubleClick={() => setRenaming(group.id)}
            onKeyDown={(e) => {
              if (e.key === 'F2') {
                e.preventDefault();
                setRenaming(group.id);
              }
            }}
            title={`${group.name} · vedä ryhmään tai toisen osan päälle · kaksoisnapsauta tai F2 nimeää`}
          >
            <span className="tree-drag-grip" aria-hidden="true">
              <GripVertical size={14} />
            </span>
            <span>
              {group.kind === 'assembly' ? (
                <Boxes size={13} aria-label="Kokoonpano" />
              ) : (
                <Folder size={13} aria-label="Ryhmä" />
              )}{' '}
              {group.name}
            </span>
            <small>{groupCounts.get(group.id) ?? 0}</small>
          </button>
        )}
        <button
          className="object-action"
          aria-label={`${group.locked ? 'Vapauta' : 'Kiinnitä'} ryhmä: ${group.name}`}
          title="Ryhmän kiinnitys · G"
          aria-pressed={ancestors.some((g) => g.locked)}
          disabled={busy || ancestors.slice(1).some((g) => g.locked)}
          onClick={() => onGroup(group.id, { locked: !group.locked })}
        >
          {ancestors.some((g) => g.locked) ? <LockKeyhole size={14} /> : <Unlock size={14} />}
        </button>
        <button
          className="object-action"
          aria-label={`${group.hidden ? 'Näytä' : 'Piilota'} ryhmä: ${group.name}`}
          title={group.hidden ? 'Näytä ryhmä' : 'Piilota ryhmä'}
          disabled={busy}
          onClick={() => onGroup(group.id, { hidden: !group.hidden })}
        >
          {ancestors.some((g) => g.hidden) ? <EyeOff size={15} /> : <Eye size={15} />}
        </button>
      </div>
    );
  };
  const groupRows = (parentId?: string): React.ReactNode =>
    groups
      .filter((g) => g.parentId === parentId)
      .map((group) => {
        return (
          <section
            key={group.id}
            className={`object-group ${isGroupSelected(group.id) ? 'selected-group' : ''} ${drag?.move.kind === 'group' && drag.move.id === group.id ? 'tree-dragging' : ''}`}
            data-testid={`group-${group.id}`}
          >
            {groupHeading(group)}
            {!collapsed.has(group.id) && (
              <div className="object-group-children">
                {bodies.filter((b) => b.groupId === group.id).map(row)}
                {groupRows(group.id)}
                {!bodies.some((b) => b.groupId === group.id) &&
                  !groups.some((g) => g.parentId === group.id) && (
                    <div className={`group-empty${dropClass(group.id)}`} data-tree-drop={group.id}>
                      Vedä kappaleita tähän
                    </div>
                  )}
              </div>
            )}
          </section>
        );
      });
  return (
    <div
      ref={tree}
      className={`object-tree ${drag ? 'tree-arranging' : ''}`}
      aria-label="Kappaleet ja ryhmät"
      data-body-count={bodies.length}
      onPointerDownCapture={() => {
        suppressClick.current = false;
      }}
      onClickCapture={(e) => {
        if (suppressClick.current && e.detail > 0) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
    >
      <div className="object-tree-heading">
        <button
          aria-label="Valinnan riviväri"
          title="Riviväri · myös rivin oikealla painikkeella"
          disabled={busy || (!selected.length && !selectedGroupId)}
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            setColorMenu({
              x: rect.left,
              y: rect.bottom,
              ids: selected,
              groupId: selectedGroupId,
              name: selectedGroupId
                ? (groups.find((g) => g.id === selectedGroupId)?.name ?? 'Ryhmä')
                : `${selected.length} kappaletta`,
            });
          }}
        >
          <Palette size={15} />
        </button>
        <button
          aria-pressed={multiSelect}
          onClick={onMultiSelect}
          title="Shift valitsee rivivälin. Ctrl/⌘ lisää tai poistaa yksittäisen osan."
        >
          Monivalinta
        </button>
        {groups.length > 0 && (
          <button
            type="button"
            aria-label={
              collapsed.size < groups.length ? 'Sulje kaikki ryhmät' : 'Avaa kaikki ryhmät'
            }
            title={collapsed.size < groups.length ? 'Sulje kaikki ryhmät' : 'Avaa kaikki ryhmät'}
            onClick={() =>
              setCollapsed(
                collapsed.size < groups.length ? new Set(groups.map((g) => g.id)) : new Set(),
              )
            }
          >
            {collapsed.size < groups.length ? (
              <ChevronsDownUp size={15} />
            ) : (
              <ChevronsUpDown size={15} />
            )}
          </button>
        )}
        <button
          disabled={busy || arrangingDisabled}
          onClick={onNewGroup}
          aria-label="Uusi ryhmä"
          title="Luo ryhmä valituista kappaleista"
        >
          <FolderPlus size={16} /> Ryhmä
        </button>
      </div>
      <div
        className={`tree-root-drop${dropClass('')}`}
        data-tree-drop=""
        data-testid="tree-root-drop"
      >
        <Layers2 size={14} /> Päätaso{' '}
        <span>{drag ? 'Pudota tähän' : 'Vedä tähän pois ryhmästä'}</span>
      </div>
      {bodies.length + groups.length > 400 ? (
        <VirtualTreeRows
          items={flatRows}
          itemKey={(item) => (item.kind === 'body' ? item.body.id : item.group.id)}
          activeKey={renaming ?? activeKey}
          render={(item) => (
            <div style={{ paddingLeft: Math.min(item.depth, 12) * 9 }}>
              {item.kind === 'body' ? (
                row(item.body)
              ) : (
                <section
                  className={`object-group ${isGroupSelected(item.group.id) ? 'selected-group' : ''}`}
                  data-testid={`group-${item.group.id}`}
                >
                  {groupHeading(item.group)}
                </section>
              )}
            </div>
          )}
        />
      ) : (
        <div className="object-list">
          {bodies.filter((b) => !b.groupId).map(row)}
          {groupRows()}
          {!bodies.length && !groups.length && <p className="empty-list">Ei vielä kappaleita.</p>}
        </div>
      )}
      <span className="sr-only" role="status">
        {drag
          ? `${drag.label}: ${drag.drop ? (drag.drop.allowed ? `Siirrä: ${drag.drop.name}` : 'Ei sallittu') : 'Valitse kohderyhmä'}`
          : ''}
      </span>
      {colorMenu && (
        <TreeColorMenu
          target={colorMenu}
          onClose={() => setColorMenu(undefined)}
          onChange={(color) => onListColor(colorMenu.ids, colorMenu.groupId, color)}
        />
      )}
      {drag &&
        createPortal(
          <div
            className={`tree-drag-preview ${drag.drop && !drag.drop.allowed ? 'invalid' : ''}`}
            data-testid="tree-drag-preview"
            style={{
              left: Math.max(8, Math.min(drag.x - 230, window.innerWidth - 238)),
              top: Math.min(drag.y + 18, window.innerHeight - 65),
            }}
          >
            <strong>{drag.label}</strong>
            <span>
              {drag.drop
                ? drag.drop.allowed
                  ? `→ ${drag.drop.name}`
                  : (drag.drop.reason ?? 'Ei oman ryhmän sisään')
                : 'Vedä ryhmään tai Päätasolle'}
            </span>
          </div>,
          document.body,
        )}
    </div>
  );
}
