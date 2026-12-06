#!/usr/bin/env node
// Build a branded user manual (.docx, optional .pdf) from Markdown chapters.
// Zero npm dependencies. PDF export uses LibreOffice (soffice) when available.
//
// Usage:
//   node build-manual.mjs --config <manual.json> --out <dir> [--format docx,pdf] [--fonts-dir <dir>] [--soffice <path>]
//
// --out (or manual.json "output.path") is required for docx/pdf and must be outside every Git repository.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { DocxBuilder } from "./lib/docx.mjs";

const args = process.argv.slice(2);
const arg = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : null;
};
const fail = (msg) => {
  console.error(`ERROR: ${msg}`);
  process.exit(1);
};
const warnings = [];
const warn = (msg) => warnings.push(msg);

// ---------- config ----------
const configPath = arg("--config");
if (!configPath) fail("--config <manual.json> is required");
const configFile = path.resolve(configPath);
const configDir = path.dirname(configFile);
const manual = JSON.parse(fs.readFileSync(configFile, "utf8"));
const brandFile = path.resolve(configDir, manual.brand || "brand.json");
if (!fs.existsSync(brandFile)) fail(`brand profile not found: ${brandFile}`);
const brand = JSON.parse(fs.readFileSync(brandFile, "utf8"));
const formats = (arg("--format") || (manual.output?.formats || ["docx", "pdf"]).join(",")).split(",").map((s) => s.trim());

// ---------- output path policy ----------
const outRaw = arg("--out") || manual.output?.path;
if (!outRaw) fail("output path is required for docx/pdf: pass --out <dir> (ask the user; never default it)");
const outDir = path.resolve(outRaw.replace(/^~(?=\/|$)/, os.homedir()));
const insideRepo = (dir) => {
  let d = dir;
  while (!fs.existsSync(d)) d = path.dirname(d);
  for (;;) {
    if (fs.existsSync(path.join(d, ".git"))) return d;
    const up = path.dirname(d);
    if (up === d) return null;
    d = up;
  }
};
const repo = insideRepo(outDir);
if (repo) fail(`output path ${outDir} is inside the Git repository ${repo}. Published docx/pdf must be saved outside source code; ask the user for another path.`);
fs.mkdirSync(outDir, { recursive: true });

// ---------- brand contrast check ----------
const lum = (h) => {
  const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};
const C = brand.colors;
const pairs = [
  ["text on white", C.text, "#FFFFFF", 4.5],
  ["muted/caption on white", C.muted, "#FFFFFF", 4.5],
  ["primaryStrong (H2/H3/links) on white", C.primaryStrong, "#FFFFFF", 4.5],
  ["primary (H1, large text) on white", C.primary, "#FFFFFF", 3],
  ["code on codeBg", C.codeText, C.codeBg, 4.5],
  ["text on table header", C.text, C.tableHeaderBg, 4.5],
  ["cover text on cover background", C.coverText, C.coverBg, 4.5],
  ["comparison header (white) on primaryStrong", "#FFFFFF", C.primaryStrong, 4.5],
  ...(C.terminalText ? [
    ["terminal text on terminal background", C.terminalText, C.coverBg, 4.5],
    ["terminal prompt on terminal background", C.terminalAccent, C.coverBg, 4.5],
    ["terminal title on terminal background", C.terminalMuted, C.coverBg, 4.5],
  ] : []),
  ...Object.entries(brand.callouts || {}).flatMap(([k, v]) => [
    [`${k} label on fill`, v.border, v.fill, 4.5],
    [`text on ${k} fill`, C.text, v.fill, 4.5],
  ]),
  ...Object.entries(brand.roles || {}).map(([k, v]) => [`role ${k} on white`, v, "#FFFFFF", 4.5]),
];
const contrastErrors = pairs.filter(([, a, b, min]) => ratio(a, b) < min).map(([n, a, b, min]) => `${n}: ${a} vs ${b} = ${ratio(a, b).toFixed(2)}:1 (< ${min}:1)`);
if (contrastErrors.length) fail(`brand contrast check failed:\n  ${contrastErrors.join("\n  ")}`);

