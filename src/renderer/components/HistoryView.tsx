// AI-generated
// Historique : graphe des commits, recherche, détails du commit sélectionné.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Search, Tag } from 'lucide-react';
import { api } from '../api';
import { useRepo } from '../repoContext';
import { useActions } from '../actions';
import { useContextMenu, type MenuItem } from './ContextMenu';
import { Split } from './Split';
import { CommitPanel } from './CommitPanel';
import { computeGraph, laneColor, type GraphRow } from '../graph';
import { copy, formatDate, fullDate, short } from '../util';
import type { Commit, LogOptions, RefLabel } from '../../shared/types';

const ROW_H = 24;
const LANE_W = 14;
const MAX_LANES = 24;

type SearchMode = NonNullable<LogOptions['search']>['mode'];

export function HistoryView() {
  const ctx = useRepo();
  const { repo, snap, prefs, logVersion, focusSha } = ctx;
  const [scope, setScope] = useState<'all' | 'current'>(() => (localStorage.getItem('history-scope') as 'all' | 'current') || 'all');
  const [mode, setMode] = useState<SearchMode>('message');
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState<LogOptions['search']>();
  const [limit, setLimit] = useState(prefs.logLimit);
  const [commits, setCommits] = useState<Commit[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [scrollTo, setScrollTo] = useState<{ index: number; n: number } | null>(null);

  useEffect(() => {
    let cancel = false;
    setLoading(true);
    api.log(repo, { limit, scope, search }).then(
      (c) => {
        if (cancel) return;
        setCommits(c);
        setError(null);
        setLoading(false);
      },
      (e: Error) => {
        if (cancel) return;
        setError(e.message);
        setLoading(false);
      },
    );
    return () => {
      cancel = true;
    };
  }, [repo, limit, scope, search, logVersion]);

  // Sélection demandée depuis la barre latérale / un lien parent
  useEffect(() => {
    if (!focusSha) return;
    const idx = commits.findIndex((c) => c.sha === focusSha.sha);
    if (idx >= 0) {
      setSelected(focusSha.sha);
      setScrollTo({ index: idx, n: focusSha.n });
    } else if (!loading && !search && commits.length >= limit) {
      setLimit((l) => l + prefs.logLimit);
    } else if (!loading) {
      setSelected(focusSha.sha);
    }
  }, [focusSha, commits, loading]);

  useEffect(() => {
    if (!selected && commits.length) setSelected(commits[0].sha);
  }, [commits, selected]);

  const graph = useMemo(() => (search ? null : computeGraph(commits)), [commits, search]);
  const changes = snap.status.staged.length + snap.status.unstaged.length + snap.status.conflicted.length;

  const submitSearch = () => {
    const q = query.trim();
    setSearch(q ? { mode, query: q } : undefined);
  };

  return (
    <Split dir="column" initial={Math.round(window.innerHeight * 0.45)} min={120} storageKey="history-split">
      <div className="pane">
        <div className="history-bar">
          <select
            value={scope}
            onChange={(e) => {
              const v = e.target.value as 'all' | 'current';
              setScope(v);
              try {
                localStorage.setItem('history-scope', v);
              } catch {
                /* ignore */
              }
            }}
          >
            <option value="all">Toutes les branches</option>
            <option value="current">Branche courante</option>
          </select>
          <span className="tool-spacer" />
          <select value={mode} onChange={(e) => setMode(e.target.value as SearchMode)}>
            <option value="message">Message</option>
            <option value="author">Auteur</option>
            <option value="sha">SHA</option>
            <option value="file">Fichier</option>
            <option value="content">Contenu (pickaxe)</option>
          </select>
          <div className="search-box">
            <Search size={13} />
            <input
              placeholder="Rechercher (Entrée)"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (!e.target.value) setSearch(undefined);
              }}
              onKeyDown={(e) => e.key === 'Enter' && submitSearch()}
            />
          </div>
          {loading && <span className="muted small">Chargement…</span>}
        </div>
        {error ? (
          <div className="error-text pad">{error}</div>
        ) : (
          <CommitTable
            commits={commits}
            rows={graph?.rows ?? null}
            maxWidth={graph?.maxWidth ?? 0}
            selected={selected}
            onSelect={setSelected}
            changes={search ? 0 : changes}
            scrollTo={scrollTo}
            onNearEnd={() => !search && commits.length >= limit && !loading && setLimit((l) => l + prefs.logLimit)}
            emptyText={search ? 'Aucun commit ne correspond à la recherche.' : 'Aucun commit dans ce dépôt.'}
          />
        )}
      </div>
      <CommitPanel sha={selected} />
    </Split>
  );
}

