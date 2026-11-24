// AI-generated
// Pont sécurisé entre l'interface et le process principal.
import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';

const EVENTS = ['repo-changed', 'git-activity', 'askpass'];

contextBridge.exposeInMainWorld('gitdesk', {
  invoke: (name: string, ...args: unknown[]) => ipcRenderer.invoke(`api:${name}`, ...args),
  on: (channel: string, cb: (payload: unknown) => void) => {
    if (!EVENTS.includes(channel)) return () => undefined;
    const l = (_e: IpcRendererEvent, p: unknown) => cb(p);
    ipcRenderer.on(channel, l);
    return () => ipcRenderer.removeListener(channel, l);
  },
  platform: process.platform,
});
