import {sampleScene} from './sample.js';
import {makeCanvas} from './assets.js';
import {bindImageImport} from './import.js';
import {createOrbitRenderer} from './orbit-renderer.js';

const $ = id => document.getElementById(id);
const frame = $('frame');
const world = $('world');
const surface = $('surface');
const reference = $('reference');
const renderer = createOrbitRenderer(surface, world);
const tabs = [...document.querySelectorAll('[data-view]')];
const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (number, limit = 1) => Math.max(-limit, Math.min(limit, number));

let scene, sample, view = 'scene', planes = [];
let aim = {x: 0, y: 0}, position = {x: 0, y: 0};
let frameRequest, dragging, manualOrbit = false, tilt = false, baseline, tiltTimer;

function scaleCanvas(source, width, height) {
  const output = makeCanvas(width, height);
  output.getContext('2d').drawImage(source, 0, 0, width, height);
  return output;
}

function updateMotion() {
  frameRequest = undefined;
  const smoothing = motionPreference.matches ? 1 : .22;
  const approach = (current, target) => Math.abs(current - target) < .001
    ? target : current + (target - current) * smoothing;
  position.x = approach(position.x, aim.x);
  position.y = approach(position.y, aim.y);
  const yaw = position.x * 46, pitch = position.y * 28;
  $('camera-position').textContent = `${Math.round(yaw)}° / ${Math.round(pitch)}°`;
  renderer.draw({
    yaw: yaw * Math.PI / 180, pitch: pitch * Math.PI / 180,
    strength: $('strength').valueAsNumber, zoom: $('zoom').valueAsNumber,
  });
  if (position.x !== aim.x || position.y !== aim.y) queueMotion();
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
  manualOrbit = false;
  move(0, 0);
}

function refreshLayers() {
  const nodes = [...planes].reverse().map(plane => {
    const row = Object.assign(document.createElement('label'), {className: 'layer'});
    const checkbox = Object.assign(document.createElement('input'), {type: 'checkbox', checked: true});
    checkbox.setAttribute('aria-label', `Show ${plane.name}`);
    const thumb = Object.assign(document.createElement('img'), {
      src: scaleCanvas(plane.image, 72, Math.max(1, Math.round(72 * plane.image.height / plane.image.width))).toDataURL(),
      alt: '',
    });
    const text = Object.assign(document.createElement('span'), {textContent: plane.name});
    const depth = Object.assign(document.createElement('small'), {
      className: 'meta layer-depth', textContent: plane === planes[0] ? 'Backdrop' : `Nearness ${Math.round(plane.nearness * 100)}%`,
    });
    checkbox.addEventListener('change', () => {
      plane.visible = checkbox.checked;
      if (view !== 'scene') setView('scene');
      queueMotion();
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
  surface.hidden = view !== 'scene' || !renderer.is3D;
  world.hidden = view !== 'scene' || renderer.is3D;
  reference.hidden = view === 'scene';
  if (view !== 'scene') reference.replaceChildren(scene[view]);
}

function setScene(next) {
  scene = next;
  planes = next.layers.map(layer => {
    layer.image.className = 'parallax-plane';
    layer.image.hidden = false;
    return {...layer, visible: true};
  });
  renderer.setScene(next, planes);
  const {width, height} = next.original;
  frame.style.aspectRatio = `${width} / ${height}`;
  frame.style.setProperty('--scene-max', `${Math.min(1440, width / height * 690)}px`);
  $('scene-name').textContent = next.name;
  $('scene-size').textContent = `${width} × ${height}`;
  $('status').textContent = renderer.is3D ? '' : 'WebGL is unavailable. The viewer is using flat layers.';
  refreshLayers();
  setView('scene');
  center();
}

frame.addEventListener('pointermove', event => {
  if (tilt || view !== 'scene') return;
  const bounds = frame.getBoundingClientRect();
  if (dragging?.id === event.pointerId) {
    manualOrbit = true;
    move(dragging.x + 2.9 * (event.clientX - dragging.startX) / bounds.width,
      dragging.y + 2.5 * (event.clientY - dragging.startY) / bounds.height);
  } else if (event.pointerType === 'mouse' && !manualOrbit) {
    move(.72 * ((event.clientX - bounds.left) / bounds.width - .5),
      .72 * ((event.clientY - bounds.top) / bounds.height - .5));
  }
});
frame.addEventListener('pointerleave', event => {
  if (event.pointerType === 'mouse' && !tilt && !dragging && !manualOrbit) center();
});
frame.addEventListener('pointerdown', event => {
  if (event.button !== 0 || !event.isPrimary || tilt || view !== 'scene') return;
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
  manualOrbit = true;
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

for (const name of ['strength', 'zoom']) {
  const control = $(name);
  const update = () => {
    $(name + '-val').value = `${Math.round(control.valueAsNumber * 100)}%`;
    queueMotion();
  };
  control.addEventListener('input', update);
  update();
}
for (const tab of tabs) tab.addEventListener('click', () => setView(tab.dataset.view));
$('center').addEventListener('click', center);
$('sample').addEventListener('click', () => setScene(sample));

bindImageImport({
  kinds: ['layers', 'depth'],
  onReady(scene) {
    setScene(scene);
    if (renderer.is3D) $('status').textContent = 'Layers and depth are ready. Drag to orbit.';
  },
});
sample = sampleScene({completeLayers: true});
setScene(sample);
