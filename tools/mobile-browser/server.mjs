import { once } from 'node:events';
import { createServer } from 'node:http';
import { lstat, readFile, readdir } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { distributorResponse } from './distributor-fixtures.mjs';
import { factoryQaFixtures, readJson } from './factory-qa-fixtures.mjs';

const prefix = '/__fixture_api';
const mime = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};
const actors = Object.fromEntries(
  Object.entries({
    factory: 'FACTORY_USER',
    qa: 'QA_USER',
    distributor: 'DISTRIBUTOR',
    merchandiser: 'MERCHANDISER',
  }).map(([id, role]) => [
    id,
    {
      id,
      name: 'Fixture ' + id,
      email: id + '@example.test',
      mobile: null,
      roles: [role],
    },
  ]),
);
const contracts = {
  assignedTasks: { version: 1, scope: true, style: true },
  qualityWork: {
    version: 1,
    formCode: true,
    activityId: true,
    style: true,
    readOnlyVisibility: true,
  },
};

function json(response, status, data) {
  response.writeHead(status, { 'Content-Type': 'application/json' });
  response.end(JSON.stringify(data));
}

export async function startFixtureServer(dist) {
  const index = await readFile(join(dist, 'index.html'));
  const assets = new Set();
  for (const filename of [
    'theme-init.js',
    'favicon.ico',
    ...(await readdir(join(dist, 'assets'))).map((asset) => 'assets/' + asset),
  ]) {
    const stats = await lstat(join(dist, filename)).catch(() => null);
    if (stats?.isFile() && mime[extname(filename)]) assets.add('/' + filename);
  }
  const fixtures = factoryQaFixtures();
  const unexpected = [];
  const requestLog = [];
  async function route(request, response) {
    const { method } = request;
    const url = new URL(request.url, origin);
    const path = url.pathname;
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader(
      'Content-Security-Policy',
      "connect-src 'self'; form-action 'self'; frame-src 'none'; object-src 'none'",
    );
    if (url.origin === origin && method === 'GET' && assets.has(path)) {
      response.writeHead(200, { 'Content-Type': mime[extname(path)] });
      return response.end(await readFile(join(dist, path)));
    }
    if (
      url.origin === origin &&
      method === 'GET' &&
      !path.startsWith(prefix) &&
      request.headers['sec-fetch-dest'] === 'document'
    ) {
      response.writeHead(200, { 'Content-Type': 'text/html' });
      return response.end(index);
    }
    if (url.origin === origin && path.startsWith(prefix + '/')) {
      const endpoint = path.slice(prefix.length);
      requestLog.push({ method, path: endpoint });
      const actor = Object.values(actors).find(
        ({ id }) => request.headers.authorization === 'Bearer fixture-' + id,
      );
      if (method === 'POST' && endpoint === '/auth/login') {
        const { identifier } = await readJson(request);
        const user = Object.values(actors).find(({ email }) => email === identifier);
        if (user)
          return json(response, 200, {
            success: true,
            data: { user, accessToken: 'fixture-' + user.id },
          });
      }
      if (method === 'POST' && endpoint === '/auth/refresh')
        return json(response, 401, { success: false, error: { code: 'UNAUTHORIZED' } });
      if (actor) {
        if (method === 'GET' && endpoint === '/auth/me')
          return json(response, 200, { success: true, data: actor });
        if (method === 'POST' && endpoint === '/auth/logout')
          return json(response, 200, { success: true, data: null });
        if (method === 'GET' && endpoint === '/job-orders/mobile-capabilities')
          return json(response, 200, { success: true, data: contracts });
        if (method === 'GET' && endpoint === '/styles/fixture-style/images/fixture-image/content') {
          response.writeHead(200, { 'Content-Type': 'image/png' });
          return response.end(
            Buffer.from(
              'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=',
              'base64',
            ),
          );
        }
        const result =
          actor.id === 'distributor'
            ? method === 'GET' && { data: distributorResponse(endpoint, url.searchParams) }
            : await fixtures.respond(method, endpoint, url.searchParams, request);
        if (result?.data !== undefined)
          return json(response, 200, { success: true, data: result.data });
        if (result?.error)
          return json(response, result.status, { success: false, error: result.error });
      }
    }
    if (method === 'GET' && path === '/favicon.ico') return response.writeHead(204).end();
    unexpected.push({ method, path });
    return json(response, 404, { success: false, error: { code: 'UNHANDLED_FIXTURE_REQUEST' } });
  }

  const server = createServer((request, response) => {
    route(request, response).catch(() => {
      unexpected.push({ method: request.method, error: 'Fixture handler failed' });
      if (response.headersSent) response.destroy();
      else json(response, 500, { success: false, error: { code: 'FIXTURE_HANDLER_ERROR' } });
    });
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  return {
    origin,
    state: fixtures.state,
    unexpected,
    requestLog,
    close() {
      server.closeAllConnections();
      return new Promise((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      );
    },
  };
}
