// OOXML (.docx) writer for manuals. Zero dependencies.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createZip, gradientPng, imageSize } from "./zip.mjs";
import { parseBlocks, parseFrontMatter, parseInline } from "./markdown.mjs";

const NS =
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ' +
  'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
  'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" ' +
  'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
  'xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';

/** ISO date (YYYY-MM-DD) -> dd/mm/yyyy; other strings unchanged. */
export const formatDate = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(String(d)) ? String(d).split("-").reverse().join("/") : String(d ?? ""));
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const hex = (c) => c.replace("#", "").toUpperCase();
const half = (pt) => Math.round(pt * 2); // half-points
const CM = 567; // twips per cm
const EMU_CM = 360000;

// Markdown inline -> plain text for TOC / figure-list entries: drops code ticks and emphasis markers, keeps
// underscores inside identifiers (node_repl, <YOUR_API_KEY>).
function plainText(t) {
  return String(t)
    .replace(/`([^`]*)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/(^|[^\w*])\*([^*\s][^*]*)\*(?![\w*])/g, "$1$2")
    .replace(/(^|[^\w])_([^_\s][^_]*)_(?!\w)/g, "$1$2");
}

export class DocxBuilder {
  constructor({ brand, brandDir, fonts, manual, warn }) {
    this.brand = brand;
    this.brandDir = brandDir;
    this.fonts = fonts; // {heading, body, mono, embedded: [{family, style, data}]}
    this.manual = manual;
    this.warn = warn;
    this.rels = [];
    this.media = [];
    this.body = [];
    this.bookmarkId = 1;
    this.drawingId = 1;
    this.numbering = []; // ordered list instances
    this.contentWidthCm = (brand.page.size === "Letter" ? 21.59 : 21) - 2 * brand.page.marginCm;
  }

  rel(type, target, external = false) {
    const id = `rId${this.rels.length + 10}`;
    this.rels.push({ id, type, target, external });
    return id;
  }

  addImage(buf, name) {
    const { width, height, ext } = imageSize(buf);
    const file = `image${this.media.length + 1}.${ext === "jpeg" ? "jpg" : "png"}`;
    this.media.push({ file, buf });
    const id = this.rel("http://schemas.openxmlformats.org/officeDocument/2006/relationships/image", `media/${file}`);
    return { id, width, height, name };
  }

  drawing(img, widthCm) {
    const cx = Math.round(widthCm * EMU_CM);
    const cy = Math.round((cx * img.height) / img.width);
    const n = this.drawingId++;
    return (
      `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/>` +
      `<wp:docPr id="${n}" name="${esc(img.name)}" descr="${esc(img.name)}"/>` +
      `<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic>` +
      `<pic:nvPicPr><pic:cNvPr id="${n}" name="${esc(img.name)}"/><pic:cNvPicPr/></pic:nvPicPr>` +
      `<pic:blipFill><a:blip r:embed="${img.id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>` +
      `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>` +
      `</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`
    );
  }

  // ---------- runs and paragraphs ----------
  run(text, o = {}) {
    const rpr = [];
    if (o.style) rpr.push(`<w:rStyle w:val="${o.style}"/>`);
    if (o.font) rpr.push(`<w:rFonts w:ascii="${esc(o.font)}" w:hAnsi="${esc(o.font)}" w:cs="${esc(o.font)}"/>`);
    if (o.bold) rpr.push("<w:b/>");
    if (o.italic) rpr.push("<w:i/>");
    if (o.color) rpr.push(`<w:color w:val="${hex(o.color)}"/>`);
    if (o.size) rpr.push(`<w:sz w:val="${half(o.size)}"/>`);
    const parts = String(text).split("\n");
    const t = parts.map((p, i) => (i ? "<w:br/>" : "") + `<w:t xml:space="preserve">${esc(p)}</w:t>`).join("");
    return `<w:r>${rpr.length ? `<w:rPr>${rpr.join("")}</w:rPr>` : ""}${t}</w:r>`;
  }

  inline(text, base = {}) {
    return parseInline(text)
      .map((r) => {
        const o = { ...base, bold: base.bold || r.bold, italic: base.italic || r.italic };
        if (r.code) o.style = "InlineCode";
        if (r.href) {
          const url = this.resolveLink(r.href);
          if (url) {
            const id = this.rel("http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink", url, true);
            return `<w:hyperlink r:id="${id}">${this.run(r.text, { ...o, style: r.code ? "InlineCode" : "Hyperlink" })}</w:hyperlink>`;
          }
        }
        return this.run(r.text, o);
      })
      .join("");
  }

