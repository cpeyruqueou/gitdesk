// AI-generated
// Fenêtre principale : onglets de dépôts, page d'accueil, préférences.
import { useCallback, useEffect, useRef, useState } from 'react';
import { FolderGit2, FolderPlus, DownloadCloud, Plus, Settings, X, GitBranch } from 'lucide-react';
import { api, onEvent } from './api';
import { DialogProvider, useDialogs } from './components/Dialogs';
import { ContextMenuProvider, useContextMenu } from './components/ContextMenu';
import { RepoView } from './components/RepoView';
import { basename } from './util';
import type { AppConfig, Prefs } from '../shared/types';

export default function App() {
  return (
    <DialogProvider>
      <ContextMenuProvider>
        <Shell />
      </ContextMenuProvider>
    </DialogProvider>
  );
}

function Shell() {
  const dlg = useDialogs();
  const [cfg, setCfg] = useState<AppConfig | null>(null);
  const [mounted, setMounted] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const [lastLine, setLastLine] = useState('');
  const saveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    api.getConfig().then((c) => {
      setCfg(c);
      if (c.activeTab) setMounted(new Set([c.activeTab]));
    });
  }, []);

  const update = useCallback((fn: (c: AppConfig) => AppConfig) => {
    setCfg((c) => {
      if (!c) return c;
      const n = fn(c);
      clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => api.saveConfig(n), 300);
      return n;
    });
  }, []);

  // Thème et taille de police
  useEffect(() => {
    if (!cfg) return;
    const root = document.documentElement;
    if (cfg.prefs.theme === 'system') delete root.dataset.theme;
    else root.dataset.theme = cfg.prefs.theme;
    root.style.fontSize = `${cfg.prefs.fontSize}px`;
  }, [cfg?.prefs.theme, cfg?.prefs.fontSize]);

  // Demandes d'authentification venant de git / ssh
  useEffect(
    () =>
      onEvent('askpass', async ({ id, prompt }: { id: number; prompt: string }) => {
        const secret = /pass|phrase|token|mot de passe|PIN/i.test(prompt) && !/yes\/no/i.test(prompt);
        const r = await dlg.form({
          title: 'Authentification requise',
          okLabel: 'Envoyer',
          message: prompt,
          fields: [{ name: 'v', type: secret ? 'password' : 'text', label: secret ? 'Secret' : 'Réponse' }],
        });
        api.askpassReply(id, r ? r.v : null);
      }),
    [dlg],
  );

  useEffect(() => onEvent('git-activity', (p: { line: string }) => setLastLine(p.line)), []);

  if (!cfg) return <div className="loading">Chargement…</div>;

  const openRepo = (path: string) => {
    setMounted((m) => new Set(m).add(path));
    update((c) => ({
      ...c,
      openTabs: c.openTabs.includes(path) ? c.openTabs : [...c.openTabs, path],
      activeTab: path,
      bookmarks: c.bookmarks.some((b) => b.path === path) ? c.bookmarks : [...c.bookmarks, { path, name: basename(path) }],
    }));
  };
  const closeTab = (path: string) => {
    setMounted((m) => {
      const n = new Set(m);
      n.delete(path);
      return n;
    });
    update((c) => {
      const tabs = c.openTabs.filter((t) => t !== path);
      const idx = c.openTabs.indexOf(path);
      return { ...c, openTabs: tabs, activeTab: c.activeTab === path ? tabs[Math.max(0, idx - 1)] ?? null : c.activeTab };
    });
  };
  const activate = (path: string | null) => {
    if (path) setMounted((m) => new Set(m).add(path));
    update((c) => ({ ...c, activeTab: path }));
  };

  const withBusy = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    setLastLine('');
    try {
      await fn();
    } catch (e) {
      await dlg.alert('Erreur', <pre className="error-text">{(e as Error).message}</pre>);
    } finally {
      setBusy(null);
    }
  };

  const addExisting = async () => {
    const dir = await api.pickDirectory('Choisir un dépôt Git');
    if (!dir) return;
    await withBusy('Ouverture…', async () => {
      try {
        openRepo(await api.validateRepo(dir));
      } catch {
        if (await dlg.confirm({ title: 'Pas un dépôt Git', message: `${dir} n'est pas un dépôt Git. L'initialiser maintenant ?`, okLabel: 'Initialiser' }))
          openRepo(await api.initRepo(dir));
      }
    });
  };

  const create = async () => {
    const dir = await api.pickDirectory('Dossier du nouveau dépôt');
    if (dir) await withBusy('Création du dépôt…', async () => openRepo(await api.initRepo(dir)));
  };

  const clone = async () => {
    const r = await dlg.form({
      title: 'Cloner un dépôt',
      okLabel: 'Cloner',
      width: 560,
      fields: [
        { name: 'url', label: 'URL source', type: 'text', required: true, placeholder: 'https://… ou git@…' },
        { name: 'parent', label: 'Dossier parent', type: 'text', required: true, help: 'Le dépôt sera cloné dans un sous-dossier portant son nom.' },
        { name: 'name', label: 'Nom du dossier (facultatif)', type: 'text' },
      ],
    });
    if (!r) return;
    const name = r.name.trim() || basename(r.url.trim()).replace(/\.git$/, '');
    const sep = window.gitdesk.platform === 'win32' ? '\\' : '/';
    const dest = r.parent.trim().replace(/[\\/]+$/, '') + sep + name;
    await withBusy(`Clonage de ${name}…`, async () => openRepo(await api.clone(r.url.trim(), dest)));
  };

  const settings = async () => {
    const id = await api.getIdentity(null);
    const p = cfg.prefs;
    const r = await dlg.form({
      title: 'Préférences',
      okLabel: 'Enregistrer',
      width: 520,
      fields: [
        { name: 'name', label: 'Nom (git global)', type: 'text', value: id.globalName },
        { name: 'email', label: 'E-mail (git global)', type: 'text', value: id.globalEmail },
        {
          name: 'theme', label: 'Thème', type: 'select', value: p.theme,
          options: [{ value: 'system', label: 'Système' }, { value: 'light', label: 'Clair' }, { value: 'dark', label: 'Sombre' }],
        },
        { name: 'fontSize', label: 'Taille de police', type: 'number', value: p.fontSize },
        { name: 'diffContext', label: 'Lignes de contexte dans les diffs', type: 'number', value: p.diffContext },
        { name: 'ignoreWhitespace', label: 'Ignorer les espaces dans les diffs', type: 'checkbox', value: p.ignoreWhitespace },
        { name: 'logLimit', label: 'Commits chargés par page', type: 'number', value: p.logLimit },
        { name: 'relativeDates', label: 'Dates relatives (« il y a 2 jours »)', type: 'checkbox', value: p.relativeDates },
        { name: 'pullRebase', label: 'Rebaser par défaut lors d\'un pull', type: 'checkbox', value: p.pullRebase },
        { name: 'pushAfterCommit', label: 'Cocher « Pousser immédiatement » par défaut', type: 'checkbox', value: p.pushAfterCommit },
      ],
    });
    if (!r) return;
    if (r.name !== id.globalName || r.email !== id.globalEmail) {
      try {
        await api.setIdentity(null, 'global', r.name.trim(), r.email.trim());
      } catch (e) {
        await dlg.alert('Erreur', (e as Error).message);
      }
    }
    const prefs: Prefs = {
      theme: r.theme,
      fontSize: Math.min(Math.max(Number(r.fontSize) || 13, 10), 20),
      diffContext: Math.min(Math.max(Number(r.diffContext) || 0, 0), 50),
      ignoreWhitespace: r.ignoreWhitespace,
      logLimit: Math.max(Number(r.logLimit) || 2000, 100),
      relativeDates: r.relativeDates,
      pullRebase: r.pullRebase,
      pushAfterCommit: r.pushAfterCommit,
    };
    update((c) => ({ ...c, prefs }));
  };

  return (
    <div className="app">
      <div className="tabs">
        {cfg.openTabs.map((t) => (
          <div
            key={t}
            className={`tab${cfg.activeTab === t ? ' active' : ''}`}
            title={t}
            onClick={() => activate(t)}
            onMouseUp={(e) => e.button === 1 && closeTab(t)}
          >
            <FolderGit2 size={14} />
            <span>{basename(t)}</span>
            <button
              className="tab-close"
              onClick={(e) => {
                e.stopPropagation();
                closeTab(t);
              }}
            >
              <X size={12} />
            </button>
          </div>
        ))}
        <button className={`tab tab-new${cfg.activeTab === null ? ' active' : ''}`} onClick={() => activate(null)} title="Ouvrir un dépôt">
          <Plus size={14} />
        </button>
        <span className="tool-spacer" />
        <button className="icon-btn tab-settings" onClick={settings} title="Préférences">
          <Settings size={15} />
        </button>
      </div>
      <div className="tab-content">
        {cfg.activeTab === null && (
          <Welcome
            cfg={cfg}
            open={openRepo}
            addExisting={addExisting}
            create={create}
            clone={clone}
            remove={(p) => update((c) => ({ ...c, bookmarks: c.bookmarks.filter((b) => b.path !== p) }))}
          />
        )}
        {cfg.openTabs
          .filter((t) => mounted.has(t))
          .map((t) => (
            <div key={t} className="tab-pane" style={{ display: cfg.activeTab === t ? 'flex' : 'none' }}>
              <RepoView repo={t} prefs={cfg.prefs} active={cfg.activeTab === t} />
            </div>
          ))}
      </div>
      {busy && (
        <div className="modal-backdrop">
          <div className="modal busy-modal">
            <div className="modal-title">{busy}</div>
            <div className="modal-body mono small">{lastLine || '…'}</div>
          </div>
        </div>
      )}
    </div>
  );
}

