// AI-generated
// Détails d'un commit (ou d'une remise) : métadonnées, fichiers, diff.
import { useEffect, useState } from 'react';
import { api } from '../api';
import { useRepo } from '../repoContext';
import { useContextMenu } from './ContextMenu';
import { FileList } from './FileList';
import { DiffView } from './DiffView';
import { Split } from './Split';
import { useFileTools } from './FileTools';
import { RefBadges } from './HistoryView';
import { useActions } from '../actions';
import { copy, fullDate, short } from '../util';
import type { CommitDetail, FileDiff, StashInfo } from '../../shared/types';

export function CommitPanel({ sha, stash }: { sha: string | null; stash?: StashInfo }) {
  const ctx = useRepo();
  const { repo, prefs, logVersion } = ctx;
  const menu = useContextMenu();
  const a = useActions();
  const tools = useFileTools(repo, prefs, ctx.selectCommit);
  const [detail, setDetail] = useState<CommitDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selFile, setSelFile] = useState<string | null>(null);
  const [diff, setDiff] = useState<FileDiff[] | null>(null);

  useEffect(() => {
    setDetail(null);
    setError(null);
    if (!sha) return;
    let cancel = false;
    api.commitDetail(repo, sha).then(
      (d) => {
        if (cancel) return;
        setDetail(d);
        setSelFile((cur) => (cur && d.files.some((f) => f.path === cur) ? cur : d.files[0]?.path ?? null));
      },
      (e: Error) => !cancel && setError(e.message),
    );
    return () => {
      cancel = true;
    };
  }, [repo, sha, logVersion]);

  const file = detail?.files.find((f) => f.path === selFile);
  useEffect(() => {
    setDiff(null);
    if (!detail || !file) return;
    let cancel = false;
    api
      .commitDiff(repo, detail.sha, detail.parents, file.path, file.oldPath, { context: prefs.diffContext, ignoreWhitespace: prefs.ignoreWhitespace })
      .then((d) => !cancel && setDiff(d), (e: Error) => !cancel && setError(e.message));
    return () => {
      cancel = true;
    };
  }, [repo, detail, file?.path, prefs.diffContext, prefs.ignoreWhitespace]);

  if (!sha) return <div className="diff-empty">Sélectionnez un commit.</div>;
  if (error && !detail) return <div className="diff-empty error-text">{error}</div>;

  return (
    <Split dir="row" initial={400} storageKey="commit-panel">
      <div className="pane">
        {detail ? (
          <div className="commit-meta">
            {stash && (
              <div className="stash-actions">
                <strong>{stash.ref}</strong>
                <span className="tool-spacer" />
                <button className="small" onClick={() => a.applyStash(stash, false)}>
                  Appliquer
                </button>
                <button className="small" onClick={() => a.applyStash(stash, true)}>
                  Pop
                </button>
                <button className="small danger" onClick={() => a.dropStash(stash)}>
                  Supprimer
                </button>
              </div>
            )}
            <div className="cm-subject">
              <RefBadges refs={detail.refs} /> {detail.subject}
            </div>
            {detail.body && <pre className="cm-body">{detail.body}</pre>}
            <table className="cm-table">
              <tbody>
                <tr>
                  <td>Commit</td>
                  <td>
                    <a onClick={() => copy(detail.sha)} title="Copier">
                      {detail.sha}
                    </a>
                  </td>
                </tr>
                <tr>
                  <td>Parents</td>
                  <td>
                    {detail.parents.map((p) => (
                      <a key={p} className="parent-link" onClick={() => ctx.selectCommit(p)}>
                        {short(p)}
                      </a>
                    ))}
                  </td>
                </tr>
                <tr>
                  <td>Auteur</td>
                  <td>
                    {detail.author} &lt;{detail.email}&gt;
                  </td>
                </tr>
                <tr>
                  <td>Date</td>
                  <td>{fullDate(detail.date)}</td>
                </tr>
                {(detail.committer !== detail.author || Math.abs(detail.committerDate - detail.date) > 60000) && (
                  <tr>
                    <td>Validé par</td>
                    <td>
                      {detail.committer} — {fullDate(detail.committerDate)}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="muted pad">Chargement…</div>
        )}
        <div className="pane-header">
          Fichiers <span className="muted">({detail?.files.length ?? 0})</span>
        </div>
        <FileList
          files={detail?.files ?? []}
          selected={selFile ? [selFile] : []}
          onSelect={(p) => setSelFile(p[p.length - 1] ?? null)}
          onContext={(e, files) => {
            const f = files[0];
            menu(e, [
              f.status !== 'D' && { label: 'Blame à ce commit', onClick: () => tools.blame(f.path, detail!.sha) },
              { label: 'Historique du fichier', onClick: () => tools.history(f.path) },
              { separator: true },
              { label: 'Ouvrir la version actuelle', onClick: () => api.openFile(repo, f.path) },
              { label: 'Afficher dans le dossier', onClick: () => api.showInFolder(repo, f.path) },
              { label: 'Copier le chemin', onClick: () => copy(f.path) },
            ]);
          }}
        />
      </div>
      <DiffView diffs={file ? diff : null} loading={!!file && !diff} />
    </Split>
  );
}
