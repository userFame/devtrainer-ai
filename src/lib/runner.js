// Pure test-runner logic — no DOM. Runs user code against a problem's tests
// while capturing console output.

export function buildTree(arr) {
  if (!arr || !arr.length || arr[0] == null) return null;
  const root = { val: arr[0], left: null, right: null };
  const q = [root];
  let i = 1;
  while (i < arr.length) {
    const n = q.shift();
    if (arr[i] != null) { n.left = { val: arr[i], left: null, right: null }; q.push(n.left); } i++;
    if (i < arr.length && arr[i] != null) { n.right = { val: arr[i], left: null, right: null }; q.push(n.right); } i++;
  }
  return root;
}

export function treeToLevels(root) {
  if (!root) return [];
  const res = [], q = [root];
  let h = 0;
  while (h < q.length) {
    const sz = q.length - h, lvl = [];
    for (let i = 0; i < sz; i++) {
      const n = q[h++];
      lvl.push(n.val);
      if (n.left) q.push(n.left);
      if (n.right) q.push(n.right);
    }
    res.push(lvl);
  }
  return res;
}

const clone = (x) => (x == null ? x : JSON.parse(JSON.stringify(x)));

export function canon(v, mode) {
  if (mode === 'u' && Array.isArray(v))
    return JSON.stringify(v.map((x) => JSON.stringify(x)).sort());
  if (mode === 'u2d' && Array.isArray(v))
    return JSON.stringify(
      v.map((inner) => [...inner].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)))
        .map((a) => JSON.stringify(a)).sort()
    );
  return JSON.stringify(v);
}

function fmt(v) {
  if (typeof v === 'string') return v;
  try { return JSON.stringify(v); } catch (e) { return String(v); }
}

// Runs all tests for a problem. Returns { cases, logs, pass, total, error }.
export function runTests(problem, code) {
  const logs = [];
  const cons = {
    log: (...a) => logs.push(a.map(fmt).join(' ')),
    info: (...a) => logs.push(a.map(fmt).join(' ')),
    warn: (...a) => logs.push('⚠ ' + a.map(fmt).join(' ')),
    error: (...a) => logs.push('⛔ ' + a.map(fmt).join(' ')),
    debug: (...a) => logs.push(a.map(fmt).join(' ')),
  };
  const mode = problem.cmp || 'deep';
  const cases = [];
  let pass = 0, firstError = null;

  for (const t of problem.tests) {
    let got, ok = false, err = null;
    const logStart = logs.length;
    try {
      const factory = new Function(
        'console', 'buildTree', 'treeToLevels',
        '"use strict";\n' + code +
        '\n; if (typeof ' + problem.fn + ' !== "function") throw new Error("Define a function named ' + problem.fn + '"); return ' + problem.fn + ';'
      );
      const fn = factory(cons, buildTree, treeToLevels);
      const args = t.a.map(clone);
      if (problem.tree) args[0] = buildTree(args[0]);
      got = fn(...args);
      if (problem.outTree) got = treeToLevels(got);
      ok = canon(got, mode) === canon(t.e, mode);
    } catch (e) {
      err = e.message;
      if (!firstError) firstError = e.message;
    }
    if (ok) pass++;
    cases.push({ input: t.a, expected: t.e, got, ok, err, logs: logs.slice(logStart) });
  }
  return { cases, logs, pass, total: problem.tests.length, error: firstError };
}
