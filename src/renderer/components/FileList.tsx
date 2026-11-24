// AI-generated
// Liste de fichiers modifiés avec sélection multiple.
import { useRef, type ReactNode } from 'react';
import type { FileChange } from '../../shared/types';
import { STATUS_LABEL, statusClass, statusLetter } from '../util';

interface Props {
  files: FileChange[];
  selected: string[];
  onSelect: (paths: string[]) => void;
  onContext?: (e: React.MouseEvent, files: FileChange[]) => void;
  onDoubleClick?: (f: FileChange) => void;
  check?: { checked: boolean; onToggle: (f: FileChange) => void };
  empty?: ReactNode;
  onFocusList?: () => void;
}

export function FileList({ files, selected, onSelect, onContext, onDoubleClick, check, empty, onFocusList }: Props) {
  const anchor = useRef<string | null>(null);
  if (!files.length) return <div className="empty-list">{empty ?? 'Aucun fichier'}</div>;

  const click = (e: React.MouseEvent, f: FileChange) => {
    if (e.shiftKey && anchor.current) {
      const i1 = files.findIndex((x) => x.path === anchor.current);
      const i2 = files.findIndex((x) => x.path === f.path);
      const [lo, hi] = i1 < i2 ? [i1, i2] : [i2, i1];
      onSelect(files.slice(Math.max(lo, 0), hi + 1).map((x) => x.path));
      return;
    }
    anchor.current = f.path;
    if (e.ctrlKey || e.metaKey) {
      onSelect(selected.includes(f.path) ? selected.filter((p) => p !== f.path) : [...selected, f.path]);
    } else onSelect([f.path]);
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const cur = files.findIndex((x) => x.path === selected[selected.length - 1]);
    const next = Math.min(Math.max(cur + (e.key === 'ArrowDown' ? 1 : -1), 0), files.length - 1);
    anchor.current = files[next].path;
    onSelect([files[next].path]);
  };

  return (
    <div className="file-list" tabIndex={0} onKeyDown={onKey} onFocus={onFocusList}>
      {files.map((f) => {
        const sel = selected.includes(f.path);
        const slash = f.path.lastIndexOf('/');
        const dir = slash >= 0 ? f.path.slice(0, slash + 1) : '';
        const name = f.path.slice(slash + 1);
        return (
          <div
            key={f.path + (f.staged ? ':s' : '')}
            className={`file-row${sel ? ' selected' : ''}`}
            onMouseDown={(e) => {
              if (e.button === 0) click(e, f);
              else if (e.button === 2 && !sel) onSelect([f.path]);
            }}
            onDoubleClick={() => onDoubleClick?.(f)}
            onContextMenu={(e) => {
              if (!onContext) return;
              const chosen = sel ? files.filter((x) => selected.includes(x.path)) : [f];
              onContext(e, chosen);
            }}
            title={`${STATUS_LABEL[f.status[0]] ?? f.status} — ${f.oldPath ? `${f.oldPath} → ` : ''}${f.path}`}
          >
            {check && (
              <input
                type="checkbox"
                checked={check.checked}
                onMouseDown={(e) => e.stopPropagation()}
                onChange={() => check.onToggle(f)}
              />
            )}
            <span className={`st-icon ${statusClass(f.status)}`}>{statusLetter(f.status)}</span>
            <span className="file-name">{name}</span>
            <span className="file-dir">
              {f.oldPath ? `${f.oldPath} → ` : ''}
              {dir}
            </span>
          </div>
        );
      })}
    </div>
  );
}
