// AI-generated
// Vue « Statut des fichiers » : index, copie de travail, diff et zone de commit.
import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { useRepo } from '../repoContext';
import { useDialogs } from './Dialogs';
import { useContextMenu, type MenuItem } from './ContextMenu';
import { FileList } from './FileList';
import { DiffView, type ApplyMode } from './DiffView';
import { Split } from './Split';
import { useFileTools } from './FileTools';
import { copy } from '../util';
import type { DiffKind, FileChange, FileDiff, HunkSelection } from '../../shared/types';

type ListId = 'staged' | 'unstaged';

export function FileStatusView() {
  const ctx = useRepo();
  const { repo, snap, prefs, statusVersion, run } = ctx;
  const dlg = useDialogs();
  const menu = useContextMenu();
  const tools = useFileTools(repo, prefs, ctx.selectCommit);
  const st = snap.status;
  const staged = st.staged;
  const unstaged = [...st.conflicted, ...st.unstaged];
  const [sel, setSel] = useState<{ list: ListId; paths: string[] } | null>(null);
  const [diff, setDiff] = useState<FileDiff[] | null>(null);
  const [diffError, setDiffError] = useState<string | null>(null);

  // Conserve une sélection cohérente quand l'état change
  const listFiles = (l: ListId) => (l === 'staged' ? staged : unstaged);
  const validSel = sel && sel.paths.filter((p) => listFiles(sel.list).some((f) => f.path === p));
  const current = sel && validSel?.length ? { list: sel.list, paths: validSel } : null;
  const single = current?.paths.length === 1 ? listFiles(current.list).find((f) => f.path === current.paths[0]) : undefined;
  const kind: DiffKind | null = !single
    ? null
    : current!.list === 'staged'
      ? 'staged'
      : single.conflicted
        ? 'conflicted'
        : single.status === '?'
          ? 'untracked'
          : 'unstaged';

  useEffect(() => {
    if (!single || !kind) {
      setDiff(null);
      setDiffError(null);
      return;
    }
    let cancel = false;
    api.workingDiff(repo, single.path, kind, { context: prefs.diffContext, ignoreWhitespace: prefs.ignoreWhitespace }).then(
      (d) => {
        if (cancel) return;
        setDiff(d);
        setDiffError(null);
      },
      (e: Error) => !cancel && setDiffError(e.message),
    );
    return () => {
      cancel = true;
    };
  }, [repo, single?.path, kind, statusVersion, prefs.diffContext, prefs.ignoreWhitespace]);

  const stage = (files: FileChange[]) => {
    const conflicted = files.filter((f) => f.conflicted).map((f) => f.path);
    const normal = files.filter((f) => !f.conflicted).map((f) => f.path);
    return run('Indexation…', async () => {
      if (normal.length) await api.stage(repo, normal);
      if (conflicted.length) await api.markResolved(repo, conflicted);
    });
  };
  const unstage = (files: FileChange[]) => run('Désindexation…', () => api.unstage(repo, files.map((f) => f.path)));

  const discard = async (files: FileChange[]) => {
    const untracked = files.filter((f) => f.status === '?').map((f) => f.path);
    const tracked = files.filter((f) => f.status !== '?' && !f.conflicted).map((f) => f.path);
    const names = files.map((f) => f.path);
    const ok = await dlg.confirm({
      title: 'Rejeter les modifications',
      danger: true,
      okLabel: 'Rejeter',
      message: (
        <>
          <p>Les modifications non indexées de ces fichiers seront perdues{untracked.length ? ' ; les fichiers non suivis seront mis à la corbeille' : ''} :</p>
          <ul className="file-bullets">
            {names.slice(0, 15).map((n) => (
              <li key={n}>{n}</li>
            ))}
            {names.length > 15 && <li>… et {names.length - 15} autre(s)</li>}
          </ul>
        </>
      ),
    });
    if (ok) await run('Rejet…', () => api.discard(repo, tracked, untracked));
  };

  const ignore = async (f: FileChange) => {
    const ext = /\.[^./]+$/.exec(f.path)?.[0];
    const dir = f.path.includes('/') ? f.path.slice(0, f.path.lastIndexOf('/') + 1) : null;
    const options = [{ value: f.path, label: `Ce fichier uniquement (${f.path})` }];
    if (ext) options.push({ value: `*${ext}`, label: `Tous les fichiers *${ext}` });
    if (dir) options.push({ value: dir, label: `Tout le dossier ${dir}` });
    const r = await dlg.form({ title: 'Ignorer', okLabel: 'Ajouter à .gitignore', fields: [{ name: 'p', label: 'Motif', type: 'select', value: options[0].value, options }] });
    if (r) await run('Mise à jour de .gitignore…', () => api.ignore(repo, r.p));
  };

  const fileMenu = (e: React.MouseEvent, files: FileChange[], list: ListId) => {
    const one = files.length === 1 ? files[0] : null;
    const conflicted = files.filter((f) => f.conflicted);
    const tracked = one && one.status !== '?' && !one.conflicted;
    const items: MenuItem[] = [
      list === 'unstaged' && { label: 'Indexer', onClick: () => stage(files) },
      list === 'staged' && { label: 'Désindexer', onClick: () => unstage(files) },
      list === 'unstaged' && !conflicted.length && { label: 'Rejeter…', onClick: () => discard(files), danger: true },
      conflicted.length > 0 && { separator: true },
      conflicted.length > 0 && { label: 'Résoudre en gardant ma version (ours)', onClick: () => run('Résolution…', () => api.resolveWith(repo, conflicted.map((f) => f.path), 'ours')) },
      conflicted.length > 0 && { label: 'Résoudre en gardant leur version (theirs)', onClick: () => run('Résolution…', () => api.resolveWith(repo, conflicted.map((f) => f.path), 'theirs')) },
      conflicted.length > 0 && { label: 'Marquer comme résolu', onClick: () => run('Résolution…', () => api.markResolved(repo, conflicted.map((f) => f.path))) },
      one?.conflicted && { label: 'Lancer l\'outil de fusion externe', onClick: () => api.mergeTool(repo, one.path) },
      { separator: true },
      one && one.status === '?' && { label: 'Ignorer…', onClick: () => ignore(one) },
      list === 'unstaged' && tracked && { label: 'Arrêter le suivi', onClick: () => run('Arrêt du suivi…', () => api.stopTracking(repo, [one!.path])) },
      one && !one.conflicted && one.status !== '?' && { label: 'Outil de diff externe', onClick: () => api.externalDiff(repo, one.path, list === 'staged') },
      { separator: true },
      one && one.status !== 'D' && { label: 'Ouvrir', onClick: () => api.openFile(repo, one.path) },
      one && { label: 'Afficher dans le dossier', onClick: () => api.showInFolder(repo, one.path) },
      { label: 'Copier le chemin', onClick: () => copy(files.map((f) => f.path).join('\n')) },
      tracked && { separator: true },
      tracked && { label: 'Blame', onClick: () => tools.blame(one!.path) },
      tracked && { label: 'Historique du fichier', onClick: () => tools.history(one!.path) },
    ];
    menu(e, items);
  };

  const onApply = async (selection: HunkSelection[], mode: ApplyMode) => {
    if (!single || !kind) return;
    if (mode === 'discard') {
      const ok = await dlg.confirm({ title: 'Rejeter', message: 'Rejeter définitivement les modifications sélectionnées ?', danger: true, okLabel: 'Rejeter' });
      if (!ok) return;
    }
    const label = mode === 'stage' ? 'Indexation…' : mode === 'unstage' ? 'Désindexation…' : 'Rejet…';
    await run(label, () => api.applySelection(repo, single.path, kind, mode, selection, prefs.diffContext));
  };

  const sectionHeader = (title: string, count: number, btn: string, onBtn: () => void, disabled: boolean) => (
    <div className="pane-header">
      <span>
        {title} <span className="muted">({count})</span>
      </span>
      <span className="tool-spacer" />
      <button className="small" onClick={onBtn} disabled={disabled}>
        {btn}
      </button>
    </div>
  );

  return (
    <Split dir="column" initial={190} min={120} fixed="second" storageKey="commitbox">
      <Split dir="row" initial={380} storageKey="status-lists">
        <Split dir="column" initial={220} min={80} storageKey="staged-list">
          <div className="pane">
            {sectionHeader('Fichiers indexés', staged.length, 'Tout désindexer', () => run('Désindexation…', () => api.unstageAll(repo)), !staged.length)}
            <FileList
              files={staged}
              selected={current?.list === 'staged' ? current.paths : []}
              onSelect={(paths) => setSel({ list: 'staged', paths })}
              onContext={(e, f) => fileMenu(e, f, 'staged')}
              onDoubleClick={(f) => unstage([f])}
              check={{ checked: true, onToggle: (f) => unstage(current?.list === 'staged' && current.paths.includes(f.path) ? staged.filter((x) => current.paths.includes(x.path)) : [f]) }}
              empty="Aucun fichier indexé"
            />
          </div>
          <div className="pane">
            {sectionHeader('Fichiers non indexés', unstaged.length, 'Tout indexer', () => run('Indexation…', () => api.stageAll(repo)), !unstaged.length)}
            <FileList
              files={unstaged}
              selected={current?.list === 'unstaged' ? current.paths : []}
              onSelect={(paths) => setSel({ list: 'unstaged', paths })}
              onContext={(e, f) => fileMenu(e, f, 'unstaged')}
              onDoubleClick={(f) => stage([f])}
              check={{ checked: false, onToggle: (f) => stage(current?.list === 'unstaged' && current.paths.includes(f.path) ? unstaged.filter((x) => current.paths.includes(x.path)) : [f]) }}
              empty="Aucune modification dans la copie de travail"
            />
          </div>
        </Split>
        <DiffView
          diffs={single ? diff : null}
          loading={!!single && !diff}
          error={diffError}
          kind={kind ?? 'readonly'}
          onApply={onApply}
          noPartial={prefs.ignoreWhitespace}
          empty={current && current.paths.length > 1 ? `${current.paths.length} fichiers sélectionnés` : undefined}
        />
      </Split>
      <CommitBox />
    </Split>
  );
}

