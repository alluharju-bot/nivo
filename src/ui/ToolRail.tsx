import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import {
  Shapes,
  Square,
  Circle,
  Pentagon,
  CircleDashed,
  ChevronRight,
  PanelsTopLeft,
  Grip,
  Ruler,
  MoveHorizontal,
  MessageSquare,
  Scan,
  Crosshair,
  DoorOpen,
  Sofa,
} from 'lucide-react';
import type { Tool } from '../viewport/Viewport';

export type ToolItem = { id: Tool; label: string; icon: ReactNode; shortcut: string };
export type ToolDock = 'left' | 'right' | 'top' | 'bottom';
export type MeasureMode = 'guide' | 'free' | 'dimension' | 'area' | 'note' | 'highlight';
const measureOptions = [
  {
    id: 'guide',
    label: 'Apuviiva',
    description: 'Tartuntalinja mallintamisen avuksi',
    icon: <Ruler />,
  },
  {
    id: 'free',
    label: 'Vapaa mittaviiva',
    description: 'Mittaa tai piirrä suora viiva',
    icon: <Ruler />,
  },
  {
    id: 'dimension',
    label: 'Dimensio',
    description: 'Kaksi pistettä ja sivulle sijoitettava mitta',
    icon: <MoveHorizontal />,
  },
  {
    id: 'area',
    label: 'Pinta-ala',
    description: 'Suorakulmioista yhdistetty pinta-alue',
    icon: <Scan />,
  },
  {
    id: 'highlight',
    label: 'Korostusalue',
    description: 'Rajaa alue ilman tekstiä tai geometriaa',
    icon: <Square />,
  },
  {
    id: 'note',
    label: 'Huomautus',
    description: 'Tekstilaatikko ja viiva kohdepisteeseen',
    icon: <MessageSquare />,
  },
] as const;
export function ToolRail({
  tools,
  compact = false,
  tool,
  busy,
  onTool,
  onShape,
  onCabinet,
  onOpenings,
  onInterior,
  onThroughShapes,
  onSweep,
  onRevolve,
  onSurfaceLevels,
  onGeometryEditing,
  dock,
  onDock,
  measureMode,
  measureMenu,
  onMeasureMenu,
  onMeasureMode,
}: {
  tools: ToolItem[];
  compact?: boolean;
  tool: Tool;
  busy: boolean;
  onTool: (tool: Tool) => void;
  onShape: (
    shape:
      'rectangle' | 'center-rectangle' | 'circle' | 'ellipse' | 'polygon' | 'sphere' | 'bezier',
  ) => void;
  onCabinet: () => void;
  onOpenings?: () => void;
  onInterior?: () => void;
  onThroughShapes: () => void;
  onSweep: () => void;
  onRevolve: () => void;
  onSurfaceLevels: () => void;
  onGeometryEditing: () => void;
  dock: ToolDock;
  onDock: (dock: ToolDock) => void;
  measureMode: MeasureMode;
  measureMenu: boolean;
  onMeasureMenu: (open: boolean) => void;
  onMeasureMode: (mode: MeasureMode) => void;
}) {
  const [open, setOpen] = useState(false);
  const [dockMenu, setDockMenu] = useState(false);
  const [drop, setDrop] = useState<ToolDock>();
  const drag = useRef<{ x: number; y: number }>(undefined);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const measureTrigger = useRef<HTMLButtonElement>(null);
  const measureList = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const list = open ? menu.current : measureList.current;
    const button = open ? trigger.current : measureTrigger.current;
    if ((!open && !measureMenu) || !list || !button) return;
    const place = () => {
      const rect = button.getBoundingClientRect();
      const x =
        dock === 'left'
          ? rect.right + 8
          : dock === 'right'
            ? rect.left - list.offsetWidth - 8
            : rect.left;
      const y =
        dock === 'top'
          ? rect.bottom + 8
          : dock === 'bottom'
            ? rect.top - list.offsetHeight - 8
            : rect.top;
      list.style.left = `${Math.max(8, Math.min(x, window.innerWidth - list.offsetWidth - 8))}px`;
      list.style.top = `${Math.max(8, Math.min(y, window.innerHeight - list.offsetHeight - 8))}px`;
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(list);
    window.addEventListener('resize', place);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', place);
    };
  }, [open, measureMenu, dock]);
  useEffect(() => {
    if (!open && !measureMenu) return;
    const activeMenu = open ? menu.current : measureList.current;
    const activeTrigger = open ? trigger.current : measureTrigger.current;
    (
      activeMenu?.querySelector<HTMLButtonElement>('[aria-checked="true"]') ??
      activeMenu?.querySelector<HTMLButtonElement>('button')
    )?.focus();
    const close = () => {
      setOpen(false);
      onMeasureMenu(false);
    };
    const outside = (e: PointerEvent) => {
      if (!activeMenu?.contains(e.target as Node) && !activeTrigger?.contains(e.target as Node))
        close();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        close();
        activeTrigger?.focus();
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        const buttons = Array.from(activeMenu?.querySelectorAll('button') ?? []);
        const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
        e.preventDefault();
        buttons[(at + (e.key === 'ArrowDown' ? 1 : buttons.length - 1)) % buttons.length]?.focus();
      }
    };
    document.addEventListener('pointerdown', outside);
    window.addEventListener('keydown', key, true);
    return () => {
      document.removeEventListener('pointerdown', outside);
      window.removeEventListener('keydown', key, true);
    };
  }, [open, measureMenu, onMeasureMenu]);
  useEffect(() => {
    if (!dockMenu) return;
    const outside = (event: PointerEvent) => {
      if (!(event.target as HTMLElement).closest('.dock-picker, .tool-grip')) setDockMenu(false);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        setDockMenu(false);
      }
    };
    document.addEventListener('pointerdown', outside);
    window.addEventListener('keydown', key, true);
    return () => {
      document.removeEventListener('pointerdown', outside);
      window.removeEventListener('keydown', key, true);
    };
  }, [dockMenu]);
  useEffect(() => setOpen(false), [tool]);
  return (
    <>
      <aside className="tool-rail" aria-label="Mallinnustyökalut">
        <button
          className="tool-grip"
          aria-label="Siirrä työkalupalkkia"
          title="Vedä reunaan tai valitse sijainti"
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            drag.current = { x: e.clientX, y: e.clientY };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (
              !drag.current ||
              Math.hypot(e.clientX - drag.current.x, e.clientY - drag.current.y) < 10
            )
              return;
            const r = e.currentTarget.closest('.workspace')!.getBoundingClientRect();
            const distances = {
              left: Math.abs(e.clientX - r.left),
              right: Math.abs(e.clientX - r.right),
              top: Math.abs(e.clientY - r.top),
              bottom: Math.abs(e.clientY - r.bottom),
            };
            setDrop(Object.entries(distances).sort((a, b) => a[1] - b[1])[0][0] as ToolDock);
          }}
          onPointerUp={() => {
            if (!drag.current) return;
            if (drop) {
              onDock(drop);
              setDockMenu(false);
            } else setDockMenu(!dockMenu);
            drag.current = undefined;
            setDrop(undefined);
          }}
          onPointerCancel={() => {
            drag.current = undefined;
            setDrop(undefined);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setDockMenu(!dockMenu);
            }
          }}
        >
          <Grip size={17} />
        </button>
        {tools
          .filter((t) => !['rectangle', 'circle'].includes(t.id))
          .map((t) => (
            <div className="rail-item" key={t.id}>
              {(
                { pen: 'Piirrä', move: 'Muokkaa', measure: 'Mittaa' } as Partial<
                  Record<Tool, string>
                >
              )[t.id] && (
                <span className="rail-section" aria-hidden="true">
                  {
                    (
                      { pen: 'Piirrä', move: 'Muokkaa', measure: 'Mittaa' } as Partial<
                        Record<Tool, string>
                      >
                    )[t.id]
                  }
                </span>
              )}
              {t.id === 'measure' ? (
                <div className={`measure-tool ${tool === 'measure' ? 'active' : ''}`}>
                  <button
                    className={`tool-button ${tool === 'measure' ? 'active' : ''}`}
                    aria-label="Mittatyökalu"
                    aria-pressed={tool === 'measure'}
                    disabled={busy}
                    title={`${measureOptions.find((m) => m.id === measureMode)!.label} (T)`}
                    onClick={() => {
                      setOpen(false);
                      if (compact && tool === 'measure') onMeasureMenu(!measureMenu);
                      else {
                        onMeasureMenu(false);
                        onTool('measure');
                      }
                    }}
                  >
                    {measureOptions.find((m) => m.id === measureMode)!.icon}
                    <span>
                      {measureMode === 'free'
                        ? 'Mittaviiva'
                        : measureMode === 'guide'
                          ? 'Apuviiva'
                          : measureOptions.find((m) => m.id === measureMode)!.label}
                    </span>
                    <kbd>T</kbd>
                    {compact && <ChevronRight className="shape-chevron" />}
                  </button>
                  <button
                    ref={measureTrigger}
                    className="tool-menu-trigger"
                    aria-label="Valitse mittatyökalu"
                    aria-haspopup="menu"
                    aria-expanded={measureMenu}
                    aria-controls="measure-menu"
                    title="Valitse mittatyökalu"
                    disabled={busy}
                    onClick={() => {
                      setOpen(false);
                      onMeasureMenu(!measureMenu);
                    }}
                  >
                    <ChevronRight size={14} />
                  </button>
                </div>
              ) : (
                <button
                  className={`tool-button ${tool === t.id ? 'active' : ''}`}
                  aria-label={t.label}
                  aria-pressed={tool === t.id}
                  disabled={busy}
                  onClick={() => {
                    setOpen(false);
                    onMeasureMenu(false);
                    onTool(t.id);
                  }}
                  title={t.shortcut ? `${t.label} (${t.shortcut})` : t.label}
                >
                  {t.icon}
                  <span>
                    {t.id === 'paint' ? 'Maalaa' : t.id === 'extrude' ? 'Push/pull' : t.label}
                  </span>
                  {t.shortcut && <kbd>{t.shortcut}</kbd>}
                </button>
              )}
              {t.id === 'pen' && (
                <button
                  ref={trigger}
                  className={`tool-button ${['rectangle', 'circle'].includes(tool) ? 'active' : ''}`}
                  aria-label="Muodot"
                  aria-pressed={['rectangle', 'circle'].includes(tool)}
                  aria-expanded={open}
                  aria-controls="shape-menu"
                  disabled={busy}
                  onClick={() => {
                    onMeasureMenu(false);
                    setOpen(!open);
                  }}
                  title="Muodot · S suorakulmio, C ympyrä"
                >
                  <Shapes />
                  <span>Muodot</span>
                  <ChevronRight className="shape-chevron" />
                </button>
              )}
            </div>
          ))}
      </aside>
      {drop && (
        <div className="dock-drop" data-side={drop}>
          Kiinnitä {{ left: 'vasemmalle', right: 'oikealle', top: 'ylös', bottom: 'alas' }[drop]}
        </div>
      )}
      {dockMenu && (
        <div className="dock-picker" role="group" aria-label="Työkalupalkin sijainti">
          {(['left', 'right', 'top', 'bottom'] as const).map((side) => (
            <button
              key={side}
              aria-pressed={side === dock}
              onClick={() => {
                onDock(side);
                setDockMenu(false);
              }}
            >
              {{ left: 'Vasen', right: 'Oikea', top: 'Ylä', bottom: 'Ala' }[side]}
            </button>
          ))}
        </div>
      )}
      {open && (
        <div
          ref={menu}
          id="shape-menu"
          className="shape-menu"
          style={{ position: 'fixed' }}
          role="group"
          aria-label="Valitse muoto"
        >
          <strong>Piirrä muoto</strong>
          {(
            [
              ['rectangle', 'Suorakulmio', <Square />, 'S'],
              ['center-rectangle', 'Suorakulmio keskeltä', <Crosshair />, ''],
              ['circle', 'Ympyrä', <Circle />, 'C'],
              ['ellipse', 'Ellipsi', <CircleDashed />, ''],
              ['polygon', 'Monikulmio', <Pentagon />, ''],
              ['sphere', 'Pallo', <Circle />, ''],
              ['bezier', 'Bézier-käyrä', <CircleDashed />, ''],
            ] as const
          ).map(([id, label, icon, shortcut]) => (
            <button
              key={id}
              aria-label={label}
              onClick={() => {
                setOpen(false);
                onShape(id);
              }}
            >
              {icon}
              <span>{label}</span>
              <kbd>{shortcut}</kbd>
            </button>
          ))}
          <hr />
          <button
            onClick={() => {
              setOpen(false);
              onGeometryEditing();
            }}
          >
            <Grip />
            <span>Geometrian muokkaus</span>
          </button>
          <button
            onClick={() => {
              setOpen(false);
              onThroughShapes();
            }}
          >
            <Shapes />
            <span>Muotojen läpi</span>
          </button>
          <button
            onClick={() => {
              setOpen(false);
              onSweep();
            }}
          >
            <Shapes />
            <span>Polkua pitkin</span>
          </button>
          <button
            onClick={() => {
              setOpen(false);
              onRevolve();
            }}
          >
            <CircleDashed />
            <span>Pyöräytä</span>
          </button>
          <button
            onClick={() => {
              setOpen(false);
              onSurfaceLevels();
            }}
          >
            <PanelsTopLeft />
            <span>Pinnan korkeudet</span>
          </button>
          <button
            onClick={() => {
              setOpen(false);
              onCabinet();
            }}
          >
            <PanelsTopLeft />
            <span>Levyrunko</span>
          </button>
          {onOpenings && (
            <button
              onClick={() => {
                setOpen(false);
                onOpenings();
              }}
            >
              <DoorOpen />
              <span>Ovi / Ikkuna</span>
            </button>
          )}
          {onInterior && (
            <button
              onClick={() => {
                setOpen(false);
                onInterior();
              }}
            >
              <Sofa />
              <span>Sisustuselementit</span>
            </button>
          )}
        </div>
      )}
      {measureMenu && (
        <div
          ref={measureList}
          id="measure-menu"
          className="shape-menu measure-menu"
          role="menu"
          aria-label="Mittatyökalun tila"
          style={{ position: 'fixed' }}
        >
          <strong>Mittatyökalut</strong>
          {measureOptions.map((mode) => (
            <button
              key={mode.id}
              role="menuitemradio"
              aria-checked={measureMode === mode.id}
              disabled={busy}
              onClick={() => {
                onMeasureMenu(false);
                onMeasureMode(mode.id);
              }}
            >
              {mode.icon}
              <span>
                {mode.label}
                <small>{mode.description}</small>
              </span>
            </button>
          ))}
        </div>
      )}
    </>
  );
}
