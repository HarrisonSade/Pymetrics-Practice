const { DEFAULTS, pageKey } = TaskAlert;
const $ = (id) => document.getElementById(id);
let config;
let tab;

const readForm = () => ({
  phrases: $('phrases').value.split('\n').map((s) => s.trim()).filter(Boolean),
  emptyPhrase: $('empty').value.trim(),
  refreshMinutes: Number($('refresh').value),
  sound: $('sound').checked,
  phone: $('phone').checked,
});

async function save(changes) {
  config = { ...config, ...changes };
  await chrome.runtime.sendMessage({ type: 'save', config: changes });
  await render();
}

async function render() {
  const key = pageKey(tab?.url || '');
  const onSite = /^https:\/\/([\w-]+\.)*joinhandshake\.com(\/|$)/.test(key);
  const here = !!config.watchUrl && key === config.watchUrl;
  const { status = {} } = await chrome.storage.local.get('status');
  $('watch').textContent = here ? 'Stop watching' : 'Watch this page';
  $('watch').disabled = !onSite;
  $('status').textContent = config.watchUrl
    ? `Watching ${config.watchUrl}. Last checked ${status.lastScan ? new Date(status.lastScan).toLocaleTimeString() : 'never'}.`
    : onSite ? 'Not watching yet.' : 'Open your Handshake task page, then click here again.';
  if (status.phoneError) $('status').textContent += ` Last phone alert failed: ${status.phoneError}.`;
  $('topic').hidden = !config.phone;
  $('topic').textContent = `In the ntfy app, subscribe to: ${config.topic}. Keep it private: anyone with this name can read or send these alerts.`;

  $('found').textContent = '';
  if (!onSite) return;
  try {
    const r = await chrome.tabs.sendMessage(tab.id, { type: 'preview', config: { ...config, ...readForm() } });
    $('found').textContent = `Found on this page now: ${r.count}.` +
      (config.emptyPhrase ? ` "Disappears" text is ${r.empty ? 'showing' : 'not showing'}.` : '');
  } catch {
    $('found').textContent = 'Reload this page once so Task Alert can read it.';
  }
}

(async () => {
  config = { ...DEFAULTS, ...(await chrome.storage.local.get('config')).config };
  [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  $('phrases').value = config.phrases.join('\n');
  $('empty').value = config.emptyPhrase;
  $('refresh').value = config.refreshMinutes;
  $('sound').checked = config.sound;
  $('phone').checked = config.phone;
  await render();

  for (const id of ['phrases', 'empty', 'refresh', 'sound', 'phone']) {
    $(id).addEventListener('change', () => {
      const changes = readForm();
      if (changes.phone && !config.topic) changes.topic = `task-alert-${crypto.randomUUID()}`;
      save(changes);
    });
  }
  // Save while typing too: closing the popup does not reliably fire "change".
  for (const id of ['phrases', 'empty']) $(id).addEventListener('input', () => save(readForm()));

  $('watch').addEventListener('click', () => {
    const key = pageKey(tab.url);
    save({ ...readForm(), watchUrl: key === config.watchUrl ? '' : key });
  });
  $('test').addEventListener('click', async () => {
    const error = await chrome.runtime.sendMessage({ type: 'test' });
    $('result').textContent = error ? `Phone alert failed: ${error}` : 'Sent.';
  });
})();
