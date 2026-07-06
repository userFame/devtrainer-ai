// Sandboxed test runner. Executes the learner's code inside a Web Worker,
// which already has NO access to the DOM, cookies, or localStorage (so it can
// never read the stored AI keys). We additionally strip network/escape-hatch
// globals so sandboxed code cannot exfiltrate anything it computes.
import { runTests } from './runner.js';

for (const k of ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'importScripts', 'Notification']) {
  try { self[k] = undefined; } catch (e) {}
  try { delete self[k]; } catch (e) {}
}
try { if (self.navigator) self.navigator.sendBeacon = undefined; } catch (e) {}

self.onmessage = (e) => {
  const { id, problem, code } = e.data || {};
  let result;
  try {
    result = runTests(problem, code);
  } catch (err) {
    result = { cases: [], logs: [], pass: 0, total: (problem && problem.tests ? problem.tests.length : 0), error: String((err && err.message) || err) };
  }
  self.postMessage({ id, result });
};