export function RefBadges({ refs }: { refs: RefLabel[] }) {
  return (
    <>
      {refs.map((r) => (
        <span key={r.type + r.name} className={`badge badge-${r.type}${r.current ? ' current' : ''}`} title={r.name}>
          {r.type === 'tag' && <Tag size={10} />}
          {r.name}
        </span>
      ))}
    </>
  );
}

function GraphCell({ row, width, head }: { row: GraphRow; width: number; head: boolean }) {
  const H = ROW_H;
  const mid = H / 2;
  const x = (i: number) => i * LANE_W + LANE_W / 2 + 4;
  const seg = (a: number, b: number, y0: number, y1: number) => {
    if (a >= MAX_LANES && b >= MAX_LANES) return null;
    if (a === b) return `M${x(a)} ${y0} L${x(b)} ${y1}`;
    const ym = (y0 + y1) / 2;
    return `M${x(a)} ${y0} C${x(a)} ${ym} ${x(b)} ${ym} ${x(b)} ${y1}`;
  };
  return (
    <svg width={width} height={H} className="graph-svg">
      {row.top.map(([a, b], i) => {
        const d = seg(a, b, 0, mid);
        return d && <path key={'t' + i} d={d} stroke={laneColor(a)} />;
      })}
      {row.bottom.map(([a, b], i) => {
        const d = seg(a, b, mid, H);
        return d && <path key={'b' + i} d={d} stroke={laneColor(b)} />;
      })}
      {row.col < MAX_LANES &&
        (head ? (
          <circle cx={x(row.col)} cy={mid} r={5} className="graph-head" stroke={laneColor(row.col)} />
        ) : (
          <circle cx={x(row.col)} cy={mid} r={4} fill={laneColor(row.col)} className="graph-node" />
        ))}
    </svg>
  );
}

interface TableProps {
  commits: Commit[];
  rows: GraphRow[] | null;
  maxWidth: number;
  selected: string | null;
  onSelect: (sha: string) => void;
  changes: number;
  scrollTo: { index: number; n: number } | null;
  onNearEnd: () => void;
  emptyText: string;
}

