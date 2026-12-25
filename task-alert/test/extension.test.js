// Loads the real extension in Chromium against a fake page. Needs Playwright.
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { chromium } = require('playwright');

const URL_ = 'https://ai.joinhandshake.com/tasks';
const EMPTY = '<h1>Student Bench</h1><p id="m">No tasks available</p>';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test('extension alerts on a new task and never clicks', async () => {
  const dir = path.resolve(__dirname, '..');
  const ctx = await chromium.launchPersistentContext('', {
    channel: 'chromium', args: [`--disable-extensions-except=${dir}`, `--load-extension=${dir}`],
  });
  try {
    await ctx.route('https://*.joinhandshake.com/**', (r) => r.fulfill({ contentType: 'text/html', body: EMPTY }));
    const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
    await sw.evaluate(() => {
      self.sent = [];
      self.fetch = async (url, o) => { self.sent.push(JSON.parse(o.body)); return { ok: true }; };
      self.shown = [];
      const create = chrome.notifications.create.bind(chrome.notifications);
      chrome.notifications.create = (id, o) => { self.shown.push(o.title); return create(id, o); };
    });
    const page = await ctx.newPage();
    await page.goto(URL_);

    const popup = await ctx.newPage();
    await popup.setViewportSize({ width: 320, height: 640 });
    await page.bringToFront(); // the popup reads the active tab
    await popup.goto(`chrome-extension://${new URL(sw.url()).host}/popup.html`);
    const click = (id) => popup.evaluate((i) => document.getElementById(i).click(), id);
    await popup.waitForFunction(() => document.getElementById('found').textContent.includes('now: 0'));
    await click('phone');
    await click('watch');
    await popup.waitForFunction(() => document.getElementById('watch').textContent === 'Stop watching');
    await wait(1500);
    if (process.env.SHOT) await popup.screenshot({ path: process.env.SHOT, fullPage: true });

    await page.evaluate(() => {
      window.clicks = 0;
      document.addEventListener('click', () => window.clicks++, true);
      document.getElementById('m').outerHTML = '<button>Start task</button>';
    });
    await wait(2500);
    assert.deepEqual(await sw.evaluate(() => self.shown), ['New task may be available']);
    const sent = await sw.evaluate(() => self.sent);
    assert.equal(sent.length, 1);
    assert.match(sent[0].topic, /^task-alert-[0-9a-f-]{36}$/);
    assert.ok(!JSON.stringify(sent).toLowerCase().includes('handshake'));
    assert.equal(await sw.evaluate(() => chrome.offscreen.hasDocument()), true);
    assert.equal(await page.evaluate(() => window.clicks), 0);

    // Leaving the page must warn once instead of going quiet.
    await page.goto('https://ai.joinhandshake.com/login');
    await sw.evaluate(async () => {
      const { status } = await chrome.storage.local.get('status');
      await chrome.storage.local.set({ status: { ...status, lastScan: 1 } });
      await tick();
      await tick();
    });
    assert.deepEqual(await sw.evaluate(() => self.shown.slice(1)), ['Task Alert has stopped watching']);
  } finally {
    await ctx.close();
  }
});