function CommitBox() {
  const ctx = useRepo();
  const { repo, snap, prefs, draft, setDraft, run, commitBoxFocus } = ctx;
  const dlg = useDialogs();
  const st = snap.status;
  const [amend, setAmend] = useState(false);
  const [push, setPush] = useState(prefs.pushAfterCommit);
  const [noVerify, setNoVerify] = useState(false);
  const [identity, setIdentity] = useState('');
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    api.getIdentity(repo).then((i) => {
      const name = i.localName || i.globalName;
      const email = i.localEmail || i.globalEmail;
      setIdentity(name || email ? `${name} <${email}>` : '');
    });
  }, [repo]);
  useEffect(() => {
    if (commitBoxFocus) ref.current?.focus();
  }, [commitBoxFocus]);

  const remote = st.upstream ? st.upstream.split('/')[0] : snap.remotes.find((r) => r.name === 'origin')?.name ?? snap.remotes[0]?.name;
  const canPush = !!remote && !!st.branch;
  const merging = st.state !== 'clean';

  const toggleAmend = async (v: boolean) => {
    setAmend(v);
    if (v && !draft.trim()) setDraft(await api.lastCommitMessage(repo));
  };

  const commit = async () => {
    if (merging && !draft.trim()) {
      await run('Validation…', () => api.continueOp(repo));
      return;
    }
    if (!draft.trim()) {
      await dlg.alert('Message manquant', 'Saisissez un message de commit.');
      return;
    }
    let stageAll = false;
    if (!st.staged.length && !amend) {
      if (!st.unstaged.length) return dlg.alert('Rien à valider', 'Aucune modification à valider.');
      stageAll = await dlg.confirm({ title: 'Aucun fichier indexé', message: 'Aucun fichier n\'est indexé. Indexer toutes les modifications et valider ?', okLabel: 'Tout indexer et valider' });
      if (!stageAll) return;
    }
    if (st.conflicted.length) return dlg.alert('Conflits non résolus', 'Résolvez les conflits avant de valider.');
    const ok = await run('Validation…', async () => {
      if (stageAll) await api.stageAll(repo);
      await api.commit(repo, draft, { amend, noVerify });
      if (push && canPush) {
        await api.push(repo, { remote: remote!, branches: [st.branch!], setUpstream: !st.upstream });
      }
    });
    if (ok) {
      setDraft('');
      setAmend(false);
    }
  };

  return (
    <div className="commit-box">
      <div className="commit-identity muted">{identity || 'Identité git non configurée (Paramètres)'}</div>
      <textarea
        ref={ref}
        className="commit-msg"
        placeholder={merging ? 'Message de commit (vide = message de fusion par défaut)' : 'Message de commit — Ctrl+Entrée pour valider'}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            commit();
          }
        }}
      />
      <div className="commit-actions">
        <label className="field-check">
          <input type="checkbox" checked={amend} onChange={(e) => toggleAmend(e.target.checked)} /> Modifier le dernier commit
        </label>
        <label className="field-check" title={canPush ? undefined : 'Aucune remote ou HEAD détachée'}>
          <input type="checkbox" checked={push && canPush} disabled={!canPush} onChange={(e) => setPush(e.target.checked)} /> Pousser immédiatement vers{' '}
          {st.upstream ?? (remote ? `${remote}/${st.branch ?? ''}` : 'la remote')}
        </label>
        <label className="field-check">
          <input type="checkbox" checked={noVerify} onChange={(e) => setNoVerify(e.target.checked)} /> Ignorer les hooks
        </label>
        <span className="tool-spacer" />
        <button onClick={() => setDraft('')} disabled={!draft}>
          Effacer
        </button>
        <button className="primary" onClick={commit} disabled={!!ctx.busy}>
          {merging && !draft.trim() ? 'Valider la fusion' : 'Valider'}
        </button>
      </div>
    </div>
  );
}
