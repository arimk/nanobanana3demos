import {prepareScene} from './assets.js';

export function bindImageImport({kinds, onReady}) {
  const $ = id => document.getElementById(id);
  const dialog = $('import');
  const status = $('import-status');
  const picker = $('file');
  const submit = $('prepare');
  const keyField = $('key');
  let generation, mode;

  $('upload').addEventListener('click', async () => {
    status.textContent = 'Checking upload availability…';
    submit.disabled = true;
    dialog.showModal();
    try {
      mode = (await (await fetch('./api/prepare')).json()).mode;
    } catch {
      mode = undefined;
    }
    $('key-row').hidden = !mode || mode === 'local';
    $('key-note').hidden = $('key-row').hidden;
    $('key-row').firstChild.textContent = mode === 'protected' ? 'Gemini API key or studio access code ' : 'Gemini API key ';
    picker.disabled = !mode;
    submit.disabled = !mode;
    status.textContent = mode ? '' : 'Image preparation requires the local server or a Vercel deployment. You can try the included sample here.';
  });
  dialog.addEventListener('close', () => {
    generation?.abort();
    generation = undefined;
    keyField.value = '';
    picker.value = '';
    picker.disabled = false;
  });
  $('import-form').addEventListener('submit', async event => {
    event.preventDefault();
    if (generation || !mode) return;
    const file = picker.files[0];
    const key = keyField.value.trim();
    if (!file || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      status.textContent = 'Choose a JPEG, PNG or WebP image.';
      return;
    }
    if (mode !== 'local' && !key) {
      status.textContent = 'Enter your Gemini API key or studio access code.';
      return;
    }
    const credentials = {};
    if (key) credentials['x-studio-key'] = key;
    if (mode === 'protected' && key) credentials['x-studio-access'] = key;
    const run = generation = new AbortController();
    submit.disabled = picker.disabled = true;
    const report = count => {
      if (generation === run) status.textContent = `Preparing image (${count} of ${kinds.length} ready). This can take several minutes.`;
    };
    report(0);
    try {
      const scene = await prepareScene(file, credentials, report, run.signal, kinds);
      if (generation !== run) return;
      onReady(scene);
      keyField.value = '';
      dialog.close();
    } catch (error) {
      if (generation === run) status.textContent = error.message || 'Image preparation failed.';
    } finally {
      if (generation === run) {
        generation = undefined;
        submit.disabled = picker.disabled = false;
      }
    }
  });
}
