// The World's Worst Guard Dog: The Snack Heist
// Pure-Node procedural illustration. No dependencies, no text anywhere.
// Renders a proud, dopey guard dog rearing up like a waiter and pouring a
// tilted cookie jar into a delighted raccoon's open sack on a kitchen
// counter, while its empty guard bed sits ignored in the corner.
// Output: /output/entry.png, exactly 1024x1024, wordless.
import { mkdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

const W = 1024;
const H = 1024;
const px = new Uint8Array(W * H * 3);

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;

// ---- signed-distance helpers (distances in pixels, negative = inside) ----
function sdCircle(x, y, cx, cy, r) {
  return Math.hypot(x - cx, y - cy) - r;
}
function sdEllipse(x, y, cx, cy, rx, ry, rot = 0) {
  let dx = x - cx;
  let dy = y - cy;
  if (rot !== 0) {
    const c = Math.cos(-rot);
    const s = Math.sin(-rot);
    const tx = dx * c - dy * s;
    dy = dx * s + dy * c;
    dx = tx;
  }
  const q = Math.hypot(dx / rx, dy / ry);
  return (q - 1) * Math.min(rx, ry);
}
function sdRRect(x, y, cx, cy, hw, hh, r, rot = 0) {
  let dx = x - cx;
  let dy = y - cy;
  if (rot !== 0) {
    const c = Math.cos(-rot);
    const s = Math.sin(-rot);
    const tx = dx * c - dy * s;
    dy = dx * s + dy * c;
    dx = tx;
  }
  const qx = Math.abs(dx) - (hw - r);
  const qy = Math.abs(dy) - (hh - r);
  const ax = Math.max(qx, 0);
  const ay = Math.max(qy, 0);
  return Math.hypot(ax, ay) + Math.min(Math.max(qx, qy), 0) - r;
}
function sdCapsule(x, y, x1, y1, x2, y2, r) {
  const pax = x - x1;
  const pay = y - y1;
  const bax = x2 - x1;
  const bay = y2 - y1;
  const h = clamp((pax * bax + pay * bay) / (bax * bax + bay * bay), 0, 1);
  return Math.hypot(pax - bax * h, pay - bay * h) - r;
}
function sdTriangle(x, y, ax, ay, bx, by, cx, cy) {
  const edge = (px_, py_, qx, qy) => {
    const ex = qx - px_;
    const ey = qy - py_;
    const wx = x - px_;
    const wy = y - py_;
    const t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey), 0, 1);
    const d = Math.hypot(wx - ex * t, wy - ey * t);
    const cross = ex * wy - ey * wx;
    return { d, cross };
  };
  const e1 = edge(ax, ay, bx, by);
  const e2 = edge(bx, by, cx, cy);
  const e3 = edge(cx, cy, ax, ay);
  const inside =
    (e1.cross >= 0 && e2.cross >= 0 && e3.cross >= 0) ||
    (e1.cross <= 0 && e2.cross <= 0 && e3.cross <= 0);
  const d = Math.min(e1.d, e2.d, e3.d);
  return inside ? -d : d;
}

// Painter's algorithm shape list: [sdfFn, [r,g,b], alpha, bbox]
// Each shape carries a bounding box so the rasteriser only evaluates its
// SDF near the shape instead of across all 1M pixels.
const shapes = [];
function add(fn, color, alpha = 1, bbox = [0, 0, W, H]) {
  shapes.push([fn, color, alpha, bbox]);
}
const circ = (cx, cy, r, color, a = 1) =>
  add((x, y) => sdCircle(x, y, cx, cy, r), color, a, [
    cx - r - 2,
    cy - r - 2,
    cx + r + 2,
    cy + r + 2,
  ]);
