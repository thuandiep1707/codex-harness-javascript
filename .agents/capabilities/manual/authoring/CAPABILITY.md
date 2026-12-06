# Manual Authoring

Internal manual capability. Do not expose this package as a user-facing `$` workflow.

## Purpose

Turn `manual_context` into an approved outline and then into Markdown chapters that follow fixed page templates and content conventions, so every manual reads as one consistent document.

## 1. Outline (approval checkpoint)

Propose chapters in this default order and drop the ones the product does not need:

| # | Chapter | Template |
| --- | --- | --- |
| 0 | Đọc nhanh (quick start) | how-to |
| 1 | Tổng quan | concept |
| 2 | Cài đặt và yêu cầu | how-to |
| 3 | Khái niệm cốt lõi | concept |
| 4 | Tính năng | concept / reference |
| 5 | Tham chiếu (lệnh, skill, cấu hình, protocol) | reference |
| 6+ | Sử dụng trên từng môi trường (ví dụ Codex, Claude Code) | how-to |
| | Kịch bản thường gặp (playbook) | how-to |
| | Xử lý sự cố | troubleshooting |
| | Bảo mật, chi phí, hiệu năng | concept |
| | Mở rộng / đóng góp | how-to |
| | Trạng thái và roadmap | status |
| | Phụ lục: thuật ngữ, FAQ, lịch sử thay đổi | reference |

When the manual is organised in a few large parts (for example by reader need), each part is a chapter ("Chương 1 — …") whose topics are numbered sections `1.1`, `1.2` (grouped `chapters` entry in `manual/publishing`); never "Phần I" with separately numbered chapters. Cross-references say "Chương 2", "mục 1.4".

Return the outline with each chapter's template, the tasks/concepts it covers (by `manual_context` id), and the surfaces needing visuals. Do not write chapters before approval.

## 2. Page templates

Use exactly the templates in `references/page-templates.md`. Each chapter is one Markdown file named `NN-slug.md` (`01-overview.md`) and starts with the chapter front matter defined there.

## 3. Content conventions

- **Language:** Vietnamese prose; keep English technical terms verbatim. On first use in a chapter, explain the term once: "functional slice (lát cắt chức năng)". Every such term must exist in the glossary. Exception, chosen per manual in the outline (`terms: glossary-only`), typically for non-developer readers such as BA: keep the English term everywhere with no inline translation or Vietnamese substitute, and explain every such term only in a final glossary chapter (`Bảng chú thích thuật ngữ`), the last chapter of the manual.
- **Voice:** short sentences; imperative for steps ("Mở…", "Chạy…"); address the reader as "bạn". No marketing adjectives.
- **Formatting:** commands, file names, paths, config keys, and literal values in `backticks`. Agent roles capitalized: Main, Brain, Scrum Master. UI labels in **bold** exactly as shown on screen.
- **Steps:** numbered list; one action per step; the expected result follows the step as a separate sentence starting "Kết quả:".
- **Environment differences:** when an action differs between environments, use a two-column table whose header row is exactly `| Codex | Claude Code |` (the publisher styles it as a comparison table).
- **Transcripts:** commands and agent replies go in ```` ```terminal title="…" ```` (shell) or ```` ```chat title="…" ```` (chat) fences. Lines starting with `$ `, `> `, `❯ ` or `› ` are shown as the user's input. Write "Ví dụ minh họa:" above a transcript that was not captured from a real run.
- **Callouts:** only GitHub alert syntax with fixed meanings:
  - `> [!NOTE]` extra context; `> [!TIP]` a better way; `> [!WARNING]` risk of wasted work or wrong result; `> [!CAUTION]` risk of data loss, security, or cost.
- **Figures:** `![Mô tả ngắn](assets/<chapter>/<file>.png "Chú thích hiển thị dưới hình")`. The alt text describes the image; the title becomes the numbered caption. Every image has both.
- **Tables:** a caption line `Bảng: <caption>` directly above a table numbers it.
- **Single source of truth:** explain and link to authoritative files; never paste long rule text. Quote at most one line.
- **Headings:** chapter title is `#`; use `##` and `###` only; never skip a level.

## 4. Writing rules

- Each statement about behavior must trace to `manual_context` evidence.
- A how-to page must be executable by the target reader without guessing; list prerequisites first.
- Keep chapters under ~2,500 words; split otherwise.
- Write the shot-list entries for a chapter while writing it (see `manual/visual-capture`); reference images by their final path.
