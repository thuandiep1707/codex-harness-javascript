# Manual Publishing

Internal manual capability. Do not expose this package as a user-facing `$` workflow.

## Purpose

Build `.docx` and `.pdf` from Markdown chapters, the brand profile, and the manual configuration, with no hand editing in Word. Rebuilding after a content change must produce the same layout.

## Tool

`scripts/build-manual.mjs`: zero npm dependencies (Node ≥ 18). PDF export uses LibreOffice (`soffice`) when installed.

```bash
node .agents/capabilities/manual/publishing/scripts/build-manual.mjs \
  --config <folder>/manual.json \
  --out "<user-entered output path>" \
  [--format docx,pdf] [--fonts-dir <folder with TTF files>] [--soffice <path>]
```

The script enforces the workflow's output location policy: it refuses a missing `--out` and any output path inside a Git repository.

## `manual.json`

```json
{
  "title": "Hướng dẫn sử dụng …",
  "subtitle": "…",
  "version": "1.0",
  "date": "2026-12-04",
  "appliesTo": "harness v1.2.0",
  "audience": "…",
  "language": "vi",
  "brand": "brand.json",
  "chaptersDir": "chapters",
  "chapters": ["01-overview.md", "02-installation.md"],
  "repository": { "url": "https://github.com/<owner>/<repo>", "ref": "main" },
  "history": [{ "version": "1.0", "date": "2026-12-04", "change": "Bản đầu tiên" }],
  "output": { "formats": ["docx", "pdf"], "basename": "user-manual" }
}
```

- `chapters` entries: a file name (flat chapter `N.` / `N.M`); `{ "file": "x.md", "numbered": false, "label": "A" }` for an unnumbered opening or appendix (`label` prefixes its figure/table numbers); `{ "chapter": "intro.md", "sections": ["a.md", "b.md"] }` for a chapter made of several files — the opener's `#` becomes "Chương N — …" and its sub-headings stay unnumbered, each section file is `N.S`, its `##` `N.S.M` and its `###` `N.S.M.K`.
- `repository` turns relative links to repository files into GitHub links; links to other chapters stay plain text.
- `output.path` may be stored only when the user asked to reuse the same path; otherwise pass `--out` each time.

## What the build produces

Cover (brand band, logo, title, version) → document info and change history → table of contents → list of figures ("Danh mục hình", on its own page directly after the table of contents; every entry is a link to its figure; only the label "Hình N.M:" is bold, the title is regular weight, entries are set smaller than body text with dot leaders to the page number) → chapters (each file on a new page, chapter info line from front matter). Header shows the manual title; footer shows "Trang X / Y".

Numbering rule (formal Vietnamese technical documents): Arabic numerals only, progressive — `Chương 1`, `1.1`, `1.1.1`, at most four digits (`1.1.1.1`), the first digit is the chapter. Never mix Roman numerals or letters into chapter/section numbers, and never number a "part" separately from its chapters: a top-level group is a chapter. A level that is numbered needs at least two siblings (no lone `2.1.1` without `2.1.2`). Opening and appendices are unnumbered (appendices are lettered "Phụ lục A …"). Figures and tables are numbered per chapter ("Hình 1.4", "Bảng 2.1"); table of contents entries and list-of-figures entries are links.

Supported Markdown: headings `#`–`###`, paragraphs, bold/italic/inline code/links, nested lists with "Kết quả:" continuation lines, fenced code, transcript frames (```` ```terminal ```` / ```` ```chat ```` with optional `title="…"`), tables with a `Bảng:` caption line, standalone images with title captions, GitHub alerts (`> [!NOTE]`, `[!TIP]`, `[!WARNING]`, `[!CAUTION]`), `<!-- pagebreak -->`. Tables, transcript frames, code fences, alerts and figures indented under a list item render inside that step. Every other HTML comment (for example `<!-- shot S06-1: … -->` placeholders) is dropped wherever it appears, except inside fenced code. Mermaid fences are not rendered; reference a rendered PNG instead. Headings, table captions and figures keep with the next block; a lead-in paragraph (ending with `:`, or a short first paragraph after a heading) that precedes a list, table, figure, fence or alert stays on the same page as that block.

## Checks the build enforces

- brand text/background contrast pairs (fails below WCAG AA);
- every chapter exists, starts with `# `, every image exists and has alt text;
- output path present and outside every repository.

Warnings (do not fail): fallback fonts in use, missing logo, LibreOffice missing (no PDF), mermaid blocks.

## Fonts

Brand fonts are embedded when `--fonts-dir` (or `brand.json` `fontsDir`) contains `<Family>-Regular.ttf` (plus optional `-Bold`, `-Italic`, `-BoldItalic`), for example `Inter-Regular.ttf`, `JetBrainsMono-Regular.ttf`. Otherwise the brand `fallback` fonts are used and reported. Never download fonts without user approval relayed by Main.

## PDF

LibreOffice runs headless with a temporary profile containing one Basic macro that refreshes the table of contents and list of figures (page numbers) before exporting. The temporary profile is deleted after the build. Word users get refreshed fields on open (`updateFields`).

## After building

Render the cover, the table of contents, and one page per template to images and inspect them (`manual/review`). Report produced files with sizes and every warning.