const ell = (cx, cy, rx, ry, color, rot = 0, a = 1) => {
  const m = Math.max(rx, ry) + 2;
  add((x, y) => sdEllipse(x, y, cx, cy, rx, ry, rot), color, a, [
    cx - m,
    cy - m,
    cx + m,
    cy + m,
  ]);
};
const rr = (cx, cy, hw, hh, r, color, rot = 0, a = 1) => {
  const m = Math.hypot(hw, hh) + 2;
  add((x, y) => sdRRect(x, y, cx, cy, hw, hh, r, rot), color, a, [
    cx - m,
    cy - m,
    cx + m,
    cy + m,
  ]);
};
const cap = (x1, y1, x2, y2, r, color, a = 1) =>
  add((x, y) => sdCapsule(x, y, x1, y1, x2, y2, r), color, a, [
    Math.min(x1, x2) - r - 2,
    Math.min(y1, y2) - r - 2,
    Math.max(x1, x2) + r + 2,
    Math.max(y1, y2) + r + 2,
  ]);
const tri = (ax, ay, bx, by, cx, cy, color, a = 1) =>
  add((x, y) => sdTriangle(x, y, ax, ay, bx, by, cx, cy), color, a, [
    Math.min(ax, bx, cx) - 2,
    Math.min(ay, by, cy) - 2,
    Math.max(ax, bx, cx) + 2,
    Math.max(ay, by, cy) + 2,
  ]);

// Palette
const WALL_TOP = [255, 236, 205];
const WALL_BOT = [255, 214, 170];
const TILE = [178, 224, 214];
const TILE_LINE = [150, 205, 196];
const COUNTER = [146, 96, 62];
const COUNTER_TOP = [196, 140, 92];
const CABINET = [58, 112, 110];
const CABINET_DARK = [44, 92, 90];
const FLOOR = [222, 178, 132];
const DOG = [240, 178, 92];
const DOG_DARK = [214, 138, 62];
const DOG_CREAM = [255, 238, 205];
const EAR = [160, 96, 52];
const NOSE = [74, 48, 44];
const TONGUE = [244, 120, 140];
const COLLAR = [220, 72, 72];
const RAC = [148, 152, 164];
const RAC_DARK = [92, 96, 112];
const RAC_CREAM = [238, 238, 240];
const SACK = [176, 128, 78];
const SACK_DARK = [140, 98, 56];
const COOKIE = [206, 150, 84];
const COOKIE_DARK = [170, 112, 56];
const CHIP = [92, 56, 36];
const GLASS = [205, 238, 244];
const HEART = [244, 102, 128];
const SPARK = [255, 196, 64];
const BED = [96, 140, 196];
const BED_DARK = [72, 112, 168];
const INK = [52, 40, 36];

// ---------- kitchen backdrop ----------
// Backsplash tile band behind the counter
rr(512, 520, 512, 150, 4, TILE);
for (let i = 0; i <= 8; i++) cap(i * 128, 372, i * 128, 668, 3, TILE_LINE);
for (let j = 0; j < 3; j++) cap(0, 420 + j * 96, 1024, 420 + j * 96, 3, TILE_LINE);
// Round window, upper left, moonlit pantry glow
circ(168, 168, 108, [120, 84, 60]);
circ(168, 168, 94, [52, 70, 116]);
circ(196, 140, 34, [255, 240, 190]);
circ(182, 132, 30, [52, 70, 116]);
cap(168, 74, 168, 262, 7, [120, 84, 60]);
cap(74, 168, 262, 168, 7, [120, 84, 60]);
// Hanging pan silhouettes, upper right (kept simple and wordless)
cap(858, 60, 858, 128, 6, [110, 110, 118]);
circ(858, 178, 52, [150, 154, 164]);
circ(858, 178, 40, [128, 132, 144]);

// Counter slab + cabinets
rr(512, 652, 512, 26, 10, COUNTER_TOP);
rr(512, 682, 512, 12, 4, COUNTER);
rr(512, 800, 512, 108, 4, CABINET);
for (let i = 0; i < 4; i++) {
  rr(140 + i * 248, 800, 104, 84, 14, CABINET_DARK);
  cap(196 + i * 248, 758, 196 + i * 248, 800, 7, [236, 196, 120]);
}
// Floor + rug
rr(512, 964, 512, 62, 2, FLOOR);
ell(430, 962, 330, 44, [206, 110, 96]);
ell(430, 962, 270, 34, [226, 140, 116]);

