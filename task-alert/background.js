importScripts('core.js');
const { DEFAULTS, NEW_STATE, pageKey, decide } = TaskAlert;
const SITE = 'https://*.joinhandshake.com/*';
const STALE_MS = 3 * 60 * 1000;
const PAUSE_REFRESH_MS = 10 * 60 * 1000;

// Handle one storage update at a time so two scans can't both alert.
let queue = Promise.resolve();
const serial = (fn) => {
  const run = queue.then(fn);
  queue = run.catch((e) => console.error(e));
  return run;
};

async function load() {
  const s = await chrome.storage.local.get(['config', 'state', 'status']);
  return {
    config: { ...DEFAULTS, ...s.config },
    state: { ...NEW_STATE, ...s.state },
    status: { lastScan: 0, lastAlert: 0, warned: false, phoneError: '', ...s.status },
  };
}

function badge(config, ok) {
  chrome.action.setBadgeText({ text: !config.watchUrl ? '' : ok ? 'ON' : '!' });
  chrome.action.setBadgeBackgroundColor({ color: ok ? '#1f7a4d' : '#b3261e' });
}

async function playSound() {
  if (!(await chrome.offscreen.hasDocument())) {
    await chrome.offscreen.createDocument({
      url: 'sound.html', reasons: ['AUDIO_PLAYBACK'], justification: 'Play the new-task sound',
    });
  }
  await chrome.runtime.sendMessage({ type: 'play' });
}

async function sendPhone(topic, title, message) {
  const res = await fetch('https://ntfy.sh/', {
    method: 'POST',
    body: JSON.stringify({ topic, title, message, priority: 5, tags: ['bell'] }),
  });
  if (!res.ok) throw new Error(`ntfy returned ${res.status}`);
}

// Each channel fails on its own. Returns the phone error, if any.
async function notify(config, id, title, message) {
  const jobs = [chrome.notifications.create(id, {
    type: 'basic', iconUrl: 'icon.png', title, message, priority: 2, requireInteraction: true,
  })];
  if (config.sound) jobs.push(playSound());
  const phone = config.phone && config.topic ? sendPhone(config.topic, title, message) : Promise.resolve();
  const results = await Promise.allSettled([phone, ...jobs]);
  for (const r of results) if (r.status === 'rejected') console.error(r.reason);
  return results[0].status === 'rejected' ? String(results[0].reason.message) : '';
}

const alertTask = (config) =>
  notify(config, `task-${Date.now()}`, 'New task may be available', 'Open your dashboard to check and claim it.');

function onScan(scan, senderUrl) {
  return serial(async () => {
    const { config, state, status } = await load();
    if (pageKey(senderUrl) !== config.watchUrl) return null;
    const now = Date.now();
    const next = decide(state, scan, now);
    status.lastScan = now;
    status.warned = false;
    if (next.alert) status.lastAlert = now;
    await chrome.storage.local.set({ state: next.state, status });
    badge(config, true);
    if (next.alert) {
      status.phoneError = await alertTask(config);
      await chrome.storage.local.set({ status });
    }
    return { pauseRefresh: now - status.lastAlert < PAUSE_REFRESH_MS };
  });
}

async function tick() {
  const tabs = await chrome.tabs.query({ url: SITE });
  const { config } = await load();
  if (!config.watchUrl) return badge(config, true);
  await Promise.allSettled(tabs.map(async (tab) => {
    if (pageKey(tab.url) === config.watchUrl && tab.autoDiscardable) {
      await chrome.tabs.update(tab.id, { autoDiscardable: false }); // keep Memory Saver from unloading it
    }
    await chrome.tabs.sendMessage(tab.id, { type: 'tick' });
  }));
  await serial(async () => {
    const { config, status } = await load();
    const ok = Date.now() - status.lastScan < STALE_MS;
    badge(config, ok);
    if (!config.watchUrl || ok || status.warned) return;
    status.warned = true;
    await chrome.storage.local.set({ status });
    await notify(config, 'not-watching', 'Task Alert has stopped watching',
      'The dashboard tab is closed, signed out or on another page. Reopen it to keep getting alerts.');
  });
}

chrome.runtime.onMessage.addListener((msg, sender, respond) => {
  if (msg.type === 'scan') {
    onScan(msg.scan, sender.tab?.url || sender.url).then(respond, () => respond(null));
    return true;
  }
  if (msg.type === 'save') {
    serial(async () => {
      const { config, status } = await load();
      const next = { ...config, ...msg.config };
      const changed = ['watchUrl', 'phrases', 'emptyPhrase']
        .some((k) => JSON.stringify(next[k]) !== JSON.stringify(config[k]));
      const update = { config: next };
      if (changed) {
        update.state = NEW_STATE;
        update.status = { ...status, lastScan: Date.now(), warned: false };
      }
      await chrome.storage.local.set(update);
      badge(next, true);
    }).then(() => respond(true), () => respond(false));
    return true;
  }
  if (msg.type === 'test') {
    load().then(({ config }) => alertTask(config)).then(respond, (e) => respond(String(e)));
    return true;
  }
});

chrome.notifications.onClicked.addListener(async (id) => {
  chrome.notifications.clear(id);
  const { config } = await load();
  if (!config.watchUrl) return;
  const tabs = await chrome.tabs.query({ url: SITE });
  const tab = tabs.find((t) => pageKey(t.url) === config.watchUrl);
  if (!tab) return chrome.tabs.create({ url: config.watchUrl });
  await chrome.tabs.update(tab.id, { active: true });
  await chrome.windows.update(tab.windowId, { focused: true });
});

chrome.alarms.onAlarm.addListener(tick);
chrome.alarms.get('tick').then((a) => a || chrome.alarms.create('tick', { periodInMinutes: 0.5 }));
