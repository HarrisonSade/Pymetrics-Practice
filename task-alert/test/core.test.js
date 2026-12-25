const test = require('node:test');
const assert = require('node:assert');
const { DEFAULTS, NEW_STATE, pageKey, scanText, decide } = require('../core.js');

// Each step is [seconds, count, empty, pageId]. Returns the seconds at which it alerted.
function run(steps) {
  let state = NEW_STATE;
  const alerts = [];
  for (const [t, count, empty = false, pageId = 'a'] of steps) {
    const r = decide(state, { count, empty, pageId }, t * 1000);
    state = r.state;
    if (r.alert) alerts.push(t);
  }
  return alerts;
}

test('alerts once when a task appears', () => assert.deepEqual(run([[0, 0], [5, 1], [10, 1]]), [5]));
test('does not alert for text already there', () => assert.deepEqual(run([[0, 1], [5, 1]]), []));
test('alerts for a second task', () => assert.deepEqual(run([[0, 0], [5, 1], [9, 2]]), [5, 9]));
test('a page reload does not repeat an alert', () =>
  assert.deepEqual(run([[0, 0], [5, 1], [60, 0, false, 'b'], [62, 1, false, 'b']]), [5]));
test('alerts again after a task has really gone', () =>
  assert.deepEqual(run([[0, 0], [5, 1], [30, 0], [50, 0], [90, 1]]), [5, 90]));
test('alerts when the empty message stays gone', () =>
  assert.deepEqual(run([[0, 0, true], [5, 0], [16, 0], [60, 0]]), [16]));
test('empty message missing during a reload is ignored', () =>
  assert.deepEqual(run([[0, 0, true], [30, 0, false, 'b'], [33, 0, true, 'b'], [60, 0, true, 'b']]), []));
test('both signals together alert once', () =>
  assert.deepEqual(run([[0, 0, true], [5, 1], [30, 1]]), [5]));
test('matches whole phrases, any case or spacing', () => {
  const c = { ...DEFAULTS, phrases: ['Start task', 'C++ (new)'], emptyPhrase: 'No tasks' };
  assert.deepEqual(scanText('START\n task, restart task, start tasks, c++ (new)', c), { count: 2, empty: false });
  assert.equal(scanText('no tasks yet', c).empty, true);
});
test('page key ignores query, hash and trailing slash', () =>
  assert.equal(pageKey('https://a.b/c/?x=1#y'), 'https://a.b/c'));
