// Reads the visible text of the watched page. It never clicks, types or submits.
(() => {
  const { DEFAULTS, pageKey, scanText } = TaskAlert;
  const SCAN_GAP_MS = 1000;
  const IDLE_MS = 2 * 60 * 1000;
  let config = { ...DEFAULTS };
  let pageId = null;
  let lastScan = 0;
  let pending = null;
  let settle = null;
  let lastInput = Date.now();
  const loadedAt = Date.now();

  const watching = () =>
    config.watchUrl && pageKey(location.href) === config.watchUrl &&
    !document.querySelector('input[type="password"]'); // a sign-in form is not the dashboard

  async function scan() {
    lastScan = Date.now();
    if (!watching()) { pageId = null; return null; }
    pageId ??= crypto.randomUUID();
    const result = { ...scanText(document.body.innerText, config), pageId };
    const reply = await chrome.runtime.sendMessage({ type: 'scan', scan: result });
    return reply;
  }

  const safeScan = () => scan().catch(() => null); // extension was reloaded or removed

  function onMutation() {
    // Scan right away when possible: timers are slowed down in background tabs, observers are not.
    if (Date.now() - lastScan >= SCAN_GAP_MS) safeScan();
    else pending ??= setTimeout(() => { pending = null; safeScan(); }, SCAN_GAP_MS);
    clearTimeout(settle);
    settle = setTimeout(safeScan, 16000);
  }

  function maybeRefresh(reply) {
    if (!reply || reply.pauseRefresh || !config.refreshMinutes) return;
    const due = Date.now() - loadedAt >= config.refreshMinutes * 60000;
    const inUse = document.hasFocus() || Date.now() - lastInput < IDLE_MS;
    if (due && !inUse) location.reload();
  }

  for (const type of ['pointerdown', 'keydown', 'wheel']) {
    addEventListener(type, () => { lastInput = Date.now(); }, { capture: true, passive: true });
  }

  chrome.runtime.onMessage.addListener((msg, _sender, respond) => {
    if (msg.type === 'tick') {
      safeScan().then((reply) => { respond(!!reply); maybeRefresh(reply); });
      return true;
    }
    if (msg.type === 'preview') respond(scanText(document.body.innerText, msg.config));
  });

  chrome.storage.onChanged.addListener((changes) => {
    if (changes.config) { config = { ...DEFAULTS, ...changes.config.newValue }; safeScan(); }
  });

  chrome.storage.local.get('config').then((stored) => {
    config = { ...DEFAULTS, ...stored.config };
    new MutationObserver(onMutation).observe(document.documentElement, {
      childList: true, subtree: true, characterData: true, attributes: true,
      attributeFilter: ['class', 'style', 'hidden'],
    });
    onMutation();
  });
})();