// ---------- the ignored guard bed (empty, bottom left) ----------
ell(150, 918, 128, 46, BED_DARK);
ell(150, 904, 122, 44, BED);
ell(150, 900, 88, 30, [150, 186, 228]);
ell(96, 884, 40, 22, DOG_CREAM, -0.3); // untouched pillow

// ---------- raccoon thief on the counter (right) ----------
// Striped tail curling behind
cap(884, 600, 962, 560, 34, RAC);
cap(916, 586, 946, 564, 34, RAC_DARK);
cap(884, 600, 918, 580, 34, RAC);
cap(950, 566, 972, 548, 26, RAC_DARK);
// Body, belly, feet
ell(852, 548, 82, 92, RAC, -0.12);
ell(836, 566, 52, 66, RAC_CREAM, -0.12);
ell(796, 636, 34, 16, RAC_DARK);
ell(884, 636, 34, 16, RAC_DARK);
// Head + ears + mask
tri(788, 396, 812, 340, 836, 392, RAC);
tri(856, 388, 896, 338, 904, 398, RAC);
tri(800, 388, 814, 358, 828, 386, [244, 180, 188]);
tri(868, 382, 892, 356, 896, 390, [244, 180, 188]);
circ(846, 448, 72, RAC);
ell(846, 452, 66, 40, RAC_DARK); // bandit mask
ell(846, 492, 40, 30, RAC_CREAM); // muzzle
ell(846, 478, 15, 11, NOSE);
cap(826, 502, 846, 512, 5, INK); // smug grin
cap(846, 512, 870, 500, 5, INK);
// Gleeful eyes (happy arcs via dark discs + highlights)
circ(818, 446, 11, INK);
circ(876, 446, 11, INK);
circ(822, 442, 4, [255, 255, 255]);
circ(880, 442, 4, [255, 255, 255]);
ell(792, 486, 16, 10, [248, 168, 176], 0, 0.8); // blush
ell(900, 486, 16, 10, [248, 168, 176], 0, 0.8);
// Arms reaching to hold the sack wide open
cap(790, 540, 716, 566, 22, RAC);
cap(792, 596, 724, 612, 22, RAC);
circ(712, 568, 20, RAC_DARK);
circ(720, 614, 20, RAC_DARK);

// ---------- the loot sack (centre-right, held open) ----------
tri(636, 566, 756, 566, 786, 648, SACK);
tri(636, 566, 786, 648, 612, 648, SACK);
ell(696, 644, 80, 14, SACK_DARK);
ell(696, 566, 66, 24, SACK_DARK); // rim
ell(696, 562, 56, 18, [84, 56, 34]); // dark opening
// Cookies already heaped inside the sack mouth
circ(662, 552, 24, COOKIE);
circ(706, 544, 27, COOKIE);
circ(736, 556, 21, COOKIE_DARK);
circ(700, 538, 5, CHIP);
circ(716, 552, 5, CHIP);
circ(656, 546, 5, CHIP);

