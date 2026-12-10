import {sampleScene} from './sample.js';
import {createRenderer} from './renderer.js';
import {makeCanvas, prepareScene} from './assets.js';

const $ = id => document.getElementById(id);
const canvas = $('canvas');
const renderer = createRenderer(canvas);
const composite = makeCanvas(1, 1);
const hideMap = makeCanvas(1, 1);
const tabs = [...document.querySelectorAll('[data-view]')];
const properties = ['color', 'intensity', 'height', 'falloff', 'ambient'];
let scene, sample, view = 'lit', lights, selected, ambient, serial, frameRequest, activePointer;
let apiMode, generation;

function resetRig() {
  lights = [
    {id: 1, name: 'Key light', x: .30, y: .29, color: '#ffd7a4', intensity: 3.2, height: .75, falloff: 1.65},
    {id: 2, name: 'Fill light', x: .71, y: .46, color: '#a1cdff', intensity: 2.45, height: .62, falloff: 1.9},
  ];
  serial = 3;
  selected = 1;
  ambient = .27;
  refreshRig();
}

function currentLight() {
  return lights.find(light => light.id === selected);
}

function draw() {
  frameRequest = undefined;
  renderer.draw(view, lights, ambient);
}

function scheduleDraw() {
  if (frameRequest === undefined) frameRequest = requestAnimationFrame(draw);
}

function updateTextures(force = false) {
  const filtering = scene.layers.some(layer => !layer.visible);
  const surface = view === 'original' || !filtering ? scene.original : composite;
  renderer.setTextures([surface, scene.normals, scene.depth, hideMap], force);
  scheduleDraw();
}

function rebuildLayers() {
  const {width, height} = composite;
  const ctx = composite.getContext('2d'), mask = hideMap.getContext('2d');
  ctx.clearRect(0, 0, width, height);
  mask.clearRect(0, 0, width, height);
  for (const [index, layer] of scene.layers.entries()) {
    if (layer.visible) ctx.drawImage(layer.image, 0, 0, width, height);
    if (index === 0) continue;
    mask.globalCompositeOperation = layer.visible ? 'destination-out' : 'source-over';
    mask.drawImage(layer.image, 0, 0, width, height);
  }
  mask.globalCompositeOperation = 'source-over';
  updateTextures(true);
}

function download(source, filename) {
  source.toBlob(blob => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = Object.assign(document.createElement('a'), {href: url, download: filename});
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }, 'image/png');
}

function showLayers() {
  const rows = [...scene.layers].reverse().map(layer => {
    const row = document.createElement('div');
    row.className = 'layer';
    const checkbox = Object.assign(document.createElement('input'), {type: 'checkbox', checked: layer.visible});
    checkbox.setAttribute('aria-label', `Show ${layer.name}`);
    checkbox.addEventListener('change', () => {
      layer.visible = checkbox.checked;
      if (view === 'original') setView('lit');
      rebuildLayers();
    });
    const thumbnail = makeCanvas(72, 48);
    const scale = Math.min(72 / layer.image.width, 48 / layer.image.height);
    const w = layer.image.width * scale, h = layer.image.height * scale;
    thumbnail.getContext('2d').drawImage(layer.image, (72-w)/2, (48-h)/2, w, h);
    const image = Object.assign(document.createElement('img'), {src: thumbnail.toDataURL(), alt: ''});
    const label = Object.assign(document.createElement('span'), {textContent: layer.name});
    const save = Object.assign(document.createElement('button'), {type: 'button', textContent: 'PNG', className: 'quiet'});
    save.setAttribute('aria-label', `Download ${layer.name}`);
    save.addEventListener('click', () => download(layer.image, layer.name.toLowerCase().replaceAll(' ', '-') + '.png'));
    row.append(checkbox, image, label, save);
    return row;
  });
  $('layer-list').replaceChildren(...rows);
  $('layer-count').textContent = scene.layers.length;
}