  resolveLink(href) {
    if (/^(https?:|mailto:)/.test(href)) return href;
    if (/^#/.test(href) || /^(\.\/)?\d{2}-[\w-]+\.md(#.*)?$/.test(href)) return null; // reference to another chapter
    const repo = this.manual.repository;
    if (repo?.url) return `${repo.url.replace(/\/$/, "")}/blob/${repo.ref || "main"}/${href.replace(/^\.?\//, "")}`;
    return null;
  }

  p(content, o = {}) {
    const ppr = [];
    if (o.style) ppr.push(`<w:pStyle w:val="${o.style}"/>`);
    if (o.keepNext) ppr.push("<w:keepNext/>");
    if (o.pageBreakBefore) ppr.push("<w:pageBreakBefore/>");
    if (o.numId) ppr.push(`<w:numPr><w:ilvl w:val="${o.ilvl || 0}"/><w:numId w:val="${o.numId}"/></w:numPr>`);
    if (o.spacing) ppr.push(`<w:spacing ${o.spacing}/>`);
    if (o.ind) ppr.push(`<w:ind ${o.ind}/>`);
    if (o.align) ppr.push(`<w:jc w:val="${o.align}"/>`);
    if (o.shading) ppr.push(`<w:shd w:val="clear" w:color="auto" w:fill="${hex(o.shading)}"/>`);
    return `<w:p>${ppr.length ? `<w:pPr>${ppr.join("")}</w:pPr>` : ""}${content}</w:p>`;
  }

  field(instr, placeholder = "") {
    return (
      `<w:r><w:fldChar w:fldCharType="begin" w:dirty="true"/></w:r><w:r><w:instrText xml:space="preserve"> ${esc(instr)} </w:instrText></w:r>` +
      `<w:r><w:fldChar w:fldCharType="separate"/></w:r>${placeholder ? this.run(placeholder) : ""}<w:r><w:fldChar w:fldCharType="end"/></w:r>`
    );
  }

  bookmarkNamed(name, content) {
    const id = this.bookmarkId++;
    return `<w:bookmarkStart w:id="${id}" w:name="${name}"/>${content}<w:bookmarkEnd w:id="${id}"/>`;
  }

  bookmark(content) {
    const id = this.bookmarkId++;
    return `<w:bookmarkStart w:id="${id}" w:name="_Ref${id}"/>${content}<w:bookmarkEnd w:id="${id}"/>`;
  }

  // ---------- tables ----------
  /** Width and indent for a block table; this.indent (twips) is set while rendering blocks nested in a list item. */
  blockBox() {
    const ind = this.indent || 0;
    return { total: Math.round(this.contentWidthCm * CM) - ind, tblInd: ind ? `<w:tblInd w:w="${ind}" w:type="dxa"/>` : "" };
  }

  /** Paragraph indent option for top-level paragraphs of a nested block. */
  indentOpt() {
    return this.indent ? { ind: `w:left="${this.indent}"` } : {};
  }

  table(rows, { widths, header = true, headerFill, headerColor, borders = true, cellMargin = 100 } = {}) {
    const { total, tblInd } = this.blockBox();
    const cols = rows[0].length;
    const w = widths || Array(cols).fill(1);
    const sum = w.reduce((a, b) => a + b, 0);
    const tw = w.map((x) => Math.round((x / sum) * total));
    const b = this.brand.colors.border;
    const bord = borders
      ? `<w:tblBorders>${["top", "left", "bottom", "right", "insideH", "insideV"].map((s) => `<w:${s} w:val="single" w:sz="4" w:space="0" w:color="${hex(b)}"/>`).join("")}</w:tblBorders>`
      : "";
    let xml = `<w:tbl><w:tblPr><w:tblW w:w="${total}" w:type="dxa"/>${tblInd}${bord}<w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="60" w:type="dxa"/><w:left w:w="${cellMargin}" w:type="dxa"/><w:bottom w:w="60" w:type="dxa"/><w:right w:w="${cellMargin}" w:type="dxa"/></w:tblCellMar></w:tblPr>`;
    xml += `<w:tblGrid>${tw.map((x) => `<w:gridCol w:w="${x}"/>`).join("")}</w:tblGrid>`;
    rows.forEach((row, ri) => {
      const isHead = header && ri === 0;
      xml += `<w:tr>${isHead ? "<w:trPr><w:tblHeader/><w:cantSplit/></w:trPr>" : "<w:trPr><w:cantSplit/></w:trPr>"}`;
      row.forEach((cell, ci) => {
        const fill = isHead ? headerFill || this.brand.colors.tableHeaderBg : null;
        const tcpr = `<w:tcPr><w:tcW w:w="${tw[ci]}" w:type="dxa"/>${fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${hex(fill)}"/>` : ""}</w:tcPr>`;
        const content = Array.isArray(cell)
          ? cell.join("")
          : this.p(this.inline(cell, isHead ? { bold: true, color: headerColor } : {}), { style: "TableText" });
        xml += `<w:tc>${tcpr}${content}</w:tc>`;
      });
      xml += "</w:tr>";
    });
    return `${xml}</w:tbl>`;
  }

  boxed(paragraphs, { fill, leftColor, leftSize = 24 }) {
    const { total, tblInd } = this.blockBox();
    const left = leftColor ? `<w:left w:val="single" w:sz="${leftSize}" w:space="0" w:color="${hex(leftColor)}"/>` : "";
    return (
      `<w:tbl><w:tblPr><w:tblW w:w="${total}" w:type="dxa"/>${tblInd}<w:tblBorders>${left}</w:tblBorders><w:tblLayout w:type="fixed"/>` +
      `<w:tblCellMar><w:top w:w="100" w:type="dxa"/><w:left w:w="200" w:type="dxa"/><w:bottom w:w="100" w:type="dxa"/><w:right w:w="200" w:type="dxa"/></w:tblCellMar></w:tblPr>` +
      `<w:tblGrid><w:gridCol w:w="${total}"/></w:tblGrid><w:tr><w:trPr><w:cantSplit/></w:trPr><w:tc><w:tcPr><w:tcW w:w="${total}" w:type="dxa"/>` +
      `<w:shd w:val="clear" w:color="auto" w:fill="${hex(fill)}"/></w:tcPr>${paragraphs.join("")}</w:tc></w:tr></w:tbl>` +
      this.p("", { style: "Spacer" })
    );
  }

  // ---------- numbering ----------
  newList(ordered, start = 1, level = 0) {
    const numId = this.numbering.length + 3; // 1 = bullets, 2 = decimal base
    this.numbering.push({ numId, abstract: ordered ? 2 : 1, start, level });
    return numId;
  }

  // ---------- chapters ----------
  // Heading numbering by file role (ctx.role):
  //   classic  — flat manifest: "#" = "N. Title" (Heading1), "##" = "N.M" (Heading2), "###" unnumbered.
  //   chapter  — opener of a grouped chapter: "#" = "Chương N — Title" (Heading1); its "##"/"###" are unnumbered (Heading4, not in TOC).
  //   section  — file inside a grouped chapter: "#" = "N.S" (Heading2), "##" = "N.S.M" (Heading3), "###" = "N.S.M.K" (Heading4).
  //   plain    — unnumbered file (opening, appendix): "#" Heading1, "##" Heading2, "###" Heading4, no numbers.
  renderHeading(b, ctx) {
    const out = [];
    const clean = plainText;
    const head = (style, prefix, level, { pageBreak = false, meta = false } = {}) => {
      if (level) ctx.headings?.push({ level, text: `${prefix}${clean(b.text)}` });
      const text = (prefix ? this.run(prefix) : "") + this.inline(b.text);
      out.push(this.p(pageBreak ? this.bookmark(text) : text, { style, pageBreakBefore: pageBreak }));
      if (meta && ctx.metaLine) out.push(this.p(this.inline(ctx.metaLine), { style: "ChapterInfo" }));
    };
    const n = ctx.chapter;
    if (ctx.role === "chapter") {
      if (b.level === 1) head("Heading1", `Chương ${n} — `, 1, { pageBreak: true, meta: true });
      else head("Heading4", "", 0);
    } else if (ctx.role === "section") {
      const s = ctx.section;
      if (b.level === 1) { ctx.h2 = 0; head("Heading2", `${n}.${s} `, 2, { pageBreak: true, meta: true }); }
      else if (b.level === 2) { ctx.h2 += 1; ctx.h3 = 0; head("Heading3", `${n}.${s}.${ctx.h2} `, 3); }
      else { ctx.h3 += 1; head("Heading4", `${n}.${s}.${ctx.h2}.${ctx.h3} `, 0); }
    } else if (ctx.role === "plain") {
      if (b.level === 1) head("Heading1", "", 1, { pageBreak: true, meta: true });
      else if (b.level === 2) head("Heading2", "", 2);
      else head("Heading4", "", 0);
    } else {
      if (b.level === 1) { ctx.h2 = 0; head("Heading1", `${n}. `, 1, { pageBreak: true, meta: true }); }
      else if (b.level === 2) { ctx.h2 += 1; head("Heading2", `${n}.${ctx.h2} `, 2); }
      else head(b.level === 3 ? "Heading3" : "Heading4", "", 0);
    }
    return out;
  }

  // "Hình 3.2" / "Bảng A.1" / "Hình 4": numbered per chapter; counters are shared by all files of a grouped chapter.
  captionNo(ctx, kind) {
    ctx.count[kind] += 1;
    return ctx.label ? `${ctx.label}.${ctx.count[kind]}` : `${ctx.count[kind]}`;
  }

  renderBlocks(blocks, ctx) {
    const out = [];
    for (const [i, b] of blocks.entries()) {
      switch (b.type) {
        case "heading": {
          out.push(...this.renderHeading(b, ctx));
          break;
        }
        case "paragraph": {
          // A lead-in (ends with ":" or short after a heading) stays on the page of the block it introduces.
          const next = blocks[i + 1];
          const leadIn = next && next.type !== "paragraph" && next.type !== "heading" &&
            (/:[*_\s]*$/.test(b.text) || (blocks[i - 1]?.type === "heading" && b.text.length <= 160));
          out.push(this.p(this.inline(b.text), { style: "BodyText", keepNext: !!leadIn }));
          break;
        }
        case "pagebreak":
          out.push('<w:p><w:r><w:br w:type="page"/></w:r></w:p>');
          break;
        case "code": {
          if (b.lang === "mermaid") this.warn(`Chapter ${ctx.chapter}: mermaid block rendered as code; render it to PNG and reference the image (manual/visual-capture).`);
          const lines = b.lines.length ? b.lines : [""];
          if (b.lang === "terminal" || b.lang === "chat") {
            // Transcript frame: dark terminal/chat window rendered as text (searchable, editable).
            const t = this.brand.colors;
            const bar = this.p(this.run(`●  ●  ●   ${b.title || (b.lang === "chat" ? "Chat" : "Terminal")}`, { color: t.terminalMuted, size: this.brand.sizes.caption }), { style: "CodeBlock", spacing: 'w:after="80"', keepNext: true });
            const body = lines.map((l) => {
              const prompt = /^(\$|>|❯|›)\s/.test(l);
              return this.p(this.run(l || " ", { color: prompt ? t.terminalAccent : t.terminalText, bold: prompt }), { style: "CodeBlock", keepNext: true });
            });
            out.push(this.boxed([bar, ...body], { fill: t.coverBg }));
            break;
          }
          out.push(this.boxed(lines.map((l) => this.p(this.run(l || " "), { style: "CodeBlock" })), { fill: this.brand.colors.codeBg }));
          break;
        }
        case "list": {
          const numIds = {};
          for (const it of b.items) {
            const key = `${it.level}:${it.ordered}`;
            if (!numIds[key]) numIds[key] = it.ordered ? this.newList(true, it.start || 1, it.level) : 1;
            out.push(this.p(this.inline(it.text), { style: "ListParagraph", numId: numIds[key], ilvl: it.level }));
            const ind = 720 + it.level * 360;
            for (const child of it.children) {
              if (child.type === "listpara" || child.type === "paragraph") {
                out.push(this.p(this.inline(child.text), { style: "ListContinue", ind: `w:left="${ind}"` }));
                continue;
              }
              // Nested block (table, frame, callout, figure): render it indented under the item.
              const saved = this.indent;
              this.indent = ind;
              out.push(...this.renderBlocks([child], ctx));
              this.indent = saved;
            }
          }
          break;
        }
        case "table": {
          if (b.caption) {
            out.push(this.p(this.run(`Bảng ${this.captionNo(ctx, "table")}: `) + this.inline(b.caption), { style: "TableCaption", keepNext: true, ...this.indentOpt() }));
          }
          const isCompare = b.header.length === 2 && /^codex$/i.test(b.header[0]) && /^claude code$/i.test(b.header[1]);
          const widths = isCompare ? [1, 1] : this.colWidths([b.header, ...b.rows]);
          out.push(
            this.table([b.header, ...b.rows.map((r) => b.header.map((_, i) => r[i] ?? ""))], {
              widths,
              headerFill: isCompare ? this.brand.colors.primaryStrong : undefined,
              headerColor: isCompare ? "#FFFFFF" : undefined,
            }),
          );
          out.push(this.p("", { style: "Spacer" }));
          break;
        }
        case "figure": {
          const file = path.resolve(ctx.dir, b.src);
          if (!fs.existsSync(file)) { ctx.errors.push(`Missing image: ${b.src} (chapter ${ctx.chapter})`); break; }
          const img = this.addImage(fs.readFileSync(file), b.alt || path.basename(file));
          const pxCm = img.width / 90; // ~ 2x density screenshots fill the width
          const width = Math.min(this.contentWidthCm - (this.indent || 0) / CM, Math.max(4, pxCm));
          const no = this.captionNo(ctx, "figure");
          const anchor = `_Fig${(this.figureSeq = (this.figureSeq || 0) + 1)}`;
          ctx.figureCaptions?.push({ no, text: plainText(b.caption), anchor });
          out.push(this.p(this.drawing(img, width), { style: "Figure", keepNext: true, ...this.indentOpt() }));
          out.push(this.p(this.bookmarkNamed(anchor, this.run(`Hình ${no}: `) + this.inline(b.caption)), { style: "FigureCaption", ...this.indentOpt() }));
          if (!b.alt) ctx.errors.push(`Image without alt text: ${b.src}`);
          break;
        }
        case "callout": {
          const c = this.brand.callouts[b.kind] || { label: "", border: this.brand.colors.border, fill: this.brand.colors.codeBg };
          const outer = this.indent;
          this.indent = 0; // blocks inside the box are laid out relative to the box
          const inner = this.renderBlocks(b.blocks, ctx);
          this.indent = outer;
          const label = c.label ? this.p(this.run(c.label.toUpperCase(), { bold: true, color: c.border, size: this.brand.sizes.caption + 0.5 }), { style: "CalloutText", keepNext: true }) : "";
          out.push(this.boxed([label, ...inner.map((x) => x.replace(/w:val="BodyText"/g, 'w:val="CalloutText"'))], { fill: c.fill, leftColor: c.border }));
          break;
        }
        default:
          break;
      }
    }
    return out;
  }

  colWidths(rows) {
    const cols = rows[0].length;
    const len = Array(cols).fill(4);
    for (const r of rows) r.forEach((c, i) => { len[i] = Math.max(len[i], Math.min(String(c).length, 60)); });
    return len.map((l) => Math.sqrt(l));
  }

  // place: { role: "classic"|"chapter"|"section"|"plain", chapter: N, section: S, label: caption prefix, count: shared {figure, table} }
  addChapter(file, place) {
    if (typeof place === "number") place = { role: "classic", chapter: place, label: String(place) };
    const src = fs.readFileSync(file, "utf8");
    const { meta, body } = parseFrontMatter(src);
    const blocks = parseBlocks(body);
    if (!blocks.length || blocks[0].type !== "heading" || blocks[0].level !== 1) {
      throw new Error(`${path.basename(file)} must start with a "# " chapter title`);
    }
    const metaLine = [
      meta.audience && `Đối tượng: ${meta.audience}`,
      meta["reading-time"] && `Thời gian đọc: ${meta["reading-time"]}`,
      meta["applies-to"] && `Áp dụng: ${meta["applies-to"]}`,
      meta.updated && `Cập nhật: ${formatDate(meta.updated)}`,
    ].filter(Boolean).join("  ·  ");
    const ctx = { role: place.role || "classic", chapter: place.chapter, section: place.section, label: place.label, count: place.count || { figure: 0, table: 0 }, h2: 0, h3: 0, dir: path.dirname(file), metaLine, errors: [], headings: [], figureCaptions: [] };
    this.body.push(...this.renderBlocks(blocks, ctx));
    return { meta, errors: ctx.errors, headings: ctx.headings, figureCaptions: ctx.figureCaptions };
  }

  // ---------- front matter pages ----------
  addCover() {
    const { brand, manual } = this;
    const c = brand.colors;
    const logoPath = brand.logo && path.resolve(this.brandDir, brand.logo);
    const logoBuf = logoPath && fs.existsSync(logoPath) ? fs.readFileSync(logoPath) : null;
    if (!logoBuf) this.warn("Brand logo not found; cover without logo.");
    // A logo without transparency would show its background box on a dark cover.
    const transparent = logoBuf && logoBuf.readUInt32BE(0) === 0x89504e47 && [4, 6].includes(logoBuf[25]);
    const mode = brand.cover === "dark" || brand.cover === "light" ? brand.cover : transparent || !logoBuf ? "dark" : "light";
    if (brand.cover === "dark" && logoBuf && !transparent) this.warn("cover: dark requested but the logo has no transparency; its background will show.");
    const dark = mode === "dark";
    const titleColor = dark ? c.coverText : c.text;
    const subColor = dark ? c.coverText : c.muted;
    const parts = [];
    if (logoBuf) parts.push(this.p(this.drawing(this.addImage(logoBuf, `${brand.name} logo`), 3.2), { spacing: `w:before="${dark ? 600 : 1800}" w:after="300"` }));
    parts.push(this.p(this.run(manual.title, { bold: true, color: titleColor, size: brand.sizes.title, font: this.fonts.heading }), { style: "CoverTitle" }));
    if (manual.subtitle) parts.push(this.p(this.run(manual.subtitle, { color: subColor, size: 14 }), { style: "CoverSub" }));
    const band = this.addImage(gradientPng(1600, 24, brand.gradient), "brand gradient");
    parts.push(this.p(this.drawing(band, this.contentWidthCm - (dark ? 1.2 : 0)), { spacing: 'w:before="360" w:after="360"' }));
    const info = [manual.version && `Phiên bản ${manual.version}`, manual.date && formatDate(manual.date)].filter(Boolean).join("  ·  ");
    parts.push(this.p(this.run(info, { color: subColor, size: 11 }), { style: "CoverSub", spacing: 'w:after="900"' }));
    if (dark) this.body.push(this.boxed(parts, { fill: c.coverBg }));
    else this.body.push(...parts);
  }

  addInfoPage() {
    const m = this.manual;
    this.body.push(this.p(this.run("Thông tin tài liệu"), { style: "FrontHeading", pageBreakBefore: true }));
    this.body.push(
      this.table(
        [
          ["Thuộc tính", "Giá trị"],
          ...[
            ["Tên tài liệu", m.title],
            ["Phiên bản tài liệu", m.version],
            ["Áp dụng cho", m.appliesTo],
            ["Ngày phát hành", m.date && formatDate(m.date)],
            ["Đối tượng đọc", m.audience],
          ].filter(([, v]) => v),
          ["Ngôn ngữ", m.language === "en" ? "English" : "Tiếng Việt (giữ nguyên thuật ngữ kỹ thuật tiếng Anh)"],
        ],
        { widths: [1, 2.4] },
      ),
    );
    if (m.history?.length) {
      this.body.push(this.p(this.run("Lịch sử thay đổi"), { style: "FrontHeading2" }));
      this.body.push(this.table([["Phiên bản", "Ngày", "Thay đổi"], ...m.history.map((h) => [h.version, formatDate(h.date), h.change])], { widths: [1, 1.2, 4] }));
    }
  }

  addToc() {
    this.body.push(this.p(this.run("Mục lục"), { style: "FrontHeading", pageBreakBefore: true }));
    this.tocIndex = this.body.length;
  }

  finishToc(headings) {
    const depth = Math.max(2, ...headings.map((h) => h.level));
    const instr = `TOC \\o "1-${depth}" \\h \\z \\u`;
    const entries = headings.map((h) => this.p(this.run(h.text), { style: `TOC${h.level}` }));
    const first = entries.length ? entries[0].replace(/(<w:pPr>.*?<\/w:pPr>)/, `$1${this.fieldBegin(instr)}`) : this.p(this.fieldBegin(instr));
    entries[0] = first;
    const last = entries.length - 1;
    entries[last] = entries[last].replace(/<\/w:p>$/, `<w:r><w:fldChar w:fldCharType="end"/></w:r></w:p>`);
    this.body.splice(this.tocIndex, 0, ...entries);
    this.tocEnd = this.tocIndex + entries.length;
  }

  fieldBegin(instr) {
    return `<w:r><w:fldChar w:fldCharType="begin" w:dirty="true"/></w:r><w:r><w:instrText xml:space="preserve"> ${esc(instr)} </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r>`;
  }

  // List of figures right after the table of contents (call after finishToc). Static entries, not an index field, so only the
  // label "Hình N.M" is bold: each entry is a hyperlink to a bookmark on its caption, with a PAGEREF page number that LibreOffice
  // (macro refresh) and Word (updateFields) fill in. Entry text is smaller than body text (style TableofFigures).
  addListOfFigures(figures) {
    if (!figures.length) return;
    const entries = figures.map((f) =>
      this.p(
        `<w:hyperlink w:anchor="${f.anchor}" w:history="1">` +
          this.run(`Hình ${f.no}: `, { bold: true }) + this.run(f.text) + "<w:r><w:tab/></w:r>" +
          this.fieldBegin(`PAGEREF ${f.anchor} \\h`) + this.run("1") + `<w:r><w:fldChar w:fldCharType="end"/></w:r>` +
          "</w:hyperlink>",
        { style: "TableofFigures" },
      ),
    );
    const at = this.tocEnd ?? this.body.length;
    this.body.splice(at, 0, this.p(this.run("Danh mục hình"), { style: "FrontHeading", pageBreakBefore: true }), ...entries);
  }

  // ---------- package parts ----------
  stylesXml() {
    const { brand, fonts } = this;
    const c = brand.colors;
    const s = brand.sizes;
    const line = Math.round(240 * s.lineSpacing);
    const f = (name) => `<w:rFonts w:ascii="${esc(name)}" w:hAnsi="${esc(name)}" w:eastAsia="${esc(name)}" w:cs="${esc(name)}"/>`;
    const pstyle = (id, name, { basedOn = "Normal", next, ppr = "", rpr = "", outline } = {}) =>
      `<w:style w:type="paragraph" w:customStyle="1" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="${basedOn}"/>${next ? `<w:next w:val="${next}"/>` : ""}<w:qFormat/>` +
      `<w:pPr>${ppr}${outline !== undefined ? `<w:outlineLvl w:val="${outline}"/>` : ""}</w:pPr><w:rPr>${rpr}</w:rPr></w:style>`;
    const heading = (lvl, size, color, before, after) =>
      `<w:style w:type="paragraph" w:styleId="Heading${lvl}"><w:name w:val="heading ${lvl}"/><w:basedOn w:val="Normal"/><w:next w:val="BodyText"/><w:qFormat/>` +
      `<w:pPr><w:keepNext/><w:keepLines/><w:spacing w:before="${before}" w:after="${after}" w:line="240" w:lineRule="auto"/><w:outlineLvl w:val="${lvl - 1}"/></w:pPr>` +
      `<w:rPr>${f(fonts.heading)}<w:b/><w:color w:val="${hex(color)}"/><w:sz w:val="${half(size)}"/><w:szCs w:val="${half(size)}"/></w:rPr></w:style>`;
    return (
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles ${NS}>` +
      `<w:docDefaults><w:rPrDefault><w:rPr>${f(fonts.body)}<w:color w:val="${hex(c.text)}"/><w:sz w:val="${half(s.body)}"/><w:szCs w:val="${half(s.body)}"/><w:lang w:val="vi-VN"/></w:rPr></w:rPrDefault>` +
      `<w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="${line}" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>` +
      `<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>` +
      `<w:style w:type="character" w:default="1" w:styleId="DefaultParagraphFont"><w:name w:val="Default Paragraph Font"/><w:uiPriority w:val="1"/><w:semiHidden/></w:style>` +
      heading(1, s.h1, c.primary, 0, 160) +
      heading(2, s.h2, c.primaryStrong, 360, 120) +
      heading(3, s.h3, c.primaryStrong, 240, 80) +
      heading(4, s.body, c.text, 200, 60) +
      pstyle("BodyText", "Body Text", { ppr: '<w:spacing w:after="140"/>' }) +
      pstyle("ChapterInfo", "Chapter Info", { ppr: `<w:pBdr><w:bottom w:val="single" w:sz="4" w:space="6" w:color="${hex(c.border)}"/></w:pBdr><w:spacing w:after="280"/>`, rpr: `<w:color w:val="${hex(c.muted)}"/><w:sz w:val="${half(s.caption)}"/>` }) +
      pstyle("ListParagraph", "List Paragraph", { ppr: '<w:spacing w:after="60"/><w:contextualSpacing/>' }) +
      pstyle("ListContinue", "List Continue", { ppr: '<w:spacing w:after="80"/>' }) +
      pstyle("CodeBlock", "Code Block", { ppr: '<w:spacing w:after="0" w:line="240" w:lineRule="auto"/>', rpr: `${f(fonts.mono)}<w:color w:val="${hex(c.codeText)}"/><w:sz w:val="${half(s.code)}"/><w:szCs w:val="${half(s.code)}"/>` }) +
      pstyle("CalloutText", "Callout Text", { ppr: '<w:spacing w:after="60"/>' }) +
      pstyle("TableText", "Table Text", { ppr: '<w:spacing w:after="0" w:line="252" w:lineRule="auto"/>', rpr: `<w:sz w:val="${half(s.body - 1)}"/>` }) +
      pstyle("Figure", "Figure", { ppr: '<w:jc w:val="center"/><w:spacing w:before="120" w:after="60"/>' }) +
      pstyle("FigureCaption", "Figure Caption", { ppr: '<w:jc w:val="center"/><w:spacing w:after="240"/>', rpr: `<w:i/><w:color w:val="${hex(c.muted)}"/><w:sz w:val="${half(s.caption)}"/>` }) +
      pstyle("TableCaption", "Table Caption", { ppr: '<w:spacing w:before="120" w:after="80"/>', rpr: `<w:i/><w:color w:val="${hex(c.muted)}"/><w:sz w:val="${half(s.caption)}"/>` }) +
      pstyle("Spacer", "Spacer", { ppr: '<w:spacing w:after="0" w:line="160" w:lineRule="exact"/>', rpr: '<w:sz w:val="8"/>' }) +
      pstyle("CoverTitle", "Cover Title", { ppr: '<w:spacing w:after="160" w:line="240" w:lineRule="auto"/>', rpr: `${f(fonts.heading)}<w:b/><w:color w:val="${hex(c.coverText)}"/><w:sz w:val="${half(s.title)}"/>` }) +
      pstyle("CoverSub", "Cover Subtitle", { rpr: `<w:color w:val="${hex(c.coverText)}"/>` }) +
      pstyle("FrontHeading", "Front Heading", { ppr: '<w:spacing w:after="240"/>', rpr: `${f(fonts.heading)}<w:b/><w:color w:val="${hex(c.primary)}"/><w:sz w:val="${half(s.h1)}"/>` }) +
      pstyle("FrontHeading2", "Front Heading 2", { ppr: '<w:spacing w:before="360" w:after="120"/>', rpr: `${f(fonts.heading)}<w:b/><w:color w:val="${hex(c.primaryStrong)}"/><w:sz w:val="${half(s.h3)}"/>` }) +
      pstyle("TOC1", "toc 1", { ppr: `<w:tabs><w:tab w:val="right" w:leader="dot" w:pos="${Math.round(this.contentWidthCm * CM)}"/></w:tabs><w:spacing w:before="120" w:after="40"/>`, rpr: "<w:b/>" }) +
      pstyle("TOC2", "toc 2", { ppr: `<w:tabs><w:tab w:val="right" w:leader="dot" w:pos="${Math.round(this.contentWidthCm * CM)}"/></w:tabs><w:spacing w:after="40"/><w:ind w:left="360"/>` }) +
      pstyle("TOC3", "toc 3", { ppr: `<w:tabs><w:tab w:val="right" w:leader="dot" w:pos="${Math.round(this.contentWidthCm * CM)}"/></w:tabs><w:spacing w:after="30"/><w:ind w:left="720"/>` }) +
      pstyle("TableofFigures", "table of figures", { ppr: `<w:tabs><w:tab w:val="right" w:leader="dot" w:pos="${Math.round(this.contentWidthCm * CM)}"/></w:tabs><w:spacing w:after="60" w:line="260" w:lineRule="auto"/><w:ind w:left="0"/>`, rpr: `<w:sz w:val="${half(s.caption + 1)}"/><w:szCs w:val="${half(s.caption + 1)}"/>` }) +
      pstyle("Header", "header", { ppr: `<w:pBdr><w:bottom w:val="single" w:sz="4" w:space="4" w:color="${hex(c.border)}"/></w:pBdr><w:jc w:val="right"/><w:spacing w:after="0"/>`, rpr: `<w:color w:val="${hex(c.muted)}"/><w:sz w:val="${half(s.caption)}"/>` }) +
      pstyle("Footer", "footer", { ppr: '<w:jc w:val="center"/><w:spacing w:after="0"/>', rpr: `<w:color w:val="${hex(c.muted)}"/><w:sz w:val="${half(s.caption)}"/>` }) +
      `<w:style w:type="character" w:customStyle="1" w:styleId="InlineCode"><w:name w:val="Inline Code"/><w:rPr>${f(fonts.mono)}<w:color w:val="${hex(c.codeText)}"/><w:sz w:val="${half(s.code)}"/><w:shd w:val="clear" w:color="auto" w:fill="${hex(c.codeBg)}"/></w:rPr></w:style>` +
      `<w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:rPr><w:color w:val="${hex(c.primaryStrong)}"/><w:u w:val="single"/></w:rPr></w:style>` +
      `</w:styles>`
    );
  }

  numberingXml() {
    const bullets = ["•", "–", "▪"];
    const lvl = (i, ordered) =>
      `<w:lvl w:ilvl="${i}"><w:start w:val="1"/><w:numFmt w:val="${ordered ? (i === 1 ? "lowerLetter" : "decimal") : "bullet"}"/>` +
      `<w:lvlText w:val="${ordered ? `%${i + 1}.` : bullets[i]}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${360 + 360 * (i + 1)}" w:hanging="360"/></w:pPr>` +
      `${ordered ? "" : `<w:rPr><w:color w:val="${hex(this.brand.colors.primaryStrong)}"/></w:rPr>`}</w:lvl>`;
    const abs = (id, ordered) => `<w:abstractNum w:abstractNumId="${id}"><w:multiLevelType w:val="hybridMultilevel"/>${[0, 1, 2].map((i) => lvl(i, ordered)).join("")}</w:abstractNum>`;
    const nums =
      `<w:num w:numId="1"><w:abstractNumId w:val="1"/></w:num><w:num w:numId="2"><w:abstractNumId w:val="2"/></w:num>` +
      this.numbering
        .map((n) => `<w:num w:numId="${n.numId}"><w:abstractNumId w:val="${n.abstract}"/>${[0, 1, 2].map((i) => `<w:lvlOverride w:ilvl="${i}"><w:startOverride w:val="${i === (n.level || 0) ? n.start || 1 : 1}"/></w:lvlOverride>`).join("")}</w:num>`)
        .join("");
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:numbering ${NS}>${abs(1, false)}${abs(2, true)}${nums}</w:numbering>`;
  }

  fontTableXml(embedRels) {
    const fam = [...new Set([this.fonts.heading, this.fonts.body, this.fonts.mono])];
    return (
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:fonts ${NS}>` +
      fam
        .map((name) => {
          const emb = embedRels.filter((e) => e.family === name).map((e) => `<w:embed${e.style} r:id="${e.id}" w:fontKey="{${e.key}}"/>`).join("");
          return `<w:font w:name="${esc(name)}"><w:charset w:val="00"/><w:family w:val="${name === this.fonts.mono ? "modern" : "swiss"}"/><w:pitch w:val="${name === this.fonts.mono ? "fixed" : "variable"}"/>${emb}</w:font>`;
        })
        .join("") +
      `</w:fonts>`
    );
  }

  build() {
    const c = this.brand.colors;
    const m = this.brand.page.marginCm;
    const headerXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:hdr ${NS}>${this.p(this.run(this.manual.title), { style: "Header" })}</w:hdr>`;
    const footerXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr ${NS}>${this.p(this.run("Trang ") + this.field("PAGE", "1") + this.run(" / ") + this.field("NUMPAGES", "1"), { style: "Footer" })}</w:ftr>`;
    const emptyHdr = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:hdr ${NS}><w:p/></w:hdr>`;
    const emptyFtr = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr ${NS}><w:p/></w:ftr>`;
    const hId = this.rel("http://schemas.openxmlformats.org/officeDocument/2006/relationships/header", "header1.xml");
    const fId = this.rel("http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer", "footer1.xml");
    const h0 = this.rel("http://schemas.openxmlformats.org/officeDocument/2006/relationships/header", "header2.xml");
    const f0 = this.rel("http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer", "footer2.xml");
    const [pw, ph] = this.brand.page.size === "Letter" ? [12240, 15840] : [11906, 16838];
    const sect =
      `<w:sectPr><w:headerReference w:type="default" r:id="${hId}"/><w:headerReference w:type="first" r:id="${h0}"/>` +
      `<w:footerReference w:type="default" r:id="${fId}"/><w:footerReference w:type="first" r:id="${f0}"/>` +
      `<w:pgSz w:w="${pw}" w:h="${ph}"/><w:pgMar w:top="${Math.round(m * CM)}" w:right="${Math.round(m * CM)}" w:bottom="${Math.round(m * CM)}" w:left="${Math.round(m * CM)}" w:header="708" w:footer="708" w:gutter="0"/><w:titlePg/></w:sectPr>`;
    const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${NS}><w:body>${this.body.join("")}${sect}</w:body></w:document>`;

    // Embedded fonts (obfuscated per ECMA-376 Part 1, 17.8.1)
    const fontEntries = [];
    const fontRels = [];
    for (const e of this.fonts.embedded || []) {
      const key = crypto.randomUUID().toUpperCase();
      const hexKey = key.replace(/-/g, "");
      const k = [];
      for (let i = hexKey.length - 2; i >= 0; i -= 2) k.push(parseInt(hexKey.substr(i, 2), 16));
      const data = Buffer.from(e.data);
      for (let i = 0; i < 32; i += 1) data[i] ^= k[i % 16];
      const file = `font${fontEntries.length + 1}.odttf`;
      fontEntries.push({ name: `word/fonts/${file}`, data });
      fontRels.push({ id: `rIdF${fontRels.length + 1}`, family: e.family, style: e.style, key, file });
    }

    const docRels =
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
      `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>` +
      `<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/>` +
      `<Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/fontTable" Target="fontTable.xml"/>` +
      this.rels.map((r) => `<Relationship Id="${r.id}" Type="${r.type}" Target="${esc(r.target)}"${r.external ? ' TargetMode="External"' : ""}/>`).join("") +
      `</Relationships>`;
    const fontTableRels =
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      fontRels.map((r) => `<Relationship Id="${r.id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/font" Target="fonts/${r.file}"/>`).join("") +
      `</Relationships>`;
    const settings =
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:settings ${NS}>${fontRels.length ? "<w:embedTrueTypeFonts/><w:saveSubsetFonts/>" : ""}` +
      `<w:updateFields w:val="true"/><w:defaultTabStop w:val="720"/><w:characterSpacingControl w:val="doNotCompress"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`;
    const contentTypes =
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
      `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>` +
      `<Default Extension="png" ContentType="image/png"/><Default Extension="jpg" ContentType="image/jpeg"/><Default Extension="odttf" ContentType="application/vnd.openxmlformats-officedocument.obfuscatedFont"/>` +
      `<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>` +
      `<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>` +
      `<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>` +
      `<Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/>` +
      `<Override PartName="/word/fontTable.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.fontTable+xml"/>` +
      ["header1", "header2"].map((h) => `<Override PartName="/word/${h}.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>`).join("") +
      ["footer1", "footer2"].map((h) => `<Override PartName="/word/${h}.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>`).join("") +
      `<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`;
    const rootRels =
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>` +
      `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`;
    const core =
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">` +
      `<dc:title>${esc(this.manual.title)}</dc:title><dc:language>${esc(this.manual.language || "vi")}</dc:language>` +
      `${this.manual.author ? `<dc:creator>${esc(this.manual.author)}</dc:creator>` : ""}</cp:coreProperties>`;

    void c;
    return createZip([
      { name: "[Content_Types].xml", data: contentTypes },
      { name: "_rels/.rels", data: rootRels },
      { name: "docProps/core.xml", data: core },
      { name: "word/document.xml", data: documentXml },
      { name: "word/styles.xml", data: this.stylesXml() },
      { name: "word/numbering.xml", data: this.numberingXml() },
      { name: "word/settings.xml", data: settings },
      { name: "word/fontTable.xml", data: this.fontTableXml(fontRels) },
      ...(fontRels.length ? [{ name: "word/_rels/fontTable.xml.rels", data: fontTableRels }] : []),
      { name: "word/_rels/document.xml.rels", data: docRels },
      { name: "word/header1.xml", data: headerXml },
      { name: "word/footer1.xml", data: footerXml },
      { name: "word/header2.xml", data: emptyHdr },
      { name: "word/footer2.xml", data: emptyFtr },
      ...this.media.map((md) => ({ name: `word/media/${md.file}`, data: md.buf })),
      ...fontEntries,
    ]);
  }
}
