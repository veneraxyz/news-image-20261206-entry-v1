// news-image-20261206 — one image summing up world news of Sunday 6 December 2026.
// Fully procedural: software canvas + hand-written 5x7 bitmap font + minimal PNG
// encoder. No embedded image data, no network, no randomness — deterministic output.
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const W = 1024;
const H = 1024;

// ---- palette ----
const NAVY = [13, 27, 46] as const;       // page background
const BAND = [14, 34, 56] as const;       // masthead band
const CARD = [19, 42, 69] as const;       // story panel
const CARD_LINE = [35, 65, 95] as const;  // panel border
const WHITE = [245, 247, 250] as const;
const MUTED = [176, 196, 214] as const;   // sub-label grey-blue
const AMBER = [255, 178, 36] as const;    // date / rules
const RED = [229, 72, 77] as const;
const ORANGE = [247, 107, 21] as const;
const GOLD = [255, 178, 36] as const;
const TEAL = [61, 214, 140] as const;
const BLUE = [110, 155, 255] as const;
const VIOLET = [176, 141, 255] as const;

type RGB = readonly [number, number, number];

// ---- CRC32 (PNG chunk checksums) ----
const CRC_TABLE: number[] = (() => {
  const t: number[] = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t.push(c >>> 0);
  }
  return t;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, "ascii"), data])), 8 + data.length);
  return out;
}

