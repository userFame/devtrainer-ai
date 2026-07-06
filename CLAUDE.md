# CLAUDE.md

Guidance for AI agents (and humans) working in this repo.

## Project overview

**CodeSignal Trainer** is an in-browser coding-practice app built to prep for the
Capital One **CodeSignal General Coding Assessment (GCA)**. The learner picks a
problem, reads the idea + worked examples, works through two analogies and a
step-by-step approach, writes a JavaScript solution in a real editor, formats it,
and runs it against test cases — everything is client-side, no backend.

Stack: **Svelte 4 + Vite 5**, **CodeMirror 6** (editor/highlighting), **Prettier**
(in-browser formatting). It builds to a static site and deploys to **GitHub Pages**.
Progress and the learner's code are persisted in `localStorage`.

## Repo structure

```
src/
  App.svelte          Main UI: sidebar (Topics / Learning Path modes), problem
                      panel (Idea & Examples / Analogies & Approach tabs), editor,
                      results/console/AI side panel, timed mock, guided tour.
  app.css             Global styles.
  main.js             App entry point.
  lib/
    problems.js       THE PROBLEM SET (source of truth for problem content).
    lessonpath.js     Concept tags + the ordered Learning Path (see dual-registration).
    runner.js         Pure test-runner: executes user code vs a problem's tests,
                      captures console output, builds/serializes trees.
    CodeEditor.svelte CodeMirror wrapper.
    format.js         Prettier-in-browser formatting.
    markdown.js       Tiny markdown renderer for statements/notes.
    ai.js             Optional multi-provider AI tutor adapter (browser-side keys).
.github/workflows/deploy.yml   GitHub Pages build+deploy on push to main.
vite.config.js        base:'./' so it works at /<repo>/ on Pages without config.
```

## Adding or editing problems

### Problem object shape (in `src/lib/problems.js`)

`PROBLEMS` is a single exported array. Each entry:

- `g`      — group/category label (drives the Topics sidebar; keep entries with the
             same `g` contiguous, since the sidebar groups by consecutive `g`).
- `fn`     — the function name the learner must define; the runner calls it by this
             exact name. Must be unique across the set.
- `sig`    — human-readable parameter signature shown in the UI (e.g. `"nums, target"`).
- `num`    — LeetCode problem number (0 if none); shown as a badge and searchable.
- `title`, `diff` (`"Easy"|"Medium"|"Hard"`), `url` (LeetCode link).
- `statement` — plain-English problem statement.
- `analogy`, `analogy2` — two `{t: title, b: body}` analogies (real-world + algorithmic).
- `walk`   — array of short step strings; revealed one at a time in the UI.
- `tests`  — array of `{a: [args...], e: expected}`. `a` is spread into the function.
- `sol`    — reference solution as a template-literal string (a full `function fn(...){}`).
- Optional flags:
  - `cmp:"u"`    — compare output order-insensitively (1-D: sort the array).
  - `cmp:"u2d"`  — order-insensitive for a 2-D array (sort inner arrays, then outer).
  - `tree:true`  — the runner converts `tests[i].a[0]` from a level-order array into a
                   binary-tree node (`{val,left,right}`) before calling `fn`.
  - `outTree:true` — the function returns a tree node; the runner serializes it back to
                   level-order arrays before comparing to `e`.
  - `note`   — extra markdown note shown under the statement (e.g. tree input format).

### DUAL-REGISTRATION CONVENTION (important)

Every problem must be registered in **two** files or the app breaks / omits it:

1. `src/lib/problems.js` — the problem object itself (content + tests + solution).
2. `src/lib/lessonpath.js` — **both**:
   - `PROBLEM_TAGS[fn]` — an array of concept tags. Every tag SHOULD exist as a key in
     `CONCEPT_LABEL` (used for the "what's new / already known" labels). Convention:
     leading tags are the shared/structural ideas the problem reuses; later tags include
     its signature (brand-new) concept.
   - `LESSON_PATH` — the ordered walk (array of `fn`s). Placement matters: each step is
     meant to reuse a concept from the previous step and introduce at least one new one.
     A step whose tags share nothing with the previous step is rendered as a new "module"
     (chapter break). Place a new problem next to conceptual siblings, not just appended.

`buildPathMeta()` derives per-step "known vs new vs shared" labels from tag order, so
tag choice and path position directly shape the learner-facing narrative.

### Consistency invariants (keep these true)

- Every `fn` in `PROBLEMS` appears exactly once in `PROBLEM_TAGS` and once in `LESSON_PATH`.
- `fn` names are unique; `LESSON_PATH` has no duplicates.
- Every problem's `sol` passes all of its own `tests` (see verification below).

## Verifying changes (no test framework; use the runner directly)

There's no unit-test harness — validate by running each solution through the real
runner in Node (ESM):

```js
// verify.mjs
import { PROBLEMS } from "./src/lib/problems.js";
import { runTests } from "./src/lib/runner.js";
import { PROBLEM_TAGS, LESSON_PATH } from "./src/lib/lessonpath.js";
for (const p of PROBLEMS) {
  const r = runTests(p, p.sol);
  if (r.pass !== r.total || r.error) console.log("FAIL", p.fn, r.pass+"/"+r.total, r.error);
}
const fns = new Set(PROBLEMS.map(p => p.fn));
console.log("untagged:", [...fns].filter(f => !PROBLEM_TAGS[f]));
console.log("unpathed:", [...fns].filter(f => !LESSON_PATH.includes(f)));
```

`node verify.mjs` — expect no FAIL lines and empty untagged/unpathed arrays.

## Run locally

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # static site -> dist/
npm run preview  # preview the production build
```

## Deploy workflow

Hosted on **GitHub Pages** via `.github/workflows/deploy.yml`, which builds and
publishes on every push to `main` (Settings -> Pages -> Source = GitHub Actions).

To ship: commit the edited files and push to `main`; the Action rebuilds and deploys.

```bash
git add -A && git commit -m "..." && git push
```

Notes for agents editing this repo from Cowork:
- The Windows "Find Job" mount can desync the Write/Edit file tools (truncation / NUL
  bytes) — prefer editing these files via shell/heredoc or a small Python script.
- Do git/npm operations from the WSL clone, not the mounted folder.
- Don't push automatically — hand the maintainer the git command to run themselves.
