// Minimal browser-side helper for Google Gemini (free tier via Google AI Studio).
// The user's API key is passed in the x-goog-api-key header and never stored by us
// beyond the caller's localStorage. Works from a static site (Gemini allows CORS).

export async function askGemini(key, model, system, history) {
  if (!key) throw new Error('No API key set.');
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const contents = history.map((m) => ({
    role: m.role === 'model' ? 'model' : 'user',
    parts: [{ text: m.text }],
  }));
  const body = {
    system_instruction: { parts: [{ text: system }] },
    contents,
    generationConfig: { temperature: 0.6, maxOutputTokens: 900 },
  };
  let res;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify(body),
    });
  } catch (e) {
    throw new Error('Network error reaching Gemini. Check your connection.');
  }
  if (!res.ok) {
    let msg = 'HTTP ' + res.status;
    try {
      const j = await res.json();
      msg = (j && j.error && j.error.message) ? j.error.message : msg;
    } catch (e) {}
    if (res.status === 400 && /API key/i.test(msg)) msg = 'Invalid API key.';
    if (res.status === 404) msg = `Model "${model}" not found for this key. Try another model name.`;
    if (res.status === 429) msg = 'Rate/quota limit (429). Google says: ' + msg;
    throw new Error(msg);
  }
  const j = await res.json();
  const cand = j && j.candidates && j.candidates[0];
  const text = cand && cand.content && cand.content.parts
    ? cand.content.parts.map((p) => p.text || '').join('')
    : '';
  if (!text) {
    if (cand && cand.finishReason === 'SAFETY') throw new Error('Response blocked by safety filter.');
    if (j && j.promptFeedback && j.promptFeedback.blockReason) throw new Error('Blocked: ' + j.promptFeedback.blockReason);
    throw new Error('Empty response from Gemini.');
  }
  return text.trim();
}


// ---- Anthropic Claude (browser-side, BYO key — no free tier) ----
export async function askClaude(key, model, system, history) {
  if (!key) throw new Error('No API key set.');
  const messages = history.map((m) => ({
    role: m.role === 'model' ? 'assistant' : 'user',
    content: m.text,
  }));
  let res;
  try {
    res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({ model, max_tokens: 900, system, messages }),
    });
  } catch (e) {
    throw new Error('Network error reaching Claude. Check your connection.');
  }
  if (!res.ok) {
    let msg = 'HTTP ' + res.status;
    try { const j = await res.json(); msg = (j && j.error && j.error.message) ? j.error.message : msg; } catch (e) {}
    if (res.status === 401) msg = 'Invalid Anthropic API key.';
    if (res.status === 400 && /model/i.test(msg)) msg = `Model "${model}" not available for this key.`;
    if (res.status === 429) msg = 'Rate/credit limit (429). Anthropic says: ' + msg;
    throw new Error(msg);
  }
  const j = await res.json();
  const text = (j && Array.isArray(j.content))
    ? j.content.filter((b) => b.type === 'text').map((b) => b.text).join('')
    : '';
  if (!text) {
    if (j && j.stop_reason === 'refusal') throw new Error('Claude declined to answer that.');
    throw new Error('Empty response from Claude.');
  }
  return text.trim();
}


// ---- OpenAI-compatible adapter (OpenAI/ChatGPT, Groq, OpenRouter, local Ollama/LM Studio) ----
export async function askOpenAICompat(baseUrl, key, model, system, history) {
  if (!baseUrl) throw new Error('No base URL set for this provider.');
  const base = baseUrl.replace(/\/+$/, '');
  const messages = [{ role: 'system', content: system }].concat(
    history.map((m) => ({ role: m.role === 'model' ? 'assistant' : 'user', content: m.text }))
  );
  const headers = { 'content-type': 'application/json' };
  if (key) headers['authorization'] = 'Bearer ' + key;   // local runners may not need a key
  let res;
  try {
    res = await fetch(base + '/chat/completions', {
      method: 'POST',
      headers,
      body: JSON.stringify({ model, max_tokens: 900, messages }),
    });
  } catch (e) {
    throw new Error('Network/CORS error reaching ' + base + '. (Local models over http need the trainer run over http, and the server must allow this origin.)');
  }
  if (!res.ok) {
    let msg = 'HTTP ' + res.status;
    try { const j = await res.json(); msg = (j && j.error && (j.error.message || j.error)) || msg; } catch (e) {}
    if (res.status === 401) msg = 'Invalid API key.';
    if (res.status === 404) msg = `Model "${model}" not found at this endpoint.`;
    if (res.status === 429) msg = 'Rate/quota limit (429): ' + msg;
    throw new Error(typeof msg === 'string' ? msg : JSON.stringify(msg));
  }
  const j = await res.json();
  const text = j && j.choices && j.choices[0] && j.choices[0].message ? j.choices[0].message.content : '';
  if (!text) throw new Error('Empty response from ' + base + '.');
  return typeof text === 'string' ? text.trim() : String(text);
}

const OPENAI_COMPAT_BASES = {
  openai: 'https://api.openai.com/v1',
  groq: 'https://api.groq.com/openai/v1',
  openrouter: 'https://openrouter.ai/api/v1',
};

// ---- unified dispatcher ----
export async function askAI(provider, key, model, system, history, opts) {
  opts = opts || {};
  if (provider === 'claude') return askClaude(key, model, system, history);
  if (provider === 'gemini') return askGemini(key, model, system, history);
  if (provider === 'custom') return askOpenAICompat(opts.baseUrl, key, model, system, history);
  const base = OPENAI_COMPAT_BASES[provider];
  if (base) return askOpenAICompat(base, key, model, system, history);
  return askGemini(key, model, system, history);
}
