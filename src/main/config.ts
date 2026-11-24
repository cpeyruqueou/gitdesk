// AI-generated
// Persistance de la configuration de l'application (favoris, onglets, préférences).
import { app } from 'electron';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { DEFAULT_PREFS, type AppConfig } from '../shared/types';

const file = () => path.join(app.getPath('userData'), 'config.json');

let cache: AppConfig | null = null;

export async function loadConfig(): Promise<AppConfig> {
  if (cache) return cache;
  let raw: Partial<AppConfig> = {};
  try {
    raw = JSON.parse(await fs.readFile(file(), 'utf8'));
  } catch {
    /* première exécution */
  }
  cache = {
    bookmarks: raw.bookmarks ?? [],
    openTabs: raw.openTabs ?? [],
    activeTab: raw.activeTab ?? null,
    prefs: { ...DEFAULT_PREFS, ...(raw.prefs ?? {}) },
  };
  return cache;
}

export async function saveConfig(cfg: AppConfig): Promise<void> {
  cache = cfg;
  await fs.mkdir(path.dirname(file()), { recursive: true });
  await fs.writeFile(file(), JSON.stringify(cfg, null, 2));
}
