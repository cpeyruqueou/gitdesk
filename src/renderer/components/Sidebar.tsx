// AI-generated
// Barre latérale : espace de travail, branches, tags, remotes, remises.
import { useState, type ReactNode } from 'react';
import { Archive, Check, ChevronDown, ChevronRight, Cloud, FileDiff, Folder, GitBranch, History, Plus, Tag } from 'lucide-react';
import { useRepo } from '../repoContext';
import { useActions } from '../actions';
import { useContextMenu } from './ContextMenu';
import { api } from '../api';
import { copy } from '../util';
import type { RefInfo } from '../../shared/types';

interface TreeNode {
  name: string;
  path: string;
  ref?: RefInfo;
  children: TreeNode[];
}

function buildTree(refs: RefInfo[], strip = (n: string) => n): TreeNode[] {
  const root: TreeNode = { name: '', path: '', children: [] };
  for (const r of refs) {
    const parts = strip(r.name).split('/');
    let node = root;
    parts.forEach((p, i) => {
      const isLeaf = i === parts.length - 1;
      let child = node.children.find((c) => c.name === p && !!c.ref === isLeaf && (isLeaf || !c.ref));
      if (!child || isLeaf) {
        child = { name: p, path: parts.slice(0, i + 1).join('/'), children: [], ref: isLeaf ? r : undefined };
        node.children.push(child);
      }
      node = child;
    });
  }
  const sort = (n: TreeNode[]) => {
    n.sort((a, b) => (!!a.ref === !!b.ref ? a.name.localeCompare(b.name) : a.ref ? 1 : -1));
    n.forEach((c) => sort(c.children));
  };
  sort(root.children);
  return root.children;
}

function useCollapsed() {
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const toggle = (k: string) =>
    setCollapsed((s) => {
      const n = new Set(s);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });
  return { collapsed, toggle };
}

