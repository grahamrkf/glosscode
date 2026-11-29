// Writes the file-type icons in assets/file-icons/: one .ico per file type that GlossCode can be set to open, plus
// cnc.ico for any other extension, and the same icons as PNGs for Linux. GlossCode.exe carries the .ico files as
// resources (src/app/glosscode.rc.in) and the installer points each file type at its own
// (packaging/windows/glosscode.iss). On Linux, packaging/linux/glosscode-mime.xml names the file types and their icons.
//
// Each icon is a page with a folded corner. Thin amber gloss lines sit above thick navy code lines, the way the
// editor shows a program, and a tag at the bottom holds the extension in the colour of its control family. The
// GlossCode logo sits on the tag's corner. Small sizes are drawn simpler: at 32 px the tag fills the bottom of the
// page, and at 16 px there's no room for letters, so only the family colour is left.
//
// Needs Playwright with Chromium (npm install --no-save playwright), the same as tests/test_web.mjs.
//
//   node scripts/make-file-icons.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "assets", "file-icons");
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require("playwright")); } catch { ({ chromium } = await import("playwright")); }

// Colour of each control family. An extension can't tell a mill program from a lathe one, so colour goes by family.
const FAMILY = {
  general:    "#1d4f8f",   // used by many controls
  okuma:      "#e07b12",
  siemens:    "#138078",
  heidenhain: "#7a4fa8",
  other:      "#55606e",   // CNC: any other extension
};
// file name, text on the icon, family. Keep in step with the [Tasks] in packaging/windows/glosscode.iss.
export const ICONS = [
  ["nc", "NC", "general"], ["tap", "TAP", "general"], ["ngc", "NGC", "general"], ["eia", "EIA", "general"],
  ["min", "MIN", "okuma"], ["ssb", "SSB", "okuma"], ["sdf", "SDF", "okuma"],
  ["mpf", "MPF", "siemens"], ["spf", "SPF", "siemens"],
  ["h", "H", "heidenhain"],
  ["cnc", "CNC", "other"],
];
// Sizes Windows asks for at 100-250 % display scaling go in each .ico; the hicolor icon theme sizes are written as
// PNGs for Linux (png/<name>-<size>.png, installed as mimetypes/glosscode-<name>.png; see CMakeLists.txt).
const ICO_SIZES = [16, 20, 24, 32, 40, 48, 64, 256];
const PNG_SIZES = [16, 24, 32, 48, 64, 128, 256];
const SIZES = [...new Set([...ICO_SIZES, ...PNG_SIZES])].sort((a, b) => a - b);

let uid = 0;
function logo(x, y, w) { // the small 5-stripe logo (assets/logo/glosscode-small.svg), w units wide
  const p = "L" + (++uid), s = w / 512;
  return `<g transform="translate(${x} ${y}) scale(${s})"><defs>
<linearGradient id="${p}bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1d4f8f"/><stop offset=".55" stop-color="#0f2f5e"/><stop offset="1" stop-color="#081a36"/></linearGradient>
<linearGradient id="${p}a" x1="0" y1="64" x2="0" y2="448" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#cfe0f5"/></linearGradient>
<linearGradient id="${p}b" x1="0" y1="64" x2="0" y2="448" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ffd27a"/><stop offset="1" stop-color="#f08a1c"/></linearGradient>
<clipPath id="${p}s0"><rect y="62.5" width="512" height="79.8"/><rect y="216.1" width="512" height="79.8"/><rect y="369.7" width="512" height="79.8"/></clipPath>
<clipPath id="${p}s1"><rect y="140.8" width="512" height="76.8"/><rect y="294.4" width="512" height="76.8"/></clipPath></defs>
<rect x="16" y="16" width="480" height="480" rx="108" fill="url(#${p}bg)" stroke="#fff" stroke-width="20"/>
<g fill="none" stroke-width="92"><path d="M364.5 158.3 A146 146 0 1 0 402.0 256.0 H268" stroke="url(#${p}a)" clip-path="url(#${p}s0)"/>
<path d="M333.4 132.2 A146 146 0 1 0 333.4 379.8" stroke="url(#${p}b)" clip-path="url(#${p}s1)"/></g></g>`;
}

