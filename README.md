# CodeSignal Trainer

A fast, in-browser coding-practice app built for the **Capital One CodeSignal General Coding Assessment (GCA)** — but it works as a general LeetCode-style drill trainer for anyone. Pick a problem, read the idea and worked examples, reason through two analogies and a step-by-step approach, write your solution in a real editor (JavaScript **or** TypeScript), and run it against test cases — all client-side, no account, no backend.

Built with **Svelte + Vite**, **CodeMirror 6**, **Prettier**, and the **TypeScript** compiler for in-browser transpilation. Deploys as a static site to GitHub Pages.

---

## ✨ Highlights

- **67 problems across 14 patterns** — arrays & strings, hash maps, two pointers, sliding window, stacks, matrix/2-D, backtracking, intervals, BFS/grid, trees, dynamic programming, binary search, graphs, plus easy warm-ups. Filter by Easy/Medium/Hard or search by name or number.

- **Two ways to navigate.** *Topics* groups problems by pattern. *Learning Path* is a concept-ordered walk where every step reuses an idea from the previous problem and introduces exactly one new concept — each problem shows what's **new** vs. what you **already know**, with natural chapter breaks when a fresh pattern begins.

- **Teach-you-first content.** Every problem has a plain-English statement, worked input/output examples, **two analogies** (one real-world, one algorithmic), and a step-by-step approach you reveal **one hint at a time** — so you can get unstuck without spoiling the whole solution.

- **Write in JavaScript or TypeScript.** A JS/TS toggle switches the editor's highlighting and formatter. TypeScript is transpiled in the browser (types stripped) before it runs, so typed solutions execute against the same tests.

- **"Redo without help" flags 🫣.** Peeked at a solution or leaned on the AI? Click the status dot next to any problem to flag it — your personal "come back and nail it cleanly" list, with a running count in the sidebar.

- **Timed mock mode ⏱** — a 70-minute, 4-question simulation of the real assessment, plus a 🎲 random-problem picker for quick drilling.

- **Optional AI tutor 🤖** — bring your own key for Google Gemini (free tier), Anthropic Claude, OpenAI, Groq, OpenRouter, or a local model (Ollama / LM Studio). It already sees the problem and your code. *Hint mode* nudges one step at a time (great for a no-AI assessment you're prepping for); *Chat mode* answers anything. Replies render as formatted markdown with code blocks.

- **Real editor niceties** — CodeMirror with JS/TS syntax highlighting, Tab-to-indent, `Ctrl/⌘+Enter` to run, `Shift+Alt+F` to format (Prettier), split-view "Show Solution," and a results/console panel that captures your `console.log` output per test case.

- **Everything saved locally** — your code, progress, solved checks, redo flags, and language/AI settings persist in your browser (`localStorage`). Resizable, collapsible panels; mobile-responsive; a replayable guided tour on first visit.

---

## 🔒 Security

This is a static site with no backend, so the relevant risk is client-side script injection. The app is hardened accordingly:

- **Sandboxed code execution.** Your solution runs inside a **Web Worker**, which by design has no access to the DOM, cookies, or `localStorage` — so code you run (even something pasted from elsewhere) **cannot read your stored AI keys**. The worker additionally strips its own network and escape-hatch globals (`fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `importScripts`, `sendBeacon`), and a **5-second timeout** terminates infinite loops instead of freezing the tab.

- **XSS-safe markdown.** AI responses are the only HTML that gets rendered, through a dependency-free renderer that escapes everything first and re-introduces only a safe subset (code, bold/italic, headings, lists, and `http(s)` links). Link URLs are quote-encoded so they can't break out of an attribute — no injected event handlers.

- **Strict Content-Security-Policy** on the production build (injected at build time so dev/HMR is untouched): inline scripts and inline event handlers are blocked (`script-src 'self' 'unsafe-eval'` — eval is needed only for the sandboxed runner), `object-src 'none'`, and **`connect-src` is pinned to the exact AI provider hosts plus localhost**, so the page can't phone home anywhere else.

Note: the CSP is a per-visitor network policy, not access control — the deployed site stays public and anyone can use it; each person brings and stores their own AI key in their own browser.

---

## 🚀 Run locally

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # static site -> dist/
npm run preview    # preview the production build (this is where the CSP is active)
```

The AI helper is optional; without a key, every other feature works offline. To use it, click **🤖 Ask AI**, pick a provider, and paste your key (a free Google Gemini key from AI Studio is the easiest start).

---

## ☁️ Deploy to GitHub Pages

1. Push the project to the `main` branch of a GitHub repo.
2. In the repo: **Settings → Pages → Build and deployment → Source → GitHub Actions**.
3. The included workflow (`.github/workflows/deploy.yml`) builds and publishes on every push to `main`.

The Vite `base` is `./` (relative paths), so it works at `https://<user>.github.io/<repo>/` with no extra config.

---

## ➕ Adding problems

All problem content lives in `src/lib/problems.js`. Each entry has: `g` (group/pattern), `fn` (function name to define), `sig` (parameter signature), `num` (LeetCode number), `title`, `diff`, `url`, `statement`, `analogy` and `analogy2` (`{t, b}`), `walk` (approach steps), `tests` (`{a: args, e: expected}`), `sol` (reference solution string), and optional flags: `cmp` (`"u"` unordered / `"u2d"` unordered-2D comparison), `tree`/`outTree` (binary-tree input/output harness), and `note`.

**Dual-registration:** a new problem must also be registered in `src/lib/lessonpath.js` — both in `PROBLEM_TAGS[fn]` (concept tags) and in the ordered `LESSON_PATH` array — or it won't appear in the Learning Path.

There's no test framework; validate by running every `sol` through `runTests` (from `runner.js`) in Node. See `CLAUDE.md` for the full architecture, conventions, and verification pattern.

---

## 🗂 Project structure

```
src/
  App.svelte            Main UI (sidebar, problem panel, editor, output, mock, tour)
  lib/
    problems.js         The problem set (content + tests + solutions)
    lessonpath.js       Concept tags + ordered Learning Path
    runner.js           Pure test runner (executes code, captures console, tree helpers)
    runner.worker.js    Sandboxed Web Worker that runs the runner off the main thread
    sandbox.js          Spawns the worker, enforces the run timeout
    transpile.js        Lazy-loads the TypeScript compiler to strip types
    CodeEditor.svelte   CodeMirror wrapper (JS/TS highlighting)
    format.js           Prettier-in-browser formatting
    markdown.js         XSS-safe markdown -> HTML for AI replies
    ai.js               Multi-provider AI adapter (Gemini/Claude/OpenAI-compat)
vite.config.js          Build config + production CSP injection
```

Built as a study aid for coding-assessment prep. Practice honestly — the redo flag is there for a reason. 🫣
