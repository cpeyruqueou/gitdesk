// AI-generated
// Toutes les opérations exposées à l'interface (une fonction = un canal IPC).
import { BrowserWindow, dialog, shell } from 'electron';
import { spawn } from 'node:child_process';
import { promises as fs, watch, type FSWatcher } from 'node:fs';
import path from 'node:path';
import * as G from './git';
import { mut, runGit } from './git';
import { loadConfig, saveConfig } from './config';
import type { AppConfig, DiffKind, DiffOptions, GitFlowConfig, HunkSelection, LogOptions } from '../shared/types';

let mainWindow: BrowserWindow | null = null;
export function setMainWindow(w: BrowserWindow) {
  mainWindow = w;
}
export function send(channel: string, payload: unknown) {
  mainWindow?.webContents.send(channel, payload);
}

// --- demandes askpass en attente
const pendingAsk = new Map<number, (v: string | null) => void>();
let askId = 0;
export function askUser(prompt: string): Promise<string | null> {
  return new Promise((resolve) => {
    const id = ++askId;
    pendingAsk.set(id, resolve);
    send('askpass', { id, prompt });
  });
}

// --- surveillance des dossiers .git
const watchers = new Map<string, FSWatcher[]>();
const timers = new Map<string, NodeJS.Timeout>();
function notifyChange(repo: string) {
  clearTimeout(timers.get(repo));
  timers.set(repo, setTimeout(() => send('repo-changed', repo), 400));
}

function detached(cmd: string, args: string[], cwd: string) {
  return new Promise<boolean>((resolve) => {
    try {
      const p = spawn(cmd, args, { cwd, detached: true, stdio: 'ignore' });
      p.on('error', () => resolve(false));
      p.on('spawn', () => {
        p.unref();
        resolve(true);
      });
    } catch {
      resolve(false);
    }
  });
}

async function hasLocalBranch(repo: string, name: string) {
  try {
    await runGit(repo, ['show-ref', '--verify', '-q', `refs/heads/${name}`]);
    return true;
  } catch {
    return false;
  }
}

async function getConfigValue(repo: string, key: string): Promise<string | null> {
  try {
    return (await runGit(repo, ['config', '--get', key])).trim() || null;
  } catch {
    return null;
  }
}

