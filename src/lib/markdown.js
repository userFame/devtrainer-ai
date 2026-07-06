// Tiny, dependency-free, XSS-safe Markdown -> HTML.
// Escapes all HTML first, then re-introduces a safe subset:
// fenced code blocks, inline code, bold, italic, http(s) links,
// headings, unordered/ordered lists, blockquotes, horizontal rules.

const esc = (s) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function inline(s) {
  return s
    .split(/(`[^`]+`)/g)
    .map((p) => {
      if (p.length > 1 && p[0] === '`' && p[p.length - 1] === '`')
        return '<code>' + p.slice(1, -1) + '</code>';
      p = p.replace(
        /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
        (m, t, u) => '<a href="' + u.replace(/"/g, '%22').replace(/'/g, '%27') + '" target="_blank" rel="noopener noreferrer">' + t + '</a>'
      );
      p = p.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
      p = p.replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
      return p;
    })
    .join('');
}

export function renderMarkdown(src) {
  const source = String(src == null ? '' : src).replace(/\u0000/g, '');
  const blocks = [];
  let text = source.replace(/```[\w+-]*\n?([\s\S]*?)```/g, (m, code) => {
    blocks.push('<pre class="md-pre"><code>' + esc(code.replace(/\n+$/, '')) + '</code></pre>');
    return '\n\u0000B' + (blocks.length - 1) + '\u0000\n';
  });
  text = esc(text);
  const out = [];
  let list = null;
  const closeList = () => { if (list) { out.push('</' + list + '>'); list = null; } };
  for (const raw of text.split('\n')) {
    const line = raw.replace(/\s+$/, '');
    let m;
    if ((m = line.match(/^\u0000B(\d+)\u0000$/))) { closeList(); out.push(blocks[+m[1]]); continue; }
    if (!line.trim()) { closeList(); continue; }
    if ((m = line.match(/^(#{1,6})\s+(.*)$/))) { closeList(); const l = m[1].length; out.push('<h' + l + '>' + inline(m[2]) + '</h' + l + '>'); continue; }
    if (/^(---|\*\*\*|___)\s*$/.test(line)) { closeList(); out.push('<hr>'); continue; }
    if ((m = line.match(/^>\s?(.*)$/))) { closeList(); out.push('<blockquote>' + inline(m[1]) + '</blockquote>'); continue; }
    if ((m = line.match(/^\s*[-*+]\s+(.*)$/))) { if (list !== 'ul') { closeList(); out.push('<ul>'); list = 'ul'; } out.push('<li>' + inline(m[1]) + '</li>'); continue; }
    if ((m = line.match(/^\s*\d+[.)]\s+(.*)$/))) { if (list !== 'ol') { closeList(); out.push('<ol>'); list = 'ol'; } out.push('<li>' + inline(m[1]) + '</li>'); continue; }
    closeList();
    out.push('<p>' + inline(line) + '</p>');
  }
  closeList();
  return out.join('\n');
}
