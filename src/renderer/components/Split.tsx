// AI-generated
// Séparateur redimensionnable entre deux panneaux, taille mémorisée.
import { useRef, useState, type ReactNode } from 'react';

interface Props {
  dir: 'row' | 'column';
  initial: number;
  min?: number;
  /** panneau de taille fixe : le premier (défaut) ou le second */
  fixed?: 'first' | 'second';
  storageKey?: string;
  children: [ReactNode, ReactNode];
  className?: string;
}

function load(key: string | undefined, def: number) {
  if (!key) return def;
  try {
    const v = Number(localStorage.getItem('split:' + key));
    return v > 0 ? v : def;
  } catch {
    return def;
  }
}

export function Split({ dir, initial, min = 100, fixed = 'first', storageKey, children, className }: Props) {
  const [size, setSize] = useState(() => load(storageKey, initial));
  const box = useRef<HTMLDivElement>(null);

  const onDown = (e: React.MouseEvent) => {
    e.preventDefault();
    const rect = box.current!.getBoundingClientRect();
    const total = dir === 'row' ? rect.width : rect.height;
    const start = dir === 'row' ? rect.left : rect.top;
    let last = size;
    const move = (ev: MouseEvent) => {
      let pos = (dir === 'row' ? ev.clientX : ev.clientY) - start;
      if (fixed === 'second') pos = total - pos;
      last = Math.min(Math.max(pos, min), total - min);
      setSize(last);
    };
    const up = () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
      document.body.style.cursor = '';
      if (storageKey) {
        try {
          localStorage.setItem('split:' + storageKey, String(Math.round(last)));
        } catch {
          /* ignore */
        }
      }
    };
    document.body.style.cursor = dir === 'row' ? 'col-resize' : 'row-resize';
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  };

  const fixedStyle = { flex: `0 0 ${size}px` };
  return (
    <div ref={box} className={`split split-${dir} ${className ?? ''}`}>
      <div className={`split-pane${fixed === 'first' ? '' : ' split-rest'}`} style={fixed === 'first' ? fixedStyle : undefined}>
        {children[0]}
      </div>
      <div className={`split-handle split-handle-${dir}`} onMouseDown={onDown} />
      <div className={`split-pane${fixed === 'second' ? '' : ' split-rest'}`} style={fixed === 'second' ? fixedStyle : undefined}>
        {children[1]}
      </div>
    </div>
  );
}
