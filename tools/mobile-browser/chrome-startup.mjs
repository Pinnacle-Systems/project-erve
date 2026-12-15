import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { stripVTControlCharacters } from 'node:util';

const maxStderr = 4096;
const listening = /DevTools listening on ws:\/\/127\.0\.0\.1:(\d{1,5})\/devtools\/browser\//;

function validPort(value) {
  return /^\d{1,5}$/.test(value) && Number(value) > 0 && Number(value) <= 65535;
}

export async function waitForChrome(child, profile, { timeoutMs = 30_000 } = {}) {
  const start = performance.now();
  const elapsed = () => Math.round(performance.now() - start);
  const portFile = join(profile, 'DevToolsActivePort');
  let stderr = '';
  let announcedPort;
  let launchError;
  let readiness = 'no loopback CDP port discovered';
  const collectStderr = (chunk) => {
    const output = stderr + chunk;
    const port = listening.exec(output)?.[1];
    if (validPort(port)) announcedPort = port;
    stderr = output.slice(-maxStderr);
  };
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', collectStderr);
  child.on('error', (error) => {
    launchError = error.code || error.name;
  });

  function diagnostic(message) {
    const safeStderr = stripVTControlCharacters(stderr)
      .replaceAll(profile, '[temporary profile]')
      .replace(/wss?:\/\/[^\s]+/g, '[debugging WebSocket redacted]')
      .replace(/[\x00-\x08\x0b-\x1f\x7f]/g, '')
      .trim();
    return new Error(
      message +
        ' after ' +
        elapsed() +
        ' ms (' +
        readiness +
        ').\n' +
        'Chrome stderr tail:\n' +
        (safeStderr || '(empty)'),
    );
  }

  try {
    while (true) {
      if (launchError) throw diagnostic('Unable to launch Chrome: ' + launchError);
      if (child.exitCode !== null || child.signalCode !== null)
        throw diagnostic(
          'Chrome exited before exposing CDP: ' + (child.signalCode ?? child.exitCode),
        );
      if (elapsed() >= timeoutMs) throw diagnostic('Chrome did not expose CDP');

      const filePort = (
        await readFile(portFile, 'utf8').catch((error) => {
          if (error.code !== 'ENOENT') readiness = 'cannot read DevToolsActivePort: ' + error.code;
          return '';
        })
      ).split(/\r?\n/, 1)[0];
      const fromFile = validPort(filePort);
      const port = fromFile ? filePort : announcedPort;
      if (port) {
        const source = fromFile ? 'DevToolsActivePort' : 'Chrome stderr';
        const endpoint = 'http://127.0.0.1:' + port;
        readiness = source + ' reported port ' + port;
        try {
          const response = await fetch(endpoint + '/json/version', {
            redirect: 'error',
            signal: AbortSignal.timeout(Math.max(1, Math.min(1000, timeoutMs - elapsed()))),
          });
          if (response.ok) {
            const version = await response.json();
            const socket = new URL(version.webSocketDebuggerUrl);
            if (
              typeof version.Browser === 'string' &&
              socket.origin === 'ws://127.0.0.1:' + port &&
              socket.pathname.startsWith('/devtools/browser/')
            )
              return { endpoint, browser: version.Browser, source, elapsedMs: elapsed() };
            readiness += '; invalid CDP version response';
          } else {
            await response.body?.cancel();
            readiness += '; CDP version HTTP ' + response.status;
          }
        } catch (error) {
          readiness += '; CDP version probe: ' + (error.cause?.code || error.name);
        }
      }
      await delay(Math.max(0, Math.min(100, timeoutMs - elapsed())));
    }
  } finally {
    child.stderr.off('data', collectStderr);
    // Drain later output without retaining logs from the browser scenarios.
    child.stderr.resume();
  }
}
