// AI-generated
// Pont GIT_ASKPASS / SSH_ASKPASS : git appelle un petit script qui demande
// l'identifiant, le mot de passe ou la passphrase à l'interface via un socket local.
import { app } from 'electron';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { promises as fs } from 'node:fs';

type Asker = (prompt: string) => Promise<string | null>;

const CLIENT_JS = `
const net = require('net');
const prompt = process.argv.slice(2).join(' ') || 'Password:';
const c = net.connect(process.env.GITDESK_ASKPASS_SOCK);
let out = '';
c.on('data', (d) => (out += d));
c.on('end', () => {
  if (out.startsWith('\\u0000')) process.exit(1);
  process.stdout.write(out);
  process.exit(0);
});
c.on('error', () => process.exit(1));
c.write(prompt.replace(/\\n/g, ' ') + '\\n');
`;

export async function setupAskpass(ask: Asker): Promise<Record<string, string>> {
  // Sous Windows, Git Credential Manager gère déjà l'authentification.
  if (process.platform === 'win32') return {};
  const dir = app.getPath('userData');
  await fs.mkdir(dir, { recursive: true });
  const sock = path.join(os.tmpdir(), `gitdesk-askpass-${process.pid}.sock`);
  await fs.rm(sock, { force: true });

  const server = net.createServer((conn) => {
    let buf = '';
    conn.on('data', async (d) => {
      buf += d.toString();
      const nl = buf.indexOf('\n');
      if (nl < 0) return;
      const prompt = buf.slice(0, nl);
      buf = '\u0001'; // ignore la suite
      const answer = await ask(prompt).catch(() => null);
      conn.end(answer == null ? '\u0000\n' : answer + '\n');
    });
    conn.on('error', () => undefined);
  });
  await new Promise<void>((resolve) => server.listen(sock, resolve));
  app.on('will-quit', () => {
    server.close();
    fs.rm(sock, { force: true }).catch(() => undefined);
  });

  const js = path.join(dir, 'askpass.js');
  const sh = path.join(dir, 'askpass.sh');
  await fs.writeFile(js, CLIENT_JS);
  await fs.writeFile(sh, `#!/bin/sh\nELECTRON_RUN_AS_NODE=1 exec "${process.execPath}" "${js}" "$@"\n`, { mode: 0o755 });
  await fs.chmod(sh, 0o755);

  return {
    GIT_ASKPASS: sh,
    SSH_ASKPASS: sh,
    SSH_ASKPASS_REQUIRE: 'force',
    DISPLAY: process.env.DISPLAY || ':0',
    GITDESK_ASKPASS_SOCK: sock,
    GIT_TERMINAL_PROMPT: '0',
  };
}