export const handlers = {
  // ------------------------------------------------------------ application
  getConfig: () => loadConfig(),
  saveConfig: (cfg: AppConfig) => saveConfig(cfg),
  askpassReply: (id: number, answer: string | null) => {
    pendingAsk.get(id)?.(answer);
    pendingAsk.delete(id);
  },
  pickDirectory: async (title: string) => {
    const r = await dialog.showOpenDialog(mainWindow!, { title, properties: ['openDirectory', 'createDirectory'] });
    return r.canceled ? null : r.filePaths[0];
  },
  openExternal: (url: string) => shell.openExternal(url),

  // ------------------------------------------------------------ dépôts
  validateRepo: async (dir: string) => (await runGit(dir, ['rev-parse', '--show-toplevel'])).trim().replace(/\//g, path.sep),
  initRepo: async (dir: string) => {
    await fs.mkdir(dir, { recursive: true });
    await mut(dir, ['init']);
    return dir;
  },
  clone: async (url: string, dest: string) => {
    await fs.mkdir(path.dirname(dest), { recursive: true });
    await mut(path.dirname(dest), ['clone', '--progress', url, dest]);
    return dest;
  },
  watch: async (repo: string) => {
    if (watchers.has(repo)) return;
    const list: FSWatcher[] = [];
    try {
      const d = await G.gitDir(repo);
      list.push(watch(d, () => notifyChange(repo)));
      list.push(watch(path.join(d, 'refs'), { recursive: true }, () => notifyChange(repo)));
    } catch {
      /* surveillance facultative */
    }
    watchers.set(repo, list);
  },
  unwatch: (repo: string) => {
    watchers.get(repo)?.forEach((w) => w.close());
    watchers.delete(repo);
  },

  snapshot: (repo: string) => G.snapshot(repo),
  status: (repo: string) => G.status(repo),
  log: (repo: string, opts: LogOptions) => G.log(repo, opts),
  commitDetail: (repo: string, sha: string) => G.commitDetail(repo, sha),
  workingDiff: (repo: string, file: string, kind: DiffKind, opts: DiffOptions) => G.workingDiff(repo, file, kind, opts),
  commitDiff: (repo: string, sha: string, parents: string[], file: string | null, oldPath: string | undefined, opts: DiffOptions) =>
    G.commitDiff(repo, sha, parents, file, oldPath, opts),
  blame: (repo: string, file: string, rev?: string) => G.blame(repo, file, rev),
  fileHistory: (repo: string, file: string) => G.fileHistory(repo, file),
  lastCommitMessage: (repo: string) => G.lastCommitMessage(repo),

  // ------------------------------------------------------------ index / copie de travail
  stage: (repo: string, paths: string[]) => mut(repo, ['add', '-A', '--', ...paths]),
  stageAll: (repo: string) => mut(repo, ['add', '-A']),
  unstage: async (repo: string, paths: string[]) => {
    if (await G.hasHead(repo)) await mut(repo, ['reset', '-q', 'HEAD', '--', ...paths]);
    else await mut(repo, ['rm', '--cached', '-r', '-q', '--', ...paths]);
  },
  unstageAll: async (repo: string) => {
    if (await G.hasHead(repo)) await mut(repo, ['reset', '-q']);
    else await mut(repo, ['rm', '--cached', '-r', '-q', '.']);
  },
  applySelection: (repo: string, file: string, kind: DiffKind, mode: 'stage' | 'unstage' | 'discard', sel: HunkSelection[], ctx: number) =>
    G.applySelection(repo, file, kind, mode, sel, ctx),
  discard: async (repo: string, tracked: string[], untracked: string[]) => {
    if (tracked.length) await mut(repo, ['checkout', '--', ...tracked]);
    for (const f of untracked) {
      const full = path.join(repo, f);
      try {
        await shell.trashItem(full);
      } catch {
        await fs.rm(full, { recursive: true, force: true });
      }
    }
  },
  discardAll: async (repo: string, includeUntracked: boolean) => {
    await mut(repo, ['reset', '--hard', '-q']);
    if (includeUntracked) await mut(repo, ['clean', '-fd']);
  },
  stopTracking: (repo: string, paths: string[]) => mut(repo, ['rm', '--cached', '-r', '-q', '--', ...paths]),
  ignore: async (repo: string, pattern: string) => {
    const f = path.join(repo, '.gitignore');
    let cur = '';
    try {
      cur = await fs.readFile(f, 'utf8');
    } catch {
      /* nouveau fichier */
    }
    await fs.writeFile(f, cur + (cur && !cur.endsWith('\n') ? '\n' : '') + pattern + '\n');
  },
  commit: async (repo: string, message: string, opts: { amend?: boolean; signoff?: boolean; noVerify?: boolean }) => {
    const args = ['commit', '-F', '-'];
    if (opts.amend) args.push('--amend');
    if (opts.signoff) args.push('--signoff');
    if (opts.noVerify) args.push('--no-verify');
    await mut(repo, args, { input: message });
  },

  // ------------------------------------------------------------ distant
  fetch: (repo: string, opts: { remote?: string; prune?: boolean; tags?: boolean }): Promise<G.GitOutput> => {
    const args = ['fetch', '--progress'];
    if (opts.prune) args.push('--prune');
    if (opts.tags) args.push('--tags');
    args.push(...(opts.remote ? [opts.remote] : ['--all']));
    return G.runGitFull(repo, args, { log: true });
  },
  pull: (repo: string, opts: { remote?: string; branch?: string; rebase?: boolean }): Promise<G.GitOutput> => {
    const args = ['pull', '--progress', opts.rebase ? '--rebase' : '--no-rebase'];
    if (opts.remote) args.push(opts.remote);
    if (opts.remote && opts.branch) args.push(opts.branch);
    return G.runGitFull(repo, args, { log: true });
  },
  push: (repo: string, opts: { remote: string; branches: string[]; setUpstream?: boolean; tags?: boolean; force?: boolean }): Promise<G.GitOutput> => {
    const args = ['push', '--progress'];
    if (opts.setUpstream) args.push('-u');
    if (opts.tags) args.push('--tags');
    if (opts.force) args.push('--force-with-lease');
    args.push(opts.remote, ...opts.branches);
    return G.runGitFull(repo, args, { log: true });
  },
  addRemote: (repo: string, name: string, url: string) => mut(repo, ['remote', 'add', name, url]),
  removeRemote: (repo: string, name: string) => mut(repo, ['remote', 'remove', name]),
  setRemoteUrl: (repo: string, name: string, url: string) => mut(repo, ['remote', 'set-url', name, url]),

  // ------------------------------------------------------------ branches / tags
  checkout: (repo: string, ref: string) => mut(repo, ['checkout', ref]),
  checkoutRemote: (repo: string, remoteBranch: string, localName: string) =>
    mut(repo, ['checkout', '-b', localName, '--track', remoteBranch]),
  createBranch: (repo: string, name: string, start: string | null, checkout: boolean) =>
    checkout
      ? mut(repo, ['checkout', '-b', name, ...(start ? [start] : [])])
      : mut(repo, ['branch', name, ...(start ? [start] : [])]),
  deleteBranch: (repo: string, name: string, force: boolean) => mut(repo, ['branch', force ? '-D' : '-d', name]),
  deleteRemoteBranch: (repo: string, remote: string, branch: string) => mut(repo, ['push', '--progress', remote, '--delete', branch]),
  renameBranch: (repo: string, oldName: string, newName: string) => mut(repo, ['branch', '-m', oldName, newName]),
  setUpstream: (repo: string, branch: string, upstream: string) => mut(repo, ['branch', `--set-upstream-to=${upstream}`, branch]),
  createTag: (repo: string, name: string, target: string, message: string | null) =>
    mut(repo, message ? ['tag', '-a', name, '-m', message, target] : ['tag', name, target]),
  deleteTag: (repo: string, name: string) => mut(repo, ['tag', '-d', name]),
  pushTag: (repo: string, remote: string, name: string) => mut(repo, ['push', '--progress', remote, `refs/tags/${name}`]),
  deleteRemoteTag: (repo: string, remote: string, name: string) => mut(repo, ['push', '--progress', remote, `:refs/tags/${name}`]),

  // ------------------------------------------------------------ fusion / réécriture
  merge: (repo: string, ref: string, opts: { noFf?: boolean; squash?: boolean; noCommit?: boolean }) => {
    const args = ['merge', '--no-edit'];
    if (opts.noFf) args.push('--no-ff');
    if (opts.squash) args.push('--squash');
    if (opts.noCommit) args.push('--no-commit');
    args.push(ref);
    return mut(repo, args);
  },
  rebase: (repo: string, onto: string) => mut(repo, ['rebase', onto]),
  cherryPick: (repo: string, sha: string, isMerge: boolean, noCommit: boolean) =>
    mut(repo, ['cherry-pick', ...(isMerge ? ['-m', '1'] : []), ...(noCommit ? ['--no-commit'] : []), sha]),
  revert: (repo: string, sha: string, isMerge: boolean) => mut(repo, ['revert', '--no-edit', ...(isMerge ? ['-m', '1'] : []), sha]),
  reset: (repo: string, sha: string, mode: 'soft' | 'mixed' | 'hard') => mut(repo, ['reset', `--${mode}`, sha]),
  continueOp: async (repo: string) => {
    const st = await G.repoState(repo);
    const env = ['-c', 'core.editor=true'];
    if (st === 'rebasing') return mut(repo, [...env, 'rebase', '--continue']);
    if (st === 'cherry-picking') return mut(repo, [...env, 'cherry-pick', '--continue']);
    if (st === 'reverting') return mut(repo, [...env, 'revert', '--continue']);
    if (st === 'merging') return mut(repo, ['commit', '--no-edit']);
    return '';
  },
  abortOp: async (repo: string) => {
    const st = await G.repoState(repo);
    if (st === 'rebasing') return mut(repo, ['rebase', '--abort']);
    if (st === 'cherry-picking') return mut(repo, ['cherry-pick', '--abort']);
    if (st === 'reverting') return mut(repo, ['revert', '--abort']);
    if (st === 'merging') return mut(repo, ['merge', '--abort']);
    return '';
  },
  skipRebase: (repo: string) => mut(repo, ['rebase', '--skip']),
  resolveWith: async (repo: string, paths: string[], side: 'ours' | 'theirs') => {
    await mut(repo, ['checkout', `--${side}`, '--', ...paths]);
    await mut(repo, ['add', '--', ...paths]);
  },
  markResolved: (repo: string, paths: string[]) => mut(repo, ['add', '--', ...paths]),

  // ------------------------------------------------------------ remise (stash)
  stashSave: (repo: string, message: string, opts: { keepIndex?: boolean; untracked?: boolean }) => {
    const args = ['stash', 'push'];
    if (opts.keepIndex) args.push('--keep-index');
    if (opts.untracked) args.push('--include-untracked');
    if (message) args.push('-m', message);
    return mut(repo, args);
  },
  stashApply: (repo: string, ref: string, pop: boolean) => mut(repo, ['stash', pop ? 'pop' : 'apply', '--index', ref]).catch(() =>
    mut(repo, ['stash', pop ? 'pop' : 'apply', ref])),
  stashDrop: (repo: string, ref: string) => mut(repo, ['stash', 'drop', ref]),

  // ------------------------------------------------------------ identité
  getIdentity: async (repo: string | null) => {
    const cwd = repo ?? process.cwd();
    const g = async (k: string, scope: string[]) => {
      try {
        return (await runGit(cwd, ['config', ...scope, '--get', k])).trim();
      } catch {
        return '';
      }
    };
    return {
      globalName: await g('user.name', ['--global']),
      globalEmail: await g('user.email', ['--global']),
      localName: repo ? await g('user.name', ['--local']) : '',
      localEmail: repo ? await g('user.email', ['--local']) : '',
    };
  },
  setIdentity: async (repo: string | null, scope: 'global' | 'local', name: string, email: string) => {
    const cwd = repo ?? process.cwd();
    for (const [k, v] of [['user.name', name], ['user.email', email]] as const) {
      if (v) await runGit(cwd, ['config', `--${scope}`, k, v]);
      else await runGit(cwd, ['config', `--${scope}`, '--unset', k], { okCodes: [5] });
    }
  },

  // ------------------------------------------------------------ git-flow (implémentation native)
  flowConfig: async (repo: string): Promise<GitFlowConfig | null> => {
    const master = await getConfigValue(repo, 'gitflow.branch.master');
    const develop = await getConfigValue(repo, 'gitflow.branch.develop');
    if (!master || !develop) return null;
    return {
      master,
      develop,
      feature: (await getConfigValue(repo, 'gitflow.prefix.feature')) ?? 'feature/',
      release: (await getConfigValue(repo, 'gitflow.prefix.release')) ?? 'release/',
      hotfix: (await getConfigValue(repo, 'gitflow.prefix.hotfix')) ?? 'hotfix/',
      versionTag: (await getConfigValue(repo, 'gitflow.prefix.versiontag')) ?? '',
    };
  },
  flowInit: async (repo: string, c: GitFlowConfig) => {
    const set = (k: string, v: string) => runGit(repo, ['config', '--local', k, v]);
    await set('gitflow.branch.master', c.master);
    await set('gitflow.branch.develop', c.develop);
    await set('gitflow.prefix.feature', c.feature);
    await set('gitflow.prefix.release', c.release);
    await set('gitflow.prefix.hotfix', c.hotfix);
    await set('gitflow.prefix.versiontag', c.versionTag);
    if (!(await hasLocalBranch(repo, c.develop))) await mut(repo, ['branch', c.develop, c.master]);
    await mut(repo, ['checkout', c.develop]);
  },
  flowStart: async (repo: string, type: 'feature' | 'release' | 'hotfix', name: string): Promise<void> => {
    const c = await handlers.flowConfig(repo);
    if (!c) throw new Error('Git-flow n\'est pas initialisé dans ce dépôt.');
    const base = type === 'hotfix' ? c.master : c.develop;
    await mut(repo, ['checkout', '-b', c[type] + name, base]);
  },
  flowFinish: async (
    repo: string, type: 'feature' | 'release' | 'hotfix', name: string, opts: { tagMessage?: string; keepBranch?: boolean },
  ): Promise<void> => {
    const c = await handlers.flowConfig(repo);
    if (!c) throw new Error('Git-flow n\'est pas initialisé dans ce dépôt.');
    const branch = c[type] + name;
    if (type === 'feature') {
      await mut(repo, ['checkout', c.develop]);
      await mut(repo, ['merge', '--no-ff', '--no-edit', branch]);
    } else {
      await mut(repo, ['checkout', c.master]);
      await mut(repo, ['merge', '--no-ff', '--no-edit', branch]);
      const tag = c.versionTag + name;
      await mut(repo, ['tag', '-a', tag, '-m', opts.tagMessage || `Version ${tag}`]);
      await mut(repo, ['checkout', c.develop]);
      await mut(repo, ['merge', '--no-ff', '--no-edit', branch]);
    }
    if (!opts.keepBranch) await mut(repo, ['branch', '-d', branch]);
  },

  // ------------------------------------------------------------ outils externes
  openFolder: (p: string) => shell.openPath(p),
  openFile: (repo: string, file: string) => shell.openPath(path.join(repo, file)),
  showInFolder: (repo: string, file: string) => shell.showItemInFolder(path.join(repo, file)),
  openTerminal: async (repo: string) => {
    if (process.platform === 'win32') {
      if (await detached('wt.exe', ['-d', repo], repo)) return;
      await detached('cmd.exe', ['/c', 'start', 'cmd.exe'], repo);
      return;
    }
    if (process.platform === 'darwin') {
      await detached('open', ['-a', 'Terminal', repo], repo);
      return;
    }
    const candidates = [process.env.TERMINAL, 'x-terminal-emulator', 'gnome-terminal', 'konsole', 'xfce4-terminal', 'kitty', 'alacritty', 'xterm'];
    for (const c of candidates) if (c && (await detached(c, [], repo))) return;
    throw new Error('Aucun terminal trouvé (définissez la variable TERMINAL).');
  },
  externalDiff: (repo: string, file: string, staged: boolean) =>
    detached('git', ['difftool', '-y', ...(staged ? ['--cached'] : []), '--', file], repo),
  mergeTool: (repo: string, file: string) => detached('git', ['mergetool', '-y', '--', file], repo),
};

export type Handlers = typeof handlers;
