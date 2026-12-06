# Manual Review

Internal manual capability. Do not expose this package as a user-facing `$` workflow.

## Purpose

Final quality gate before `ready-for-approval`. Review the package as one unit: sources, assets, and the published files.

## Checklist

### Truth
- Every behavior statement traces to `manual_context` evidence; no invented commands, flags, menu labels, or outputs.
- Commands and paths in the text exist in the current source.
- Conflicts found during analysis are either resolved by the user or listed in the status chapter.

### Reader
- Each how-to page is executable by the target audience without guessing; prerequisites are listed first.
- Every term in the glossary list is defined on first use and appears in the glossary.

### Consistency
- Each chapter follows its page template and front matter.
- Content conventions from `manual/authoring` hold: callout types, comparison tables, figure/table captions, heading levels, term spelling.
- Visuals follow `manual/visual-capture`: shot-list entry exists, consistent width, annotation color, naming, alt text, caption.

### Safety
- No secret, token, email, personal data, private Jira key/URL, or user-name path in text or images. Inspect every image, not only the text.
- Output locations follow the workflow's output location policy: Markdown in source; `docx`/`pdf` only at the user-entered path outside every repository.

### Publishing
- The build completed without contrast or missing-asset errors.
- The `.docx` opens with cover, info table, table of contents, numbered figures/tables, header, and footer.
- The `.pdf` page numbers in the table of contents are filled; fonts render (embedded or the declared fallback is reported).
- Render at least the cover, the table of contents, and one page per template to PNG and look at them.

## Result

Return `passed` with a short summary, or the list of findings fixed internally. Fix findings that existing context can resolve, then review again. Only findings that need the user's decision go to `needs-clarification`.
