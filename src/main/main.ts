// AI-generated
// Point d'entrée Electron : fenêtre, IPC, askpass.
import { app, BrowserWindow, ipcMain, Menu, nativeTheme } from 'electron';
import path from 'node:path';
import { promises as fs } from 'node:fs';
import { handlers, askUser, send, setMainWindow } from './handlers';
import { setActivitySink, setGitEnv } from './git';
import { setupAskpass } from './askpass';

if (!app.requestSingleInstanceLock()) app.quit();

function registerIpc() {
  for (const [name, fn] of Object.entries(handlers)) {
    ipcMain.handle(`api:${name}`, async (_e, ...args: unknown[]) => {
      try {
        return await (fn as (...a: unknown[]) => unknown)(...args);
      } catch (e) {
        throw new Error((e as Error).message);
      }
    });
  }
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    title: 'GitDesk',
    icon: path.join(__dirname, '../renderer/icon.png'),
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#1e1f22' : '#ffffff',
    webPreferences: {
      preload: path.join(__dirname, '../preload/preload.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  setMainWindow(win);
  win.webContents.on('before-input-event', (_e, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F12' || (input.control && input.shift && input.key.toLowerCase() === 'i')) win.webContents.toggleDevTools();
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  // Capture d'écran automatique (tests de fumée) : GITDESK_SCREENSHOT=fichier.png [GITDESK_SCRIPT=js]
  const shot = process.env.GITDESK_SCREENSHOT;
  if (shot) {
    win.webContents.once('did-finish-load', () =>
      setTimeout(async () => {
        if (process.env.GITDESK_SCRIPT) {
          await win.webContents.executeJavaScript(process.env.GITDESK_SCRIPT).catch((e) => console.error(e));
          await new Promise((r) => setTimeout(r, 2500));
        }
        const img = await win.webContents.capturePage();
        await fs.writeFile(shot, img.toPNG());
        app.quit();
      }, Number(process.env.GITDESK_SCREENSHOT_DELAY ?? 4000)),
    );
  }
  if (process.env.VITE_DEV_SERVER_URL) win.loadURL(process.env.VITE_DEV_SERVER_URL);
  else win.loadFile(path.join(__dirname, '../renderer/index.html'));
}

app.whenReady().then(async () => {
  Menu.setApplicationMenu(null);
  setActivitySink((repo, line) => send('git-activity', { repo, line, time: Date.now() }));
  setGitEnv(await setupAskpass(askUser));
  registerIpc();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('second-instance', () => {
  const w = BrowserWindow.getAllWindows()[0];
  if (w) {
    if (w.isMinimized()) w.restore();
    w.focus();
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