function Welcome(props: {
  cfg: AppConfig;
  open: (p: string) => void;
  addExisting: () => void;
  create: () => void;
  clone: () => void;
  remove: (p: string) => void;
}) {
  const menu = useContextMenu();
  const [filter, setFilter] = useState('');
  const list = props.cfg.bookmarks.filter((b) => !filter || b.path.toLowerCase().includes(filter.toLowerCase()));
  return (
    <div className="welcome">
      <div className="welcome-list">
        <div className="welcome-head">
          <h2>Dépôts</h2>
          <input placeholder="Filtrer" value={filter} onChange={(e) => setFilter(e.target.value)} />
        </div>
        {list.length === 0 && <div className="muted pad">Aucun dépôt enregistré. Ajoutez, clonez ou créez un dépôt.</div>}
        {list.map((b) => (
          <div
            key={b.path}
            className="bookmark"
            onDoubleClick={() => props.open(b.path)}
            onContextMenu={(e) =>
              menu(e, [
                { label: 'Ouvrir', onClick: () => props.open(b.path) },
                { label: 'Afficher dans le gestionnaire de fichiers', onClick: () => api.openFolder(b.path) },
                { separator: true },
                { label: 'Retirer de la liste', onClick: () => props.remove(b.path) },
              ])
            }
          >
            <GitBranch size={18} className="muted" />
            <div>
              <div className="bm-name">{b.name}</div>
              <div className="muted small">{b.path}</div>
            </div>
            <span className="tool-spacer" />
            <button className="small" onClick={() => props.open(b.path)}>
              Ouvrir
            </button>
          </div>
        ))}
      </div>
      <div className="welcome-actions">
        <button className="big-action" onClick={props.addExisting}>
          <FolderGit2 size={22} /> Ajouter un dépôt existant
        </button>
        <button className="big-action" onClick={props.clone}>
          <DownloadCloud size={22} /> Cloner un dépôt
        </button>
        <button className="big-action" onClick={props.create}>
          <FolderPlus size={22} /> Créer un dépôt
        </button>
      </div>
    </div>
  );
}
