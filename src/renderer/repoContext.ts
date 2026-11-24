// AI-generated
import { createContext, useContext } from 'react';
import type { Prefs, RepoSnapshot, StashInfo } from '../shared/types';

export type View = { kind: 'status' } | { kind: 'history' } | { kind: 'stash'; stash: StashInfo };

export interface RepoCtx {
  repo: string;
  snap: RepoSnapshot;
  prefs: Prefs;
  /** incrémenté quand HEAD ou les références changent */
  logVersion: number;
  /** incrémenté à chaque rafraîchissement */
  statusVersion: number;
  view: View;
  setView(v: View): void;
  focusSha: { sha: string; n: number } | null;
  selectCommit(sha: string): void;
  refresh(): Promise<void>;
  run(label: string, fn: () => Promise<unknown>): Promise<boolean>;
  busy: string | null;
  draft: string;
  setDraft(s: string): void;
  focusCommitBox(): void;
  commitBoxFocus: number;
}

export const RepoContext = createContext<RepoCtx | null>(null);
export const useRepo = () => useContext(RepoContext)!;
