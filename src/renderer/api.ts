// AI-generated
// Proxy typé vers les handlers du process principal.
import type { Handlers } from '../main/handlers';

type Api = { [K in keyof Handlers]: (...a: Parameters<Handlers[K]>) => Promise<Awaited<ReturnType<Handlers[K]>>> };

declare global {
  interface Window {
    gitdesk: {
      invoke(name: string, ...args: unknown[]): Promise<unknown>;
      on(channel: string, cb: (payload: any) => void): () => void;
      platform: string;
    };
  }
}

const clean = (m: string) => m.replace(/^Error invoking remote method '[^']+': (Error: )?/, '');

export const api = new Proxy({} as Api, {
  get: (_t, name: string) => (...args: unknown[]) =>
    window.gitdesk.invoke(name, ...args).catch((e: Error) => {
      throw new Error(clean(e.message));
    }),
});

export const onEvent = (channel: string, cb: (payload: any) => void) => window.gitdesk.on(channel, cb);
