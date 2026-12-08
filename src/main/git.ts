// AI-generated
// Accès à git en ligne de commande et analyse de ses sorties.
import { spawn } from 'node:child_process';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import type {
  BlameLine, Commit, CommitDetail, DiffHunk, DiffKind, DiffOptions, FileChange, FileDiff,
  FileHistoryEntry, HunkSelection, LogOptions, RefInfo, RefLabel, RemoteInfo, RepoSnapshot,
  RepoState, StashInfo, StatusResult,
} from '../shared/types';

let extraEnv: Record<string, string> = {};
export function setGitEnv(env: Record<string, string>) {
  extraEnv = env;
}

type Sink = (repo: string, line: string) => void;
let sink: Sink | null = null;
export function setActivitySink(fn: Sink) {
  sink = fn;
}

export class GitError extends Error {
  constructor(message: string, public code: number | null) {
    super(message);
  }
}

export interface RunOpts {
  input?: string;
  okCodes?: number[];
  /** Journalise la commande et sa sortie d'erreur dans le panneau Activité */
  log?: boolean;
}

export interface GitOutput {
  /** Sortie standard */
  out: string;
  /** Sortie d'erreur (progression, « From … », « Fast-forward », etc.) */
  err: string;
}

export function runGitFull(cwd: string, args: string[], opts: RunOpts = {}): Promise<GitOutput> {
  const fullArgs = ['-c', 'core.quotepath=false', '-c', 'color.ui=false', ...args];
  if (opts.log && sink) sink(cwd, `$ git ${args.join(' ')}`);
  return new Promise((resolve, reject) => {
    const child = spawn('git', fullArgs, {
      cwd,
      env: { ...process.env, ...extraEnv, GIT_OPTIONAL_LOCKS: '0' },
      windowsHide: true,
    });
    const chunks: Buffer[] = [];
    let err = '';
    child.stdout.on('data', (d: Buffer) => chunks.push(d));
    child.stderr.on('data', (d: Buffer) => {
      const s = d.toString();
      err += s;
      if (opts.log && sink) {
        for (const l of s.split(/[\r\n]+/)) if (l.trim()) sink(cwd, l);
      }
    });
    child.on('error', (e: NodeJS.ErrnoException) => {
      reject(new GitError(e.code === 'ENOENT' ? 'Git est introuvable : installez git et vérifiez le PATH.' : e.message, null));
    });
    child.on('close', (code) => {
      const stdout = Buffer.concat(chunks).toString('utf8');
      if (code === 0 || (code !== null && opts.okCodes?.includes(code))) {
        if (opts.log && sink && stdout.trim()) for (const l of stdout.trim().split('\n').slice(0, 50)) sink(cwd, l);
        resolve({ out: stdout, err });
      } else {
        reject(new GitError(err.trim() || stdout.trim() || `git ${args[0]} a échoué (code ${code})`, code));
      }
    });
    child.stdin.on('error', () => undefined);
    child.stdin.end(opts.input ?? undefined);
  });
}

export function runGit(cwd: string, args: string[], opts: RunOpts = {}): Promise<string> {
  return runGitFull(cwd, args, opts).then((r) => r.out);
}

/** Commande qui modifie le dépôt : journalisée dans l'activité */
export const mut = (repo: string, args: string[], opts: RunOpts = {}) => runGit(repo, args, { ...opts, log: true });

const SEP = '\x1f';
const REC = '\x1e';
const LOG_FMT = ['%H', '%P', '%an', '%ae', '%at', '%s', '%D'].join('%x1f') + '%x1e';

