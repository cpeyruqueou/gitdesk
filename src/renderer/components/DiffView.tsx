// AI-generated
// Affichage d'un diff unifié, avec indexation / rejet par bloc ou par ligne.
import { useEffect, useRef, useState } from 'react';
import type { DiffKind, FileDiff, HunkSelection } from '../../shared/types';

export type ApplyMode = 'stage' | 'unstage' | 'discard';

interface Props {
  diffs: FileDiff[] | null;
  loading?: boolean;
  error?: string | null;
  kind?: DiffKind | 'readonly';
  onApply?: (sel: HunkSelection[], mode: ApplyMode) => void;
  empty?: string;
  /** désactive l'indexation partielle (ex. : diff en ignorant les espaces) */
  noPartial?: boolean;
}

export function DiffView({ diffs, loading, error, kind = 'readonly', onApply, empty, noPartial }: Props) {
  const [sel, setSel] = useState<Map<number, Set<number>>>(new Map());
  const anchor = useRef<{ hunk: number; line: number } | null>(null);
  useEffect(() => setSel(new Map()), [diffs]);

  if (error) return <div className="diff-empty error-text">{error}</div>;
  if (!diffs) return <div className="diff-empty">{loading ? 'Chargement…' : empty ?? 'Sélectionnez un fichier pour voir les différences.'}</div>;
  if (!diffs.length) return <div className="diff-empty">{empty ?? 'Aucune différence.'}</div>;

  const editable = !!onApply && kind !== 'readonly' && kind !== 'conflicted' && !noPartial;

  const toggleLine = (e: React.MouseEvent, h: number, l: number) => {
    if (!editable) return;
    e.preventDefault();
    setSel((prev) => {
      const next = new Map(prev);
      const set = new Set(next.get(h) ?? []);
      const hunk = diffs[0].hunks[h];
      if (e.shiftKey && anchor.current && anchor.current.hunk === h) {
        const [lo, hi] = anchor.current.line < l ? [anchor.current.line, l] : [l, anchor.current.line];
        for (let i = lo; i <= hi; i++) if (hunk.lines[i].type === 'add' || hunk.lines[i].type === 'del') set.add(i);
      } else if (set.has(l)) set.delete(l);
      else set.add(l);
      anchor.current = { hunk: h, line: l };
      if (set.size) next.set(h, set);
      else next.delete(h);
      return next;
    });
  };

  const apply = (h: number, mode: ApplyMode) => {
    const lines = sel.get(h);
    onApply!([{ hunk: h, lines: lines ? [...lines] : undefined }], mode);
  };

  return (
    <div className="diff-view">
      {diffs.map((d, fi) => (
        <div key={fi} className="diff-file">
          <div className="diff-file-header">
            {d.oldPath && d.oldPath !== d.path ? `${d.oldPath} → ${d.path}` : d.path}
            {d.isNew && <span className="pill add">nouveau</span>}
            {d.isDeleted && <span className="pill del">supprimé</span>}
          </div>
          {d.binary && <div className="diff-note">Fichier binaire : aucun aperçu textuel.</div>}
          {d.tooLarge && <div className="diff-note">Différence trop volumineuse : affichage tronqué.</div>}
          {!d.binary && !d.hunks.length && <div className="diff-note">Aucun changement de contenu (mode ou fichier vide).</div>}
          {d.hunks.map((h, hi) => {
            const selected = fi === 0 ? sel.get(hi) : undefined;
            const what = selected?.size ? 'les lignes' : 'le bloc';
            return (
              <div key={hi} className="hunk">
                <div className="hunk-header">
                  <span className="hunk-title">{h.header}</span>
                  {editable && fi === 0 && (
                    <span className="hunk-actions">
                      {(kind === 'unstaged' || kind === 'untracked') && (
                        <button className="small" onClick={() => apply(hi, 'stage')}>
                          Indexer {what}
                        </button>
                      )}
                      {kind === 'unstaged' && (
                        <button className="small danger" onClick={() => apply(hi, 'discard')}>
                          Rejeter {what}
                        </button>
                      )}
                      {kind === 'staged' && (
                        <button className="small" onClick={() => apply(hi, 'unstage')}>
                          Désindexer {what}
                        </button>
                      )}
                    </span>
                  )}
                </div>
                <div className="hunk-lines">
                  {h.lines.map((l, li) => {
                    const change = l.type === 'add' || l.type === 'del';
                    const isSel = selected?.has(li);
                    return (
                      <div
                        key={li}
                        className={`dl dl-${l.type}${isSel ? ' dl-sel' : ''}${editable && change ? ' dl-pick' : ''}`}
                        onMouseDown={change && fi === 0 ? (e) => toggleLine(e, hi, li) : undefined}
                      >
                        <span className="ln">{l.oldNo ?? ''}</span>
                        <span className="ln">{l.newNo ?? ''}</span>
                        <span className="sign">{l.type === 'add' ? '+' : l.type === 'del' ? '-' : ' '}</span>
                        <span className="code">{l.type === 'meta' ? l.text : l.text.replace(/\r$/, '')}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
