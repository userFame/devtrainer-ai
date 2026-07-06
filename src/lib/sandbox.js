import RunnerWorker from './runner.worker.js?worker';

let worker = null, seq = 0;
const pending = new Map();

function spawn() {
  worker = new RunnerWorker();
  worker.onmessage = (e) => {
    const { id, result } = e.data || {};
    const job = pending.get(id);
    if (job) { clearTimeout(job.timer); pending.delete(id); job.resolve(result); }
  };
  worker.onerror = () => {
    // A hard worker error voids all in-flight jobs; let their timeouts fire.
    try { worker.terminate(); } catch (e) {}
    worker = null;
  };
}

// Runs `code` against `problem` in the sandbox. Rejects on timeout so an
// infinite loop can't freeze the UI (the old main-thread runner would hang).
export function runSandboxed(problem, code, timeoutMs = 5000) {
  const slim = {
    fn: problem.fn, tests: problem.tests, cmp: problem.cmp,
    tree: problem.tree, outTree: problem.outTree,
  };

  // Fallback for environments without Worker support: run inline.
  if (typeof Worker === 'undefined') {
    return import('./runner.js').then((m) => m.runTests(slim, code));
  }

  if (!worker) spawn();
  const id = ++seq;
  const job = new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      try { worker.terminate(); } catch (e) {}
      worker = null; // force a fresh worker next run
      reject(new Error('Timed out after ' + (timeoutMs / 1000) + 's — possible infinite loop.'));
    }, timeoutMs);
    pending.set(id, { resolve, reject, timer });
  });
  worker.postMessage({ id, problem: slim, code });
  return job;
}