// ---------- fonts ----------
const fontsDir = arg("--fonts-dir") ? path.resolve(arg("--fonts-dir")) : brand.fontsDir ? path.resolve(path.dirname(brandFile), brand.fontsDir) : null;
const STYLES = { Regular: "Regular", Bold: "Bold", Italic: "Italic", BoldItalic: "BoldItalic" };
function resolveFamily(role) {
  const family = brand.fonts[role];
  const fallback = brand.fonts.fallback?.[role] || "Arial";
  // Standard system fonts (family equals its fallback) are not embedded and need no warning.
  if (family === fallback) return { name: family, files: [] };
  if (!fontsDir) return { name: fallback, files: [], reason: "no fonts directory" };
  const base = family.replace(/\s+/g, "");
  const files = Object.keys(STYLES)
    .map((style) => ({ style, file: path.join(fontsDir, `${base}-${style}.ttf`) }))
    .filter((f) => fs.existsSync(f.file));
  if (!files.some((f) => f.style === "Regular")) return { name: fallback, files: [], reason: `${base}-Regular.ttf not in ${fontsDir}` };
  return { name: family, files };
}
const fam = { heading: resolveFamily("heading"), body: resolveFamily("body"), mono: resolveFamily("mono") };
const embedded = [];
const seen = new Set();
for (const r of Object.values(fam)) {
  for (const f of r.files) {
    const key = `${r.name}:${f.style}`;
    if (seen.has(key)) continue;
    seen.add(key);
    embedded.push({ family: r.name, style: STYLES[f.style], data: fs.readFileSync(f.file) });
  }
}
for (const [role, r] of Object.entries(fam)) if (r.reason) warn(`font ${role}: using fallback "${r.name}" (${r.reason})`);

// ---------- build docx ----------
const builder = new DocxBuilder({
  brand,
  brandDir: path.dirname(brandFile),
  fonts: { heading: fam.heading.name, body: fam.body.name, mono: fam.mono.name, embedded },
  manual,
  warn,
});
builder.addCover();
builder.addInfoPage();
builder.addToc();
const headings = [];
const figureCaptions = [];
const errors = [];
const chaptersDir = path.resolve(configDir, manual.chaptersDir || "chapters");
// manual.chapters entries:
//   "file.md"                                   flat chapter, numbered N. / N.M (classic)
//   { "file": "x.md", "numbered": false, "label": "A" }   unnumbered (opening, appendix); label prefixes its figures/tables
//   { "chapter": "intro.md", "sections": ["a.md", …] }  grouped chapter: "Chương N — …", sections N.1, N.1.1, N.1.1.1;
//                                                          figures/tables numbered per chapter (Hình N.1 …)
// Only Arabic numerals are used; numbered chapters count 1, 2, 3 … skipping unnumbered entries.
const addFile = (file, place) => {
  const full = path.resolve(chaptersDir, file);
  if (!fs.existsSync(full)) { errors.push(`Missing chapter: ${file}`); return; }
  const res = builder.addChapter(full, place);
  headings.push(...res.headings);
  figureCaptions.push(...res.figureCaptions);
  errors.push(...res.errors);
};
let chapterNo = 0;
for (const entry of manual.chapters) {
  if (typeof entry === "string") { chapterNo += 1; addFile(entry, { role: "classic", chapter: chapterNo, label: String(chapterNo) }); continue; }
  if (entry.chapter) {
    chapterNo += 1;
    const count = { figure: 0, table: 0 };
    addFile(entry.chapter, { role: "chapter", chapter: chapterNo, label: String(chapterNo), count });
    (entry.sections || []).forEach((f, s) => addFile(f, { role: "section", chapter: chapterNo, section: s + 1, label: String(chapterNo), count }));
    continue;
  }
  if (entry.file && entry.numbered === false) { addFile(entry.file, { role: "plain", label: entry.label }); continue; }
  if (entry.file) { chapterNo += 1; addFile(entry.file, { role: "classic", chapter: chapterNo, label: String(chapterNo) }); continue; }
  errors.push(`Unrecognised chapters entry: ${JSON.stringify(entry)}`);
}
if (errors.length) fail(`content errors:\n  ${errors.join("\n  ")}`);
builder.finishToc(headings);
builder.addListOfFigures(figureCaptions);

const base = manual.output?.basename || manual.title.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "");
const docxPath = path.join(outDir, `${base}.docx`);
if (formats.includes("docx") || formats.includes("pdf")) fs.writeFileSync(docxPath, builder.build());
const produced = [];
if (formats.includes("docx")) produced.push(docxPath);

