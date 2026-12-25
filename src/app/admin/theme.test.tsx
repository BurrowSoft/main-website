// /admin is dark on every page, from one set of colors (theme.module.css), and what's written on them can be read.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import AdminLayout, { viewport } from "./layout";

const HERE = fileURLToPath(new URL(".", import.meta.url));
const files = fs
  .readdirSync(HERE, { recursive: true, encoding: "utf8" })
  .filter((f) => /\.(tsx?|css)$/.test(f) && !/\.test\.tsx?$/.test(f))
  .map((f) => ({ name: f.replace(/\\/g, "/"), text: fs.readFileSync(path.join(HERE, f), "utf8") }));
const css = files.filter((f) => f.name.endsWith(".css")).map((f) => f.text).join("\n");
const colors = new Map([...css.matchAll(/(--[a-z0-9-]+): (#[0-9a-f]{6})\b/g)].map((m) => [m[1], m[2]]));

const color = (name: string): string => {
  const hex = colors.get(name);
  if (!hex) throw new Error(`no color ${name}`);
  return hex;
};
// WCAG 2's contrast ratio.
const light = (hex: string) =>
  [0.2126, 0.7152, 0.0722].reduce((sum, weight, i) => {
    const c = parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16) / 255;
    return sum + weight * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  }, 0);
const contrast = (a: string, b: string) => {
  const [x, y] = [light(color(a)), light(color(b))] as const;
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

describe("the admin pages are dark", () => {
  it("the browser knows before the styles arrive, and the colors are on the whole page", () => {
    expect(viewport).toEqual({ colorScheme: "dark", themeColor: color("--page") });
    expect(css.match(/color-scheme: \w+/g)).toEqual(["color-scheme: dark"]);
    expect(renderToStaticMarkup(<AdminLayout>x</AdminLayout>)).toMatch(/<html lang="en" class="[^"]*admin[^"]*">/);
  });

  it("no page has a color of its own: no fixed Tailwind color, and no hex outside the style sheets' variables", () => {
    expect(files.length).toBeGreaterThan(10);
    const fixed = /\b(?:bg|text|border|outline|ring|fill|stroke|divide|decoration|accent|caret|shadow|from|via|to)-(?:white|black|(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d+)\b/;
    for (const { name, text } of files) {
      expect(text, name).not.toMatch(fixed);
      const own = name.endsWith(".css") ? text.replace(/--[a-z0-9-]+: #[0-9a-f]{6}\b/g, "") : text;
      expect(own.match(/#[0-9a-f]{6}\b/gi) ?? [], name).toEqual(name === "layout.tsx" ? [color("--page")] : []);
    }
  });

  it("text is at least 4.5 to 1 on what it's written on; edges and bars at least 3 to 1", () => {
    const words = [
      ...["--page", "--surface", "--raised"].flatMap((on) => [["--ink", on], ["--ink-2", on]] as const),
      ["--accent", "--page"], ["--surface", "--ink"], ["--warn-text", "--warn"], ["--care-text", "--care"],
      ...["--s1", "--s2", "--s3", "--s4"].map((on) => ["--on-bar", on] as const),
    ] as const;
    for (const [text, on] of words) expect(contrast(text, on), `${text} on ${on}`).toBeGreaterThanOrEqual(4.5);
    const shapes = ["--control", "--accent", "--s1", "--s2", "--s3", "--s4", "--o1", "--o2", "--o3", "--o4"];
    for (const shape of shapes) expect(contrast(shape, "--surface"), `${shape} on --surface`).toBeGreaterThanOrEqual(3);
  });
});
