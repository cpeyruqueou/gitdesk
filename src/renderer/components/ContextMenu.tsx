// AI-generated
// Menu contextuel (clic droit) partagé par toute l'application.
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

export type MenuItem =
  | { label: string; onClick: () => void; disabled?: boolean; danger?: boolean; hint?: string }
  | { separator: true }
  | false
  | ''
  | 0
  | null
  | undefined;

type ShowFn = (e: { clientX: number; clientY: number; preventDefault?: () => void }, items: MenuItem[]) => void;
const Ctx = createContext<ShowFn>(() => undefined);
export const useContextMenu = () => useContext(Ctx);

export function ContextMenuProvider({ children }: { children: ReactNode }) {
  const [menu, setMenu] = useState<{ x: number; y: number; items: MenuItem[] } | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  const show = useCallback<ShowFn>((e, items) => {
    e.preventDefault?.();
    const clean = items.filter(Boolean).filter((it, i, arr) => {
      if (!it || !('separator' in it)) return true;
      const prev = arr[i - 1];
      return i > 0 && i < arr.length - 1 && !(prev && 'separator' in prev);
    });
    if (clean.length) setMenu({ x: e.clientX, y: e.clientY, items: clean });
  }, []);

  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('mousedown', close);
    window.addEventListener('blur', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('blur', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [menu]);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !menu) return;
    const r = el.getBoundingClientRect();
    if (r.right > window.innerWidth) el.style.left = `${Math.max(0, window.innerWidth - r.width - 4)}px`;
    if (r.bottom > window.innerHeight) el.style.top = `${Math.max(0, window.innerHeight - r.height - 4)}px`;
  }, [menu]);

  return (
    <Ctx.Provider value={show}>
      {children}
      {menu && (
        <div ref={ref} className="context-menu" style={{ left: menu.x, top: menu.y }} onMouseDown={(e) => e.stopPropagation()}>
          {menu.items.map((it, i) =>
            !it ? null : 'separator' in it ? (
              <div key={i} className="cm-sep" />
            ) : (
              <div
                key={i}
                className={`cm-item${it.disabled ? ' disabled' : ''}${it.danger ? ' danger' : ''}`}
                onClick={() => {
                  if (it.disabled) return;
                  setMenu(null);
                  it.onClick();
                }}
              >
                <span>{it.label}</span>
                {it.hint && <span className="cm-hint">{it.hint}</span>}
              </div>
            ),
          )}
        </div>
      )}
    </Ctx.Provider>
  );
}