// ---------- the guard dog (centre-left, rearing like a waiter) ----------
// Tail first (behind body), wagging low and clear of the counter snacks
cap(282, 792, 196, 726, 28, DOG);
cap(196, 726, 176, 680, 22, DOG);
circ(174, 674, 20, DOG_CREAM);
// Hind legs planted proudly on the rug
cap(330, 806, 306, 922, 42, DOG);
cap(452, 806, 486, 922, 42, DOG);
ell(292, 934, 52, 22, DOG_CREAM);
ell(508, 934, 52, 22, DOG_CREAM);
cap(272, 926, 272, 940, 4, DOG_DARK);
cap(300, 926, 300, 940, 4, DOG_DARK);
cap(492, 926, 492, 940, 4, DOG_DARK);
cap(520, 926, 520, 940, 4, DOG_DARK);
// Big proud torso leaning toward the counter
ell(392, 668, 128, 176, DOG, 0.22);
ell(424, 700, 86, 132, DOG_CREAM, 0.22);
// Collar with a round tag (no letters, just a shiny disc)
cap(352, 492, 452, 532, 20, COLLAR);
circ(424, 544, 17, SPARK);
circ(424, 544, 10, [255, 220, 120]);
// Head: dopey, ecstatic, eyes squeezed shut with pride
circ(392, 408, 104, DOG);
ell(300, 430, 40, 84, EAR, 0.35); // floppy ear
ell(486, 420, 34, 72, EAR, -0.3);
ell(442, 452, 62, 46, DOG_CREAM); // snout
ell(488, 434, 24, 18, NOSE);
circ(496, 428, 7, [255, 255, 255]);
cap(446, 478, 486, 472, 6, INK); // open grin line
ell(462, 502, 24, 34, TONGUE, 0.15); // lolling tongue
cap(462, 478, 464, 524, 4, [214, 84, 108]);
// Happy closed eyes: blissful upside-down-U arcs (middle point highest)
cap(330, 402, 352, 386, 8, INK);
cap(352, 386, 376, 400, 8, INK);
cap(414, 396, 434, 382, 8, INK);
cap(434, 382, 454, 394, 8, INK);
// Raised brows of pure helpfulness
cap(328, 362, 372, 352, 8, EAR);
cap(412, 354, 452, 360, 8, EAR);
ell(322, 452, 22, 14, [248, 168, 140], 0, 0.85); // blush
// Front legs stretched up, presenting the jar like fine wine
cap(452, 580, 560, 470, 36, DOG);
cap(420, 616, 590, 502, 36, DOG_DARK);

// ---------- cookie jar, tilted mid-pour (upper centre) ----------
// Glass body, rotated so the mouth points down-right toward the sack.
// A slightly larger teal silhouette behind it gives the glass an outline.
rr(612, 408, 84, 110, 34, [120, 190, 204], 0.72);
rr(612, 408, 78, 104, 30, GLASS, 0.72, 0.92);
// Cookies visible inside the glass, strung along the jar's tilted axis
circ(566, 356, 27, COOKIE);
circ(596, 400, 29, COOKIE_DARK);
circ(626, 442, 27, COOKIE);
circ(580, 420, 23, COOKIE);
circ(572, 350, 5, CHIP);
circ(602, 394, 6, CHIP);
circ(632, 436, 5, CHIP);
circ(574, 414, 5, CHIP);
// Glass rim + highlight streak
rr(676, 478, 52, 20, 10, [170, 222, 232], 0.72);
cap(556, 340, 612, 430, 10, [255, 255, 255], 0.75);
// Lid popped off, floating with a little spin arc
ell(724, 356, 46, 18, COLLAR, 0.5);
ell(724, 348, 46, 14, [238, 110, 110], 0.5);
circ(724, 336, 12, COLLAR);
// Paws gripping the jar
circ(566, 472, 30, DOG);
circ(598, 498, 30, DOG_CREAM);
cap(548, 458, 566, 486, 5, DOG_DARK);
cap(572, 456, 584, 484, 5, DOG_DARK);

// Falling cookie stream: jar mouth -> sack
const stream = [
  [700, 500, 26],
  [688, 528, 22],
  [714, 540, 18],
];
for (const [cx, cy, r] of stream) {
  circ(cx, cy, r, COOKIE);
  circ(cx - 6, cy - 4, 5, CHIP);
  circ(cx + 7, cy + 6, 5, CHIP);
}

// One spared snack on the far counter (untouched, for contrast): an apple.
circ(104, 606, 26, [228, 84, 84]);
cap(104, 584, 116, 566, 6, [110, 76, 44]);
ell(126, 572, 16, 8, [110, 190, 110], -0.5);