// ---------- pdf via LibreOffice ----------
if (formats.includes("pdf")) {
  const candidates = [arg("--soffice"), process.env.SOFFICE, "/Applications/LibreOffice.app/Contents/MacOS/soffice", "/usr/bin/soffice", "/usr/local/bin/soffice", "C:\\Program Files\\LibreOffice\\program\\soffice.exe"].filter(Boolean);
  const soffice = candidates.find((c) => fs.existsSync(c));
  if (!soffice) {
    warn("LibreOffice (soffice) not found: PDF not produced. Install LibreOffice or pass --soffice.");
  } else {
    const pdfPath = path.join(outDir, `${base}.pdf`);
    exportPdf(soffice, docxPath, pdfPath);
    if (fs.existsSync(pdfPath)) produced.push(pdfPath);
    else warn("LibreOffice ran but no PDF was produced.");
  }
  if (!formats.includes("docx")) fs.rmSync(docxPath, { force: true });
}

function exportPdf(soffice, input, output) {
  // A throwaway LibreOffice profile holding one Basic macro that refreshes the table of
  // contents / figure list (page numbers) and fields, then exports PDF. The profile is
  // deleted afterwards; no user profile or running LibreOffice instance is touched.
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "manual-lo-"));
  const env = `-env:UserInstallation=${new URL(`file://${profile}`).href}`;
  try {
    const init = spawnSync(soffice, ["--headless", "--norestore", env, "--terminate_after_init"], { stdio: "ignore", timeout: 120000 });
    if (init.error) throw init.error;
    const basic = path.join(profile, "user", "basic", "Standard");
    fs.mkdirSync(basic, { recursive: true });
    fs.writeFileSync(
      path.join(basic, "Manual.xba"),
      `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE script:module PUBLIC "-//OpenOffice.org//DTD OfficeDocument 1.0//EN" "module.dtd">
<script:module xmlns:script="http://openoffice.org/2000/script" script:name="Manual" script:language="StarBasic">
Sub ExportPdf(inPath As String, outPath As String)
  Dim a(0) As New com.sun.star.beans.PropertyValue
  a(0).Name = "Hidden" : a(0).Value = True
  doc = StarDesktop.loadComponentFromURL(ConvertToURL(inPath), "_blank", 0, a())
  idx = doc.getDocumentIndexes()
  For pass = 1 To 2
    For i = 0 To idx.getCount() - 1
      idx.getByIndex(i).update()
    Next i
    doc.getTextFields().refresh()
  Next pass
  Dim p(0) As New com.sun.star.beans.PropertyValue
  p(0).Name = "FilterName" : p(0).Value = "writer_pdf_Export"
  doc.storeToURL(ConvertToURL(outPath), p())
  doc.close(True)
  StarDesktop.terminate()
End Sub
</script:module>`,
    );
    const xlb = path.join(basic, "script.xlb");
    const lib = fs.existsSync(xlb) ? fs.readFileSync(xlb, "utf8") : `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE library:library PUBLIC "-//OpenOffice.org//DTD OfficeDocument 1.0//EN" "library.dtd">\n<library:library xmlns:library="http://openoffice.org/2000/library" library:name="Standard" library:readonly="false" library:passwordprotected="false">\n</library:library>`;
    if (!lib.includes('library:name="Manual"')) fs.writeFileSync(xlb, lib.replace("</library:library>", ' <library:element library:name="Manual"/>\n</library:library>'));
    const q = (s) => s.replace(/"/g, '""');
    const run = spawnSync(soffice, ["--headless", "--norestore", "--nologo", env, `macro:///Standard.Manual.ExportPdf("${q(input)}","${q(output)}")`], { stdio: "ignore", timeout: 300000 });
    if (run.error) throw run.error;
    if (!fs.existsSync(output)) {
      // Fallback: plain conversion (table-of-contents page numbers may stay empty).
      warn("Macro export failed; used plain soffice conversion (TOC page numbers may be missing).");
      spawnSync(soffice, ["--headless", "--norestore", env, "--convert-to", "pdf", "--outdir", path.dirname(output), input], { stdio: "ignore", timeout: 300000 });
    }
  } finally {
    fs.rmSync(profile, { recursive: true, force: true });
  }
}

for (const w of warnings) console.warn(`WARN: ${w}`);
for (const p of produced) console.log(`OK: ${p} (${(fs.statSync(p).size / 1024).toFixed(0)} KB)`);
