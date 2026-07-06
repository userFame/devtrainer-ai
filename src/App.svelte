<script>
  import { onMount, onDestroy, tick as nextTick } from 'svelte';
  import CodeEditor from './lib/CodeEditor.svelte';
  import { PROBLEMS } from './lib/problems.js';
  import { runSandboxed } from './lib/sandbox.js';
  import { formatCode } from './lib/format.js';
  import { tsToJs } from './lib/transpile.js';
  import { LESSON_PATH, PATH_INDEX, buildPathMeta } from './lib/lessonpath.js';
  import { askAI } from './lib/ai.js';
  import { renderMarkdown } from './lib/markdown.js';

  const LS = {
    get(k){ try { return JSON.parse(localStorage.getItem(k)); } catch(e){ return null; } },
    set(k,v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch(e){} },
  };

  let solved = LS.get('cst_solved') || {};
  let revisit = LS.get('cst_revisit') || {};   // fn -> true : "peeked / redo without help"
  let lang = LS.get('cst_lang') || 'js';       // 'js' | 'ts' — editor + run language
  let savedCode = LS.get('cst_code') || {};

  let idx = (() => { const v = LS.get('cst_idx'); return (typeof v === 'number' && v >= 0 && v < PROBLEMS.length) ? v : 0; })();
  let tab = 'idea';
  let revealed = 0;
  let search = '';
  let diff = 'All';
  let results = null;
  let logs = [];
  let outTab = 'results';
  let editor;
  let showingSolution = false;
  let stash = '';

  // Learning Path
  let navMode = LS.get('cst_navmode') || 'topics'; // 'topics' | 'path'
  let showKnown = false;
  $: LS.set('cst_navmode', navMode);
  $: LS.set('cst_lang', lang);
  const FN2IDX = {};
  PROBLEMS.forEach((pr, i) => (FN2IDX[pr.fn] = i));
  const PATH_META = buildPathMeta();
  const META_BY_FN = {};
  PATH_META.forEach((m) => (META_BY_FN[m.fn] = m));

  // timed mock state
  let mock = null;       // { qs:[idx], solved:{}, start, duration, ended, elapsed }
  let remaining = 0;
  let timer = null;

  // resizable / collapsible layout
  let navW = 300;
  let navHidden = (typeof window !== 'undefined' && window.innerWidth <= 820);
  let headH = 250;
  let outW = 380;
  let outHidden = LS.get('cst_outhidden') ?? true;
  let winW = (typeof window !== 'undefined' ? window.innerWidth : 1200);
  $: isMobile = winW <= 820;
  $: LS.set('cst_outhidden', outHidden);

  // AI helper (bring-your-own free Gemini key)
  const AI_MODELS = {
    gemini: ['gemini-2.5-flash-lite','gemini-2.5-flash','gemini-2.0-flash-lite','gemini-2.0-flash','gemini-2.5-pro'],
    claude: ['claude-haiku-4-5-20251001','claude-sonnet-5','claude-opus-4-8'],
    openai: ['gpt-4o-mini','gpt-4o','o4-mini'],
    groq: ['llama-3.3-70b-versatile','llama-3.1-8b-instant','openai/gpt-oss-120b','openai/gpt-oss-20b','qwen/qwen3-32b'],
    openrouter: ['deepseek/deepseek-r1:free','deepseek/deepseek-chat-v3-0324:free','meta-llama/llama-3.3-70b-instruct:free','qwen/qwen-2.5-72b-instruct:free','mistralai/mistral-7b-instruct:free'],
    custom: ['llama3.1','qwen2.5','mistral','phi3'],
  };
  const AI_PROVIDERS = {
    gemini:     { link:'https://aistudio.google.com/app/apikey', linkText:'Get a free key ↗', note:'Free tier from Google AI Studio, sent directly to Google.' },
    groq:       { link:'https://console.groq.com/keys', linkText:'Get a free Groq key ↗', note:'Free and very fast; runs open models (Llama, GPT-OSS, Qwen).' },
    openrouter: { link:'https://openrouter.ai/keys', linkText:'Get an OpenRouter key ↗', note:'Free \u0022:free\u0022 open models (DeepSeek, Llama, Qwen, Mistral) — one key, many models.' },
    claude:     { link:'https://console.anthropic.com/settings/keys', linkText:'Get an Anthropic key ↗', note:'Requires Anthropic credits (no free tier), sent directly to Anthropic.' },
    openai:     { link:'https://platform.openai.com/api-keys', linkText:'Get an OpenAI key ↗', note:'ChatGPT models — requires OpenAI credits, sent directly to OpenAI.' },
    custom:     { link:'https://ollama.com/download', linkText:'Get Ollama ↗', note:'Any OpenAI-compatible server. Local http servers only work when the trainer runs over http (dev) and the server allows this origin.' },
  };
  const aiDefaultModel = (prov) => (AI_MODELS[prov] || [])[0] || '';
  let aiProvider = LS.get('cst_ai_provider') || 'gemini';
  let aiKeys = LS.get('cst_ai_keys') || (LS.get('cst_ai_key') ? { gemini: LS.get('cst_ai_key') } : {});
  let aiModels = LS.get('cst_ai_models') || (LS.get('cst_ai_model') ? { gemini: LS.get('cst_ai_model') } : {});
  let aiCustomBase = LS.get('cst_ai_base') || 'http://localhost:11434/v1';
  let aiCustomBaseDraft = aiCustomBase;
  let aiModelSelect = '';
  $: providerModels = AI_MODELS[aiProviderDraft] || [];
  $: aiKey = aiKeys[aiProvider] || '';
  $: aiModel = aiModels[aiProvider] || aiDefaultModel(aiProvider);
  let aiProviderDraft = aiProvider;
  let aiKeyDraft = '';
  let aiModelDraft = '';
  let aiMode = 'hint';          // 'hint' | 'chat'
  let aiSetup = false;
  let aiInput = '';
  let aiBusy = false;
  let aiError = '';
  let aiChats = {};             // fn -> [{ role:'user'|'model', text }]
  let outBodyEl;
  let aiInputEl;
  $: aiHistory = aiChats[p.fn] || [];

  // Guided feature tour
  let tourStep = -1;
  let tourRect = null;
  let tourEl = null;
  let tourCardStyle = "";
  let showWelcome = false;
  const TOUR = [
    { title:"Welcome 👋", body:"A LeetCode-style trainer with 67 curated problems, a concept-ordered learning path, timed mocks, and an optional AI tutor. Here's a quick tour." },
    { sel:'[data-tour="path"]', nav:true, title:"🎓 Learning Path", body:"Flip the sidebar between Topics and a concept-ordered path. Each step reuses an idea from the previous problem and adds one new concept — every problem shows what's new vs. what you already know. Tap the ○ / ✅ dot beside any problem to flag it 🫣 for a no-help redo." },
    { sel:'[data-tour="diff"]', nav:true, title:"Difficulty & search", body:"Filter the list by Easy / Medium / Hard, or search by name or number. Works in both Topics and Learning Path views." },
    { sel:'[data-tour="mock"]', nav:false, title:"⏱ Timed Mock & 🎲 Random", body:"Timed Mock runs a 70-minute, 4-question simulation like the real assessment. Random jumps to a surprise problem for quick drilling." },
    { sel:'[data-tour="info"]', nav:false, title:"Idea, examples & approach", body:"Every problem has a plain-English statement, worked examples, two analogies, and a step-by-step approach you reveal one hint at a time — so you can get unstuck without spoiling it." },
    { sel:'[data-tour="run"]', nav:false, title:"Code, run & check", body:"Write your solution, then Run Tests to check every case. Format tidies your code and Show Solution reveals a reference answer side-by-side. Use the JS / TS toggle to write in TypeScript — it\u2019s transpiled to run. Ctrl/⌘+Enter runs." },
    { sel:'[data-tour="ai"]', nav:false, title:"🤖 AI helper", body:"An optional AI tutor (free Google Gemini key) that already sees the problem and your code. Hint mode nudges without spoiling; Chat mode answers anything." },
    { sel:'[data-tour="output"]', nav:false, title:"▤ Results & Console", body:"Results and console output open in a side panel that auto-pops when you run. Console logs are grouped per test, so you see which case printed what." },
    { title:"You're all set 🚀", body:"Your progress, code, and preferences save automatically in this browser. Click “❔ Tour” in the header to replay this anytime. Have fun!" },
  ];
  function startTour(){ showWelcome=false; tourStep=0; applyTour(); }
  function endTour(){ tourStep=-1; tourRect=null; tourEl=null; LS.set('cst_seen_tour', true); }
  function tourNext(){ if(tourStep < TOUR.length-1){ tourStep++; applyTour(); } else endTour(); }
  function tourPrev(){ if(tourStep>0){ tourStep--; applyTour(); } }
  async function applyTour(){
    const step = TOUR[tourStep];
    if(step.nav===true) navHidden=false;
    else if(step.nav===false && winW<=820) navHidden=true;
    await nextTick();
    const el = step.sel ? document.querySelector(step.sel) : null;
    if(el){ el.scrollIntoView({block:'center',inline:'nearest'}); await nextTick(); }
    tourEl = el; positionTourCard(el);
  }
  function positionTourCard(el){
    if(!el){ tourRect=null; tourCardStyle="top:50%;left:50%;transform:translate(-50%,-50%);width:340px"; return; }
    const r = el.getBoundingClientRect();
    tourRect = { top:r.top, left:r.left, width:r.width, height:r.height };
    const cw=340, ch=210, m=12;
    let top = r.bottom + m;
    if(top + ch > window.innerHeight) top = Math.max(m, r.top - ch - m);
    let left = r.left + r.width/2 - cw/2;
    left = Math.max(m, Math.min(left, window.innerWidth - cw - m));
    tourCardStyle = `top:${top}px;left:${left}px;width:${cw}px`;
  }
  function dismissWelcome(){ showWelcome=false; LS.set('cst_seen_tour', true); }
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  function drag(e, onMove){
    e.preventDefault();
    const sx = e.clientX, sy = e.clientY;
    const move = (ev) => onMove(ev.clientX - sx, ev.clientY - sy);
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); document.body.style.userSelect = ''; };
    document.body.style.userSelect = 'none';
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }
  function dragNav(e){ const s0 = navW; drag(e, (dx) => navW = clamp(s0 + dx, 190, 620)); }
  function dragHead(e){ const s0 = headH; drag(e, (_, dy) => headH = clamp(s0 + dy, 90, window.innerHeight * 0.62)); }
  function dragOut(e){ const s0 = outW; drag(e, (dx) => outW = clamp(s0 - dx, 240, window.innerWidth * 0.6)); }

  $: p = PROBLEMS[idx];
  $: stepMeta = META_BY_FN[p.fn] || null;
  $: stepNo = (PATH_INDEX[p.fn] ?? -1) + 1;
  $: LS.set('cst_idx', idx);
  $: mockPos = mock ? mock.qs.indexOf(idx) : -1;
  let solFormatted = '';
  $: if (showingSolution && p) formatSolution(p.sol);
  async function formatSolution(code){
    try { solFormatted = (await formatCode(code)).replace(/\n$/, ''); }
    catch { solFormatted = code; }
  }

  const starter = (pr) => `function ${pr.fn}(${pr.sig}) {\n  // your solution\n  \n}`;

  function matches(pr, d = diff, q = search){
    const okDiff = d === 'All' || pr.diff === d;
    const query = (q || '').trim().toLowerCase();
    const okQ = !query || pr.title.toLowerCase().includes(query) || String(pr.num).includes(query) || pr.g.toLowerCase().includes(query);
    return okDiff && okQ;
  }

  $: grouped = (() => {
    const out = [];
    let last = null;
    PROBLEMS.forEach((pr, i) => {
      if (!matches(pr, diff, search)) return;
      if (pr.g !== last) { out.push({ name: pr.g, items: [] }); last = pr.g; }
      out[out.length - 1].items.push({ pr, i });
    });
    return out;
  })();

  $: solvedCount = Object.values(solved).filter(Boolean).length;
  $: revisitCount = Object.values(revisit).filter(Boolean).length;
  function toggleRevisit(fn){
    const next = { ...revisit };
    if (next[fn]) delete next[fn]; else next[fn] = true;
    revisit = next; LS.set('cst_revisit', revisit);
  }

  $: pathList = PATH_META
    .map((m) => ({ m, i: FN2IDX[m.fn], pr: PROBLEMS[FN2IDX[m.fn]] }))
    .filter((x) => matches(x.pr, diff, search));

  function examples(pr){
    return pr.tests.slice(0, 3).map(t => ({
      input: t.a.map(x => JSON.stringify(x)).join(', '),
      output: JSON.stringify(t.e),
    }));
  }

  function load(i){
    idx = i; tab = 'idea'; revealed = 0; results = null; logs = [];
    showingSolution = false; stash = '';
    const code = (savedCode[PROBLEMS[i].fn] != null) ? savedCode[PROBLEMS[i].fn] : starter(PROBLEMS[i]);
    if (editor) editor.setValue(code);
    if (winW <= 820) navHidden = true;
  }

  function gotoStep(n){ if (n >= 0 && n < LESSON_PATH.length) load(FN2IDX[LESSON_PATH[n]]); }
  function nextLesson(){ gotoStep((PATH_INDEX[p.fn] ?? -1) + 1); }
  function prevLesson(){ gotoStep((PATH_INDEX[p.fn] ?? 0) - 1); }

  async function run(){
    if (!editor) return;
    const src = editor.getValue();
    savedCode = { ...savedCode, [p.fn]: src }; LS.set('cst_code', savedCode);
    let code = src;
    if (lang === 'ts') {
      try { code = await tsToJs(src); }
      catch(e){
        results = { cases: [], logs: [], pass: 0, total: p.tests.length, error: 'TypeScript compile error: ' + e.message };
        logs = ['\u26D4 TypeScript compile error: ' + e.message]; outTab = 'console'; outHidden = false;
        return;
      }
    }
    let r;
    try { r = await runSandboxed(p, code, 5000); }
    catch(e){
      results = { cases: [], logs: [], pass: 0, total: p.tests.length, error: e.message };
      logs = ['\u26D4 ' + e.message]; outTab = 'console'; outHidden = false;
      return;
    }
    results = r; logs = r.logs; outTab = 'results'; outHidden = false;
    if (r.pass === r.total && !r.error) {
      solved = { ...solved, [p.fn]: true }; LS.set('cst_solved', solved);
      if (mock && !mock.ended) mock = { ...mock, solved: { ...mock.solved, [p.fn]: true } };
    }
  }

  async function format(){
    if (!editor) return;
    const code = editor.getValue();
    try { const out = await formatCode(code, lang); editor.setValue(out.replace(/\n$/, '')); }
    catch(e){ logs = ['⛔ Format error: ' + e.message]; outTab = 'console'; outHidden = false; }
  }

  function openAI(){ outHidden = false; outTab = 'ai'; }
  function openKeyForm(){ aiProviderDraft = aiProvider; aiKeyDraft = aiKeys[aiProvider] || ''; aiModelDraft = aiModels[aiProvider] || aiDefaultModel(aiProvider); aiCustomBaseDraft = aiCustomBase; aiModelSelect = AI_MODELS[aiProviderDraft].includes(aiModelDraft) ? aiModelDraft : '__custom__'; aiSetup = true; }
  function onProviderDraft(){ aiKeyDraft = aiKeys[aiProviderDraft] || ''; aiModelDraft = aiModels[aiProviderDraft] || aiDefaultModel(aiProviderDraft); aiModelSelect = AI_MODELS[aiProviderDraft].includes(aiModelDraft) ? aiModelDraft : '__custom__'; }
  function onModelSelect(){ if (aiModelSelect !== '__custom__') aiModelDraft = aiModelSelect; }
  function saveAiKey(){
    aiProvider = aiProviderDraft;
    const k = (aiKeyDraft || '').trim();
    const m = (aiModelDraft || '').trim() || aiDefaultModel(aiProvider);
    aiKeys = { ...aiKeys, [aiProvider]: k };
    aiModels = { ...aiModels, [aiProvider]: m };
    if (aiProvider === 'custom'){ aiCustomBase = (aiCustomBaseDraft || '').trim() || 'http://localhost:11434/v1'; LS.set('cst_ai_base', aiCustomBase); }
    LS.set('cst_ai_provider', aiProvider); LS.set('cst_ai_keys', aiKeys); LS.set('cst_ai_models', aiModels);
    aiSetup = false; aiError = '';
  }
  function clearChat(){ aiChats = { ...aiChats, [p.fn]: [] }; aiError = ''; }
  function buildAiSys(){
    const code = editor ? editor.getValue() : '';
    const base = aiMode === 'hint'
      ? "You are a friendly coding tutor helping a student practice for a PROCTORED, no-AI coding assessment. Do NOT write the full solution or a complete working function. Give ONE small hint, nudge, or guiding question at a time — point at the next idea, data structure, pattern, or edge case. Keep replies under about 4 short sentences."
      : "You are a friendly, concise coding tutor. Help the student understand and solve this problem. You may explain approaches and show code snippets, or the full solution if they explicitly ask. Be clear and brief.";
    return base
      + "\n\nPROBLEM: " + p.title + "\n" + p.statement
      + "\nFunction: function " + p.fn + "(" + p.sig + ")"
      + "\nLanguage: " + (lang === 'ts' ? 'TypeScript' : 'JavaScript')
      + "\n\nStudent's current code:\n```" + lang + "\n" + code + "\n```";
  }
  async function scrollOut(){ await nextTick(); if (outBodyEl) outBodyEl.scrollTop = outBodyEl.scrollHeight; }
  async function sendAI(){
    const q = aiInput.trim();
    if (!q || aiBusy) return;
    if (!aiKey && aiProvider !== 'custom'){ openKeyForm(); return; }
    aiError = '';
    const hist = [ ...(aiChats[p.fn] || []), { role:'user', text:q } ];
    aiChats = { ...aiChats, [p.fn]: hist };
    aiInput = ''; aiBusy = true;
    if(aiInputEl){ aiInputEl.style.height=''; }
    await scrollOut();
    try {
      const reply = await askAI(aiProvider, aiKey, aiModel, buildAiSys(), hist, { baseUrl: aiCustomBase });
      aiChats = { ...aiChats, [p.fn]: [ ...hist, { role:'model', text:reply } ] };
    } catch(e){
      aiError = e.message || 'Request failed.';
    } finally {
      aiBusy = false;
      await scrollOut();
    }
  }
  function aiKeydown(e){ if (e.key === 'Enter' && !e.shiftKey){ e.preventDefault(); sendAI(); } }
  function aiAutosize(){ if(!aiInputEl) return; aiInputEl.style.height='auto'; aiInputEl.style.height=Math.min(aiInputEl.scrollHeight, 200)+'px'; }

  function reset(){
    editor.setValue(starter(p));
    const sc = { ...savedCode }; delete sc[p.fn]; savedCode = sc; LS.set('cst_code', savedCode);
    results = null; logs = []; showingSolution = false; stash = '';
  }

  function solution(){ showingSolution = !showingSolution; }

  function resetChecks(){
    if (confirm('Clear all solved check marks? Your saved code is kept.')) {
      solved = {}; LS.set('cst_solved', {});
      if (mock) mock = { ...mock, solved: {} };
    }
  }

  function randomProblem(){
    const pool = PROBLEMS.map((pr, i) => i).filter(i => matches(PROBLEMS[i]) && i !== idx);
    const src = pool.length ? pool : PROBLEMS.map((pr, i) => i).filter(i => i !== idx);
    if (src.length) load(src[Math.floor(Math.random() * src.length)]);
  }

  // ---- timed mock ----
  function shuffle(arr){ const a=[...arr]; for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];} return a; }
  function fmtTime(s){ const m=Math.floor(s/60), sec=s%60; return m + ':' + String(sec).padStart(2,'0'); }

  function startMock(){
    const easy = PROBLEMS.map((pr,i)=>({pr,i})).filter(x=>x.pr.diff==='Easy').map(x=>x.i);
    const hard = PROBLEMS.map((pr,i)=>({pr,i})).filter(x=>x.pr.diff!=='Easy').map(x=>x.i);
    const qs = [...shuffle(easy).slice(0,2), ...shuffle(hard).slice(0,2)];
    mock = { qs, solved:{}, start: Date.now(), duration: 4200, ended:false, elapsed:0 };
    remaining = mock.duration;
    clearInterval(timer);
    timer = setInterval(tick, 1000);
    load(qs[0]);
  }
  function tick(){
    if (!mock) return;
    const el = Math.floor((Date.now() - mock.start) / 1000);
    remaining = Math.max(0, mock.duration - el);
    if (remaining <= 0) endMock();
  }
  function endMock(){
    clearInterval(timer);
    if (mock) mock = { ...mock, ended:true, elapsed: Math.min(mock.duration, Math.floor((Date.now()-mock.start)/1000)) };
  }
  function closeMock(){ mock = null; }
  function mockGo(d){ const np = mockPos + d; if (np >= 0 && np < mock.qs.length) load(mock.qs[np]); }

  function keyHandler(e){
    if ((e.ctrlKey || e.metaKey) && (e.key === 'Enter' || e.keyCode === 13)) { e.preventDefault(); run(); }
  }

  const onResize = () => { winW = window.innerWidth; if(tourStep>=0) positionTourCard(tourEl); };
  onMount(() => {
    if (editor) editor.setValue((savedCode[p.fn] != null) ? savedCode[p.fn] : starter(p));
    window.addEventListener('keydown', keyHandler);
    window.addEventListener('resize', onResize);
    if(!LS.get('cst_seen_tour')) showWelcome = true;
  });
  onDestroy(() => { clearInterval(timer); window.removeEventListener('keydown', keyHandler); window.removeEventListener('resize', onResize); });
