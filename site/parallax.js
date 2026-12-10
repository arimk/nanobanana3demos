import {sampleScene} from './sample.js';
import {makeCanvas} from './assets.js';
import {bindImageImport} from './import.js';

const $ = id => document.getElementById(id);
const frame = $('frame');
const world = $('world');
const reference = $('reference');
const tabs = [...document.querySelectorAll('[data-view]')];
const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (number, limit = 1) => Math.max(-limit, Math.min(limit, number));

let scene, sample, view = 'scene', planes = [];
let aim = {x: 0, y: 0}, position = {x: 0, y: 0};
let frameRequest, dragging, tilt = false, baseline, tiltTimer;

function scaleCanvas(source, width, height, readback = false) {
  const output = makeCanvas(width, height);
  output.getContext('2d', {willReadFrequently: readback}).drawImage(source, 0, 0, width, height);
  return output;
}

// Sample depth only where this layer has a visible pixel in the original stack.
function measureDepth(layers, depthMap) {
  const factor = Math.min(1, 200 / Math.max(depthMap.width, depthMap.height));
  const w = Math.max(1, Math.round(depthMap.width * factor));
  const h = Math.max(1, Math.round(depthMap.height * factor));
  const pixels = image => scaleCanvas(image, w, h, true)
    .getContext('2d').getImageData(0, 0, w, h).data;
  const depth = pixels(depthMap);
  const masks = layers.map(layer => pixels(layer.image));
  const histograms = layers.map(() => new Uint32Array(256));
  for (let pixel = 0; pixel < depth.length; pixel += 4) {
    for (let i = masks.length - 1; i > 0; i--) {
      if (masks[i][pixel + 3] < 180) continue;
      const gray = Math.round((depth[pixel] + depth[pixel + 1] + depth[pixel + 2]) / 3);
      histograms[i][255 - gray]++;
      break;
    }
  }
  return histograms.map((bins, index) => {
    if (index === 0) return 0;
    const fallback = .18 + .67 * index / (layers.length - 1);
    const count = bins.reduce((total, value) => total + value, 0);
    if (count < 4) return fallback;
    let seen = 0;
    const median = bins.findIndex(value => (seen += value) >= count / 2);
    return median / 255;
  });
}

function updateMotion() {
  frameRequest = undefined;
  const smoothing = motionPreference.matches ? 1 : .22;
  position.x += (aim.x - position.x) * smoothing;
  position.y += (aim.y - position.y) * smoothing;
  const strength = $('strength').valueAsNumber;
  const x = position.x * strength, y = position.y * strength;
  world.style.transform = `rotateX(${-y * 2.8}deg) rotateY(${x * 3.2}deg)`;
  for (const [index, layer] of planes.entries()) {
    const shift = (index === 0 ? .7 : 1.15 + 6.7 * layer.depth);
    layer.canvas.style.transform = `translate3d(${-x * shift}%, ${-y * shift * .86}%, ${index}px) scale(${1 + .095 * strength})`;
  }
  if (Math.abs(position.x - aim.x) + Math.abs(position.y - aim.y) > .001) queueMotion();
}

function queueMotion() {
  if (frameRequest === undefined) frameRequest = requestAnimationFrame(updateMotion);
}

function move(x, y) {
  aim = {x: clamp(x), y: clamp(y)};
  queueMotion();
}

function center() {
  baseline = undefined;
  move(0, 0);
}

function refreshLayers() {
  const nodes = [...planes].reverse().map(plane => {
    const row = Object.assign(document.createElement('label'), {className: 'layer'});
    const checkbox = Object.assign(document.createElement('input'), {type: 'checkbox', checked: true});
    checkbox.setAttribute('aria-label', `Show ${plane.name}`);
    const thumb = Object.assign(document.createElement('img'), {
      src: scaleCanvas(plane.canvas, 72, Math.max(1, Math.round(72 * plane.canvas.height / plane.canvas.width))).toDataURL(),
      alt: '',
    });
    const text = Object.assign(document.createElement('span'), {textContent: plane.name});
    const depth = Object.assign(document.createElement('small'), {
      className: 'meta layer-depth', textContent: plane === planes[0] ? 'Backdrop' : `Nearness ${Math.round(plane.depth * 100)}%`,
    });
    checkbox.addEventListener('change', () => {
      plane.canvas.hidden = !checkbox.checked;
      if (view !== 'scene') setView('scene');
    });
    row.append(checkbox, thumb, text, depth);
    return row;
  });
  $('layer-list').replaceChildren(...nodes);
  $('layer-count').textContent = nodes.length;
}

function setView(next) {
  view = next;
  for (const tab of tabs) tab.setAttribute('aria-pressed', String(tab.dataset.view === view));
  world.hidden = view !== 'scene';
  reference.hidden = view === 'scene';
  if (view !== 'scene') reference.replaceChildren(scene[view]);
}