// ---------- v2 polish: emotion + motion, still zero words ----------
// Hearts floating off the dog: it is in love with being helpful.
function heart(cx, cy, s, color) {
  circ(cx - s * 0.42, cy - s * 0.28, s * 0.52, color);
  circ(cx + s * 0.42, cy - s * 0.28, s * 0.52, color);
  tri(cx - s * 0.88, cy - s * 0.05, cx + s * 0.88, cy - s * 0.05, cx, cy + s * 1.05, color);
}
heart(252, 300, 30, HEART);
heart(512, 262, 22, HEART);
heart(792, 268, 18, [248, 140, 164]);
heart(180, 408, 16, [248, 140, 164]);
// Four-point sparkles around the jar and the raccoon's grin.
function sparkle(cx, cy, s, color) {
  tri(cx, cy - s, cx + s * 0.22, cy, cx - s * 0.22, cy, color);
  tri(cx, cy + s, cx + s * 0.22, cy, cx - s * 0.22, cy, color);
  tri(cx - s, cy, cx, cy - s * 0.22, cx, cy + s * 0.22, color);
  tri(cx + s, cy, cx, cy - s * 0.22, cx, cy + s * 0.22, color);
  circ(cx, cy, s * 0.16, [255, 255, 255]);
}
sparkle(700, 300, 30, SPARK);
sparkle(520, 330, 22, SPARK);
sparkle(930, 420, 24, SPARK);
sparkle(316, 238, 20, SPARK);
// Tail-wag motion arcs (short capsule chains following an arc).
function arc(cx, cy, rad, a0, a1, r, color) {
  const steps = 14;
  for (let i = 0; i < steps; i++) {
    const t0 = a0 + ((a1 - a0) * i) / steps;
    const t1 = a0 + ((a1 - a0) * (i + 1)) / steps;
    cap(
      cx + Math.cos(t0) * rad,
      cy + Math.sin(t0) * rad,
      cx + Math.cos(t1) * rad,
      cy + Math.sin(t1) * rad,
      r,
      color,
      0.85
    );
  }
}
// (Tail-wag ticks were tried and removed: they collided with the counter
// snacks at this scale. The raised tail plus hearts carry the joy.)
// Crumb trail raining beside the cookie stream.
for (const [cx, cy, r] of [
  [726, 512, 7],
  [668, 522, 6],
  [738, 544, 6],
  [650, 548, 5],
  [716, 574, 5],
]) {
  circ(cx, cy, r, COOKIE_DARK);
}
// Proud chest puff highlight + a soft floor shadow under the dog.
ell(408, 940, 210, 26, [190, 140, 96], 0, 0.55);
ell(452, 648, 40, 84, [255, 248, 228], 0.22, 0.7);

// ---------- rasterise ----------
for (let y = 0; y < H; y++) {
  const t = y / (H - 1);
  const br = lerp(WALL_TOP[0], WALL_BOT[0], t);
  const bg = lerp(WALL_TOP[1], WALL_BOT[1], t);
  const bb = lerp(WALL_TOP[2], WALL_BOT[2], t);
  for (let x = 0; x < W; x++) {
    let r = br;
    let g = bg;
    let b = bb;
    for (let i = 0; i < shapes.length; i++) {
      const bb = shapes[i][3];
      if (x < bb[0] || y < bb[1] || x > bb[2] || y > bb[3]) continue;
      const d = shapes[i][0](x, y);
      if (d < 1) {
        const cov = clamp(0.5 - d, 0, 1) * shapes[i][2];
        if (cov > 0) {
          const c = shapes[i][1];
          r = lerp(r, c[0], cov);
          g = lerp(g, c[1], cov);
          b = lerp(b, c[2], cov);
        }
      }
    }
    const o = (y * W + x) * 3;
    px[o] = r;
    px[o + 1] = g;
    px[o + 2] = b;
  }
}

// ---------- minimal PNG encoder ----------
const crcTable = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++)
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0);
ihdr.writeUInt32BE(H, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 2; // colour type: truecolour RGB
const raw = Buffer.alloc(H * (1 + W * 3));
for (let y = 0; y < H; y++) {
  raw[y * (1 + W * 3)] = 0; // filter: none
  raw.set(px.subarray(y * W * 3, (y + 1) * W * 3), y * (1 + W * 3) + 1);
}
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk("IHDR", ihdr),
  chunk("IDAT", deflateSync(raw, { level: 9 })),
  chunk("IEND", Buffer.alloc(0)),
]);

mkdirSync("/output", { recursive: true });
writeFileSync("/output/entry.png", png);
console.log(`wrote /output/entry.png ${W}x${H} ${png.length} bytes`);