export function Sidebar() {
  const ctx = useRepo();
  const a = useActions();
  const menu = useContextMenu();
  const { collapsed, toggle } = useCollapsed();
  const [filter, setFilter] = useState('');
  const { snap, view, setView } = ctx;
  const st = snap.status;
  const f = filter.trim().toLowerCase();
  const match = (r: RefInfo) => !f || r.name.toLowerCase().includes(f);
  const locals = snap.refs.filter((r) => r.type === 'head' && match(r));
  const tags = snap.refs.filter((r) => r.type === 'tag' && match(r)).reverse();
  const changes = st.staged.length + st.unstaged.length + st.conflicted.length;

  const localMenu = (e: React.MouseEvent, b: RefInfo) =>
    menu(e, [
      !b.current && { label: `Basculer sur ${b.name}`, onClick: () => a.checkout(b.name) },
      !b.current && st.branch && { label: `Fusionner ${b.name} dans ${st.branch}…`, onClick: () => a.merge(b.name) },
      !b.current && st.branch && { label: `Rebaser ${st.branch} sur ${b.name}…`, onClick: () => a.rebase(b.name) },
      { separator: true },
      { label: 'Pousser…', onClick: () => a.push(b.name) },
      b.current && b.upstream && { label: `Tirer depuis ${b.upstream}…`, onClick: a.pull },
      { label: 'Suivre une branche distante…', onClick: () => a.setUpstream(b) },
      { separator: true },
      { label: 'Nouvelle branche à partir d\'ici…', onClick: () => a.createBranch(b.sha) },
      { label: 'Renommer…', onClick: () => a.renameBranch(b) },
      { label: 'Supprimer…', onClick: () => a.deleteBranch(b), danger: true, disabled: b.current },
      { separator: true },
      { label: 'Copier le nom', onClick: () => copy(b.name) },
    ]);

  const remoteBranchMenu = (e: React.MouseEvent, r: RefInfo) =>
    menu(e, [
      { label: `Basculer sur ${r.name}…`, onClick: () => a.checkoutRemote(r) },
      st.branch && { label: `Fusionner ${r.name} dans ${st.branch}…`, onClick: () => a.merge(r.name) },
      st.branch && { label: `Rebaser ${st.branch} sur ${r.name}…`, onClick: () => a.rebase(r.name) },
      { separator: true },
      { label: 'Nouvelle branche à partir d\'ici…', onClick: () => a.createBranch(r.sha) },
      { label: 'Supprimer sur la remote…', onClick: () => a.deleteRemoteBranch(r), danger: true },
      { separator: true },
      { label: 'Copier le nom', onClick: () => copy(r.name) },
    ]);

  const tagMenu = (e: React.MouseEvent, t: RefInfo) =>
    menu(e, [
      { label: 'Basculer sur ce tag (HEAD détachée)…', onClick: () => a.checkoutCommit(t.name) },
      { label: 'Nouvelle branche à partir d\'ici…', onClick: () => a.createBranch(t.sha) },
      { separator: true },
      { label: 'Pousser le tag…', onClick: () => a.pushTag(t.name) },
      { label: 'Supprimer…', onClick: () => a.deleteTag(t.name), danger: true },
      { separator: true },
      { label: 'Copier le nom', onClick: () => copy(t.name) },
    ]);

  const renderTree = (nodes: TreeNode[], depth: number, key: string, leaf: (n: TreeNode, depth: number) => ReactNode): ReactNode =>
    nodes.map((n) => {
      if (n.ref) return <div key={n.ref.fullName}>{leaf(n, depth)}</div>;
      const k = `${key}/${n.path}`;
      const open = !collapsed.has(k) || !!f;
      return (
        <div key={k}>
          <div className="sb-item" style={{ paddingLeft: 12 + depth * 14 }} onClick={() => toggle(k)}>
            {open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
            <Folder size={14} className="muted" /> <span className="sb-name">{n.name}</span>
          </div>
          {open && renderTree(n.children, depth + 1, key, leaf)}
        </div>
      );
    });

  const section = (id: string, title: string, children: ReactNode, onAdd?: () => void, count?: number) => {
    const open = !collapsed.has(id);
    return (
      <div className="sb-section">
        <div className="sb-header" onClick={() => toggle(id)}>
          {open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
          <span>{title}</span>
          {count !== undefined && <span className="sb-count">{count}</span>}
          <span className="tool-spacer" />
          {onAdd && (
            <button
              className="icon-btn"
              title="Ajouter"
              onClick={(e) => {
                e.stopPropagation();
                onAdd();
              }}
            >
              <Plus size={13} />
            </button>
          )}
        </div>
        {open && children}
      </div>
    );
  };

  return (
    <div className="sidebar">
      <div className="sb-section">
        <div className="sb-header static">ESPACE DE TRAVAIL</div>
        <div className={`sb-item${view.kind === 'status' ? ' selected' : ''}`} onClick={() => setView({ kind: 'status' })}>
          <FileDiff size={14} /> <span className="sb-name">Statut des fichiers</span>
          {changes > 0 && <span className="sb-badge">{changes}</span>}
        </div>
        <div className={`sb-item${view.kind === 'history' ? ' selected' : ''}`} onClick={() => setView({ kind: 'history' })}>
          <History size={14} /> <span className="sb-name">Historique</span>
        </div>
      </div>
      <input className="sb-filter" placeholder="Filtrer les branches et tags" value={filter} onChange={(e) => setFilter(e.target.value)} />

      {section(
        'branches',
        'BRANCHES',
        renderTree(buildTree(locals), 0, 'b', (n, depth) => {
          const b = n.ref!;
          return (
            <div
              className={`sb-item${b.current ? ' current' : ''}`}
              style={{ paddingLeft: 12 + depth * 14 }}
              title={b.upstream ? `Suit ${b.upstream}` : 'Pas de branche distante suivie'}
              onClick={() => ctx.selectCommit(b.sha)}
              onDoubleClick={() => !b.current && a.checkout(b.name)}
              onContextMenu={(e) => localMenu(e, b)}
            >
              {b.current ? <Check size={14} className="accent" /> : <GitBranch size={14} />}
              <span className="sb-name">{n.name}</span>
              {!!b.ahead && <span className="sb-ab">↑{b.ahead}</span>}
              {!!b.behind && <span className="sb-ab">↓{b.behind}</span>}
              {b.gone && <span className="sb-ab warn" title="La branche distante a été supprimée">✕</span>}
            </div>
          );
        }),
        () => a.createBranch(),
      )}

      {section(
        'tags',
        'TAGS',
        tags.map((t) => (
          <div
            key={t.fullName}
            className="sb-item"
            style={{ paddingLeft: 12 }}
            onClick={() => ctx.selectCommit(t.sha)}
            onContextMenu={(e) => tagMenu(e, t)}
          >
            <Tag size={14} /> <span className="sb-name">{t.name}</span>
          </div>
        )),
        () => a.createTag(),
        tags.length,
      )}

      {section(
        'remotes',
        'REMOTES',
        snap.remotes.map((rem) => {
          const k = `remote:${rem.name}`;
          const open = !collapsed.has(k) || !!f;
          const refs = snap.refs.filter((r) => r.type === 'remote' && r.remote === rem.name && match(r));
          return (
            <div key={rem.name}>
              <div
                className="sb-item"
                style={{ paddingLeft: 12 }}
                title={rem.fetchUrl}
                onClick={() => toggle(k)}
                onContextMenu={(e) =>
                  menu(e, [
                    { label: `Récupérer ${rem.name}`, onClick: () => ctx.run('Récupération…', () => api.fetch(ctx.repo, { remote: rem.name, prune: true })) },
                    { label: 'Modifier l\'URL…', onClick: () => a.editRemote(rem) },
                    { label: 'Copier l\'URL', onClick: () => copy(rem.fetchUrl) },
                    { separator: true },
                    { label: 'Supprimer la remote…', onClick: () => a.removeRemote(rem), danger: true },
                  ])
                }
              >
                {open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                <Cloud size={14} /> <span className="sb-name">{rem.name}</span>
              </div>
              {open &&
                renderTree(buildTree(refs, (n) => n.slice(rem.name.length + 1)), 1, k, (n, depth) => (
                  <div
                    className="sb-item"
                    style={{ paddingLeft: 12 + depth * 14 }}
                    onClick={() => ctx.selectCommit(n.ref!.sha)}
                    onDoubleClick={() => a.checkoutRemote(n.ref!)}
                    onContextMenu={(e) => remoteBranchMenu(e, n.ref!)}
                  >
                    <GitBranch size={14} /> <span className="sb-name">{n.name}</span>
                  </div>
                ))}
            </div>
          );
        }),
        a.addRemote,
      )}

      {section(
        'stashes',
        'REMISES',
        snap.stashes.map((s) => (
          <div
            key={s.sha}
            className={`sb-item${view.kind === 'stash' && view.stash.sha === s.sha ? ' selected' : ''}`}
            style={{ paddingLeft: 12 }}
            title={s.message}
            onClick={() => setView({ kind: 'stash', stash: s })}
            onContextMenu={(e) =>
              menu(e, [
                { label: 'Appliquer', onClick: () => a.applyStash(s, false) },
                { label: 'Appliquer et supprimer (pop)', onClick: () => a.applyStash(s, true) },
                { separator: true },
                { label: 'Supprimer…', onClick: () => a.dropStash(s), danger: true },
              ])
            }
          >
            <Archive size={14} /> <span className="sb-name">{s.message}</span>
          </div>
        )),
        a.stash,
        snap.stashes.length,
      )}
    </div>
  );
}