function parseRefLabels(d: string | undefined): RefLabel[] {
  if (!d) return [];
  const res: RefLabel[] = [];
  for (let part of d.trim().split(', ')) {
    part = part.trim();
    if (!part) continue;
    if (part.startsWith('HEAD -> ')) {
      res.push({ type: 'head', name: part.slice(8).replace(/^refs\/heads\//, ''), current: true });
    } else if (part === 'HEAD') {
      res.push({ type: 'HEAD', name: 'HEAD' });
    } else if (part.startsWith('tag: ')) {
      res.push({ type: 'tag', name: part.slice(5).replace(/^refs\/tags\//, '') });
    } else if (part.startsWith('refs/heads/')) {
      res.push({ type: 'head', name: part.slice(11) });
    } else if (part.startsWith('refs/remotes/')) {
      if (!part.endsWith('/HEAD')) res.push({ type: 'remote', name: part.slice(13) });
    }
  }
  return res;
}

function parseCommitFields(f: string[]): Commit {
  const [sha, parents, author, email, at, subject, refs] = f;
  return {
    sha,
    parents: parents ? parents.split(' ').filter(Boolean) : [],
    author,
    email,
    date: Number(at) * 1000,
    subject: subject ?? '',
    refs: parseRefLabels(refs),
  };
}

function parseLog(out: string): Commit[] {
  return out
    .split(REC)
    .map((r) => r.replace(/^\n/, ''))
    .filter((r) => r.trim())
    .map((r) => parseCommitFields(r.split(SEP)));
}

const NO_COMMITS = /does not have any commits|unknown revision|bad revision|ambiguous argument|bad default revision/i;

export async function log(repo: string, opts: LogOptions): Promise<Commit[]> {
  const args = ['log', '--date-order', '--decorate=full', `--format=${LOG_FMT}`, `-n${opts.limit}`];
  const s = opts.search;
  if (s && s.query.trim()) {
    const q = s.query.trim();
    if (s.mode === 'sha') {
      args.push('--no-walk', q);
      try {
        return parseLog(await runGit(repo, args));
      } catch {
        return [];
      }
    }
    if (s.mode === 'message') args.push('-i', '--fixed-strings', `--grep=${q}`);
    if (s.mode === 'author') args.push('-i', `--author=${q}`);
    if (s.mode === 'content') args.push(`-S${q}`);
  }
  if (opts.scope === 'all') args.push('--branches', '--remotes', '--tags', 'HEAD');
  else args.push('HEAD');
  if (s && s.mode === 'file' && s.query.trim()) args.push('--', s.query.trim());
  try {
    return parseLog(await runGit(repo, args));
  } catch (e) {
    if (NO_COMMITS.test((e as Error).message)) return [];
    throw e;
  }
}

// ---------------------------------------------------------------- état du dépôt

const gitDirCache = new Map<string, string>();
export async function gitDir(repo: string): Promise<string> {
  let d = gitDirCache.get(repo);
  if (!d) {
    d = (await runGit(repo, ['rev-parse', '--absolute-git-dir'])).trim();
    gitDirCache.set(repo, d);
  }
  return d;
}

async function exists(p: string) {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

export async function repoState(repo: string): Promise<RepoState> {
  const d = await gitDir(repo);
  if ((await exists(path.join(d, 'rebase-merge'))) || (await exists(path.join(d, 'rebase-apply')))) return 'rebasing';
  if (await exists(path.join(d, 'MERGE_HEAD'))) return 'merging';
  if (await exists(path.join(d, 'CHERRY_PICK_HEAD'))) return 'cherry-picking';
  if (await exists(path.join(d, 'REVERT_HEAD'))) return 'reverting';
  return 'clean';
}

function splitN(s: string, n: number): string[] {
  const out: string[] = [];
  let idx = 0;
  for (let k = 0; k < n - 1; k++) {
    const j = s.indexOf(' ', idx);
    if (j < 0) break;
    out.push(s.slice(idx, j));
    idx = j + 1;
  }
  out.push(s.slice(idx));
  return out;
}

export async function status(repo: string): Promise<StatusResult> {
  const out = await runGit(repo, ['status', '--porcelain=v2', '--branch', '-z', '-uall']);
  const res: StatusResult = {
    head: null, branch: null, detached: false, upstream: null, ahead: 0, behind: 0,
    staged: [], unstaged: [], conflicted: [], state: await repoState(repo),
  };
  const parts = out.split('\0');
  let i = 0;
  const push = (xy: string, p: string, orig?: string) => {
    const x = xy[0];
    const y = xy[1];
    if (x !== '.') res.staged.push({ path: p, oldPath: x === 'R' || x === 'C' ? orig : undefined, status: x, staged: true });
    if (y !== '.') res.unstaged.push({ path: p, status: y, staged: false });
  };
  while (i < parts.length) {
    const p = parts[i++];
    if (!p) continue;
    if (p.startsWith('# ')) {
      const [, key, ...rest] = p.split(' ');
      const val = rest.join(' ');
      if (key === 'branch.oid') res.head = val === '(initial)' ? null : val;
      else if (key === 'branch.head') {
        if (val === '(detached)') res.detached = true;
        else res.branch = val;
      } else if (key === 'branch.upstream') res.upstream = val;
      else if (key === 'branch.ab') {
        const m = /\+(\d+) -(\d+)/.exec(val);
        if (m) {
          res.ahead = +m[1];
          res.behind = +m[2];
        }
      }
    } else if (p[0] === '1') {
      const f = splitN(p, 9);
      push(f[1], f[8]);
    } else if (p[0] === '2') {
      const f = splitN(p, 10);
      const orig = parts[i++];
      push(f[1], f[9], orig);
    } else if (p[0] === 'u') {
      const f = splitN(p, 11);
      res.conflicted.push({ path: f[10], status: f[1], staged: false, conflicted: true });
    } else if (p[0] === '?') {
      res.unstaged.push({ path: p.slice(2), status: '?', staged: false });
    }
  }
  return res;
}

export async function refs(repo: string): Promise<RefInfo[]> {
  const fmt = ['%(refname)', '%(objectname)', '%(upstream:short)', '%(upstream:track)', '%(HEAD)', '%(*objectname)'].join('%1f');
  const out = await runGit(repo, ['for-each-ref', `--format=${fmt}`, 'refs/heads', 'refs/remotes', 'refs/tags']);
  const res: RefInfo[] = [];
  for (const line of out.split('\n')) {
    if (!line) continue;
    const [ref, sha, up, track, head, peeled] = line.split(SEP);
    if (ref.startsWith('refs/heads/')) {
      const a = /ahead (\d+)/.exec(track);
      const b = /behind (\d+)/.exec(track);
      res.push({
        type: 'head', name: ref.slice(11), fullName: ref, sha, upstream: up || undefined,
        ahead: a ? +a[1] : 0, behind: b ? +b[1] : 0, gone: track.includes('gone'), current: head === '*',
      });
    } else if (ref.startsWith('refs/remotes/')) {
      const name = ref.slice(13);
      if (name.endsWith('/HEAD')) continue;
      res.push({ type: 'remote', name, fullName: ref, sha, remote: name.split('/')[0] });
    } else if (ref.startsWith('refs/tags/')) {
      res.push({ type: 'tag', name: ref.slice(10), fullName: ref, sha: peeled || sha });
    }
  }
  return res;
}

export async function stashes(repo: string): Promise<StashInfo[]> {
  let out = '';
  try {
    out = await runGit(repo, ['stash', 'list', '--format=%gd%x1f%H%x1f%gs%x1f%at']);
  } catch {
    return [];
  }
  return out
    .split('\n')
    .filter(Boolean)
    .map((l, index) => {
      const [ref, sha, message, at] = l.split(SEP);
      return { index, ref, sha, message, date: Number(at) * 1000 };
    });
}

export async function remotes(repo: string): Promise<RemoteInfo[]> {
  const out = await runGit(repo, ['remote', '-v']);
  const map = new Map<string, RemoteInfo>();
  for (const l of out.split('\n')) {
    const m = /^(\S+)\t(.+) \((fetch|push)\)$/.exec(l);
    if (!m) continue;
    const r = map.get(m[1]) ?? { name: m[1], fetchUrl: '', pushUrl: '' };
    if (m[3] === 'fetch') r.fetchUrl = m[2];
    else r.pushUrl = m[2];
    map.set(m[1], r);
  }
  return [...map.values()];
}

export async function snapshot(repo: string): Promise<RepoSnapshot> {
  const [st, r, s, rem] = await Promise.all([status(repo), refs(repo), stashes(repo), remotes(repo)]);
  return { status: st, refs: r, stashes: s, remotes: rem };
}

export async function hasHead(repo: string) {
  try {
    await runGit(repo, ['rev-parse', '--verify', '-q', 'HEAD']);
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------- commits

function parseNameStatusZ(out: string): FileChange[] {
  const parts = out.split('\0');
  const res: FileChange[] = [];
  let i = 0;
  while (i < parts.length) {
    const st = parts[i++];
    if (!st) continue;
    const code = st[0];
    if (code === 'R' || code === 'C') {
      const oldPath = parts[i++];
      res.push({ path: parts[i++], oldPath, status: code, staged: false });
    } else {
      res.push({ path: parts[i++], status: code, staged: false });
    }
  }
  return res;
}

export async function commitFiles(repo: string, sha: string, parents: string[]): Promise<FileChange[]> {
  const args = parents.length
    ? ['diff-tree', '-r', '-M', '--name-status', '-z', '--no-commit-id', parents[0], sha]
    : ['diff-tree', '-r', '-M', '--root', '--name-status', '-z', '--no-commit-id', sha];
  return parseNameStatusZ(await runGit(repo, args));
}

export async function commitDetail(repo: string, sha: string): Promise<CommitDetail> {
  const fmt = ['%H', '%P', '%an', '%ae', '%at', '%s', '%D', '%cn', '%ce', '%ct', '%b'].join('%x1f');
  const out = await runGit(repo, ['show', '-s', '--decorate=full', `--format=${fmt}`, sha]);
  const f = out.split(SEP);
  const c = parseCommitFields(f);
  return {
    ...c,
    committer: f[7],
    committerEmail: f[8],
    committerDate: Number(f[9]) * 1000,
    body: (f[10] ?? '').trim(),
    files: await commitFiles(repo, c.sha, c.parents),
  };
}

export async function lastCommitMessage(repo: string): Promise<string> {
  try {
    return (await runGit(repo, ['log', '-1', '--format=%B'])).trim();
  } catch {
    return '';
  }
}

// ---------------------------------------------------------------- diff

export function parseDiff(text: string, maxLines = 30000): FileDiff[] {
  const files: FileDiff[] = [];
  let cur: FileDiff | null = null;
  let hunk: DiffHunk | null = null;
  let oldNo = 0;
  let newNo = 0;
  let total = 0;
  const lines = text.split('\n');
  if (lines[lines.length - 1] === '') lines.pop();
  for (const line of lines) {
    if (line.startsWith('diff --git ') || line.startsWith('diff --cc ')) {
      const m = /^diff --git a\/(.*) b\/(.*)$/.exec(line);
      cur = { path: m ? m[2] : '', headerLines: [line], hunks: [], binary: false, isNew: false, isDeleted: false };
      if (m && m[1] !== m[2]) cur.oldPath = m[1];
      files.push(cur);
      hunk = null;
      continue;
    }
    if (!cur) continue;
    if (line.startsWith('@@')) {
      const m = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(line);
      if (!m) continue;
      hunk = {
        header: line, oldStart: +m[1], oldLines: m[2] === undefined ? 1 : +m[2],
        newStart: +m[3], newLines: m[4] === undefined ? 1 : +m[4], lines: [],
      };
      oldNo = hunk.oldStart;
      newNo = hunk.newStart;
      cur.hunks.push(hunk);
      continue;
    }
    if (!hunk) {
      cur.headerLines.push(line);
      if (line.startsWith('new file mode')) cur.isNew = true;
      else if (line.startsWith('deleted file mode')) cur.isDeleted = true;
      else if (line.startsWith('Binary files') || line.startsWith('GIT binary patch')) cur.binary = true;
      else if (line.startsWith('+++ ')) {
        const p = line.slice(4);
        if (p !== '/dev/null') cur.path = p.replace(/^b\//, '');
      } else if (line.startsWith('--- ')) {
        const p = line.slice(4);
        if (p !== '/dev/null') {
          const op = p.replace(/^a\//, '');
          if (!cur.path) cur.path = op;
          if (op !== cur.path) cur.oldPath = op;
        }
      } else if (line.startsWith('rename from ')) cur.oldPath = line.slice(12);
      continue;
    }
    if (total++ > maxLines) {
      cur.tooLarge = true;
      continue;
    }
    const c = line[0];
    if (c === '+') hunk.lines.push({ type: 'add', text: line.slice(1), newNo: newNo++ });
    else if (c === '-') hunk.lines.push({ type: 'del', text: line.slice(1), oldNo: oldNo++ });
    else if (c === '\\') hunk.lines.push({ type: 'meta', text: line });
    else hunk.lines.push({ type: 'context', text: line.slice(1), oldNo: oldNo++, newNo: newNo++ });
  }
  return files;
}

async function untrackedDiff(repo: string, file: string): Promise<FileDiff[]> {
  const full = path.join(repo, file);
  let st;
  try {
    st = await fs.stat(full);
  } catch {
    return [];
  }
  const mode = process.platform !== 'win32' && st.mode & 0o100 ? '100755' : '100644';
  const base: FileDiff = {
    path: file,
    headerLines: [`diff --git a/${file} b/${file}`, `new file mode ${mode}`, '--- /dev/null', `+++ b/${file}`],
    hunks: [], binary: false, isNew: true, isDeleted: false, untracked: true,
  };
  if (st.isDirectory()) return [{ ...base, binary: true }];
  if (st.size > 8 * 1024 * 1024) return [{ ...base, tooLarge: true }];
  const buf = await fs.readFile(full);
  if (buf.subarray(0, 8000).includes(0)) return [{ ...base, binary: true }];
  const text = buf.toString('utf8');
  if (!text.length) return [base];
  const noEol = !text.endsWith('\n');
  const lines = (noEol ? text : text.slice(0, -1)).split('\n');
  const hunk: DiffHunk = {
    header: `@@ -0,0 +1,${lines.length} @@`, oldStart: 0, oldLines: 0, newStart: 1, newLines: lines.length,
    lines: lines.map((t, i) => ({ type: 'add' as const, text: t, newNo: i + 1 })),
  };
  if (noEol) hunk.lines.push({ type: 'meta', text: '\\ No newline at end of file' });
  return [{ ...base, hunks: [hunk] }];
}

export async function workingDiff(repo: string, file: string, kind: DiffKind, opts: DiffOptions): Promise<FileDiff[]> {
  if (kind === 'untracked') return untrackedDiff(repo, file);
  const args = ['diff', '--no-ext-diff', `-U${opts.context}`];
  if (opts.ignoreWhitespace) args.push('-w');
  if (kind === 'staged') args.push('--cached', '-M');
  if (kind === 'conflicted') args.push('HEAD');
  args.push('--', file);
  return parseDiff(await runGit(repo, args));
}

export async function commitDiff(
  repo: string, sha: string, parents: string[], file: string | null, oldPath: string | undefined, opts: DiffOptions,
): Promise<FileDiff[]> {
  const base = ['--no-ext-diff', `-U${opts.context}`, '-M'];
  if (opts.ignoreWhitespace) base.push('-w');
  const paths = file ? (oldPath && oldPath !== file ? [oldPath, file] : [file]) : [];
  const args = parents.length
    ? ['diff', ...base, parents[0], sha, '--', ...paths]
    : ['diff-tree', '-p', '--root', '--no-commit-id', ...base, sha, '--', ...paths];
  return parseDiff(await runGit(repo, args));
}

/** Construit un patch partiel (blocs / lignes) et l'applique à l'index ou à la copie de travail. */
export async function applySelection(
  repo: string, file: string, kind: DiffKind, mode: 'stage' | 'unstage' | 'discard', selection: HunkSelection[], context: number,
) {
  const diffs = await workingDiff(repo, file, kind, { context, ignoreWhitespace: false });
  const d = diffs[0];
  if (!d || !d.hunks.length) throw new Error('Aucune différence à appliquer (le fichier a peut-être changé).');
  if (d.binary) throw new Error('Impossible d\'appliquer une sélection sur un fichier binaire.');
  const reverse = mode !== 'stage';
  const out: string[] = [];
  let anyNewSideContent = false;
  let anyOldSideContent = false;
  for (const sel of selection) {
    const h = d.hunks[sel.hunk];
    if (!h) throw new Error('Le bloc sélectionné n\'existe plus, rafraîchissez la vue.');
    const chosen = sel.lines ? new Set(sel.lines) : null;
    const body: string[] = [];
    let oldCount = 0;
    let newCount = 0;
    let lastKept = false;
    h.lines.forEach((l, idx) => {
      const selected = !chosen || chosen.has(idx);
      if (l.type === 'meta') {
        if (lastKept) body.push(l.text);
        return;
      }
      if (l.type === 'context') {
        body.push(' ' + l.text);
        oldCount++;
        newCount++;
        lastKept = true;
        return;
      }
      if (selected) {
        body.push((l.type === 'add' ? '+' : '-') + l.text);
        if (l.type === 'add') newCount++;
        else oldCount++;
        lastKept = true;
        return;
      }
      // ligne non sélectionnée
      const toContext = reverse ? l.type === 'add' : l.type === 'del';
      if (toContext) {
        body.push(' ' + l.text);
        oldCount++;
        newCount++;
        lastKept = true;
      } else {
        lastKept = false;
      }
    });
    if (!body.some((b) => b[0] === '+' || b[0] === '-')) continue;
    if (oldCount) anyOldSideContent = true;
    if (newCount) anyNewSideContent = true;
    const os = oldCount && h.oldStart === 0 ? 1 : h.oldStart;
    const ns = newCount && h.newStart === 0 ? 1 : h.newStart;
    out.push(`@@ -${os},${oldCount} +${ns},${newCount} @@`, ...body);
  }
  if (!out.length) throw new Error('Aucune ligne modifiée sélectionnée.');
  let header = d.headerLines.filter((l) => !l.startsWith('index '));
  if (d.isNew && anyOldSideContent) {
    header = header.filter((l) => !l.startsWith('new file mode')).map((l) => (l === '--- /dev/null' ? `--- a/${d.path}` : l));
  }
  if (d.isDeleted && anyNewSideContent) {
    header = header.filter((l) => !l.startsWith('deleted file mode')).map((l) => (l === '+++ /dev/null' ? `+++ b/${d.path}` : l));
  }
  const patch = [...header, ...out].join('\n') + '\n';
  const args = ['apply', '--recount', '--whitespace=nowarn'];
  if (mode !== 'discard') args.push('--cached');
  if (reverse) args.push('-R');
  await mut(repo, args, { input: patch });
}

// ---------------------------------------------------------------- blame / historique de fichier

export async function blame(repo: string, file: string, rev?: string): Promise<BlameLine[]> {
  const out = await runGit(repo, ['blame', '--porcelain', ...(rev ? [rev] : []), '--', file]);
  const info = new Map<string, { author: string; date: number; summary: string }>();
  const res: BlameLine[] = [];
  let cur: { sha: string; lineNo: number } | null = null;
  for (const line of out.split('\n')) {
    if (cur && line.startsWith('\t')) {
      const i = info.get(cur.sha)!;
      res.push({ sha: cur.sha, lineNo: cur.lineNo, text: line.slice(1), author: i.author, date: i.date, summary: i.summary });
      cur = null;
      continue;
    }
    const m = /^([0-9a-f]{40,64}) \d+ (\d+)/.exec(line);
    if (m && !cur) {
      cur = { sha: m[1], lineNo: +m[2] };
      if (!info.has(m[1])) info.set(m[1], { author: '', date: 0, summary: '' });
      continue;
    }
    if (cur) {
      const e = info.get(cur.sha)!;
      if (line.startsWith('author ')) e.author = line.slice(7);
      else if (line.startsWith('author-time ')) e.date = Number(line.slice(12)) * 1000;
      else if (line.startsWith('summary ')) e.summary = line.slice(8);
    }
  }
  return res;
}

export async function fileHistory(repo: string, file: string, limit = 1000): Promise<FileHistoryEntry[]> {
  const fmt = '%x1e' + ['%H', '%P', '%an', '%ae', '%at', '%s', '%D'].join('%x1f');
  const out = await runGit(repo, ['log', '--follow', '-M', '--decorate=full', `-n${limit}`, `--format=${fmt}`, '--name-status', '--', file]);
  const res: FileHistoryEntry[] = [];
  for (const rec of out.split(REC)) {
    if (!rec.trim()) continue;
    const lines = rec.split('\n');
    const c = parseCommitFields(lines[0].split(SEP));
    let p = file;
    let oldPath: string | undefined;
    for (const l of lines.slice(1)) {
      if (!l.trim()) continue;
      const cols = l.split('\t');
      p = cols[cols.length - 1];
      if (cols.length === 3) oldPath = cols[1];
    }
    res.push({ ...c, path: p, oldPath });
  }
  return res;
}
