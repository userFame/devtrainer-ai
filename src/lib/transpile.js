// Turns TypeScript source into runnable JavaScript by stripping types.
// The TypeScript compiler is loaded lazily (its own chunk) the first time
// TS is run, so it never weighs down the JS-only path.
let _ts;
async function loadTs() {
  if (!_ts) {
    const m = await import('typescript');
    _ts = m.default || m;
  }
  return _ts;
}

export async function tsToJs(code) {
  const ts = await loadTs();
  const out = ts.transpileModule(code, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2020,
      module: ts.ModuleKind.ESNext,
      isolatedModules: true,
      removeComments: false,
    },
    reportDiagnostics: false,
  });
  return out.outputText;
}
