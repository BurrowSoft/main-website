/// <reference lib="es2022.intl" />
import "server-only";
// Draws the agreement as an A4 PDF. Thai has no spaces between words, so lines are broken with the platform's own
// word finder; each stretch of Thai is drawn in one go, so its marks sit where they belong.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import PDFDocument from "pdfkit";
import type { LeaseForm, LeasePresets } from "./form";
import { type Block, leaseBlocks } from "./text";

const LEFT = 72, WIDTH = 452, TOP = 72, BOTTOM = 776, LINE = 14.6, SIZE = 11, GAP = 8;
const COLUMNS = [72.4, 128.7, 313.6, 358.3, 420.4, 507.7];
const FILES = { la: "Arimo-Regular", laB: "Arimo-Bold", th: "NotoSansThaiLooped-Regular", thB: "NotoSansThaiLooped-Bold" } as const;
type Font = keyof typeof FILES;
type Piece = { text: string; font: Font };
type Doc = InstanceType<typeof PDFDocument>;

const segmenter = new Intl.Segmenter("th", { granularity: "word" });
const fonts = () => Object.fromEntries(Object.entries(FILES).map(([k, f]) => [k, readFileSync(join(process.cwd(), "assets/lease", `${f}.ttf`))])) as Record<Font, Buffer>;

// Words that a line may be broken between; a word is one or more pieces (bold and script change the font).
function words(text: string): Piece[][] {
  const out: Piece[][] = [];
  let glue = false;
  text.split("**").forEach((part, i) => {
    for (const run of part.match(/[\u0e00-\u0e7f]+| |[^\u0e00-\u0e7f ]+/g) ?? []) {
      const thai = /[\u0e00-\u0e7f]/.test(run);
      const font = `${thai ? "th" : "la"}${i % 2 ? "B" : ""}` as Font;
      const parts = thai ? Array.from(segmenter.segment(run), (s) => s.segment) : [run];
      parts.forEach((t, n) => {
        // No new line before a repeat mark, or between a word and the sign or bracket that touches it.
        if (out.length && t !== " " && (t === "ๆ" || (n === 0 && glue))) out[out.length - 1]!.push({ text: t, font });
        else out.push([{ text: t, font }]);
      });
      glue = run !== " ";
    }
  });
  return out;
}

function draw(form: LeaseForm, presets: LeasePresets, files: Record<Font, Buffer>, pages: string, widths: Map<string, number>): { doc: Doc; list: string } {
  // The font at the start is ours, so pdfkit never looks for its own.
  const doc = new PDFDocument({ size: "A4", margin: 0, font: files.la as unknown as string, info: { Title: "Lease agreement" } });
  for (const k of Object.keys(files) as Font[]) doc.registerFont(k, files[k]);
  let y = TOP, page = 1, list = "";
  const width = (p: Piece, size: number) => {
    const key = `${p.font} ${size} ${p.text}`;
    let w = widths.get(key);
    if (w === undefined) widths.set(key, (w = doc.font(p.font).fontSize(size).widthOfString(p.text)));
    return w;
  };

  const lines = (text: string, max: number, size: number): Piece[][] => {
    const all: Piece[][] = [[]];
    let used = 0;
    for (const word of words(text)) {
      const w = word.reduce((n, p) => n + width(p, size), 0);
      const space = word[0]!.text === " ";
      if (used + w > max && !space && used) { all.push([]); used = 0; }
      if (space && !used) continue;
      all[all.length - 1]!.push(...word);
      used += w;
    }
    return all;
  };
  const line = (pieces: Piece[], x: number, top: number, size: number) => {
    const runs: Piece[] = [];
    for (const p of pieces) {
      const last = runs[runs.length - 1];
      if (last?.font === p.font) last.text += p.text;
      else runs.push({ ...p });
    }
    for (const r of runs) {
      const w = width(r, size);
      doc.font(r.font).fontSize(size).fillColor("#1f1f1f").text(r.text, x, top + 11, { lineBreak: false, baseline: "alphabetic" });
      x += w;
    }
  };
  const next = () => { doc.addPage(); page++; y = TOP; };
  const para = (text: string, gap: number, size = SIZE) => {
    const all = lines(text, WIDTH, size);
    if (y + all.length * LINE > BOTTOM) next();
    for (const l of all) { line(l, LEFT, y, size); y += LINE; }
    y += gap;
  };
  const cells = (texts: string[]) => {
    const all = texts.map((t, i) => lines(t, COLUMNS[i + 1]! - COLUMNS[i]! - 6, SIZE));
    const height = Math.max(...all.map((c) => c.length)) * LINE + 48.8;
    if (y + height > BOTTOM) next();
    doc.lineWidth(1).strokeColor("#1f1f1f");
    all.forEach((c, i) => {
      doc.rect(COLUMNS[i]!, y, COLUMNS[i + 1]! - COLUMNS[i]!, height).stroke();
      c.forEach((l, n) => line(l, COLUMNS[i]! + 2, y + 12 + n * LINE, SIZE));
    });
    y += height;
  };

  const blocks = leaseBlocks(form, presets, pages);
  blocks.forEach((b: Block, i) => {
    if (b.kind === "title") {
      const l = lines(b.text, WIDTH, SIZE)[0]!;
      line(l, (595.28 - l.reduce((n, p) => n + width(p, SIZE), 0)) / 2, y, SIZE);
      y += LINE + 30;
    } else if (b.kind === "h") {
      if (b.page && y > TOP) next();
      if (y > TOP) y += (b.before ?? 29) - GAP;
      // Never a heading alone at the foot of a page.
      const after = blocks[i + 1];
      const need = LINE + (b.after ?? 29) + (after && "text" in after ? lines(after.text, WIDTH, SIZE).length * LINE : 0);
      if (y + need > BOTTOM) next();
      para(`**${b.text}**`, b.after ?? 29, 12);
    } else if (b.kind === "sign") {
      if (y + 2 * LINE + GAP + 15 > BOTTOM) next();
      if (y > TOP) y += 15;
      para(`**Sign / ลงชื่อ: __________________________ (${b.role})**`, GAP);
      para(`(${b.name})`, GAP + 8);
    } else if (b.kind === "list") {
      next();
      const first = page;
      para(b.title, GAP + 1);
      cells(b.head);
      b.rows.forEach((r, n) => cells([String(n + 1), r, "", "", ""]));
      list = first === page ? String(first) : `${first}-${page}`;
    } else para(b.text, b.kind === "tight" ? 0 : GAP);
  });
  return { doc, list };
}

export async function leasePdf(form: LeaseForm, presets: LeasePresets): Promise<Buffer> {
  const files = fonts();
  // The agreement names the pages its list is on, so it's laid out once to know them.
  // How wide each word is, for both rounds. Never kept between requests: it holds the names.
  const widths = new Map<string, number>();
  let { doc, list } = draw(form, presets, files, "9-11", widths);
  if (list !== "9-11") doc = draw(form, presets, files, list, widths).doc;
  const chunks: Buffer[] = [];
  return await new Promise((resolve, reject) => {
    doc.on("data", (c: Buffer) => chunks.push(c)).on("end", () => resolve(Buffer.concat(chunks))).on("error", reject);
    doc.end();
  });
}
