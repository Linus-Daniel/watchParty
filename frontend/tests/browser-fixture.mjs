import { createServer } from 'node:http';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import fixtureTools from '../../backend/tests/fixture.js';

const require = createRequire(import.meta.url);
const { fixture, launch, port } = fixtureTools;
const frontend = fileURLToPath(new URL('../', import.meta.url));

export async function browserFixture(suite,scheduleFile) {
  const gatewayPort = await port();
  const origin = `http://127.0.0.1:${gatewayPort}`;
  const backend = await fixture(suite, origin, scheduleFile);
  const {base} = backend;
  const webPort = await port();
  const webOrigin = `http://127.0.0.1:${webPort}`;
  const web = launch(process.execPath, [require.resolve('next/dist/bin/next'), 'start', '-H', '127.0.0.1', '-p', String(webPort)], { cwd: frontend });
  suite.after(() => web.stop()); await web.ready(log => log.includes('Ready in'));
  const mediaDir = await mkdtemp(path.join(tmpdir(), 'watchparty-media-'));
  suite.after(() => rm(mediaDir, { recursive: true, force: true }));
  const mediaFile = path.join(mediaDir, 'fixture.webm');
  execFileSync(process.env.FFMPEG_BIN || 'ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=blue:s=160x90:r=5:d=45', '-c:v', 'libvpx', '-threads', '1', mediaFile]);
  const movie = await readFile(mediaFile);
  const proxy = require('next/dist/compiled/http-proxy').createProxyServer({});
  proxy.on('error', (_error, _req, res) => res.destroy());
  const gateway = createServer((req, res) => {
    if (req.url === '/fixture.webm') {
      const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
      const start = Number(range?.[1] || 0); const end = Number(range?.[2] || movie.length - 1);
      res.writeHead(range ? 206 : 200, { 'Content-Type': 'video/webm', 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1, ...(range && { 'Content-Range': `bytes ${start}-${end}/${movie.length}` }) });
      res.end(movie.subarray(start, end + 1)); return;
    }
    proxy.web(req, res, { target: /^\/(api|socket\.io)\//.test(req.url) ? base : webOrigin });
  });
  gateway.on('upgrade', (req, socket, head) => proxy.ws(req, socket, head, { target: base }));
  gateway.listen(gatewayPort, '127.0.0.1'); await once(gateway, 'listening');
  suite.after(() => { gateway.closeAllConnections(); gateway.close(); });
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || '/usr/bin/google-chrome-stable', headless: true, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required', '--disable-dev-shm-usage', '--no-sandbox'] });
  suite.after(() => browser.close());
  return {...backend,browser,origin,movie};
}
