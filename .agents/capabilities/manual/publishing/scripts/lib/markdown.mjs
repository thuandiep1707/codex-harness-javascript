// Markdown subset parser for manual chapters. Zero dependencies.
// Blocks: front matter, headings (#..###), paragraphs, lists (nested, with continuation
// paragraphs), fenced code, tables (with "Bảng:" caption), standalone images (figures),
// GitHub alerts (> [!NOTE] ...), plain blockquotes, <!-- pagebreak -->.
// A list item may contain indented blocks (fences, tables, alerts, figures); they render inside the item.
// HTML comments (placeholders such as <!-- shot S06-1 -->) are dropped wherever they appear, outside fences.

export function parseFrontMatter(src) {
  const m = src.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) return { meta: {}, body: src };
  const meta = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (kv) meta[kv[1]] = kv[2].replace(/^["']|["']$/g, "").replace(/\s+#.*$/, "");
  }
  return { meta, body: src.slice(m[0].length) };
}

const IMAGE_LINE = /^!\[([^\]]*)\]\(\s*([^)\s]+)(?:\s+"([^"]*)")?\s*\)\s*$/;
const LIST_ITEM = /^(\s*)([-*]|\d+\.)\s+(.*)$/;
const TABLE_SEP = /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/;

const splitRow = (line) =>
  line.trim().replace(/^\|/, "").replace(/\|$/, "").split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|"));

/** Remove HTML comments outside fenced code; keep <!-- pagebreak -->. Lines left empty by a removal are dropped. */
export function stripComments(body) {
  const MARK = "\u0000";
  const parts = body.replace(/\r\n/g, "\n").split(/(^[ \t]*```[^\n]*\n[\s\S]*?^[ \t]*```[ \t]*$)/m);
  return parts
    .map((part, idx) => {
      if (idx % 2 === 1) return part; // fenced code
      const marked = part.replace(/[ \t]*<!--(?!\s*pagebreak\s*-->)[\s\S]*?-->/g, MARK);
      if (!marked.includes(MARK)) return part;
      return marked
        .split("\n")
        .filter((l) => !(l.includes(MARK) && l.replaceAll(MARK, "").trim() === ""))
        .map((l) => l.replaceAll(MARK, "").replace(/[ \t]+$/, ""))
        .join("\n");
    })
    .join("");
}

