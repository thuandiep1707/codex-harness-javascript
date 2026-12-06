# Manual Style

Internal manual capability. Do not expose this package as a user-facing `$` workflow.

## Purpose

Give every manual a consistent visual system driven by a **per-project brand profile**, so colors, fonts, sizes, and components are decided once and applied by the publisher, never by hand.

## Brand profile

Each manual has one `brand.json` next to its `manual.json` (schema and a complete example: `assets/brand.example.json`, the harness's own brand).

Resolve it in this order:

1. an existing `brand.json` for this manual;
2. brand evidence in the working project (logo files, design tokens, CSS variables, Tailwind theme, an existing style guide);
3. a user-supplied logo or colors;
4. otherwise, propose a neutral profile and ask in the clarification checkpoint.

When colors are sampled from a logo, record where each value came from in `$comment`. Never invent brand colors without evidence; never use another organization's brand.

## Color rules

- **Print first.** Body pages are white. The dark `coverBg` is used only on the cover band and in banner images.
- **Contrast.** Text must reach WCAG AA on its background: 4.5:1 for body text, 3:1 for headings ≥ 14pt bold or ≥ 18pt. The publisher checks every text/background pair in the profile and fails the build if a pair is below its threshold.
- Light brand colors (for example the harness cyan `#2CD4E0`, 1.81:1 on white) are decorative only: gradients, rules, borders, highlight boxes, never text.
- `primary` may be used for H1 only when it meets the large-text threshold; links and H2/H3 use `primaryStrong`.
- **Role colors** (`roles`) identify one concept each and are used identically in every diagram, badge, and table. Do not reuse a role color for anything else.
- **Callout colors** are fixed by type: note, tip, warning, caution.

## Typography

| Element | Font | Size (pt) | Color |
| --- | --- | --- | --- |
| Cover title | heading, bold | `sizes.title` | `coverText` on `coverBg` |
| Heading 1 (chapter) | heading, bold | `sizes.h1` | `primary` |
| Heading 2 / 3 | heading, semibold | `sizes.h2` / `sizes.h3` | `primaryStrong` |
| Body | body | `sizes.body`, line spacing `sizes.lineSpacing` | `text` |
| Code | mono | `sizes.code`, on `codeBg` | `codeText` |
| Caption | body, italic | `sizes.caption` | `muted` |

- Fonts must support Vietnamese diacritics.
- Default: standard fonts installed with Windows, macOS, and Office — Times New Roman for headings and body, Courier New for code. They need no embedding; when a font equals its `fallback`, the publisher does not embed or warn.
- A custom brand font (for example Inter) is embedded into the `.docx` only when its TTF files are available to the publisher (see `manual/publishing`); otherwise the `fallback` font is used and reported. Never download fonts without user approval relayed by Main.

## Page and components

- Page: `page.size`, margins `page.marginCm` cm.
- Order: cover → document info and change history → table of contents → list of figures (directly under the table of contents, each entry linked to its figure; bold only the label "Hình N.M:", title in regular weight, entry text one size above caption size, smaller than body) → chapters → appendices.
- Numbering: Arabic numerals only (`Chương 1`, `1.1`, `1.1.1`, max four levels); no Roman numerals or "Phần I" mixed with numbers; opening and appendices unnumbered (appendices lettered A, B, …). See `manual/publishing`.
- Header: manual name (not on the cover). Footer: "Trang X / Y".
- Callouts: one-cell box with a thick left border in the callout color and a light fill.
- Comparison table (`| Codex | Claude Code |`): two equal columns, header in `tableHeaderBg`.
- Figures: max width 16 cm, centered, numbered caption below ("Hình 1.2: …"). Tables: numbered caption above ("Bảng 1.1: …").