</script>

<div class="app">
  <header>
    <div class="brand">DevTrainer <span>AI</span></div>
    <div class="tagline">AI-guided coding practice</div>
    <button class="hbtn" on:click={randomProblem} title="Jump to a random problem">🎲 Random</button>
    <button class="hbtn mock" data-tour="mock" on:click={startMock} title="70-minute, 4-question timed mock">⏱ Timed Mock</button>
    <button class="hbtn" on:click={startTour} title="Show the feature tour">❔ Tour</button>
    <div class="prog">Solved {solvedCount} / {PROBLEMS.length}{#if revisitCount} · 🫣 {revisitCount} to redo{/if}</div>
  </header>

  {#if mock && !mock.ended}
    <div class="mockbar">
      <span class="mtime {remaining < 300 ? 'low' : ''}">⏱ {fmtTime(remaining)}</span>
      <span class="mlabel">Mock · Question {mockPos >= 0 ? mockPos + 1 : '–'} / {mock.qs.length}</span>
      <span class="dots">
        {#each mock.qs as q, i}
          <span class="dot {i===mockPos ? 'cur':''} {mock.solved[PROBLEMS[q].fn] ? 'ok':''}" on:click={() => load(q)} title={PROBLEMS[q].title}></span>
        {/each}
      </span>
      <button class="mbtn" on:click={() => mockGo(-1)} disabled={mockPos<=0}>‹ Prev</button>
      <button class="mbtn" on:click={() => mockGo(1)} disabled={mockPos<0 || mockPos>=mock.qs.length-1}>Next ›</button>
      <button class="mbtn end" on:click={endMock}>End Mock</button>
    </div>
  {/if}

  <div class="layout">
    {#if navHidden}
      <button class="shownav" on:click={() => navHidden = false} title="Show problem list">☰</button>
    {:else}
    <nav class="sidebar" style="width:{navW}px">
      <div class="filters">
        <div class="frow">
          <input class="search" placeholder="Search problems…" bind:value={search} />
          <button class="navhide" on:click={() => navHidden = true} title="Hide list">«</button>
        </div>
        <div class="modes">
          <button class="mode {navMode==='topics'?'on':''}" on:click={() => navMode='topics'}>📚 Topics</button>
          <button class="mode {navMode==='path'?'on':''}" data-tour="path" on:click={() => navMode='path'} title="Concept-ordered path: each step builds on the last">🎓 Learning Path</button>
        </div>
        <div class="chips" data-tour="diff">
          {#each ['All','Easy','Medium','Hard'] as d}
            <button class="chip {diff===d?'on':''}" on:click={() => diff = d}>{d}</button>
          {/each}
        </div>
        <button class="resetchk" on:click={resetChecks} title="Clear all solved check marks">↺ Reset all ✓</button>
      </div>
      {#if navMode==='path'}
        <div class="grp">🎓 Learning Path · {pathList.length} steps</div>
        {#each pathList as x}
          <div class="item pathitem {x.i===idx?'active':''}" role="button" tabindex="0" on:click={() => load(x.i)} on:keydown={(e) => (e.key==='Enter') && load(x.i)}>
            <span class="stepn">{x.m.index+1}</span>
            <span class="st {revisit[x.pr.fn] ? 'revisit' : ''}" role="button" tabindex="0"
                  title="Peeked? Click to flag this for a no-help redo"
                  on:click|stopPropagation={() => toggleRevisit(x.pr.fn)}
                  on:keydown|stopPropagation={(e) => (e.key==='Enter'||e.key===' ') && (e.preventDefault(), toggleRevisit(x.pr.fn))}>{revisit[x.pr.fn] ? '🫣' : (solved[x.pr.fn] ? '✅' : (x.m.isModuleStart ? '🚩' : '○'))}</span>
            <span class="nm">{x.pr.title}</span>
            <span class="df {x.pr.diff}">{x.pr.diff}</span>
          </div>
        {/each}
        {#if pathList.length === 0}<div class="empty">No matches.</div>{/if}
      {:else}
        {#each grouped as g}
          <div class="grp">{g.name}</div>
          {#each g.items as it}
            <div class="item {it.i===idx?'active':''}" role="button" tabindex="0" on:click={() => load(it.i)} on:keydown={(e) => (e.key==='Enter') && load(it.i)}>
              <span class="st {revisit[it.pr.fn] ? 'revisit' : ''}" role="button" tabindex="0"
                    title="Peeked? Click to flag this for a no-help redo"
                    on:click|stopPropagation={() => toggleRevisit(it.pr.fn)}
                    on:keydown|stopPropagation={(e) => (e.key==='Enter'||e.key===' ') && (e.preventDefault(), toggleRevisit(it.pr.fn))}>{revisit[it.pr.fn] ? '🫣' : (solved[it.pr.fn] ? '✅' : '○')}</span>
              <span class="num">{it.pr.num || '★'}</span>
              <span class="nm">{it.pr.title}</span>
              <span class="df {it.pr.diff}">{it.pr.diff}</span>
            </div>
          {/each}
        {/each}
        {#if grouped.length === 0}<div class="empty">No matches.</div>{/if}
      {/if}
    </nav>
    <div class="vgutter" on:pointerdown={dragNav}></div>
    {/if}

    <main class="main">
      <div class="phead" style="height:{headH}px">
        <h2>{p.num ? p.num + '. ' : ''}{p.title}</h2>
        <div class="meta">
          <span class="df {p.diff}">{p.diff}</span>
          <span class="grpname">{p.g}</span>
          <a href={p.url} target="_blank" rel="noopener">Open on LeetCode ↗</a>
        </div>
        {#if stepMeta}
          <div class="pathstrip">
            <div class="psrow">
              <span class="pschip step">🎓 Step {stepNo} / {LESSON_PATH.length}</span>
              {#if stepMeta.isModuleStart}
                <span class="pschip module">🚩 New module — a fresh pattern starts here</span>
              {:else if stepMeta.buildsOnPrev}
                <span class="pschip builds">↑ Builds on the last problem · reuses {stepMeta.sharedPrevLabels.join(', ')}</span>
              {/if}
              <span class="pspacer"></span>
              <button class="lessonbtn" on:click={prevLesson} disabled={stepNo<=1}>‹ Prev</button>
              <button class="lessonbtn next" on:click={nextLesson} disabled={stepNo>=LESSON_PATH.length}>Next lesson ›</button>
            </div>
            <div class="psrow">
              <span class="pskey new">New this step</span>
              {#each stepMeta.newLabels as l}<span class="pschip new">{l}</span>{/each}
            </div>
            {#if stepMeta.knownLabels.length}
              <div class="psrow">
                <span class="pskey">You already know</span>
                {#if showKnown}
                  {#each stepMeta.knownLabels as l}<span class="pschip known">{l}</span>{/each}
                  <button class="lessonbtn tiny" on:click={() => showKnown=false}>hide</button>
                {:else}
                  <span class="pschip known">{stepMeta.knownLabels.length} concepts carried in</span>
                  <button class="lessonbtn tiny" on:click={() => showKnown=true}>show</button>
                {/if}
              </div>
            {/if}
          </div>
        {/if}
        <div class="tabs" data-tour="info">
          <button class="tab {tab==='idea'?'on':''}" on:click={() => tab='idea'}>💡 Idea &amp; Examples</button>
          <button class="tab {tab==='hints'?'on':''}" on:click={() => tab='hints'}>🔑 Analogies &amp; Approach</button>
        </div>

        {#if tab==='idea'}
          <div class="pane">
            <p class="stmt">{p.statement}</p>
            {#if p.note}<p class="note">ℹ️ {p.note}</p>{/if}
            <div class="exs">
              {#each examples(p) as ex, i}
                <div class="ex">
                  <div class="exhd">Example {i+1}</div>
                  <div><span class="k">Input</span> <code>{ex.input}</code></div>
                  <div><span class="k">Output</span> <code>{ex.output}</code></div>
                </div>
              {/each}
            </div>
            <div class="analogy primary">
              <div class="at">🧠 {p.analogy.t}</div>
              <div>{p.analogy.b}</div>
            </div>
          </div>
        {:else}
          <div class="pane">
            <div class="analogy">
              <div class="at">Analogy 1 · {p.analogy.t}</div>
              <div>{p.analogy.b}</div>
            </div>
            <div class="analogy">
              <div class="at">Analogy 2 · {p.analogy2.t}</div>
              <div>{p.analogy2.b}</div>
            </div>
            <div class="walkhd">How to approach it</div>
            <ol class="walk">
              {#each p.walk.slice(0, revealed) as step}<li>{step}</li>{/each}
            </ol>
            {#if revealed < p.walk.length}
              <button class="reveal" on:click={() => revealed++}>
                {revealed===0 ? 'Reveal first step' : `Reveal step ${revealed+1} of ${p.walk.length}`}
              </button>
            {:else}
              <div class="muted">That's the full approach — now code it.</div>
            {/if}
          </div>
        {/if}
      </div>
      <div class="hgutter" on:pointerdown={dragHead}></div>
      <div class="editor-area">
        <div class="toolbar" data-tour="run">
          <button class="btn run" on:click={run}>▶ Run Tests</button>
          <button class="btn" on:click={format}>⌗ Format</button>
          <div class="langtoggle" title="Language for your solution (your code is transpiled to run)">
            <button class:on={lang==='js'} on:click={() => lang='js'}>JS</button>
            <button class:on={lang==='ts'} on:click={() => lang='ts'}>TS</button>
          </div>
          <button class="btn" on:click={reset}>↺ Reset</button>
          <button class="btn {showingSolution?'on':''}" on:click={solution}>{showingSolution ? '✕ Hide Solution' : '⇔ Show Solution'}</button>
          <button class="btn {outHidden ? '' : 'on'}" data-tour="output" on:click={() => outHidden = !outHidden} title="Show/hide results panel">▤ Output{#if results} ({results.pass}/{results.total}){/if}</button>
          <button class="btn ai" data-tour="ai" on:click={openAI} title="AI helper for this problem">🤖 Ask AI</button>
          <span class="kbd">Ctrl/⌘+Enter run · Shift+Alt+F format</span>
        </div>
        <div class="ed {showingSolution ? 'split' : ''}">
          <div class="edpane">
            <div class="edlabel">Your code</div>
            <CodeEditor bind:this={editor} lang={lang} on:run={run} on:format={format} />
          </div>
          {#if showingSolution}
            <div class="edpane">
              <div class="edlabel">Solution · read-only · ⌗ auto-formatted</div>
              {#key solFormatted}
                <CodeEditor value={solFormatted} readonly={true} />
              {/key}
            </div>
          {/if}
        </div>
      </div>
    </main>
    {#if !outHidden}
      <div class="vgutter outg" on:pointerdown={dragOut}></div>
      <aside class="output {isMobile ? 'sheet' : ''}" style={isMobile ? '' : `width:${outW}px`}>
        <div class="otabs">
          <button class="otab {outTab==='results'?'on':''}" on:click={() => outTab='results'}>Results{#if results} ({results.pass}/{results.total}){/if}</button>
          <button class="otab {outTab==='console'?'on':''}" on:click={() => outTab='console'}>Console{#if logs.length} ({logs.length}){/if}</button>
          <button class="otab {outTab==='ai'?'on':''}" on:click={() => outTab='ai'}>🤖 Helper</button>
          <span class="ospacer"></span>
          <button class="oclose" on:click={() => outHidden = true} title="Hide results panel">✕</button>
        </div>
        <div class="obody" bind:this={outBodyEl}>
          {#if outTab==='results'}
            {#if !results}
              <div class="muted">Run your code to see test results.</div>
            {:else}
              {#if results.error && results.pass===0}
                <div class="summary err">⚠ Error: {results.error}</div>
              {:else}
                <div class="summary {results.pass===results.total?'pass':'fail'}">
                  {results.pass===results.total ? '✓ All ' : '✗ '}{results.pass} / {results.total} tests passed{results.pass===results.total ? ' — nice!' : ''}
                </div>
              {/if}
              {#each results.cases as c}
                <div class="case">
                  <div class="r {c.ok?'ok':'no'}">{c.ok ? '✓ pass' : '✗ fail'}</div>
                  <div class="r"><span class="k">input</span>  {c.input.map(x=>JSON.stringify(x)).join(', ')}</div>
                  <div class="r"><span class="k">expect</span> {JSON.stringify(c.expected)}</div>
                  {#if c.err}<div class="r no"><span class="k">error</span>  {c.err}</div>
                  {:else}<div class="r {c.ok?'':'no'}"><span class="k">got</span>    {JSON.stringify(c.got)}</div>{/if}
                </div>
              {/each}
            {/if}
          {:else if outTab==='console'}
            {#if logs.length===0}
              <div class="muted">console.log output from your last run shows here.</div>
            {:else if results && results.cases.some(c => c.logs && c.logs.length)}
              {#each results.cases as c, i}
                {#if c.logs && c.logs.length}
                  <div class="logtest">
                    <span class="lt {c.ok?'ok':'no'}">{c.ok ? '✓' : '✗'} Test {i+1}</span>
                    <span class="lin">{c.input.map(x=>JSON.stringify(x)).join(', ')}</span>
                  </div>
                  {#each c.logs as line}<div class="logline">{line}</div>{/each}
                {/if}
              {/each}
            {:else}
              {#each logs as line}<div class="logline">{line}</div>{/each}
            {/if}
          {:else}
            {#if aiSetup || !aiKey}
              <div class="aisetup">
                <div class="aihd">🤖 AI helper</div>
                <label class="ailbl">Provider
                  <select class="aikey aisel" bind:value={aiProviderDraft} on:change={onProviderDraft}>
                    <option value="gemini">Google Gemini · free</option>
                    <option value="groq">Groq · free · open models</option>
                    <option value="openrouter">OpenRouter · free open models</option>
                    <option value="claude">Anthropic Claude · paid</option>
                    <option value="openai">OpenAI · ChatGPT · paid</option>
                    <option value="custom">Custom / Local (Ollama, LM Studio)</option>
                  </select>
                </label>
                <p class="aidesc">{AI_PROVIDERS[aiProviderDraft].note} Stored only in this browser.</p>
                <a class="ailink big" href={AI_PROVIDERS[aiProviderDraft].link} target="_blank" rel="noopener">{AI_PROVIDERS[aiProviderDraft].linkText}</a>
                {#if aiProviderDraft==='custom'}
                  <label class="ailbl">Base URL
                    <input class="aikey" placeholder="http://localhost:11434/v1" bind:value={aiCustomBaseDraft} />
                  </label>
                  <div class="ainote">
                    <b>Local Ollama setup</b>
                    <ol>
                      <li>Install Ollama, then pull a model: <code>ollama pull llama3.1</code></li>
                      <li>Let this page reach it — start Ollama with CORS allowed: <code>OLLAMA_ORIGINS=* ollama serve</code></li>
                      <li>Base URL stays <code>http://localhost:11434/v1</code>; leave the API key blank.</li>
                      <li><b>Important:</b> browsers block <b>https → http://localhost</b>, so a local model only works from the dev build (<code>npm run dev</code> → http://localhost:5173). The deployed https site can't reach localhost.</li>
                    </ol>
                    <a class="ailink" href="https://ollama.com/download" target="_blank" rel="noopener">Get Ollama ↗</a>
                  </div>
                {/if}
                <input class="aikey" type="password" autocomplete="off" placeholder={aiProviderDraft==='custom' ? 'API key (optional for local)' : 'API key'} bind:value={aiKeyDraft} />
                {#if providerModels.length}
                  <label class="ailbl">Model
                    <select class="aikey aisel" bind:value={aiModelSelect} on:change={onModelSelect}>
                      {#each providerModels as m}<option value={m}>{m}</option>{/each}
                      <option value="__custom__">Custom…</option>
                    </select>
                  </label>
                {/if}
                {#if !providerModels.length || aiModelSelect==='__custom__'}
                  <input class="aikey" placeholder="Model name (e.g. {aiDefaultModel(aiProviderDraft) || 'llama3.1'})" bind:value={aiModelDraft} />
                {/if}
                {#if aiProviderDraft==='gemini'}
                  <a class="ailink" href="https://aistudio.google.com/rate-limit" target="_blank" rel="noopener">Check your quota / rate limits ↗</a>
                {/if}
                <div class="airowbtns">
                  <button class="btn run" on:click={saveAiKey} disabled={aiProviderDraft!=='custom' && !aiKeyDraft.trim()}>Save</button>
                  {#if aiKey}<button class="btn" on:click={() => aiSetup=false}>Cancel</button>{/if}
                </div>
                {#if aiError}<div class="aimsg err">⛔ {aiError}</div>{/if}
              </div>
            {:else}
              <div class="aibar">
                <div class="aimodes">
                  <button class="aimode {aiMode==='hint'?'on':''}" on:click={() => aiMode='hint'} title="Nudges — won't give the full solution">💡 Hint</button>
                  <button class="aimode {aiMode==='chat'?'on':''}" on:click={() => aiMode='chat'} title="Answers anything">💬 Chat</button>
                </div>
                <span class="aiprovtag" title="Active provider · model">{aiProvider} · {aiModel}</span>
                <span class="ospacer"></span>
                <button class="ailink" on:click={clearChat} title="Clear this problem's chat">Clear</button>
                <button class="ailink" on:click={openKeyForm} title="Change key / model">⚙</button>
              </div>
              <div class="aichat">
                {#if aiHistory.length===0}
                  <div class="muted small">{aiMode==='hint' ? 'Ask for a hint on this problem — I will nudge you, not hand over the full answer.' : 'Ask anything about this problem.'}</div>
                {/if}
                {#each aiHistory as m}
                  {#if m.role === 'model'}
                    <div class="aimsg model md">{@html renderMarkdown(m.text)}</div>
                  {:else}
                    <div class="aimsg {m.role}">{m.text}</div>
                  {/if}
                {/each}
                {#if aiBusy}<div class="aimsg model busy">…thinking</div>{/if}
                {#if aiError}<div class="aimsg err">⛔ {aiError}</div>{/if}
              </div>
              <div class="airow">
                <textarea class="aiinput" rows="3" bind:this={aiInputEl} bind:value={aiInput} on:input={aiAutosize} on:keydown={aiKeydown} placeholder={aiMode==='hint' ? 'Ask for a hint…  (Enter to send, Shift+Enter = newline)' : 'Ask anything…  (Enter to send, Shift+Enter = newline)'}></textarea>
                <button class="btn run aisend" on:click={sendAI} disabled={aiBusy || !aiInput.trim()}>Send</button>
              </div>
            {/if}
          {/if}
        </div>
      </aside>
    {/if}
  </div>

  {#if mock && mock.ended}
    <div class="overlay" on:click|self={closeMock}>
      <div class="card">
        <h3>⏱ Mock complete</h3>
        {#if true}
          {@const done = mock.qs.filter(q => mock.solved[PROBLEMS[q].fn]).length}
          <p class="big">{done} / {mock.qs.length} solved · time used {fmtTime(mock.elapsed)}</p>
        {/if}
        <div class="qlist">
          {#each mock.qs as q, i}
            <div class="qrow" on:click={() => { load(q); }}>
              <span class="qi">{i+1}</span>
              <span class="qt">{PROBLEMS[q].title}</span>
              <span class="df {PROBLEMS[q].diff}">{PROBLEMS[q].diff}</span>
              <span class="qs">{mock.solved[PROBLEMS[q].fn] ? '✅' : '—'}</span>
            </div>
          {/each}
        </div>
        <div class="ca">
          <button class="btn run" on:click={startMock}>New Mock</button>
          <button class="btn" on:click={closeMock}>Close &amp; keep browsing</button>
        </div>
        <p class="muted small">Tip: click a question above to review it (your code is saved).</p>
      </div>
    </div>
  {/if}

  {#if showWelcome}
    <div class="overlay" on:click|self={dismissWelcome}>
      <div class="card">
        <h3>Welcome to DevTrainer AI 👋</h3>
        <p class="big">67 curated problems, a concept-ordered learning path, timed mocks, and an optional AI tutor — all running in your browser.</p>
        <p class="muted small">Peeked at a solution? Click the ○ / ✅ dot beside any problem to flag it 🫣 — your “come back and nail it without help” list.</p>
        <div class="ca">
          <button class="btn run" on:click={startTour}>Take the quick tour</button>
          <button class="btn" on:click={dismissWelcome}>Skip</button>
        </div>
      </div>
    </div>
  {/if}

  {#if tourStep>=0}
    <div class="tour">
      {#if tourRect}
        <div class="tourhole" style="top:{tourRect.top-6}px;left:{tourRect.left-6}px;width:{tourRect.width+12}px;height:{tourRect.height+12}px"></div>
      {:else}
        <div class="tourdim"></div>
      {/if}
      <div class="tourcard" style={tourCardStyle}>
        <div class="tct">{TOUR[tourStep].title}</div>
        <div class="tcb">{TOUR[tourStep].body}</div>
        <div class="tcf">
          <span class="tcn">{tourStep+1} / {TOUR.length}</span>
          <span class="ospacer"></span>
          <button class="lessonbtn" on:click={endTour}>Skip</button>
          {#if tourStep>0}<button class="lessonbtn" on:click={tourPrev}>Back</button>{/if}
          <button class="lessonbtn next" on:click={tourNext}>{tourStep===TOUR.length-1 ? 'Done' : 'Next ›'}</button>
        </div>
      </div>
    </div>
  {/if}
</div>

<style>
  .app{display:flex;flex-direction:column;height:100vh;overflow:hidden}
  header{display:flex;align-items:center;gap:12px;padding:9px 16px;background:var(--panel);border-bottom:1px solid var(--border);flex:0 0 auto}
  .brand{font-weight:700;font-size:15px}
  .brand span{color:var(--accent)}
  .tagline{color:var(--muted);font-size:12px}
  .hbtn{font-size:12px;border:1px solid var(--border);background:var(--panel2);color:var(--text);padding:6px 11px;border-radius:6px;cursor:pointer}
  .hbtn:hover{border-color:var(--accent)}
  .hbtn.mock{border-color:var(--purple);color:var(--purple)}
  .prog{margin-left:auto;color:var(--muted);font-size:12px}
  .mockbar{display:flex;align-items:center;gap:14px;padding:8px 16px;background:linear-gradient(90deg,rgba(181,140,255,.14),rgba(91,157,255,.10));border-bottom:1px solid var(--border);flex:0 0 auto}
  .mtime{font-variant-numeric:tabular-nums;font-weight:700;font-size:15px;color:var(--text)}
  .mtime.low{color:var(--red)}
  .mlabel{color:var(--muted);font-size:12px}
  .dots{display:flex;gap:6px}
  .dot{width:12px;height:12px;border-radius:50%;border:1px solid var(--border);background:var(--panel2);cursor:pointer}
  .dot.cur{border-color:var(--accent)}
  .dot.ok{background:var(--green);border-color:var(--green)}
  .mbtn{font-size:12px;border:1px solid var(--border);background:var(--panel2);color:var(--text);padding:5px 10px;border-radius:6px;cursor:pointer}
  .mbtn:hover:not(:disabled){border-color:var(--accent)}
  .mbtn:disabled{opacity:.4;cursor:default}
  .mbtn.end{margin-left:auto;border-color:var(--red);color:var(--red)}
  .layout{display:flex;flex:1 1 auto;min-height:0}
  .sidebar{flex:0 0 auto;background:var(--panel);border-right:1px solid var(--border);overflow-y:auto}
  .filters{position:sticky;top:0;background:var(--panel);padding:10px;border-bottom:1px solid var(--border);z-index:1}
  .search{width:100%;padding:7px 10px;border-radius:6px;border:1px solid var(--border);background:var(--panel2);color:var(--text);font-size:13px}
  .chips{display:flex;gap:5px;margin-top:8px}
  .chip{flex:1;font-size:11px;padding:5px 0;border-radius:6px;border:1px solid var(--border);background:transparent;color:var(--muted);cursor:pointer}
  .chip.on{background:var(--panel2);color:var(--text);border-color:var(--accent)}
  .grp{padding:10px 12px 4px;color:var(--muted);font-size:11px;letter-spacing:.07em;text-transform:uppercase}
  .item{display:flex;align-items:center;gap:8px;padding:7px 12px;cursor:pointer;font-size:13px;border-left:3px solid transparent}
  .item:hover{background:var(--panel2)}
  .item.active{background:var(--panel2);border-left-color:var(--accent)}
  .item .st{width:16px;flex:0 0 auto;text-align:center;line-height:1;cursor:pointer;border-radius:4px;transition:background .12s,transform .12s}
  .item .st:hover{background:var(--border);transform:scale(1.18)}
  .item .st.revisit{box-shadow:0 0 0 1px var(--accent) inset;background:color-mix(in srgb,var(--accent) 18%,transparent)}
  .item .num{color:var(--muted);width:32px;flex:0 0 auto}
  .item .nm{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .df{font-size:10px;padding:1px 6px;border-radius:10px}
  .df.Easy{color:var(--green);background:rgba(62,207,142,.12)}
  .df.Medium{color:var(--amber);background:rgba(255,180,84,.12)}
  .df.Hard{color:var(--red);background:rgba(255,107,107,.12)}
  .empty{padding:16px;color:var(--muted);font-size:13px}
  .main{flex:1 1 auto;display:flex;flex-direction:column;min-width:0;min-height:0;overflow:hidden}
  .phead{padding:14px 18px 0;border-bottom:1px solid var(--border);flex:0 0 auto;display:flex;flex-direction:column;overflow:hidden}
  .phead h2{margin:0 0 7px;font-size:17px}
  .meta{display:flex;gap:12px;align-items:center;font-size:12px;color:var(--muted);flex-wrap:wrap}
  .meta a{text-decoration:none}
  .meta a:hover{text-decoration:underline}
  .tabs{display:flex;gap:6px;margin-top:12px}
  .tab{font-size:12px;padding:6px 13px;border-radius:6px 6px 0 0;background:transparent;border:1px solid var(--border);border-bottom:none;color:var(--muted);cursor:pointer}
  .tab.on{background:var(--panel2);color:var(--text)}
  .pane{background:var(--panel2);border:1px solid var(--border);border-left:3px solid var(--accent);border-radius:0 8px 8px 8px;padding:12px 14px;font-size:13px;line-height:1.55;color:#cfd8ea;margin-bottom:12px;flex:1 1 auto;min-height:0;overflow-y:auto}
  .stmt{margin:0 0 10px;color:var(--text)}
  .note{margin:0 0 10px;color:var(--muted);font-size:12px}
  .exs{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px}
  .ex{background:var(--panel);border:1px solid var(--border);border-radius:6px;padding:8px 10px;min-width:200px;flex:1}
  .exhd{color:var(--muted);font-size:11px;margin-bottom:4px}
  .ex code{font-family:"SF Mono",Menlo,Consolas,monospace;color:#dbe6ff}
  .k{color:var(--muted);font-size:11px;display:inline-block;min-width:52px}
  .analogy{background:var(--panel);border:1px solid var(--border);border-radius:8px;padding:10px 12px;margin-bottom:8px}
  .analogy.primary{border-left:3px solid var(--purple)}
  .at{font-weight:600;color:var(--text);margin-bottom:3px}
  .walkhd{font-weight:600;color:var(--text);margin:12px 0 4px}
  .walk{margin:0 0 10px;padding-left:20px}
  .walk li{margin:5px 0}
  .reveal{font-size:12px;background:var(--panel);border:1px solid var(--border);color:var(--accent);padding:6px 12px;border-radius:6px;cursor:pointer}
  .reveal:hover{border-color:var(--accent)}
  .muted{color:var(--muted)}
  .small{font-size:12px}
  .editor-area{flex:1 1 auto;display:flex;flex-direction:column;min-height:120px;padding:12px 18px 0}
  .toolbar{display:flex;gap:8px;align-items:center;margin-bottom:8px;flex-wrap:wrap;flex:0 0 auto}
  .btn{font-size:13px;border:1px solid var(--border);background:var(--panel2);color:var(--text);padding:7px 13px;border-radius:6px;cursor:pointer}
  .btn:hover{border-color:var(--accent)}
  .btn.run{background:var(--accent);border-color:var(--accent);color:#04101f;font-weight:600}
  .langtoggle{display:inline-flex;border:1px solid var(--border);border-radius:6px;overflow:hidden}
  .langtoggle button{font-size:12px;font-weight:600;padding:7px 11px;border:0;background:var(--panel2);color:var(--muted);cursor:pointer}
  .langtoggle button.on{background:var(--accent);color:#04101f}
  .btn.on{border-color:var(--purple);color:var(--purple)}
  .kbd{margin-left:auto;color:var(--muted);font-size:11px}
  .ed{flex:1 1 auto;min-height:0;margin-bottom:12px;display:flex;gap:10px}
  .vgutter{flex:0 0 auto;width:6px;cursor:col-resize;background:transparent}
  .vgutter:hover{background:rgba(91,157,255,.3)}
  .hgutter{flex:0 0 auto;height:6px;cursor:row-resize;background:transparent}
  .hgutter:hover{background:rgba(91,157,255,.3)}
  .frow{display:flex;gap:6px}
  .navhide{flex:0 0 auto;width:30px;border:1px solid var(--border);background:var(--panel2);color:var(--muted);border-radius:6px;cursor:pointer}
  .navhide:hover{border-color:var(--accent);color:var(--text)}
  .shownav{flex:0 0 auto;width:34px;background:var(--panel);border:none;border-right:1px solid var(--border);color:var(--muted);cursor:pointer;font-size:16px}
  .shownav:hover{color:var(--text);background:var(--panel2)}
  @media (max-width:1024px){ .ed.split{flex-direction:column} }
  .edpane{flex:1;min-width:0;min-height:0;display:flex;flex-direction:column}
  .edlabel{font-size:11px;color:var(--muted);margin-bottom:4px;flex:0 0 auto}
  .resetchk{width:100%;margin-top:8px;font-size:11px;padding:5px 0;border-radius:6px;border:1px solid var(--border);background:transparent;color:var(--muted);cursor:pointer}
  .resetchk:hover{border-color:var(--red);color:var(--red)}
  .output{flex:0 0 auto;display:flex;flex-direction:column;border-left:1px solid var(--border);min-height:0;min-width:0;background:var(--panel);overflow:hidden}
  .otabs{display:flex;align-items:center;gap:2px;padding:6px 12px 0;flex:0 0 auto}
  .ospacer{flex:1 1 auto}
  .oclose{border:1px solid var(--border);background:var(--panel2);color:var(--muted);border-radius:6px;cursor:pointer;padding:2px 9px;font-size:12px}
  .oclose:hover{border-color:var(--red);color:var(--red)}
  .otab{font-size:12px;padding:6px 12px;border-radius:6px 6px 0 0;border:1px solid var(--border);border-bottom:none;background:transparent;color:var(--muted);cursor:pointer}
  .otab.on{background:var(--panel2);color:var(--text)}
  .obody{overflow-y:auto;padding:10px 14px 16px;flex:1 1 auto;min-height:0}
  .summary{font-size:13px;font-weight:600;margin-bottom:8px;padding:8px 12px;border-radius:6px}
  .summary.pass{background:rgba(62,207,142,.14);color:var(--green)}
  .summary.fail{background:rgba(255,107,107,.14);color:var(--red)}
  .summary.err{background:rgba(255,180,84,.14);color:var(--amber)}
  .case{font-family:"SF Mono",Menlo,Consolas,monospace;font-size:12px;border:1px solid var(--border);border-radius:6px;padding:8px 10px;margin-bottom:6px;background:var(--panel);white-space:pre-wrap;word-break:break-word}
  .case .r{margin:2px 0}
  .case .ok{color:var(--green)} .case .no{color:var(--red)}
  .logtest{display:flex;align-items:center;gap:8px;margin:10px 0 4px;padding-bottom:3px;border-bottom:1px solid rgba(255,255,255,.08)}
  .logtest:first-child{margin-top:0}
  .lt{font-size:11px;font-weight:700}
  .lt.ok{color:var(--green)} .lt.no{color:var(--red)}
  .lin{font-family:"SF Mono",Menlo,Consolas,monospace;font-size:11px;color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .logline{font-family:"SF Mono",Menlo,Consolas,monospace;font-size:12px;padding:2px 0;border-bottom:1px solid rgba(255,255,255,.04);white-space:pre-wrap;word-break:break-word}
  .overlay{position:fixed;inset:0;background:rgba(6,9,15,.66);display:flex;align-items:center;justify-content:center;z-index:50}
  .card{background:var(--panel);border:1px solid var(--border);border-radius:12px;padding:22px 24px;width:min(460px,92vw)}
  .card h3{margin:0 0 6px}
  .big{font-size:15px;color:var(--text);margin:0 0 14px}
  .qlist{display:flex;flex-direction:column;gap:5px;margin-bottom:16px}
  .qrow{display:flex;align-items:center;gap:10px;padding:8px 10px;border:1px solid var(--border);border-radius:6px;cursor:pointer;font-size:13px}
  .qrow:hover{border-color:var(--accent)}
  .qi{color:var(--muted);width:16px}
  .qt{flex:1}
  .ca{display:flex;gap:8px;margin-bottom:8px}

  /* Learning Path */
  .modes{display:flex;gap:5px;margin-top:8px}
  .mode{flex:1;font-size:11px;padding:6px 0;border-radius:6px;border:1px solid var(--border);background:transparent;color:var(--muted);cursor:pointer}
  .mode.on{background:var(--panel2);color:var(--text);border-color:var(--purple)}
  .pathitem .stepn{width:24px;flex:0 0 auto;color:var(--muted);font-size:11px;font-variant-numeric:tabular-nums;text-align:right}
  .pathstrip{margin-top:10px;background:linear-gradient(90deg,rgba(181,140,255,.10),rgba(91,157,255,.07));border:1px solid var(--border);border-left:3px solid var(--purple);border-radius:6px;padding:8px 10px;display:flex;flex-direction:column;gap:6px;flex:0 0 auto}
  .psrow{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
  .pskey{font-size:11px;color:var(--muted);min-width:96px}
  .pskey.new{color:var(--green)}
  .pspacer{flex:1 1 auto}
  .pschip{font-size:11px;padding:2px 8px;border-radius:10px;border:1px solid var(--border);background:var(--panel2);color:var(--text)}
  .pschip.step{border-color:var(--purple);color:var(--purple)}
  .pschip.new{border-color:var(--green);color:var(--green);background:rgba(62,207,142,.10)}
  .pschip.known{color:var(--muted)}
  .pschip.builds{border-color:var(--accent);color:var(--accent);background:transparent}
  .pschip.module{border-color:var(--amber);color:var(--amber);background:rgba(255,180,84,.10)}
  .lessonbtn{font-size:11px;border:1px solid var(--border);background:var(--panel2);color:var(--text);padding:4px 9px;border-radius:6px;cursor:pointer}
  .lessonbtn:hover:not(:disabled){border-color:var(--accent)}
  .lessonbtn:disabled{opacity:.4;cursor:default}
  .lessonbtn.next{border-color:var(--purple);color:var(--purple)}
  .lessonbtn.tiny{padding:1px 7px;font-size:10px}
  /* AI helper */
  .btn.ai{border-color:var(--purple);color:var(--purple)}
  .aisetup{display:flex;flex-direction:column;gap:8px;max-width:420px}
  .aihd{font-weight:700;font-size:13px}
  .aidesc{margin:0;font-size:12px;color:var(--muted);line-height:1.5}
  .ailink{font-size:11px;border:1px solid var(--border);background:var(--panel2);color:var(--muted);border-radius:6px;cursor:pointer;padding:3px 8px;text-decoration:none}
  .ailink:hover{border-color:var(--accent);color:var(--text)}
  .ailink.big{align-self:flex-start;color:var(--accent);padding:6px 12px;font-size:12px}
  .aikey{width:100%;padding:8px 10px;border-radius:6px;border:1px solid var(--border);background:var(--panel2);color:var(--text);font-size:13px;font-family:"SF Mono",Menlo,Consolas,monospace}
  .ailbl{display:flex;flex-direction:column;gap:4px;font-size:11px;color:var(--muted)}
  .ainote{font-size:11px;color:var(--muted);background:var(--panel);border:1px solid var(--border);border-radius:8px;padding:9px 11px;line-height:1.5}
  .ainote b{color:var(--text)}
  .ainote ol{margin:6px 0 8px;padding-left:18px}
  .ainote li{margin:4px 0}
  .ainote code{font-family:"SF Mono",Menlo,Consolas,monospace;background:var(--panel2);padding:1px 5px;border-radius:4px;color:#dbe6ff;font-size:11px}
  .aisel{font-family:inherit;cursor:pointer}
  .airowbtns{display:flex;gap:8px}
  .aibar{display:flex;align-items:center;gap:6px;margin-bottom:8px;position:sticky;top:0;background:var(--panel);padding-bottom:6px;z-index:1}
  .aimodes{display:flex;gap:4px}
  .aimode{font-size:11px;padding:4px 10px;border-radius:14px;border:1px solid var(--border);background:transparent;color:var(--muted);cursor:pointer}
  .aimode.on{border-color:var(--purple);color:var(--purple);background:rgba(181,140,255,.10)}
  .aiprovtag{font-size:10px;color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:160px}
  .aichat{display:flex;flex-direction:column;gap:8px;padding-bottom:8px}
  .aimsg{font-size:13px;line-height:1.5;padding:8px 11px;border-radius:10px;max-width:92%;white-space:pre-wrap;word-break:break-word}
  .aimsg.user{align-self:flex-end;background:var(--accent);color:#04101f;border-bottom-right-radius:3px}
  .aimsg.model{align-self:flex-start;background:var(--panel2);border:1px solid var(--border);color:#cfd8ea;border-bottom-left-radius:3px}
  .aimsg.busy{color:var(--muted);font-style:italic}
  .aimsg.err{align-self:stretch;background:rgba(255,107,107,.12);color:var(--red);border:1px solid rgba(255,107,107,.3)}
  .aimsg.md :global(p){margin:0 0 8px}
  .aimsg.md :global(p:last-child){margin-bottom:0}
  .aimsg.md :global(ul),.aimsg.md :global(ol){margin:6px 0;padding-left:20px}
  .aimsg.md :global(li){margin:2px 0}
  .aimsg.md :global(code){font-family:"SF Mono",Menlo,Consolas,monospace;font-size:12px;background:rgba(0,0,0,.28);padding:1px 5px;border-radius:4px}
  .aimsg.md :global(.md-pre){background:#0b1220;border:1px solid var(--border);border-radius:8px;padding:10px 12px;overflow-x:auto;margin:8px 0}
  .aimsg.md :global(.md-pre code){background:none;padding:0;font-size:12px;line-height:1.5;white-space:pre}
  .aimsg.md :global(a){color:var(--accent)}
  .aimsg.md :global(h1),.aimsg.md :global(h2),.aimsg.md :global(h3),.aimsg.md :global(h4){margin:8px 0 4px;font-size:13px}
  .aimsg.md :global(blockquote){margin:6px 0;padding-left:10px;border-left:3px solid var(--border);color:var(--muted)}
  .aimsg.md :global(hr){border:none;border-top:1px solid var(--border);margin:8px 0}
  .airow{position:sticky;bottom:0;display:flex;gap:6px;align-items:flex-end;background:var(--panel);padding-top:8px}
  .aiinput{flex:1 1 auto;resize:vertical;min-height:72px;max-height:200px;overflow-y:auto;line-height:1.5;padding:9px 11px;border-radius:8px;border:1px solid var(--border);background:var(--panel2);color:var(--text);font-size:13px;font-family:inherit}
  .aiinput:focus{outline:none;border-color:var(--purple)}
  .aisend{flex:0 0 auto;align-self:stretch}

  /* Guided tour */
  .tour{position:fixed;inset:0;z-index:99}
  .tourdim{position:fixed;inset:0;background:rgba(6,9,15,.72)}
  .tourhole{position:fixed;border-radius:8px;box-shadow:0 0 0 9999px rgba(6,9,15,.72);border:2px solid var(--accent);pointer-events:none;z-index:100;transition:top .2s ease,left .2s ease,width .2s ease,height .2s ease}
  .tourcard{position:fixed;z-index:101;background:var(--panel);border:1px solid var(--purple);border-radius:12px;padding:14px 16px;box-shadow:0 12px 40px rgba(0,0,0,.5);max-width:calc(100vw - 24px)}
  .tct{font-weight:700;font-size:14px;margin-bottom:6px}
  .tcb{font-size:13px;color:#cfd8ea;line-height:1.55;margin-bottom:12px}
  .tcf{display:flex;align-items:center;gap:6px}
  .tcn{font-size:11px;color:var(--muted)}

  /* ---- Mobile / small screens ---- */
  @media (max-width:820px){
    header{flex-wrap:wrap;gap:8px;padding:8px 12px}
    .tagline{display:none}
    .prog{margin-left:auto}
    .mockbar{flex-wrap:wrap;gap:8px 12px;padding:8px 12px}
    .mbtn.end{margin-left:0}
    .sidebar{position:fixed;top:0;left:0;height:100dvh;width:86vw !important;max-width:340px;z-index:60;box-shadow:0 0 40px rgba(0,0,0,.6)}
    .vgutter,.hgutter{display:none}
    .phead{height:auto !important;max-height:50vh;padding:12px 14px 0}
    .editor-area{padding:10px 14px 0}
    .kbd{display:none}
    .toolbar{gap:6px}
    .btn{padding:7px 11px;font-size:12px}
    .ed{flex-direction:column}
    .edpane{min-height:220px}
    .output.sheet{position:fixed;inset:0;width:100vw !important;height:100dvh;z-index:70;border-left:none}
    .otabs{padding:12px 14px 0}
    .pschip.builds{white-space:normal}
    .shownav{position:fixed;left:14px;bottom:16px;top:auto;width:auto;height:auto;padding:11px 16px;border:1px solid var(--border);border-radius:24px;background:var(--accent);color:#04101f;font-weight:700;font-size:15px;box-shadow:0 4px 16px rgba(0,0,0,.4);z-index:50}
  }
</style>
