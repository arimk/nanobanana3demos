export const makeCanvas = (width, height) => Object.assign(document.createElement('canvas'), {width, height});

const ratios = ['1:1', '2:3', '3:2', '3:4', '4:3', '4:5', '5:4', '9:16', '16:9', '21:9'];
const ratioValue = ratio => {const [w, h] = ratio.split(':').map(Number); return w / h;};

function fitImage(image) {
  const scale = Math.min(1, 1200 / Math.max(image.width, image.height));
  const width = Math.max(1, Math.round(image.width * scale)), height = Math.max(1, Math.round(image.height * scale));
  const original = makeCanvas(width, height);
  original.getContext('2d').drawImage(image, 0, 0, width, height);
  const aspect = ratios.reduce((best, ratio) =>
    Math.abs(Math.log(ratioValue(ratio) * height / width)) < Math.abs(Math.log(ratioValue(best) * height / width)) ? ratio : best);
  const ratio = ratioValue(aspect);
  const padded = makeCanvas(Math.max(width, Math.round(height * ratio)), Math.max(height, Math.round(width / ratio)));
  const x = Math.floor((padded.width - width) / 2), y = Math.floor((padded.height - height) / 2);
  const ctx = padded.getContext('2d');
  ctx.fillStyle = '#303030';
  ctx.fillRect(0, 0, padded.width, padded.height);
  ctx.drawImage(original, x, y);
  return {original, aspect, padded, x, y};
}

async function unpack(block, frame, name) {
  if (!/^image\/(png|jpeg|webp)$/.test(block.mime_type ?? 'image/png')) throw Error(`${name} used an unsupported image format.`);
  const response = await fetch(`data:${block.mime_type ?? 'image/png'};base64,${block.data}`);
  const bitmap = await createImageBitmap(await response.blob(), {colorSpaceConversion: 'none'});
  try {
    const canvas = makeCanvas(frame.original.width, frame.original.height);
    const sx = bitmap.width / frame.padded.width, sy = bitmap.height / frame.padded.height;
    if (Math.abs(Math.log(sx / sy)) > .06) throw Error(`${name} came back in a different aspect ratio. Try an image with a standard crop.`);
    const context = canvas.getContext('2d');
    context.drawImage(bitmap, frame.x*sx, frame.y*sy, canvas.width*sx, canvas.height*sy, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally { bitmap.close(); }
}

function checkForeground(canvas) {
  const {width, height} = canvas;
  const pixels = canvas.getContext('2d').getImageData(0, 0, width, height).data;
  let clear = false, solid = false;
  for (let i = 3; i < pixels.length && !(clear && solid); i += 4) {
    if (pixels[i] < 16) clear = true;
    if (pixels[i] > 128) solid = true;
  }
  if (!clear || !solid) throw Error('A foreground layer came back empty or without transparent areas.');
}

export async function prepareScene(file, credentials, progress, signal, kinds) {
  const bitmap = await createImageBitmap(file);
  let frame;
  try { frame = fitImage(bitmap); } finally { bitmap.close(); }
  const data = frame.padded.toDataURL('image/jpeg', .88).split(',')[1];
  const labels = {layers: 'Layers', normals: 'Normals', depth: 'Depth'};
  let complete = 0;
  const tasks = await Promise.allSettled(kinds.map(async kind => {
    const response = await fetch('./api/prepare', {
      method: 'POST',
      headers: {'content-type': 'application/json', ...credentials},
      body: JSON.stringify({kind, aspect: frame.aspect, data}),
      signal,
    });
    const output = await response.json().catch(() => null);
    if (!response.ok || !output) throw Error(output?.error || `Request failed (HTTP ${response.status}).`);
    const blocks = (output.steps ?? []).filter(step => step.type === 'model_output')
      .flatMap(step => step.content ?? []).filter(block => block.type === 'image' && block.data);
    if (!blocks.length && output.output_image?.data) blocks.push(output.output_image);
    if (kind === 'layers' && (blocks.length < 3 || blocks.length > 6)) throw Error(`Expected 3–6 separate images, received ${blocks.length}.`);
    if (kind !== 'layers' && blocks.length !== 1) throw Error(`Expected one image, received ${blocks.length}.`);
    const images = await Promise.all(blocks.map(block => unpack(block, frame, labels[kind])));
    if (kind === 'layers') images.slice(1).forEach(checkForeground);
    progress(++complete);
    return images;
  }));
  const issues = tasks.flatMap((result, index) => result.status === 'rejected' ? [`${labels[kinds[index]]} — ${result.reason.message}`] : []);
  if (issues.length) throw Error(issues.join(' '));
  const images = Object.fromEntries(tasks.map((task, index) => [kinds[index], task.value]));
  const {layers: layerImages = [], normals: [normals] = [], depth: [depth] = []} = images;
  const layers = layerImages.map((image, i) => ({image, name: i === 0 ? 'Background' : `Foreground ${i}`}));
  return {name: file.name, original: frame.original, layers, normals, depth};
}
