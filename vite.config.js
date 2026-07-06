import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

// Strict Content-Security-Policy, injected into the built index.html only
// (dev is left alone so Vite's HMR / websocket / eval tooling keeps working).
// 'unsafe-eval' is required because the sandboxed worker runs learner code via
// new Function; inline scripts and inline event handlers stay BLOCKED, so the
// XSS surface is still closed. (frame-ancestors omitted: it's ignored in a
// <meta> CSP and GitHub Pages can't send headers; not needed for this app.)
// connect-src is pinned to the known AI provider hosts + localhost.
const CSP = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "form-action 'self'",
  "script-src 'self' 'unsafe-eval'",
  "worker-src 'self' blob:",
  "child-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  // Pinned to the AI providers ai.js actually calls, plus localhost for local
  // models. A custom CLOUD endpoint outside this list is intentionally blocked.
  "connect-src 'self' https://generativelanguage.googleapis.com https://api.anthropic.com https://api.openai.com https://api.groq.com https://openrouter.ai http://localhost:* http://127.0.0.1:*",
].join('; ');

function cspPlugin() {
  return {
    name: 'inject-csp',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler() {
        return [{
          tag: 'meta',
          attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP },
          injectTo: 'head-prepend',
        }];
      },
    },
  };
}

export default defineConfig({ base: './', plugins: [svelte(), cspPlugin()] });
