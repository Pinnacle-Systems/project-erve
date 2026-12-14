import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { CdpDriver } from '../pr8/cdp-driver.mjs';
import { assertExternalArtifactRoot, repositoryRoots } from '../pr8/artifact-safety.mjs';
import { startFixtureServer } from './server.mjs';
import * as scenarios from './scenarios.mjs';

const root = resolve(import.meta.dirname, '../..');
const output =
  process.env.MOBILE_BROWSER_EVIDENCE || (await mkdtemp(join(tmpdir(), 'erve-mobile-evidence-')));
await assertExternalArtifactRoot(output, repositoryRoots(root));
await mkdir(output, { recursive: true });

async function chromeEndpoint(profile, child) {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (child.exitCode !== null) throw new Error('Chrome exited before exposing CDP');
    const port = (
      await readFile(join(profile, 'DevToolsActivePort'), 'utf8').catch(() => '')
    ).split(/\r?\n/)[0];
    if (/^\d+$/.test(port)) return 'http://127.0.0.1:' + port;
    await delay(100);
  }
  throw new Error('Chrome did not expose CDP');
}

async function run(role, scenario) {
  const evidence = join(output, role);
  await mkdir(evidence, { recursive: true });
  const profile = await mkdtemp(join(tmpdir(), 'erve-mobile-chrome-'));
  let fixture, chrome, d;
  const blocked = [];
  const errors = [];
  const requestHandlers = new Set();

  try {
    fixture = await startFixtureServer(join(root, 'apps/mobile/dist'));
    chrome = spawn(
      process.env.CHROME_BINARY || 'google-chrome',
      [
        '--headless=new',
        '--no-first-run',
        '--no-default-browser-check',
        '--disable-extensions',
        '--disable-background-networking',
        '--disable-component-update',
        '--no-proxy-server',
        '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
        '--remote-debugging-port=0',
        '--user-data-dir=' + profile,
        'about:blank',
      ],
      { stdio: 'ignore', windowsHide: true },
    );
    const endpoint = await Promise.race([
      chromeEndpoint(profile, chrome),
      once(chrome, 'error').then(() => {
        throw new Error('Unable to launch Chrome');
      }),
    ]);
    d = await CdpDriver.connect({
      endpoint,
      appUrl: fixture.origin,
      output: evidence,
      repositoryRoot: root,
    });
    d.socket.addEventListener('message', ({ data }) => {
      const event = JSON.parse(data);
      if (event.method !== 'Fetch.requestPaused') return;
      const { requestId, request } = event.params;
      const url = new URL(request.url);
      const allowed = url.origin === fixture.origin || url.protocol === 'data:';
      if (!allowed)
        blocked.push({ method: request.method, origin: url.origin, path: url.pathname });
      const task = (
        allowed
          ? d.command('Fetch.continueRequest', { requestId })
          : d.command('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' })
      ).catch(() => errors.push('CDP request interception failed'));
      requestHandlers.add(task);
      void task.finally(() => requestHandlers.delete(task));
    });
    await d.command('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
    const go = (path) => d.navigateTo(path);
    const sees = (text) =>
      d.waitFor('document.body.innerText.includes(' + JSON.stringify(text) + ')').catch(() => {
        throw new Error('Expected visible text: ' + text);
      });
    const check = (description, expression) => d.assert(role, description, expression);
    async function theme(mode) {
      await d.evaluate(
        'localStorage.setItem("erve.themePreference", ' + JSON.stringify(mode) + ')',
      );
      await go(new URL(await d.evaluate('location.href')).pathname);
      await check(
        'resolved ' + mode + ' theme',
        'document.documentElement.classList.contains("dark") === ' + (mode === 'dark'),
      );
    }
    async function capture(step) {
      await d.captureEvidence({ caseId: role, step });
      await check(
        step + ' has no horizontal overflow',
        'document.documentElement.scrollWidth <= innerWidth',
      );
      await check(
        step + ' has 44px navigation targets',
        '[...document.querySelectorAll(".mobile-bottom-nav a")].every(a => a.offsetWidth >= 44 && a.offsetHeight >= 44)',
      );
      await check(
        step + ' keeps home tiles visible',
        '[...document.querySelectorAll(".mobile-tile")].every(a => a.offsetHeight >= 44 && a.getBoundingClientRect().bottom < innerHeight - 60)',
      );
    }

    await d.viewport(360, 800, true);
    await go('/login');
    await d.waitFor('!!document.querySelector("#identifier")');
    await d.fill('#identifier', role + '@example.test');
    await d.fill('#password', 'fixture-password');
    await d.clickButton('Sign in');
    await d.waitFor('location.pathname !== "/login"');
    await scenario({ d, go, sees, check, capture, theme }, fixture.state);
    await Promise.all(requestHandlers);
    assert.deepEqual(blocked, [], 'Unexpected browser destinations');
    assert.deepEqual(fixture.unexpected, [], 'Unhandled fixture requests');
  } catch (error) {
    errors.push(error.stack);
    if (d)
      await d.captureEvidence({ caseId: role, step: 'failure', status: 'FAIL' }).catch(() => {});
  } finally {
    if (d) await d.close().catch(() => errors.push('Could not save or close the CDP session'));
    if (chrome && chrome.exitCode === null && chrome.pid) {
      const exited = once(chrome, 'exit');
      chrome.kill();
      await Promise.race([exited, delay(3000, undefined, { ref: false })]);
    }
    if (fixture) await fixture.close();
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() =>
      errors.push('Could not remove the temporary browser profile'),
    );
    const result = {
      role,
      passed: !errors.length,
      blocked,
      unexpected: fixture?.unexpected,
      requests: fixture?.requestLog,
      assertions: d?.assertions.length ?? 0,
      screenshots: d?.evidence.length ?? 0,
    };
    await writeFile(join(evidence, 'result.json'), JSON.stringify(result, null, 2) + '\n');
    await writeFile(
      join(evidence, 'failures.log'),
      (errors.join('\n\n') || 'No scenario failures.') + '\n',
    );
    console.log(
      role +
        ': ' +
        (result.passed ? 'passed' : 'failed') +
        ' (' +
        result.assertions +
        ' assertions, ' +
        result.screenshots +
        ' screenshots)',
    );
    if (errors.length) {
      console.error(errors.join('\n'));
      process.exitCode = 1;
    }
  }
}

const roles = process.argv.slice(2);
assert.ok(
  roles.every((role) => Object.hasOwn(scenarios, role)),
  'Specify factory, qa, distributor or merchandiser',
);
for (const role of roles.length ? roles : ['factory', 'qa', 'merchandiser', 'distributor'])
  await run(role, scenarios[role]);
