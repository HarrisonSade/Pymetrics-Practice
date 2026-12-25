// Pure logic shared by the content script, background worker, popup and tests.
(function (root) {
  const DEFAULTS = {
    watchUrl: '',
    phrases: ['Start task', 'Claim task', 'Start session', 'Book session'],
    emptyPhrase: '',
    refreshMinutes: 0,
    sound: true,
    phone: false,
    topic: '',
  };
  const NEW_STATE = { baseline: null, lowSince: null, emptySeen: false, missingSince: null, pageId: null };
  const DROP_MS = 15000; // a lower count must last this long, so page loads don't re-alert
  const EMPTY_GONE_MS = 10000;

  const norm = (s) => s.toLowerCase().replace(/\s+/g, ' ').trim();

  // Ignore query and hash, which often change without the page changing.
  function pageKey(url) {
    try {
      const u = new URL(url);
      return u.origin + u.pathname.replace(/\/+$/, '');
    } catch { return ''; }
  }

  function countPhrase(text, phrase) {
    const p = norm(phrase);
    if (!p) return 0;
    const escaped = p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'gu');
    return (norm(text).match(re) || []).length;
  }

  function scanText(text, config) {
    return {
      count: config.phrases.reduce((n, p) => n + countPhrase(text, p), 0),
      empty: countPhrase(text, config.emptyPhrase) > 0,
    };
  }

  // Returns the next state and whether to alert. A null baseline adopts what is already on the page.
  function decide(prev, scan, now) {
    const s = { ...NEW_STATE, ...prev };
    let alert = false;
    if (scan.pageId !== s.pageId) {
      s.pageId = scan.pageId;
      s.lowSince = null;
      s.missingSince = null;
    }

    if (s.baseline === null) {
      s.baseline = scan.count;
    } else if (scan.count > s.baseline) {
      alert = true;
      s.baseline = scan.count;
      s.lowSince = null;
    } else if (scan.count < s.baseline) {
      s.lowSince ??= now;
      if (now - s.lowSince >= DROP_MS) { s.baseline = scan.count; s.lowSince = null; }
    } else {
      s.lowSince = null;
    }

    if (scan.empty) {
      s.emptySeen = true;
      s.missingSince = null;
    } else if (alert) {
      s.emptySeen = false; // same event, don't alert twice
      s.missingSince = null;
    } else if (s.emptySeen) {
      s.missingSince ??= now;
      if (now - s.missingSince >= EMPTY_GONE_MS) {
        alert = true;
        s.emptySeen = false;
        s.missingSince = null;
      }
    }
    return { state: s, alert };
  }

  root.TaskAlert = { DEFAULTS, NEW_STATE, pageKey, scanText, decide };
  if (typeof module !== 'undefined') module.exports = root.TaskAlert;
})(globalThis);
