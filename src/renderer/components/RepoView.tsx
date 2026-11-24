// AI-generated
// Vue d'un dépôt : barre d'outils, barre latérale, vue principale, barre d'état.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownToLine, ArrowUpFromLine, Archive, CloudDownload, FolderOpen, GitBranch, GitCommitHorizontal, GitMerge,
  Loader2, Settings, Tag, Terminal, Undo2, Workflow,
} from 'lucide-react';
import { api, onEvent } from '../api';
import { RepoContext, useRepo, type RepoCtx, type View } from '../repoContext';
import { useActions } from '../actions';
import { useDialogs } from './Dialogs';
import { Split } from './Split';
import { Sidebar } from './Sidebar';
import { HistoryView } from './HistoryView';
import { FileStatusView } from './FileStatusView';
import { CommitPanel } from './CommitPanel';
import type { Prefs, RepoSnapshot } from '../../shared/types';

interface ActivityLine {
  line: string;
  time: number;
}

export function RepoView({ repo, prefs, active }: { repo: string; prefs: Prefs; active: boolean }) {
  const dlg = useDialogs();
  const [snap, setSnap] = useState<RepoSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<View>({ kind: 'history' });
  const [logVersion, setLogVersion] = useState(0);
  const [statusVersion, setStatusVersion] = useState(0);
  const [focusSha, setFocusSha] = useState<{ sha: string; n: number } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [commitBoxFocus, setCommitBoxFocus] = useState(0);
  const [activity, setActivity] = useState<ActivityLine[]>([]);
  const [showActivity, setShowActivity] = useState(false);
  const logKey = useRef('');
  const statusKey = useRef('');
  const busyRef = useRef(false);
  const firstLoad = useRef(true);

  const refresh = useCallback(async () => {
    try {
      const s = await api.snapshot(repo);
      setError(null);
      const lk = JSON.stringify([s.refs, s.status.head, s.stashes.map((x) => x.sha)]);
      if (lk !== logKey.current) {
        logKey.current = lk;
        setLogVersion((v) => v + 1);
      }
      statusKey.current = JSON.stringify(s.status);
      setSnap(s);
      setStatusVersion((v) => v + 1);
      if (firstLoad.current) {
        firstLoad.current = false;
        const changes = s.status.staged.length + s.status.unstaged.length + s.status.conflicted.length;
        if (changes) setView({ kind: 'status' });
      }
    } catch (e) {
      setError((e as Error).message);
    }
  }, [repo]);

  const run = useCallback(
    async (label: string, fn: () => Promise<unknown>) => {
      busyRef.current = true;
      setBusy(label);
      try {
        await fn();
        return true;
      } catch (e) {
        await dlg.alert('Erreur', <pre className="error-text">{(e as Error).message}</pre>);
        return false;
      } finally {
        busyRef.current = false;
        setBusy(null);
        await refresh();
      }
    },
    [dlg, refresh],
  );

  useEffect(() => {
    refresh();
    api.watch(repo);
    const offChange = onEvent('repo-changed', (p: string) => p === repo && !busyRef.current && refresh());
    const offAct = onEvent('git-activity', (p: { repo: string; line: string; time: number }) => {
      if (p.repo === repo) setActivity((a) => [...a.slice(-499), { line: p.line, time: p.time }]);
    });
    return () => {
      offChange();
      offAct();
      api.unwatch(repo);
    };
  }, [repo, refresh]);

  // Rafraîchit à la reprise du focus et sonde l'état de la copie de travail
  useEffect(() => {
    if (!active) return;
    const onFocus = () => !busyRef.current && refresh();
    window.addEventListener('focus', onFocus);
    const t = setInterval(async () => {
      if (!document.hasFocus() || busyRef.current) return;
      try {
        const s = await api.status(repo);
        if (JSON.stringify(s) !== statusKey.current) refresh();
      } catch {
        /* ignore */
      }
    }, 4000);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'F5' || ((e.ctrlKey || e.metaKey) && e.key === 'r')) {
        e.preventDefault();
        refresh();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('keydown', onKey);
      clearInterval(t);
    };
  }, [active, repo, refresh]);

  const ctx: RepoCtx | null = useMemo(
    () =>
      snap && {
        repo, snap, prefs, logVersion, statusVersion, view, setView, focusSha, busy, draft, setDraft, commitBoxFocus,
        selectCommit: (sha: string) => {
          setView({ kind: 'history' });
          setFocusSha((f) => ({ sha, n: (f?.n ?? 0) + 1 }));
        },
        focusCommitBox: () => {
          setView({ kind: 'status' });
          setCommitBoxFocus((n) => n + 1);
        },
        refresh, run,
      },
    [repo, snap, prefs, logVersion, statusVersion, view, focusSha, busy, draft, commitBoxFocus, refresh, run],
  );

  if (error && !snap)
    return (
      <div className="repo-error">
        <h3>Impossible d'ouvrir le dépôt</h3>
        <pre className="error-text">{error}</pre>
        <button onClick={refresh}>Réessayer</button>
      </div>
    );
  if (!ctx) return <div className="loading">Chargement…</div>;

  return (
    <RepoContext.Provider value={ctx}>
      <div className="repo-view">
        <Toolbar />
        <StateBanner />
        <Split dir="row" initial={240} min={160} storageKey="sidebar">
          <Sidebar />
          <div className="main-area">
            {view.kind === 'status' && <FileStatusView />}
            {view.kind === 'history' && <HistoryView />}
            {view.kind === 'stash' && <CommitPanel sha={view.stash.sha} stash={view.stash} />}
          </div>
        </Split>
        {showActivity && (
          <div className="activity-panel">
            {activity.length === 0 && <div className="muted">Aucune activité pour le moment.</div>}
            {activity.map((a, i) => (
              <div key={i} className={a.line.startsWith('$ ') ? 'act-cmd' : 'act-line'}>
                {a.line}
              </div>
            ))}
          </div>
        )}
        <StatusBar activity={activity} toggle={() => setShowActivity((s) => !s)} showActivity={showActivity} />
      </div>
    </RepoContext.Provider>
  );
}