function CommitTable({ commits, rows, maxWidth, selected, onSelect, changes, scrollTo, onNearEnd, emptyText }: TableProps) {
  const ctx = useRepo();
  const a = useActions();
  const menu = useContextMenu();
  const box = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [height, setHeight] = useState(400);
  const offset = changes ? 1 : 0;
  const total = commits.length + offset;
  const graphW = rows ? Math.min(maxWidth, MAX_LANES) * LANE_W + 10 : 0;
  const st = ctx.snap.status;

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setHeight(el.clientHeight));
    ro.observe(el);
    setHeight(el.clientHeight);
    return () => ro.disconnect();
  }, []);

  const ensureVisible = (index: number) => {
    const el = box.current;
    if (!el) return;
    const top = (index + offset) * ROW_H;
    if (top < el.scrollTop) el.scrollTop = top;
    else if (top + ROW_H > el.scrollTop + el.clientHeight) el.scrollTop = top - el.clientHeight + ROW_H * 3;
  };

  useEffect(() => {
    if (scrollTo) {
      const el = box.current;
      if (el) el.scrollTop = Math.max(0, (scrollTo.index + offset) * ROW_H - el.clientHeight / 2);
    }
  }, [scrollTo]);

  const start = Math.max(0, Math.floor(scrollTop / ROW_H) - 10);
  const end = Math.min(total, Math.ceil((scrollTop + height) / ROW_H) + 10);

  const onScroll = () => {
    const el = box.current!;
    setScrollTop(el.scrollTop);
    if (el.scrollTop + el.clientHeight > el.scrollHeight - ROW_H * 20) onNearEnd();
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'PageDown' && e.key !== 'PageUp') return;
    e.preventDefault();
    const cur = commits.findIndex((c) => c.sha === selected);
    const step = e.key.startsWith('Page') ? Math.floor(height / ROW_H) : 1;
    const dir = e.key === 'ArrowDown' || e.key === 'PageDown' ? 1 : -1;
    const next = Math.min(Math.max(cur + dir * step, 0), commits.length - 1);
    if (commits[next]) {
      onSelect(commits[next].sha);
      ensureVisible(next);
    }
  };

  const commitMenu = (e: React.MouseEvent, c: Commit) => {
    onSelect(c.sha);
    const branches = c.refs.filter((r) => r.type === 'head' && !r.current);
    const remoteBranches = c.refs.filter((r) => r.type === 'remote');
    const items: MenuItem[] = [
      ...branches.map((b) => ({ label: `Basculer sur ${b.name}`, onClick: () => a.checkout(b.name) })),
      ...remoteBranches.map((b) => ({
        label: `Basculer sur ${b.name}…`,
        onClick: () => {
          const ref = ctx.snap.refs.find((r) => r.type === 'remote' && r.name === b.name);
          if (ref) a.checkoutRemote(ref);
        },
      })),
      { label: 'Basculer sur ce commit (HEAD détachée)…', onClick: () => a.checkoutCommit(c.sha) },
      { separator: true },
      st.branch && { label: `Fusionner dans ${st.branch}…`, onClick: () => a.merge(branches[0]?.name ?? c.sha) },
      st.branch && { label: `Rebaser ${st.branch} sur ce commit…`, onClick: () => a.rebase(branches[0]?.name ?? c.sha) },
      { separator: true },
      { label: 'Nouvelle branche ici…', onClick: () => a.createBranch(c.sha) },
      { label: 'Nouveau tag ici…', onClick: () => a.createTag(c.sha) },
      { separator: true },
      { label: `Réinitialiser ${st.branch ?? 'HEAD'} à ce commit…`, onClick: () => a.resetTo(c) },
      { label: 'Inverser le commit (revert)…', onClick: () => a.revert(c) },
      { label: 'Cherry-pick…', onClick: () => a.cherryPick(c) },
      { separator: true },
      { label: 'Copier le SHA', onClick: () => copy(c.sha) },
      { label: 'Copier le message', onClick: () => copy(c.subject) },
    ];
    menu(e, items);
  };

  const visible = [];
  for (let i = start; i < end; i++) {
    if (offset && i === 0) {
      visible.push(
        <div key="wip" className="commit-row wip" style={{ top: 0 }} onClick={() => ctx.setView({ kind: 'status' })}>
          <span className="c-graph" style={{ width: graphW }} />
          <span className="c-desc">
            <em>Modifications non validées ({changes})</em>
          </span>
          <span className="c-date" />
          <span className="c-author" />
          <span className="c-sha" />
        </div>,
      );
      continue;
    }
    const idx = i - offset;
    const c = commits[idx];
    const isHead = c.sha === st.head;
    visible.push(
      <div
        key={c.sha}
        className={`commit-row${c.sha === selected ? ' selected' : ''}${c.parents.length > 1 ? ' merge' : ''}`}
        style={{ top: i * ROW_H }}
        onMouseDown={(e) => e.button === 0 && onSelect(c.sha)}
        onContextMenu={(e) => commitMenu(e, c)}
      >
        {rows && (
          <span className="c-graph" style={{ width: graphW }}>
            <GraphCell row={rows[idx]} width={graphW} head={isHead} />
          </span>
        )}
        <span className="c-desc" title={c.subject}>
          <RefBadges refs={c.refs} />
          <span className="c-subject">{c.subject}</span>
        </span>
        <span className="c-date" title={fullDate(c.date)}>
          {formatDate(c.date, ctx.prefs.relativeDates)}
        </span>
        <span className="c-author" title={c.email}>
          {c.author}
        </span>
        <span className="c-sha">{short(c.sha)}</span>
      </div>,
    );
  }

  return (
    <div className="commit-table">
      <div className="commit-head">
        {rows && (
          <span className="c-graph" style={{ width: graphW }}>
            Graphe
          </span>
        )}
        <span className="c-desc">Description</span>
        <span className="c-date">Date</span>
        <span className="c-author">Auteur</span>
        <span className="c-sha">Commit</span>
      </div>
      <div className="commit-scroll" ref={box} onScroll={onScroll} tabIndex={0} onKeyDown={onKey}>
        {total === 0 ? (
          <div className="empty-list">{emptyText}</div>
        ) : (
          <div style={{ height: total * ROW_H, position: 'relative' }}>{visible}</div>
        )}
      </div>
    </div>
  );
}
