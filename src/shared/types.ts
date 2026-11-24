// AI-generated
// Types partagés entre le process principal (git) et l'interface.

export type RepoState = 'clean' | 'merging' | 'rebasing' | 'cherry-picking' | 'reverting';

export interface FileChange {
  path: string;
  oldPath?: string;
  /** M, A, D, R, C, T, U, ? (non suivi) ou code de conflit (UU, AA...) */
  status: string;
  staged: boolean;
  conflicted?: boolean;
}

export interface StatusResult {
  head: string | null;
  branch: string | null;
  detached: boolean;
  upstream: string | null;
  ahead: number;
  behind: number;
  staged: FileChange[];
  unstaged: FileChange[];
  conflicted: FileChange[];
  state: RepoState;
}

export interface RefLabel {
  type: 'head' | 'remote' | 'tag' | 'HEAD';
  name: string;
  current?: boolean;
}

export interface Commit {
  sha: string;
  parents: string[];
  author: string;
  email: string;
  date: number;
  subject: string;
  refs: RefLabel[];
}

export interface CommitDetail extends Commit {
  body: string;
  committer: string;
  committerEmail: string;
  committerDate: number;
  files: FileChange[];
}

export interface RefInfo {
  type: 'head' | 'remote' | 'tag';
  name: string;
  fullName: string;
  sha: string;
  upstream?: string;
  ahead?: number;
  behind?: number;
  gone?: boolean;
  current?: boolean;
  remote?: string;
}

export interface StashInfo {
  index: number;
  ref: string;
  sha: string;
  message: string;
  date: number;
}

export interface RemoteInfo {
  name: string;
  fetchUrl: string;
  pushUrl: string;
}

export interface RepoSnapshot {
  status: StatusResult;
  refs: RefInfo[];
  stashes: StashInfo[];
  remotes: RemoteInfo[];
}

export interface DiffLine {
  type: 'context' | 'add' | 'del' | 'meta';
  text: string;
  oldNo?: number;
  newNo?: number;
}

export interface DiffHunk {
  header: string;
  oldStart: number;
  oldLines: number;
  newStart: number;
  newLines: number;
  lines: DiffLine[];
}

export interface FileDiff {
  path: string;
  oldPath?: string;
  headerLines: string[];
  hunks: DiffHunk[];
  binary: boolean;
  isNew: boolean;
  isDeleted: boolean;
  untracked?: boolean;
  tooLarge?: boolean;
}

export interface BlameLine {
  sha: string;
  author: string;
  date: number;
  summary: string;
  lineNo: number;
  text: string;
}

export interface FileHistoryEntry extends Commit {
  path: string;
  oldPath?: string;
}

export type DiffKind = 'unstaged' | 'staged' | 'untracked' | 'conflicted';

export interface DiffOptions {
  context: number;
  ignoreWhitespace: boolean;
}

export interface LogOptions {
  limit: number;
  scope: 'all' | 'current';
  search?: { mode: 'message' | 'author' | 'sha' | 'content' | 'file'; query: string };
}

export interface HunkSelection {
  hunk: number;
  /** indices des lignes du bloc ; absent = bloc complet */
  lines?: number[];
}

export interface GitFlowConfig {
  master: string;
  develop: string;
  feature: string;
  release: string;
  hotfix: string;
  versionTag: string;
}

export interface Prefs {
  theme: 'system' | 'light' | 'dark';
  diffContext: number;
  ignoreWhitespace: boolean;
  logLimit: number;
  pullRebase: boolean;
  pushAfterCommit: boolean;
  relativeDates: boolean;
  fontSize: number;
}

export interface Bookmark {
  path: string;
  name: string;
}

export interface AppConfig {
  bookmarks: Bookmark[];
  openTabs: string[];
  activeTab: string | null;
  prefs: Prefs;
}

export const DEFAULT_PREFS: Prefs = {
  theme: 'system',
  diffContext: 3,
  ignoreWhitespace: false,
  logLimit: 2000,
  pullRebase: false,
  pushAfterCommit: false,
  relativeDates: true,
  fontSize: 13,
};
