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

- `repository` turns relative links to repository files into GitHub links; links to other chapters stay plain text.
- `output.path` may be stored only when the user asked to reuse the same path; otherwise pass `--out` each time.

## What the build produces

Cover (brand band, logo, title, version) → document info and change history → table of contents → chapters (each on a new page, numbered `N.` / `N.M`, chapter info line from front matter) → list of figures. Header shows the manual title; footer shows "Trang X / Y". Figures and tables are numbered per chapter.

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