// ---- minimal PNG encoder: 8-bit RGB, filter 0 ----
function encodePng(w: number, h: number, rgb: Uint8Array): Buffer {
  const raw = Buffer.alloc(h * (1 + w * 3));
  for (let y = 0; y < h; y++) {
    raw[y * (1 + w * 3)] = 0; // filter: none
    raw.set(rgb.subarray(y * w * 3, (y + 1) * w * 3), y * (1 + w * 3) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type: RGB
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", deflateSync(raw, { level: 9 })),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---- software canvas ----
class Canvas {
  readonly w: number;
  readonly h: number;
  readonly px: Uint8Array;
  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.px = new Uint8Array(w * h * 3);
  }
  set(x: number, y: number, c: RGB): void {
    x = Math.floor(x);
    y = Math.floor(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 3;
    this.px[i] = c[0];
    this.px[i + 1] = c[1];
    this.px[i + 2] = c[2];
  }
  rect(x: number, y: number, w: number, h: number, c: RGB): void {
    x = Math.floor(x);
    y = Math.floor(y);
    w = Math.floor(w);
    h = Math.floor(h);
    for (let yy = y; yy < y + h; yy++)
      for (let xx = x; xx < x + w; xx++) this.set(xx, yy, c);
  }
  // Bresenham line with square brush of given width
  line(x0: number, y0: number, x1: number, y1: number, c: RGB, wd = 1): void {
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    let x = x0;
    let y = y0;
    for (;;) {
      this.rect(x - Math.floor(wd / 2), y - Math.floor(wd / 2), wd, wd, c);
      if (x === x1 && y === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x += sx; }
      if (e2 <= dx) { err += dx; y += sy; }
    }
  }
  circle(cx: number, cy: number, r: number, c: RGB): void {
    for (let y = -r; y <= r; y++)
      for (let x = -r; x <= r; x++)
        if (x * x + y * y <= r * r) this.set(cx + x, cy + y, c);
  }
  circleOutline(cx: number, cy: number, r: number, c: RGB, wd = 3): void {
    for (let a = 0; a < 360; a += 1) {
      const rad = (a * Math.PI) / 180;
      this.rect(
        Math.round(cx + r * Math.cos(rad)) - Math.floor(wd / 2),
        Math.round(cy + r * Math.sin(rad)) - Math.floor(wd / 2),
        wd, wd, c,
      );
    }
  }
  // scanline fill of a simple polygon
  polygon(pts: Array<readonly [number, number]>, c: RGB): void {
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [, y] of pts) { minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
    for (let y = Math.ceil(minY); y <= Math.floor(maxY); y++) {
      const xs: number[] = [];
      for (let i = 0; i < pts.length; i++) {
        const [x0, y0] = pts[i];
        const [x1, y1] = pts[(i + 1) % pts.length];
        if ((y0 <= y && y1 > y) || (y1 <= y && y0 > y)) {
          xs.push(x0 + ((y - y0) * (x1 - x0)) / (y1 - y0));
        }
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        for (let x = Math.ceil(xs[k]); x <= Math.floor(xs[k + 1]); x++) this.set(x, y, c);
      }
    }
  }
  star(cx: number, cy: number, rOuter: number, rInner: number, c: RGB): void {
    const pts: Array<readonly [number, number]> = [];
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? rOuter : rInner;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      pts.push([Math.round(cx + r * Math.cos(a)), Math.round(cy + r * Math.sin(a))]);
    }
    this.polygon(pts, c);
  }
}

// ---- hand-written 5x7 bitmap font ----
// Each glyph is 7 rows; each row is a 5-bit number, bit 4 = leftmost column.
const FONT: Record<string, number[]> = {
  "A": [14, 17, 17, 31, 17, 17, 17],
  "B": [30, 17, 17, 30, 17, 17, 30],
  "C": [15, 16, 16, 16, 16, 16, 15],
  "D": [30, 17, 17, 17, 17, 17, 30],
  "E": [31, 16, 16, 30, 16, 16, 31],
  "F": [31, 16, 16, 30, 16, 16, 16],
  "G": [15, 16, 16, 23, 17, 17, 14],
  "H": [17, 17, 17, 31, 17, 17, 17],
  "I": [14, 4, 4, 4, 4, 4, 14],
  "J": [7, 2, 2, 2, 2, 18, 12],
  "K": [17, 18, 20, 24, 20, 18, 17],
  "L": [16, 16, 16, 16, 16, 16, 31],
  "M": [17, 27, 21, 21, 17, 17, 17],
  "N": [17, 25, 25, 21, 19, 19, 17],
  "O": [14, 17, 17, 17, 17, 17, 14],
  "P": [30, 17, 17, 30, 16, 16, 16],
  "Q": [14, 17, 17, 17, 21, 18, 13],
  "R": [30, 17, 17, 30, 20, 18, 17],
  "S": [15, 16, 16, 14, 1, 1, 30],
  "T": [31, 4, 4, 4, 4, 4, 4],
  "U": [17, 17, 17, 17, 17, 17, 14],
  "V": [17, 17, 17, 17, 17, 10, 4],
  "W": [17, 17, 17, 21, 21, 27, 17],
  "X": [17, 17, 10, 4, 10, 17, 17],
  "Y": [17, 17, 10, 4, 4, 4, 4],
  "Z": [31, 1, 2, 4, 8, 16, 31],
  "0": [14, 19, 21, 25, 17, 17, 14],
  "1": [4, 12, 4, 4, 4, 4, 14],
  "2": [14, 17, 1, 2, 4, 8, 31],
  "3": [30, 1, 1, 14, 1, 1, 30],
  "4": [2, 6, 10, 18, 31, 2, 2],
  "5": [31, 16, 30, 1, 1, 17, 14],
  "6": [14, 16, 16, 30, 17, 17, 14],
  "7": [31, 1, 2, 4, 4, 4, 4],
  "8": [14, 17, 17, 14, 17, 17, 14],
  "9": [14, 17, 17, 15, 1, 1, 14],
  " ": [0, 0, 0, 0, 0, 0, 0],
  ",": [0, 0, 0, 0, 0, 12, 4],
  ".": [0, 0, 0, 0, 0, 0, 12],
  ":": [0, 12, 12, 0, 12, 12, 0],
  "-": [0, 0, 0, 14, 0, 0, 0],
  "'": [0, 4, 4, 4, 0, 0, 0],
  "/": [1, 2, 2, 4, 4, 8, 16],
  "%": [25, 26, 2, 4, 8, 22, 19],
  "$": [4, 15, 21, 14, 5, 30, 4],
  "(": [2, 4, 8, 8, 8, 4, 2],
  ")": [8, 4, 2, 2, 2, 4, 8],
  "&": [12, 18, 20, 8, 21, 18, 13],
  "!": [4, 4, 4, 4, 4, 0, 4],
  "?": [14, 17, 1, 2, 4, 0, 4],
  "+": [0, 4, 4, 14, 4, 4, 0],
  "=": [0, 0, 31, 0, 31, 0, 0],
  "\u2022": [0, 0, 14, 14, 14, 0, 0], // bullet
};

const CHAR_W = 6; // 5 glyph columns + 1 spacing column, in font units
const CHAR_H = 7;

function textWidth(text: string, scale: number): number {
  return text.length * CHAR_W * scale - scale;
}

function drawChar(cv: Canvas, x: number, y: number, ch: string, scale: number, c: RGB): void {
  const g = FONT[ch] ?? FONT["?"];
  for (let r = 0; r < 7; r++) {
    const bits = g[r];
    for (let col = 0; col < 5; col++) {
      if (bits & (1 << (4 - col))) {
        cv.rect(x + col * scale, y + r * scale, scale, scale, c);
      }
    }
  }
}

function drawText(cv: Canvas, x: number, y: number, text: string, scale: number, c: RGB): void {
  const up = text.toUpperCase();
  for (let i = 0; i < up.length; i++) {
    drawChar(cv, x + i * CHAR_W * scale, y, up[i], scale, c);
  }
}

function drawTextCentered(cv: Canvas, cx: number, y: number, text: string, scale: number, c: RGB): void {
  drawText(cv, cx - Math.floor(textWidth(text, scale) / 2), y, text, scale, c);
}

// Greedy word wrap: returns lines that fit maxPx at the given scale.
function wrapText(text: string, maxPx: number, scale: number): string[] {
  const maxChars = Math.max(1, Math.floor(maxPx / (CHAR_W * scale)));
  const words = text.toUpperCase().split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    if (cur === "") { cur = w; continue; }
    if (cur.length + 1 + w.length <= maxChars) cur += " " + w;
    else { lines.push(cur); cur = w; }
  }
  if (cur !== "") lines.push(cur);
  return lines;
}

// ---- pictograms (drawn with primitives, one per story) ----
type Pict = (cv: Canvas, x: number, y: number, c: RGB) => void;

// Scales of justice: pole, crossbar, two hanging pans.
const picScales: Pict = (cv, x, y, c) => {
  const cx = x + 48;
  cv.line(cx, y + 8, cx, y + 78, c, 5);
  cv.line(cx - 34, y + 16, cx + 34, y + 16, c, 5);
  cv.circle(cx, y + 8, 6, c);
  cv.line(cx - 34, y + 16, cx - 34, y + 34, c, 3);
  cv.line(cx + 34, y + 16, cx + 34, y + 34, c, 3);
  cv.polygon([[cx - 48, y + 34], [cx - 20, y + 34], [cx - 34, y + 56]], c);
  cv.polygon([[cx + 20, y + 34], [cx + 48, y + 34], [cx + 34, y + 56]], c);
  cv.rect(x + 8, y + 78, 80, 6, c);
};

// Flame: outer orange-red tongue + inner gold tongue.
const picFlame: Pict = (cv, x, y, c) => {
  const cx = x + 48;
  cv.polygon(
    [
      [cx, y + 4], [cx + 26, y + 34], [cx + 34, y + 58],
      [cx + 18, y + 84], [cx - 18, y + 84], [cx - 34, y + 58], [cx - 24, y + 36],
    ],
    c,
  );
  cv.polygon(
    [
      [cx, y + 34], [cx + 14, y + 54], [cx + 12, y + 74],
      [cx - 12, y + 74], [cx - 14, y + 54],
    ],
    GOLD,
  );
};

// Mountain with snow cap: a mine in the hills.
const picMountain: Pict = (cv, x, y, c) => {
  cv.polygon([[x + 4, y + 84], [x + 48, y + 10], [x + 92, y + 84]], c);
  cv.polygon([[x + 34, y + 34], [x + 48, y + 10], [x + 62, y + 34], [x + 54, y + 40], [x + 48, y + 32], [x + 42, y + 40]], WHITE);
  cv.polygon([[x + 62, y + 84], [x + 80, y + 48], [x + 96, y + 84]], MUTED);
};

// Jet in flight, nose to the right.
const picJet: Pict = (cv, x, y, c) => {
  cv.polygon(
    [
      [x + 4, y + 44], [x + 34, y + 36], [x + 78, y + 36],
      [x + 94, y + 44], [x + 78, y + 52], [x + 34, y + 52],
    ],
    c,
  );
  cv.polygon([[x + 30, y + 44], [x + 52, y + 78], [x + 62, y + 78], [x + 52, y + 44]], c);
  cv.polygon([[x + 34, y + 44], [x + 50, y + 16], [x + 60, y + 16], [x + 54, y + 44]], c);
  cv.polygon([[x + 4, y + 44], [x + 16, y + 30], [x + 22, y + 30], [x + 18, y + 44]], c);
};

// Shield with a star: the war toll.
const picShield: Pict = (cv, x, y, c) => {
  cv.polygon(
    [
      [x + 14, y + 6], [x + 82, y + 6], [x + 82, y + 46],
      [x + 48, y + 86], [x + 14, y + 46],
    ],
    c,
  );
  cv.star(x + 48, y + 40, 20, 8, NAVY);
};

// Falling chart: three descending bars + a down arrow.
const picChart: Pict = (cv, x, y, c) => {
  cv.rect(x + 12, y + 14, 16, 66, c);
  cv.rect(x + 38, y + 34, 16, 46, c);
  cv.rect(x + 64, y + 54, 16, 26, c);
  cv.line(x + 8, y + 10, x + 88, y + 66, WHITE, 5);
  cv.polygon([[x + 88, y + 66], [x + 66, y + 62], [x + 82, y + 82]], WHITE);
};

// Small globe for the masthead: outline + meridians.
function drawGlobe(cv: Canvas, cx: number, cy: number, r: number, c: RGB): void {
  cv.circleOutline(cx, cy, r, c, 4);
  cv.line(cx - r, cy, cx + r, cy, c, 3);
  cv.line(cx, cy - r, cx, cy + r, c, 3);
  for (let k = -1; k <= 1; k++) {
    const yy = Math.round(cy + (k * r) / 2);
    const half = Math.round(Math.sqrt(Math.max(0, r * r - (yy - cy) * (yy - cy))));
    cv.line(cx - half, yy, cx + half, yy, c, 2);
  }
}

// ---- the day's stories (researched 6 Dec 2026; labels kept short and factual) ----
interface Story {
  kicker: string;
  headline: string;
  sub: string;
  accent: RGB;
  pic: Pict;
}

const STORIES: Story[] = [
  {
    kicker: "USA \u2022 TEXAS",
    headline: "FORT HOOD SHOOTER EXECUTED",
    sub: "Nidal Hasan put to death by firing squad. 13 killed in the 2009 attack.",
    accent: RED,
    pic: picScales,
  },
  {
    kicker: "CHINA \u2022 FUJIAN",
    headline: "TUNNEL FIRE KILLS 26",
    sub: "Truck blaze on the Shenyang-Haikou expressway in Fuding.",
    accent: ORANGE,
    pic: picFlame,
  },
  {
    kicker: "PAKISTAN",
    headline: "MINE ATTACK KILLS 8",
    sub: "Gunmen hit Barrick's Reko Diq gold and copper mine. Hostages freed.",
    accent: GOLD,
    pic: picMountain,
  },
  {
    kicker: "MIDDLE EAST",
    headline: "HOUTHIS THREATEN RIYADH",
    sub: "Saudi-led coalition responds. US F-16 pilot rescued off Oman.",
    accent: TEAL,
    pic: picJet,
  },
  {
    kicker: "UKRAINE WAR",
    headline: "600,000 RUSSIAN TROOPS KILLED",
    sub: "MI6 chief gives the toll as the war grinds on.",
    accent: BLUE,
    pic: picShield,
  },
  {
    kicker: "ECONOMY",
    headline: "US JOBS FALL, BITCOIN SLIPS",
    sub: "6,000 jobs lost in November. Bitcoin trades below $41,000.",
    accent: VIOLET,
    pic: picChart,
  },
];

const FOOTER = [
  "ALSO TODAY: TRUMP ARRIVES IN CHINA FOR SUMMIT WITH XI AND PUTIN",
  "BRENTFORD 1-1 MAN CITY  \u2022  HADJAR TAKES MAIDEN F1 POLE IN ABU DHABI",
];

function drawPanel(cv: Canvas, px: number, py: number, pw: number, ph: number, s: Story): void {
  cv.rect(px, py, pw, ph, CARD);
  // border
  cv.rect(px, py, pw, 2, CARD_LINE);
  cv.rect(px, py + ph - 2, pw, 2, CARD_LINE);
  cv.rect(px, py, 2, ph, CARD_LINE);
  cv.rect(px + pw - 2, py, 2, ph, CARD_LINE);
  // accent bar
  cv.rect(px, py, 10, ph, s.accent);
  // pictogram
  s.pic(cv, px + 24, py + Math.floor((ph - 88) / 2), s.accent);
  // text
  const tx = px + 134;
  const tw = pw - 134 - 16;
  drawText(cv, tx, py + 20, s.kicker, 2, s.accent);
  const headLines = wrapText(s.headline, tw, 4);
  let y = py + 50;
  for (const ln of headLines) {
    drawText(cv, tx, y, ln, 4, WHITE);
    y += 30;
  }
  const subLines = wrapText(s.sub, tw, 2);
  y += 10;
  for (const ln of subLines) {
    drawText(cv, tx, y, ln, 2, MUTED);
    y += 18;
  }
}

function buildImage(): Buffer {
  const cv = new Canvas(W, H);
  cv.rect(0, 0, W, H, NAVY);

  // ---- masthead ----
  cv.rect(0, 0, W, 196, BAND);
  drawText(cv, 32, 28, "WORLD NEWS", 7, WHITE);
  drawText(cv, 32, 104, "SUNDAY, 6 DECEMBER 2026", 6, AMBER);
  drawText(cv, 32, 164, "THE DAY IN SIX STORIES", 2, MUTED);
  drawGlobe(cv, 950, 98, 55, AMBER);
  cv.rect(0, 196, W, 4, AMBER);

  // ---- six story panels: 2 columns x 3 rows ----
  const margin = 16;
  const gap = 16;
  const pw = (W - margin * 2 - gap) / 2;
  const ph = 244;
  const rows = [212, 468, 724];
  for (let i = 0; i < STORIES.length; i++) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    drawPanel(cv, margin + col * (pw + gap), rows[row], pw, ph, STORIES[i]);
  }

  // ---- footer ticker ----
  drawTextCentered(cv, W / 2, 980, FOOTER[0], 2, WHITE);
  drawTextCentered(cv, W / 2, 1000, FOOTER[1], 2, MUTED);

  return encodePng(W, H, cv.px);
}

function main(): void {
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, "entry.png"), buildImage());
}

main();
