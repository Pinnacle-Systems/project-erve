import assert from 'node:assert/strict';
import { EventEmitter, once } from 'node:events';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import { test } from 'node:test';
import { waitForChrome } from './chrome-startup.mjs';

async function fixture(t) {
  const profile = await mkdtemp(join(tmpdir(), 'erve-cdp-test-'));
  t.after(() => rm(profile, { recursive: true, force: true }));
  const child = Object.assign(new EventEmitter(), {
    pid: 123,
    exitCode: null,
    signalCode: null,
    stderr: new PassThrough(),
  });
  t.after(() => child.stderr.end());
  let requests = 0;
  const server = createServer((request, response) => {
    assert.equal(request.url, '/json/version');
    requests++;
    if (requests === 1) return response.writeHead(503).end();
    response.end(
      JSON.stringify({
        Browser: 'Chrome/fixture',
        webSocketDebuggerUrl:
          'ws://127.0.0.1:' + server.address().port + '/devtools/browser/private-id',
      }),
    );
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.closeAllConnections();
    return new Promise((resolve) => server.close(resolve));
  });
  return { child, profile, port: server.address().port, requests: () => requests };
}

test('waits for the CDP HTTP endpoint after Chrome writes the port file', async (t) => {
  const { child, profile, port, requests } = await fixture(t);
  const startup = waitForChrome(child, profile, { timeoutMs: 2000 });
  await writeFile(join(profile, 'DevToolsActivePort'), String(port) + '\n/devtools/browser/id');
  const result = await startup;
  assert.equal(result.endpoint, 'http://127.0.0.1:' + port);
  assert.equal(result.source, 'DevToolsActivePort');
  assert.equal(result.browser, 'Chrome/fixture');
  assert.equal(requests(), 2);
});

test('uses a loopback Chrome listening announcement while the port file is absent', async (t) => {
  const { child, profile, port } = await fixture(t);
  const startup = waitForChrome(child, profile, { timeoutMs: 2000 });
  child.stderr.write('DevTools lis');
  child.stderr.write('tening on ws://127.0.0.1:' + port + '/devtools/browser/private-id\n');
  assert.equal((await startup).source, 'Chrome stderr');
});

test('reports a signal exit and retains sanitized Chrome diagnostics', async (t) => {
  const { child, profile } = await fixture(t);
  const startup = waitForChrome(child, profile, { timeoutMs: 2000 });
  child.stderr.write('Chrome startup error in ' + profile + '\n');
  child.stderr.write('DevTools listening on ws://127.0.0.1:9222/devtools/browser/private-id\n');
  child.signalCode = 'SIGTERM';
  await assert.rejects(startup, (error) => {
    assert.match(error.message, /SIGTERM/);
    assert.match(error.message, /Chrome startup error in \[temporary profile\]/);
    assert.doesNotMatch(error.message, /private-id/);
    return true;
  });
});

test('reports launch errors and ignores non-loopback listening announcements', async (t) => {
  const { child, profile } = await fixture(t);
  const failed = waitForChrome(child, profile, { timeoutMs: 2000 });
  child.emit('error', Object.assign(new Error('fixture'), { code: 'ENOENT' }));
  await assert.rejects(failed, /Unable to launch Chrome.*ENOENT/s);

  const timedOut = waitForChrome(child, profile, { timeoutMs: 150 });
  child.stderr.write('DevTools listening on ws://example.test:9222/devtools/browser/private-id\n');
  await assert.rejects(timedOut, /Chrome did not expose CDP.*no loopback CDP port discovered/s);
});