function setScene(next) {
  scene = next;
  for (const layer of scene.layers) layer.visible = true;
  const {width, height} = scene.original;
  const aspect = width / height;
  const scale = Math.min(1, 1280 / Math.max(width, height));
  const w = Math.max(1, Math.round(width * scale)), h = Math.max(1, Math.round(height * scale));
  renderer.setSize(w, h);
  composite.width = hideMap.width = w;
  composite.height = hideMap.height = h;
  $('frame').style.setProperty('--scene-ratio', `${w} / ${h}`);
  $('frame').style.setProperty('--scene-max', `${Math.min(1440, aspect * 690)}px`);
  $('scene-name').textContent = scene.name;
  $('scene-size').textContent = `${w} × ${h}`;
  rebuildLayers();
  setView('lit');
  showLayers();
  $('status').textContent = renderer.supported ? '' : 'WebGL is unavailable. The image, maps and layers remain available.';
}

function setView(next) {
  view = next;
  for (const tab of tabs) tab.setAttribute('aria-pressed', String(tab.dataset.view === view));
  $('handles').hidden = view !== 'lit' || !renderer.supported;
  updateTextures();
}

function updateProperties() {
  const light = currentLight();
  for (const property of properties) {
    const input = $(property);
    input.value = property === 'ambient' ? ambient : light[property];
    if (property !== 'color') $(property + '-val').value = Number(input.value).toFixed(2);
  }
}

function placeHandle(handle, light) {
  handle.style.left = `${light.x * 100}%`;
  handle.style.top = `${light.y * 100}%`;
  handle.setAttribute('aria-label', `${light.name}, X ${Math.round(light.x * 100)}%, Y ${Math.round(light.y * 100)}%`);
}

function selectLight(id) {
  selected = id;
  for (const group of [$('light-list'), $('handles')]) {
    for (const button of group.children) button.setAttribute('aria-pressed', String(Number(button.dataset.id) === selected));
  }
  updateProperties();
}

const clamp = number => Math.max(.02, Math.min(.98, number));

function refreshRig() {
  const rows = [], handles = [];
  for (const light of lights) {
    const row = Object.assign(document.createElement('button'), {type: 'button'});
    row.dataset.id = light.id;
    const dot = Object.assign(document.createElement('span'), {className: 'swatch'});
    dot.style.setProperty('--light-color', light.color);
    row.append(dot, document.createTextNode(light.name));
    row.addEventListener('click', () => selectLight(light.id));
    rows.push(row);
    const handle = Object.assign(document.createElement('button'), {type: 'button', textContent: '✦', className: 'handle'});
    handle.dataset.id = light.id;
    handle.style.setProperty('--light-color', light.color);
    handle.title = 'Drag or use arrow keys to move this light';
    placeHandle(handle, light);
    handle.addEventListener('click', () => selectLight(light.id));
    handle.addEventListener('pointerdown', event => {
      if (event.button !== 0 || activePointer !== undefined) return;
      selectLight(light.id);
      handle.setPointerCapture(event.pointerId);
      activePointer = event.pointerId;
    });
    handle.addEventListener('pointermove', event => {
      if (activePointer !== event.pointerId || !handle.hasPointerCapture(event.pointerId)) return;
      const rect = $('frame').getBoundingClientRect();
      light.x = clamp((event.clientX - rect.left) / rect.width);
      light.y = clamp((event.clientY - rect.top) / rect.height);
      placeHandle(handle, light);
      scheduleDraw();
    });
    handle.addEventListener('lostpointercapture', event => {
      if (event.pointerId === activePointer) activePointer = undefined;
    });
    handle.addEventListener('keydown', event => {
      const direction = {ArrowLeft: [-1,0], ArrowRight: [1,0], ArrowUp: [0,-1], ArrowDown: [0,1]}[event.key];
      if (!direction) return;
      event.preventDefault();
      selectLight(light.id);
      const step = event.shiftKey ? .05 : .0125;
      light.x = clamp(light.x + direction[0] * step);
      light.y = clamp(light.y + direction[1] * step);
      placeHandle(handle, light);
      scheduleDraw();
    });
    handles.push(handle);
  }
  $('light-list').replaceChildren(...rows);
  $('handles').replaceChildren(...handles);
  $('add').disabled = lights.length === 4;
  $('remove').disabled = lights.length === 1;
  selectLight(selected);
  scheduleDraw();
}