const NESTED_BLOCK = /^(```|>|\||!\[|(?:Bảng|Table):)/;
const indentOf = (l) => l.match(/^\s*/)[0].replace(/\t/g, "    ").length;

export function parseBlocks(body) {
  const lines = stripComments(body).split("\n");
  const blocks = [];
  let i = 0;
  let pendingTableCaption = null;

  const isBlank = (l) => l === undefined || /^\s*$/.test(l);
  const startsBlock = (l) =>
    /^#{1,6}\s/.test(l) || /^```/.test(l) || /^>/.test(l) || LIST_ITEM.test(l) || /^\s*\|/.test(l) || IMAGE_LINE.test(l) || /^<!--/.test(l);

  while (i < lines.length) {
    const line = lines[i];
    if (isBlank(line)) { i += 1; continue; }

    if (/^<!--\s*pagebreak\s*-->/.test(line)) { blocks.push({ type: "pagebreak" }); i += 1; continue; }
    if (/^<!--/.test(line)) { while (i < lines.length && !lines[i].includes("-->")) i += 1; i += 1; continue; }

    const h = line.match(/^(#{1,6})\s+(.*?)\s*#*\s*$/);
    if (h) { blocks.push({ type: "heading", level: h[1].length, text: h[2] }); i += 1; continue; }

    const fence = line.match(/^```\s*([\w-]*)\s*(?:title="([^"]*)")?/);
    if (fence) {
      const code = [];
      i += 1;
      while (i < lines.length && !/^```/.test(lines[i])) { code.push(lines[i]); i += 1; }
      i += 1;
      blocks.push({ type: "code", lang: fence[1] || "", title: fence[2] || "", lines: code });
      continue;
    }

    const cap = line.match(/^(?:Bảng|Table):\s*(.+)$/);
    if (cap) {
      let j = i + 1;
      while (j < lines.length && isBlank(lines[j])) j += 1;
      if (/^\s*\|/.test(lines[j] || "")) { pendingTableCaption = cap[1].trim(); i = j; continue; }
    }

    if (/^\s*\|/.test(line) && TABLE_SEP.test(lines[i + 1] || "")) {
      const header = splitRow(line);
      i += 2;
      const rows = [];
      while (i < lines.length && /^\s*\|/.test(lines[i])) { rows.push(splitRow(lines[i])); i += 1; }
      blocks.push({ type: "table", header, rows, caption: pendingTableCaption });
      pendingTableCaption = null;
      continue;
    }

    const img = line.match(IMAGE_LINE);
    if (img) { blocks.push({ type: "figure", alt: img[1], src: img[2], caption: img[3] || img[1] }); i += 1; continue; }

    if (/^>/.test(line)) {
      const inner = [];
      while (i < lines.length && /^>/.test(lines[i])) { inner.push(lines[i].replace(/^>\s?/, "")); i += 1; }
      const alert = (inner[0] || "").match(/^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*$/i);
      const content = alert ? inner.slice(1) : inner;
      const kind = alert ? alert[1].toLowerCase().replace("important", "note") : "quote";
      blocks.push({ type: "callout", kind, blocks: parseBlocks(content.join("\n")) });
      continue;
    }

    if (LIST_ITEM.test(line)) {
      // Collect the list region: items, indented continuations, single blank lines inside.
      const items = [];
      while (i < lines.length) {
        const l = lines[i];
        const m = l.match(LIST_ITEM);
        const last = items[items.length - 1];
        if (m) {
          // An ordered list keeps the author's first number, so steps can continue after a heading ("5." under a new ###).
          items.push({ indent: m[1].replace(/\t/g, "    ").length, ordered: /\d/.test(m[2]), start: parseInt(m[2], 10) || 1, text: m[3], children: [] });
          i += 1;
        } else if (!isBlank(l) && /^\s{2,}\S/.test(l) && last && NESTED_BLOCK.test(l.trim())) {
          // Indented block inside the item: collect it, dedent, parse recursively.
          const ind = indentOf(l);
          const sub = [];
          let inFence = false;
          while (i < lines.length) {
            const s = lines[i];
            if (/^\s*```/.test(s)) inFence = !inFence;
            else if (!inFence) {
              if (isBlank(s)) {
                const next = lines.slice(i + 1).find((x) => !isBlank(x));
                if (next === undefined || indentOf(next) < ind || (LIST_ITEM.test(next) && indentOf(next) <= last.indent)) break;
              } else if (indentOf(s) < ind) break;
            }
            sub.push(s.replace(new RegExp(`^[ \\t]{0,${ind}}`), ""));
            i += 1;
          }
          last.children.push(...parseBlocks(sub.join("\n")));
        } else if (!isBlank(l) && /^\s{2,}\S/.test(l) && last) {
          const t = l.trim();
          const prev = last.children[last.children.length - 1];
          if (last.children.length || isBlank(lines[i - 1]) || /^(Kết quả|Result):/.test(t)) {
            if (prev?.type === "listpara" && !isBlank(lines[i - 1]) && !/^(Kết quả|Result):/.test(t)) prev.text += ` ${t}`;
            else last.children.push({ type: "listpara", text: t });
          } else last.text += ` ${t}`;
          i += 1;
        } else if (isBlank(l)) {
          // Blank lines (one or more) stay inside the list when the list continues after them.
          let j = i;
          while (j < lines.length && isBlank(lines[j])) j += 1;
          const next = lines[j] || "";
          if (!(LIST_ITEM.test(next) || /^\s{2,}\S/.test(next))) break;
          i = j;
        } else break;
      }
      const base = Math.min(...items.map((it) => it.indent));
      const levels = [...new Set(items.map((it) => it.indent))].sort((a, b) => a - b);
      blocks.push({
        type: "list",
        items: items.map((it) => ({ ...it, level: Math.min(levels.indexOf(it.indent), 2), base })),
      });
      continue;
    }

    const para = [line.trim()];
    i += 1;
    while (i < lines.length && !isBlank(lines[i]) && !startsBlock(lines[i])) { para.push(lines[i].trim()); i += 1; }
    blocks.push({ type: "paragraph", text: para.join(" ") });
  }
  return blocks;
}

const INLINE = /(\*\*(?:[^*]|\*(?!\*))+\*\*|`[^`]+`|\[[^\]]+\]\([^)\s]+\)|(?<![\w*])\*[^*\s][^*]*\*(?![\w*])|(?<!\w)_[^_\s][^_]*_(?!\w))/;

/** Inline Markdown -> runs [{text, bold, italic, code, href}]. */
export function parseInline(text, fmt = {}) {
  const runs = [];
  let rest = text;
  while (rest.length) {
    const m = rest.match(INLINE);
    if (!m) { runs.push({ ...fmt, text: unescape(rest) }); break; }
    if (m.index > 0) runs.push({ ...fmt, text: unescape(rest.slice(0, m.index)) });
    const tok = m[0];
    if (tok.startsWith("**")) runs.push(...parseInline(tok.slice(2, -2), { ...fmt, bold: true }));
    else if (tok.startsWith("`")) runs.push({ ...fmt, code: true, text: tok.slice(1, -1) });
    else if (tok.startsWith("[")) {
      const lm = tok.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
      runs.push(...parseInline(lm[1], { ...fmt, href: lm[2] }));
    } else runs.push(...parseInline(tok.slice(1, -1), { ...fmt, italic: true }));
    rest = rest.slice(m.index + tok.length);
  }
  return runs.filter((r) => r.text !== "");
}

const unescape = (s) => s.replace(/\\([\\`*_{}[\]()#+\-.!|])/g, "$1");