// Everything is drawn in a 256-unit box. The page runs x 44-220, y 12-244; the fold is the triangle
// (168,12) (168,64) (220,64), so nothing above y 64 may reach past x 156.
function icon(size, text, family) {
  const c = FAMILY[family], sw = Math.max(4, 256 / size);
  const page = `<path d="M44 12 H168 L220 64 V244 H44 Z" fill="#fff" stroke="#8a98ab" stroke-width="${sw}" stroke-linejoin="round"/>
<path d="M168 12 V64 H220 Z" fill="#dde4ee" stroke="#8a98ab" stroke-width="${sw}" stroke-linejoin="round"/>`;
  const bar = (y, w, h, col) => `<rect x="64" y="${y}" width="${w}" height="${h}" fill="${col}"/>`;
  const gloss = "#f0a030", code = "#1d4f8f";
  const label = (cx, cy, maxW, maxS) => {
    const s = Math.min(maxS, maxW / (0.6 * text.length));
    return `<text x="${cx}" y="${cy}" font-family="Plex Mono" font-weight="600" font-size="${s}" fill="#fff" text-anchor="middle" dominant-baseline="central">${text}</text>`;
  };
  if (size <= 20) {
    return page + bar(40, 80, 16, gloss) + bar(72, 128, 16, code) + bar(104, 80, 16, gloss) + bar(136, 128, 16, code) +
      `<rect x="44" y="176" width="176" height="68" fill="${c}"/>`;
  }
  if (size <= 40) {
    return page + bar(40, 72, 10, gloss) + bar(58, 92, 14, code) + bar(84, 64, 10, gloss) + bar(102, 128, 14, code) +
      `<rect x="44" y="138" width="176" height="106" fill="${c}"/>` + label(132, 191, 160, 100);
  }
  // full size: four gloss + code pairs, the first one clear of the fold
  const pairs = [[56, 92], [70, 128], [80, 136], [48, 96]];
  let lines = "", y = 34;
  for (const [g, k] of pairs) { lines += bar(y, g, 6, gloss) + bar(y + 11, k, 12, code); y += 32; }
  return page + lines + `<rect x="64" y="172" width="136" height="56" rx="8" fill="${c}"/>` + label(132, 200, 120, 46) + logo(176, 196, 56);
}

// An .ico holding PNG images (Windows Vista and later read these at every size).
function ico(pngs) {
  const head = Buffer.alloc(6 + 16 * pngs.length);
  head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(pngs.length, 4);
  let off = head.length;
  pngs.forEach(([size, data], i) => {
    const e = 6 + 16 * i;
    head.writeUInt8(size >= 256 ? 0 : size, e); head.writeUInt8(size >= 256 ? 0 : size, e + 1);
    head.writeUInt8(0, e + 2); head.writeUInt8(0, e + 3);
    head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6);
    head.writeUInt32LE(data.length, e + 8); head.writeUInt32LE(off, e + 12);
    off += data.length;
  });
  return Buffer.concat([head, ...pngs.map(p => p[1])]);
}

const font = fs.readFileSync(path.join(ROOT, "assets", "fonts", "ibm-plex-mono-latin-600-normal.woff2")).toString("base64");
const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
let html = `<style>@font-face{font-family:"Plex Mono";font-weight:600;src:url(data:font/woff2;base64,${font})}
body{margin:0;background:transparent}svg{display:block}</style>`;
for (const [name, text, fam] of ICONS) for (const s of SIZES)
  html += `<svg id="${name}-${s}" width="${s}" height="${s}" viewBox="0 0 256 256" xmlns="http://www.w3.org/2000/svg">${icon(s, text, fam)}</svg>`;
await page.setContent(html);
await page.evaluate(() => document.fonts.ready);
fs.mkdirSync(path.join(OUT, "png"), { recursive: true });
for (const [name] of ICONS) {
  const png = {};
  for (const s of SIZES) png[s] = await page.locator(`#${name}-${s}`).screenshot({ omitBackground: true });
  fs.writeFileSync(path.join(OUT, name + ".ico"), ico(ICO_SIZES.map(s => [s, png[s]])));
  for (const s of PNG_SIZES) fs.writeFileSync(path.join(OUT, "png", `${name}-${s}.png`), png[s]);
}
await browser.close();
console.log(`Wrote ${ICONS.length} icons to ${path.relative(ROOT, OUT)}`);