for (const property of properties) {
  $(property).addEventListener('input', () => {
    const value = $(property).value;
    if (property === 'ambient') ambient = Number(value);
    else currentLight()[property] = property === 'color' ? value : Number(value);
    if (property === 'color') {
      document.querySelector(`.handle[data-id="${selected}"]`).style.setProperty('--light-color', value);
      document.querySelector(`#light-list [data-id="${selected}"] .swatch`).style.setProperty('--light-color', value);
    } else {
      $(property + '-val').value = Number(value).toFixed(2);
    }
    scheduleDraw();
  });
}

$('add').addEventListener('click', () => {
  const id = serial++;
  lights.push({id, name: `Point light ${id}`, x: .5, y: .5, color: '#ffffff', intensity: 1.65, height: .7, falloff: 1.85});
  selected = id; refreshRig(); setView('lit');
});
$('remove').addEventListener('click', () => {
  lights = lights.filter(light => light.id !== selected);
  selected = lights[0].id;
  refreshRig();
});
$('reset').addEventListener('click', resetRig);
for (const tab of tabs) tab.addEventListener('click', () => setView(tab.dataset.view));
$('export').addEventListener('click', () => {
  const name = scene.name.replace(/\.[a-z0-9]+$/i, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'image';
  draw();
  download(canvas, `${name}-${view}.png`);
});
$('sample').addEventListener('click', () => { setScene(sample); resetRig(); });
$('browse').addEventListener('click', () => $('demos').showModal());
$('open-studio').addEventListener('click', () => $('demos').close());

$('upload').addEventListener('click', async () => {
  $('import-status').textContent = 'Checking upload availability…';
  $('prepare').disabled = true;
  $('import').showModal();
  try {
    apiMode = (await (await fetch('./api/prepare')).json()).mode;
  } catch {
    apiMode = undefined;
  }
  $('key-row').hidden = !apiMode || apiMode === 'local';
  $('key-note').hidden = $('key-row').hidden;
  $('key-row').firstChild.textContent = apiMode === 'protected' ? 'Gemini API key or studio access code ' : 'Gemini API key ';
  $('file').disabled = !apiMode;
  $('prepare').disabled = !apiMode;
  $('import-status').textContent = apiMode ? '' : 'Image preparation requires the local server or a Vercel deployment. You can try the included sample here.';
});
$('import').addEventListener('close', () => {
  generation?.abort();
  generation = undefined;
  $('key').value = '';
  $('file').value = '';
  $('file').disabled = false;
});
$('import-form').addEventListener('submit', async event => {
  event.preventDefault();
  if (generation || !apiMode) return;
  const file = $('file').files[0];
  const key = $('key').value.trim();
  if (!file || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    $('import-status').textContent = 'Choose a JPEG, PNG or WebP image.';
    return;
  }
  if (apiMode !== 'local' && !key) {
    $('import-status').textContent = 'Enter your Gemini API key or studio access code.';
    return;
  }
  const credentials = {};
  if (key) credentials['x-studio-key'] = key;
  if (apiMode === 'protected' && key) credentials['x-studio-access'] = key;
  const run = generation = new AbortController();
  $('prepare').disabled = true;
  $('file').disabled = true;
  $('import-status').textContent = 'Generating layers and maps (0 of 3 ready). This can take several minutes.';
  try {
    const next = await prepareScene(file, credentials, count => {
      if (generation === run) $('import-status').textContent = `Generating layers and maps (${count} of 3 ready).`;
    }, run.signal);
    if (generation !== run) return;
    setScene(next);
    resetRig();
    $('key').value = '';
    $('import').close();
    $('status').textContent = renderer.supported ? 'Layers, normals and depth are ready.' : 'Maps are ready. Live lighting requires WebGL.';
  } catch (error) {
    if (generation === run) $('import-status').textContent = error.message || 'Image preparation failed.';
  } finally {
    if (generation === run) {
      generation = undefined;
      $('prepare').disabled = false;
      $('file').disabled = false;
    }
  }
});

sample = sampleScene();
resetRig();
setScene(sample);
