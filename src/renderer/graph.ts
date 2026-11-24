// AI-generated
// Calcul des couloirs (lanes) du graphe de commits.
import type { Commit } from '../shared/types';

export type Edge = [from: number, to: number];

export interface GraphRow {
  col: number;
  /** segments du haut de la ligne jusqu'au centre */
  top: Edge[];
  /** segments du centre jusqu'au bas de la ligne */
  bottom: Edge[];
  width: number;
}

export function computeGraph(commits: Commit[]): { rows: GraphRow[]; maxWidth: number } {
  const lanes: (string | null)[] = [];
  const rows: GraphRow[] = [];
  let maxWidth = 1;
  for (const c of commits) {
    const before = lanes.slice();
    let col = lanes.indexOf(c.sha);
    if (col === -1) {
      col = lanes.indexOf(null);
      if (col === -1) {
        col = lanes.length;
        lanes.push(null);
      }
    }
    const top: Edge[] = [];
    before.forEach((s, i) => {
      if (s === null) return;
      top.push(s === c.sha ? [i, col] : [i, i]);
    });
    for (let i = 0; i < lanes.length; i++) if (lanes[i] === c.sha) lanes[i] = null;

    const bottom: Edge[] = [];
    if (c.parents.length) {
      lanes[col] = c.parents[0];
      bottom.push([col, col]);
      for (const p of c.parents.slice(1)) {
        if (p === c.parents[0]) continue;
        let j = lanes.indexOf(p);
        if (j === -1) {
          j = lanes.indexOf(null);
          if (j === -1) {
            j = lanes.length;
            lanes.push(null);
          }
          lanes[j] = p;
        }
        bottom.push([col, j]);
      }
    }
    before.forEach((s, i) => {
      if (s !== null && s !== c.sha && lanes[i] === s && i !== col) bottom.push([i, i]);
    });
    while (lanes.length && lanes[lanes.length - 1] === null) lanes.pop();
    const width = Math.max(before.length, lanes.length, col + 1);
    maxWidth = Math.max(maxWidth, width);
    rows.push({ col, top, bottom, width });
  }
  return { rows, maxWidth };
}

export const LANE_COLORS = ['#3b82f6', '#e5484d', '#30a46c', '#f5a524', '#8e4ec6', '#0ea5e9', '#e93d82', '#86a33a', '#d6732c', '#6e56cf'];
export const laneColor = (i: number) => LANE_COLORS[i % LANE_COLORS.length];