function ToolButton({ icon, label, onClick, badge, disabled }: { icon: React.ReactNode; label: string; onClick: () => void; badge?: number; disabled?: boolean }) {
  return (
    <button className="tool-btn" onClick={onClick} disabled={disabled} title={label}>
      <span className="tool-icon">
        {icon}
        {!!badge && <span className="tool-badge">{badge}</span>}
      </span>
      <span className="tool-label">{label}</span>
    </button>
  );
}

function Toolbar() {
  const ctx = useRepo();
  const a = useActions();
  const st = ctx.snap.status;
  const busy = !!ctx.busy;
  const S = 20;
  return (
    <div className="toolbar">
      <ToolButton icon={<GitCommitHorizontal size={S} />} label="Commit" onClick={ctx.focusCommitBox} disabled={busy} />
      <ToolButton icon={<ArrowDownToLine size={S} />} label="Pull" onClick={a.pull} badge={st.behind} disabled={busy} />
      <ToolButton icon={<ArrowUpFromLine size={S} />} label="Push" onClick={() => a.push()} badge={st.ahead} disabled={busy} />
      <ToolButton icon={<CloudDownload size={S} />} label="Fetch" onClick={a.fetch} disabled={busy} />
      <div className="tool-sep" />
      <ToolButton icon={<GitBranch size={S} />} label="Branche" onClick={() => a.createBranch()} disabled={busy} />
      <ToolButton icon={<GitMerge size={S} />} label="Fusionner" onClick={() => a.merge()} disabled={busy} />
      <div className="tool-sep" />
      <ToolButton icon={<Archive size={S} />} label="Remiser" onClick={a.stash} disabled={busy} />
      <ToolButton icon={<Undo2 size={S} />} label="Rejeter" onClick={a.discardAll} disabled={busy} />
      <ToolButton icon={<Tag size={S} />} label="Tag" onClick={() => a.createTag()} disabled={busy} />
      <div className="tool-sep" />
      <ToolButton icon={<Workflow size={S} />} label="Git-flow" onClick={a.gitflow} disabled={busy} />
      <div className="tool-spacer" />
      {ctx.busy && (
        <div className="busy">
          <Loader2 size={16} className="spin" /> {ctx.busy}
        </div>
      )}
      <ToolButton icon={<Terminal size={S} />} label="Terminal" onClick={() => ctx.run('Ouverture du terminal…', () => api.openTerminal(ctx.repo))} />
      <ToolButton icon={<FolderOpen size={S} />} label="Explorateur" onClick={() => api.openFolder(ctx.repo)} />
      <ToolButton icon={<Settings size={S} />} label="Paramètres" onClick={a.repoSettings} />
    </div>
  );
}

function StateBanner() {
  const { snap } = useRepo();
  const a = useActions();
  const st = snap.status;
  if (st.state === 'clean') return null;
  const label = {
    merging: 'Fusion en cours',
    rebasing: 'Rebase en cours',
    'cherry-picking': 'Cherry-pick en cours',
    reverting: 'Inversion en cours',
  }[st.state];
  const conflicts = st.conflicted.length;
  return (
    <div className="state-banner">
      <strong>{label}</strong>
      <span>
        {conflicts
          ? `${conflicts} fichier(s) en conflit : résolvez-les puis marquez-les comme résolus.`
          : 'Aucun conflit restant : vous pouvez poursuivre.'}
      </span>
      <div className="tool-spacer" />
      <button className="primary" disabled={conflicts > 0} onClick={a.continueOp}>
        Continuer
      </button>
      {st.state === 'rebasing' && <button onClick={a.skipRebase}>Passer ce commit</button>}
      <button className="danger" onClick={a.abortOp}>
        Abandonner
      </button>
    </div>
  );
}

function StatusBar({ activity, toggle, showActivity }: { activity: ActivityLine[]; toggle: () => void; showActivity: boolean }) {
  const { snap } = useRepo();
  const st = snap.status;
  const last = activity[activity.length - 1];
  return (
    <div className="status-bar">
      <span className="sb-branch">
        <GitBranch size={13} /> {st.detached ? `HEAD détachée (${st.head?.slice(0, 7)})` : st.branch ?? '—'}
      </span>
      {st.upstream && (
        <span className="muted">
          → {st.upstream} {st.ahead > 0 && `↑${st.ahead}`} {st.behind > 0 && `↓${st.behind}`}
        </span>
      )}
      <span className="tool-spacer" />
      {last && <span className="sb-last muted">{last.line}</span>}
      <button className={`link-btn${showActivity ? ' active' : ''}`} onClick={toggle}>
        Activité
      </button>
    </div>
  );
}
