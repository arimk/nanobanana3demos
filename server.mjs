import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {loadEnvFile} from 'node:process';
import {GET as prepare} from './api/prepare.mjs';

try {
  loadEnvFile(new URL('./.env', import.meta.url));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}

const port = Number(process.env.PORT ?? 4173);
const files = {
  '/': ['index.html', 'text/html'], '/index.html': ['index.html', 'text/html'],
  '/studio.css': ['studio.css', 'text/css'], '/studio.js': ['studio.js', 'text/javascript'],
  '/sample.js': ['sample.js', 'text/javascript'], '/renderer.js': ['renderer.js', 'text/javascript'],
  '/assets.js': ['assets.js', 'text/javascript'], '/import.js': ['import.js', 'text/javascript'],
  '/parallax.html': ['parallax.html', 'text/html'], '/parallax.js': ['parallax.js', 'text/javascript'],
  '/parallax.css': ['parallax.css', 'text/css'],
  '/orbit-renderer.js': ['orbit-renderer.js', 'text/javascript'],
  '/lettering.html': ['lettering.html', 'text/html'], '/lettering.css': ['lettering.css', 'text/css'],
  '/lettering.js': ['lettering.js', 'text/javascript'],
  '/lettering-renderer.js': ['lettering-renderer.js', 'text/javascript'],
  '/lettering-sample.js': ['lettering-sample.js', 'text/javascript'],
  '/lettering-preview.png': ['lettering-preview.png', 'image/png'],
  '/move-layers.html': ['move-layers.html', 'text/html'], '/move-layers.css': ['move-layers.css', 'text/css'],
  '/move-layers.js': ['move-layers.js', 'text/javascript'],
  '/move-layers-preview.png': ['move-layers-preview.png', 'image/png'],
  '/label-fonts.js': ['label-fonts.js', 'text/javascript'],
  '/text-layers.html': ['text-layers.html', 'text/html'], '/text-layers.css': ['text-layers.css', 'text/css'],
  '/text-layers.js': ['text-layers.js', 'text/javascript'], '/text-layers-sample.js': ['text-layers-sample.js', 'text/javascript'],
  '/text-layers-preview.png': ['text-layers-preview.png', 'image/png'],
  '/camera-demos.css': ['camera-demos.css', 'text/css'], '/depth-data.js': ['depth-data.js', 'text/javascript'],
  '/gpu.js': ['gpu.js', 'text/javascript'], '/focus-camera.html': ['focus-camera.html', 'text/html'],
  '/focus-camera.js': ['focus-camera.js', 'text/javascript'], '/focus-sample.js': ['focus-sample.js', 'text/javascript'],
  '/focus-renderer.js': ['focus-renderer.js', 'text/javascript'], '/focus-camera-preview.png': ['focus-camera-preview.png', 'image/png'],
  '/virtual-placement.html': ['virtual-placement.html', 'text/html'], '/virtual-placement.js': ['virtual-placement.js', 'text/javascript'],
  '/furniture.js': ['furniture.js', 'text/javascript'], '/placement-sample.js': ['placement-sample.js', 'text/javascript'],
  '/placement-renderer.js': ['placement-renderer.js', 'text/javascript'], '/virtual-placement-preview.png': ['virtual-placement-preview.png', 'image/png'],
  '/cinematic-camera.html': ['cinematic-camera.html', 'text/html'], '/cinematic-camera.js': ['cinematic-camera.js', 'text/javascript'],
  '/cinematic-camera-preview.png': ['cinematic-camera-preview.png', 'image/png'],
  '/effect-common.js': ['effect-common.js', 'text/javascript'],
  '/flashlight.html': ['flashlight.html', 'text/html'], '/flashlight.js': ['flashlight.js', 'text/javascript'],
  '/flashlight-preview.png': ['flashlight-preview.png', 'image/png'],
  '/weather-machine.html': ['weather-machine.html', 'text/html'], '/weather-machine.js': ['weather-machine.js', 'text/javascript'],
  '/weather-machine-preview.png': ['weather-machine-preview.png', 'image/png'],
  '/particle-disintegration.html': ['particle-disintegration.html', 'text/html'],
  '/particle-disintegration.js': ['particle-disintegration.js', 'text/javascript'], '/particle-sample.js': ['particle-sample.js', 'text/javascript'],
  '/particle-disintegration-preview.png': ['particle-disintegration-preview.png', 'image/png'],
  '/relighting.html': ['relighting.html', 'text/html'], '/gallery.css': ['gallery.css', 'text/css'],
  '/relighting-preview.png': ['relighting-preview.png', 'image/png'],
  '/parallax-preview.png': ['parallax-preview.png', 'image/png'],
};

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  try {
    if (url.pathname === '/api/prepare') {
      const abort = new AbortController();
      res.once('close', () => abort.abort());
      const request = new Request(url, {
        method: req.method,
        headers: req.headers,
        signal: abort.signal,
        ...(req.method === 'POST' && {body: Readable.toWeb(req), duplex: 'half'}),
      });
      const result = await prepare(request);
      res.writeHead(result.status, Object.fromEntries(result.headers));
      if (result.body) await pipeline(Readable.fromWeb(result.body), res);
      else res.end();
      return;
    }
    if (!Object.hasOwn(files, url.pathname)) {
      res.writeHead(404).end('Not found');
      return;
    }
    const [file, type] = files[url.pathname];
    res.writeHead(200, {'content-type': type.startsWith('text/') ? type + '; charset=utf-8' : type, 'cache-control': 'no-store'});
    res.end(await readFile(new URL('./site/' + file, import.meta.url)));
  } catch {
    if (!res.headersSent) res.writeHead(500);
    if (!res.destroyed) res.end();
  }
}).listen(port, '127.0.0.1', () => console.log(`Banana Lab is running at http://127.0.0.1:${port}/`));
