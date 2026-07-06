<script>
  import { onMount, onDestroy, createEventDispatcher } from 'svelte';
  import { EditorView, basicSetup } from 'codemirror';
  import { keymap } from '@codemirror/view';
  import { indentWithTab } from '@codemirror/commands';
  import { javascript } from '@codemirror/lang-javascript';
  import { oneDark } from '@codemirror/theme-one-dark';
  import { EditorState, Compartment } from '@codemirror/state';

  export let value = '';
  export let readonly = false;
  export let lang = 'js'; // 'js' | 'ts'
  const dispatch = createEventDispatcher();
  let el, view;
  const langComp = new Compartment();
  const langExt = (l) => javascript({ typescript: l === 'ts' });

  export function getValue() { return view ? view.state.doc.toString() : value; }
  export function setValue(v) {
    if (view) view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: v } });
  }

  // Live-swap the language extension when `lang` changes (no editor rebuild).
  $: if (view) view.dispatch({ effects: langComp.reconfigure(langExt(lang)) });

  onMount(() => {
    const exts = [
      basicSetup,
      keymap.of([
        indentWithTab,
        { key: 'Mod-Enter', run: () => { dispatch('run'); return true; } },
        { key: 'Shift-Alt-f', run: () => { dispatch('format'); return true; } },
      ]),
      langComp.of(langExt(lang)),
      oneDark,
      EditorView.updateListener.of((u) => { if (u.docChanged) dispatch('change', u.state.doc.toString()); }),
    ];
    if (readonly) exts.push(EditorState.readOnly.of(true), EditorView.editable.of(false));
    view = new EditorView({ parent: el, state: EditorState.create({ doc: value, extensions: exts }) });
  });
  onDestroy(() => view && view.destroy());
</script>

<div class="cm" bind:this={el}></div>

<style>
  .cm { flex: 1; min-height: 0; min-width: 0; overflow: hidden; border-radius: 8px; border: 1px solid var(--border); }
  .cm :global(.cm-editor) { height: 100%; }
  /* both-axis scrolling: vertical always, horizontal when lines are long (no wrapping) */
  .cm :global(.cm-scroller) { overflow: auto; font-family: "SF Mono", Menlo, Consolas, monospace; font-size: 13px; }
  .cm :global(.cm-focused) { outline: none; }
</style>
