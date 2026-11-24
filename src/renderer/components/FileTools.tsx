// AI-generated
// Vues « Blame » et « Historique du fichier », ouvertes en fenêtre modale.
import { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { api } from '../api';
import { useDialogs } from './Dialogs';
import { DiffView } from './DiffView';
import { Split } from './Split';
import { formatDate, fullDate, short } from '../util';
import type { BlameLine, FileDiff, FileHistoryEntry, Prefs } from '../../shared/types';

export function useFileTools(repo: string, prefs: Prefs, onSelectCommit?: (sha: string) => void) {
  const dlg = useDialogs();
  const size = { width: Math.min(window.innerWidth - 60, 1400), height: window.innerHeight - 60 };
  return {
    blame: (file: string, rev?: string) =>
      dlg.custom<string>((close) => <BlameView repo={repo} file={file} rev={rev} prefs={prefs} close={close} />, size).then((sha) => {
        if (sha && onSelectCommit) onSelectCommit(sha);
      }),
    history: (file: string) =>
      dlg.custom<string>((close) => <FileHistoryView repo={repo} file={file} prefs={prefs} close={close} />, size).then((sha) => {
        if (sha && onSelectCommit) onSelectCommit(sha);
      }),
  };
}

function Header({ title, close }: { title: string; close: () => void }) {
  return (
    <div className="modal-title row">
      <span>{title}</span>
      <span className="tool-spacer" />
      <button className="icon-btn" onClick={close} title="Fermer">
        <X size={16} />
      </button>
    </div>
  );
}

function BlameView({ repo, file, rev, prefs, close }: { repo: string; file: string; rev?: string; prefs: Prefs; close: (v: string | null) => void }) {
  const [lines, setLines] = useState<BlameLine[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api.blame(repo, file, rev).then(setLines, (e: Error) => setError(e.message));
  }, [repo, file, rev]);
  const colors = useMemo(() => {
    const m = new Map<string, number>();
    lines?.forEach((l) => !m.has(l.sha) && m.set(l.sha, m.size % 2));
    return m;
  }, [lines]);
  return (
    <div className="tool-modal">
      <Header title={`Blame — ${file}${rev ? ` @ ${short(rev)}` : ''}`} close={() => close(null)} />
      <div className="blame">
        {error && <div className="error-text">{error}</div>}
        {!lines && !error && <div className="muted pad">Chargement…</div>}
        {lines?.map((l, i) => {
          const first = i === 0 || lines[i - 1].sha !== l.sha;
          return (
            <div key={i} className={`blame-row ${colors.get(l.sha) ? 'alt' : ''}`}>
              <span className="blame-info" title={first ? `${l.summary}\n${l.author} — ${fullDate(l.date)}` : undefined}>
                {first && (
                  <>
                    <a onClick={() => close(l.sha)}>{short(l.sha)}</a> <span className="blame-author">{l.author}</span>{' '}
                    <span className="muted">{formatDate(l.date, prefs.relativeDates)}</span>
                  </>
                )}
              </span>
              <span className="ln">{l.lineNo}</span>
              <span className="code">{l.text.replace(/\r$/, '')}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function FileHistoryView({ repo, file, prefs, close }: { repo: string; file: string; prefs: Prefs; close: (v: string | null) => void }) {
  const [entries, setEntries] = useState<FileHistoryEntry[] | null>(null);
  const [sel, setSel] = useState<FileHistoryEntry | null>(null);
  const [diff, setDiff] = useState<FileDiff[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api.fileHistory(repo, file).then((e) => {
      setEntries(e);
      setSel(e[0] ?? null);
    }, (e: Error) => setError(e.message));
  }, [repo, file]);
  useEffect(() => {
    if (!sel) return;
    setDiff(null);
    api
      .commitDiff(repo, sel.sha, sel.parents, sel.path, sel.oldPath, { context: prefs.diffContext, ignoreWhitespace: prefs.ignoreWhitespace })
      .then(setDiff, (e: Error) => setError(e.message));
  }, [repo, sel, prefs.diffContext, prefs.ignoreWhitespace]);
  return (
    <div className="tool-modal">
      <Header title={`Historique — ${file}`} close={() => close(null)} />
      <Split dir="row" initial={420} storageKey="filehistory">
        <div className="fh-list">
          {error && <div className="error-text pad">{error}</div>}
          {!entries && !error && <div className="muted pad">Chargement…</div>}
          {entries?.map((e) => (
            <div
              key={e.sha}
              className={`fh-row${sel?.sha === e.sha ? ' selected' : ''}`}
              onClick={() => setSel(e)}
              onDoubleClick={() => close(e.sha)}
              title="Double-clic : afficher dans l'historique"
            >
              <div className="fh-subject">{e.subject}</div>
              <div className="muted small">
                {short(e.sha)} · {e.author} · {formatDate(e.date, prefs.relativeDates)}
                {e.oldPath && ` · renommé depuis ${e.oldPath}`}
              </div>
            </div>
          ))}
        </div>
        <DiffView diffs={diff} loading={!!sel && !diff} />
      </Split>
    </div>
  );
}