function setScene(next) {
  scene = next;
  const depths = measureDepth(next.layers, next.depth);
  planes = next.layers.map((layer, index) => {
    const canvas = layer.image;
    canvas.className = 'parallax-plane';
    canvas.hidden = false;
    return {name: layer.name, canvas, depth: depths[index]};
  });
  world.replaceChildren(...planes.map(layer => layer.canvas));
  const {width, height} = next.original;
  frame.style.aspectRatio = `${width} / ${height}`;
  frame.style.setProperty('--scene-max', `${Math.min(1440, width / height * 690)}px`);
  $('scene-name').textContent = next.name;
  $('scene-size').textContent = `${width} × ${height}`;
  $('status').textContent = '';
  refreshLayers();
  setView('scene');
  center();
}

frame.addEventListener('pointermove', event => {
  if (tilt || view !== 'scene') return;
  const bounds = frame.getBoundingClientRect();
  if (dragging?.id === event.pointerId) {
    move(dragging.x + 2 * (event.clientX - dragging.startX) / bounds.width,
      dragging.y + 2 * (event.clientY - dragging.startY) / bounds.height);
  } else if (event.pointerType === 'mouse') {
    move(2 * (event.clientX - bounds.left) / bounds.width - 1,
      2 * (event.clientY - bounds.top) / bounds.height - 1);
  }
});
frame.addEventListener('pointerleave', event => {
  if (event.pointerType === 'mouse' && !tilt && !dragging) center();
});
frame.addEventListener('pointerdown', event => {
  if (event.pointerType === 'mouse' || !event.isPrimary || tilt || view !== 'scene') return;
  dragging = {id: event.pointerId, startX: event.clientX, startY: event.clientY, ...aim};
  frame.setPointerCapture(event.pointerId);
});
frame.addEventListener('lostpointercapture', event => {
  if (dragging?.id === event.pointerId) dragging = undefined;
});
frame.addEventListener('keydown', event => {
  if (view !== 'scene') return;
  if (event.key === 'Home') {
    event.preventDefault();
    center();
    return;
  }
  const direction = {ArrowLeft: [-1,0], ArrowRight: [1,0], ArrowUp: [0,-1], ArrowDown: [0,1]}[event.key];
  if (!direction) return;
  event.preventDefault();
  move(aim.x + direction[0] * .18, aim.y + direction[1] * .18);
});

function showTiltStatus(text) {
  $('tilt-note').textContent = text;
  $('tilt-note').hidden = !text;
}

function onOrientation(event) {
  if (!Number.isFinite(event.beta) || !Number.isFinite(event.gamma)) return;
  clearTimeout(tiltTimer);
  if (!baseline) {
    baseline = {beta: event.beta, gamma: event.gamma};
    showTiltStatus('Tilt your phone to look around.');
  }
  if (view !== 'scene') return;
  const angle = (screen.orientation?.angle ?? window.orientation ?? 0) * Math.PI / 180;
  const betaDelta = ((event.beta - baseline.beta + 540) % 360 - 180) / 22;
  const gammaDelta = (event.gamma - baseline.gamma) / 22;
  move(gammaDelta * Math.cos(angle) + betaDelta * Math.sin(angle),
    betaDelta * Math.cos(angle) - gammaDelta * Math.sin(angle));
}

function switchTilt(active) {
  tilt = active;
  $('tilt').setAttribute('aria-pressed', String(active));
  $('tilt').textContent = active ? 'Disable tilt' : 'Enable tilt';
  clearTimeout(tiltTimer);
  center();
  if (active) {
    window.addEventListener('deviceorientation', onOrientation);
    showTiltStatus('Waiting for motion data…');
    tiltTimer = setTimeout(() => {
      switchTilt(false);
      showTiltStatus('No motion data received. You can still drag or use the arrow keys.');
    }, 3500);
  } else {
    window.removeEventListener('deviceorientation', onOrientation);
    showTiltStatus('');
  }
}

$('tilt').addEventListener('click', async () => {
  if (tilt) {
    switchTilt(false);
    return;
  }
  if (!window.isSecureContext || !window.DeviceOrientationEvent) {
    showTiltStatus('Tilt needs a supported browser on HTTPS or localhost.');
    return;
  }
  $('tilt').disabled = true;
  try {
    if (typeof DeviceOrientationEvent.requestPermission === 'function' &&
        await DeviceOrientationEvent.requestPermission() !== 'granted') {
      showTiltStatus('Motion permission was declined. You can still drag or use the arrow keys.');
      return;
    }
    setView('scene');
    switchTilt(true);
  } catch {
    showTiltStatus('Motion access is unavailable in this browser.');
  } finally {
    $('tilt').disabled = false;
  }
});

$('strength').addEventListener('input', () => {
  $('strength-val').value = `${Math.round($('strength').valueAsNumber * 100)}%`;
  queueMotion();
});
for (const tab of tabs) tab.addEventListener('click', () => setView(tab.dataset.view));
$('center').addEventListener('click', center);
$('sample').addEventListener('click', () => setScene(sample));
$('browse').addEventListener('click', () => $('demos').showModal());
$('open-parallax').addEventListener('click', () => $('demos').close());

bindImageImport({
  kinds: ['layers', 'depth'],
  onReady(scene) {
    setScene(scene);
    $('status').textContent = 'Layers and depth are ready. Move the viewpoint to explore.';
  },
});
$('strength-val').value = '100%';
sample = sampleScene({completeLayers: true});
setScene(sample);
