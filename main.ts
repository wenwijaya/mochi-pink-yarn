// Mochi and the Pink Yarn — a programmatically drawn kitten portrait.
// No network, no assets: every pixel is computed here, then encoded as PNG.
import * as fs from "node:fs";
import * as path from "node:path";
import { deflateSync } from "node:zlib";

const W: number = 1024;
const H: number = 1024;
const px: Float32Array = new Float32Array(W * H * 3);

type Col = [number, number, number];

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}
function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
function smooth(a: number, b: number, v: number): number {
  const t: number = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}
function blend(x: number, y: number, c: Col, alpha: number): void {
  if (alpha <= 0) return;
  const a: number = clamp(alpha, 0, 1);
  const i: number = (y * W + x) * 3;
  px[i] = mix(px[i], c[0], a);
  px[i + 1] = mix(px[i + 1], c[1], a);
  px[i + 2] = mix(px[i + 2], c[2], a);
}
// Coverage from a signed distance in pixels (negative inside).
function cov(d: number): number {
  return clamp(0.5 - d, 0, 1);
}
function ellipseD(x: number, y: number, cx: number, cy: number, rx: number, ry: number, rot: number): number {
  const dx: number = x - cx;
  const dy: number = y - cy;
  const cs: number = Math.cos(rot);
  const sn: number = Math.sin(rot);
  const u: number = (dx * cs + dy * sn) / rx;
  const v: number = (-dx * sn + dy * cs) / ry;
  return (Math.sqrt(u * u + v * v) - 1) * Math.min(rx, ry);
}
function segD(x: number, y: number, ax: number, ay: number, bx: number, by: number): number {
  const vx: number = bx - ax;
  const vy: number = by - ay;
  const t: number = clamp(((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy), 0, 1);
  const dx: number = x - (ax + vx * t);
  const dy: number = y - (ay + vy * t);
  return Math.sqrt(dx * dx + dy * dy);
}
function triD(x: number, y: number, ax: number, ay: number, bx: number, by: number, cx: number, cy: number): number {
  const d1: number = segD(x, y, ax, ay, bx, by);
  const d2: number = segD(x, y, bx, by, cx, cy);
  const d3: number = segD(x, y, cx, cy, ax, ay);
  const s1: number = (bx - ax) * (y - ay) - (by - ay) * (x - ax);
  const s2: number = (cx - bx) * (y - by) - (cy - by) * (x - bx);
  const s3: number = (ax - cx) * (y - cy) - (ay - cy) * (x - cx);
  const inside: boolean = (s1 >= 0 && s2 >= 0 && s3 >= 0) || (s1 <= 0 && s2 <= 0 && s3 <= 0);
  const d: number = Math.min(d1, Math.min(d2, d3));
  return inside ? -d : d;
}
function heartD(x: number, y: number, cx: number, cy: number, s: number): number {
  const u: number = (x - cx) / s;
  const v: number = -(y - cy) / s;
  const q: number = u * u + v * v - 1;
  const f: number = q * q * q - u * u * v * v * v;
  return f * s * 0.55;
}

const cream: Col = [255, 243, 224];
const fur: Col = [250, 183, 106];
const furLight: Col = [255, 205, 146];
const furDark: Col = [224, 122, 63];
const stripe: Col = [216, 110, 52];
const pink: Col = [247, 141, 167];
const pinkDeep: Col = [233, 99, 140];
const blush: Col = [252, 160, 160];
const brown: Col = [74, 44, 36];
const ink: Col = [46, 30, 34];

function background(x: number, y: number): void {
  const t: number = y / H;
  const top: Col = [255, 226, 196];
  const mid: Col = [255, 205, 190];
  const bot: Col = [250, 178, 168];
  let c: Col = t < 0.55
    ? [mix(top[0], mid[0], t / 0.55), mix(top[1], mid[1], t / 0.55), mix(top[2], mid[2], t / 0.55)]
    : [mix(mid[0], bot[0], (t - 0.55) / 0.45), mix(mid[1], bot[1], (t - 0.55) / 0.45), mix(mid[2], bot[2], (t - 0.55) / 0.45)];
  const glow: number = Math.exp(-(((x - 512) / 430) ** 2 + ((y - 400) / 430) ** 2));
  c = [mix(c[0], 255, glow * 0.45), mix(c[1], 246, glow * 0.45), mix(c[2], 220, glow * 0.45)];
  const i: number = (y * W + x) * 3;
  px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2];
  // Big soft halo disc behind the kitten.
  blend(x, y, [255, 240, 214], cov(ellipseD(x, y, 512, 470, 385, 385, 0)) * 0.75);
  blend(x, y, [255, 248, 230], cov(ellipseD(x, y, 512, 470, 340, 340, 0)) * 0.55);
  // Polka dots, deterministic pseudo-random placement.
  for (let k: number = 0; k < 46; k++) {
    const dx: number = ((k * 197 + 61) % 980) + 22;
    const dy: number = ((k * 311 + 37) % 760) + 24;
    const r: number = 5 + ((k * 37) % 9);
    blend(x, y, [255, 255, 255], cov(ellipseD(x, y, dx, dy, r, r, 0)) * 0.35);
  }
  // Floor and rug.
  blend(x, y, [244, 164, 150], smooth(838, 852, y) * 0.65);
  blend(x, y, [255, 214, 196], cov(ellipseD(x, y, 512, 905, 430, 105, 0)) * 0.9);
  blend(x, y, [252, 192, 178], cov(ellipseD(x, y, 512, 905, 355, 80, 0)) * 0.8);
  // Soft contact shadow.
  blend(x, y, [176, 96, 86], cov(ellipseD(x, y, 520, 928, 320, 52, 0)) * 0.35);
}

function flower(x: number, y: number, cx: number, cy: number, s: number, petal: Col): void {
  for (let k: number = 0; k < 5; k++) {
    const a: number = (k / 5) * Math.PI * 2 - Math.PI / 2;
    blend(x, y, petal, cov(ellipseD(x, y, cx + Math.cos(a) * s * 0.85, cy + Math.sin(a) * s * 0.85, s * 0.72, s * 0.72, 0)) * 0.95);
  }
  blend(x, y, [255, 205, 84], cov(ellipseD(x, y, cx, cy, s * 0.5, s * 0.5, 0)));
}
function sparkle(x: number, y: number, cx: number, cy: number, s: number): void {
  const u: number = Math.abs(x - cx) / s;
  const v: number = Math.abs(y - cy) / s;
  const f: number = Math.pow(u, 0.55) + Math.pow(v, 0.55) - 1;
  blend(x, y, [255, 255, 255], cov(f * s * 0.5) * 0.9);
}
function decorations(x: number, y: number): void {
  blend(x, y, pink, cov(heartD(x, y, 150, 210, 34)) * 0.8);
  blend(x, y, pinkDeep, cov(heartD(x, y, 872, 150, 26)) * 0.75);
  blend(x, y, [252, 183, 197], cov(heartD(x, y, 905, 330, 20)) * 0.8);
  blend(x, y, [252, 183, 197], cov(heartD(x, y, 118, 420, 18)) * 0.75);
  sparkle(x, y, 238, 128, 26);
  sparkle(x, y, 790, 238, 20);
  sparkle(x, y, 150, 620, 17);
  sparkle(x, y, 888, 560, 22);
  flower(x, y, 108, 902, 30, [255, 170, 190]);
  flower(x, y, 186, 946, 22, [255, 205, 170]);
  flower(x, y, 920, 922, 26, [255, 190, 205]);
  // Little butterfly the kitten is watching.
  blend(x, y, [168, 190, 250], cov(ellipseD(x, y, 806, 118, 34, 22, -0.6)) * 0.95);
  blend(x, y, [196, 210, 255], cov(ellipseD(x, y, 858, 118, 34, 22, 0.6)) * 0.95);
  blend(x, y, [140, 160, 235], cov(ellipseD(x, y, 812, 146, 24, 16, 0.5)) * 0.9);
  blend(x, y, [140, 160, 235], cov(ellipseD(x, y, 852, 146, 24, 16, -0.5)) * 0.9);
  blend(x, y, [84, 76, 130], cov(ellipseD(x, y, 832, 132, 7, 24, 0)));
  blend(x, y, [84, 76, 130], cov(segD(x, y, 830, 112, 812, 92) - 2.5));
  blend(x, y, [84, 76, 130], cov(segD(x, y, 834, 112, 852, 92) - 2.5));
}

function tailAndBody(x: number, y: number): void {
  // Curling tail on the right, drawn as thick segments with stripes.
  const pts: number[][] = [[690, 830], [790, 830], [856, 778], [880, 700], [862, 622], [806, 578], [756, 584]];
  for (let k: number = 0; k < pts.length - 1; k++) {
    blend(x, y, fur, cov(segD(x, y, pts[k][0], pts[k][1], pts[k + 1][0], pts[k + 1][1]) - 31));
  }
  blend(x, y, cream, cov(ellipseD(x, y, 756, 584, 33, 33, 0)));
  blend(x, y, stripe, cov(segD(x, y, 852, 706, 884, 718) - 10) * 0.7);
  blend(x, y, stripe, cov(segD(x, y, 838, 632, 870, 620) - 10) * 0.7);
  // Body, belly, feet.
  blend(x, y, fur, cov(ellipseD(x, y, 512, 768, 262, 218, 0)));
  blend(x, y, furLight, cov(ellipseD(x, y, 462, 724, 205, 175, -0.25)) * 0.55);
  blend(x, y, cream, cov(ellipseD(x, y, 512, 812, 152, 138, 0)));
  blend(x, y, fur, cov(ellipseD(x, y, 356, 922, 104, 52, -0.12)));
  blend(x, y, fur, cov(ellipseD(x, y, 668, 922, 104, 52, 0.12)));
  blend(x, y, cream, cov(ellipseD(x, y, 356, 930, 76, 36, -0.12)) * 0.85);
  blend(x, y, cream, cov(ellipseD(x, y, 668, 930, 76, 36, 0.12)) * 0.85);
  // Toe lines.
  for (const cx of [322, 356, 390, 634, 668, 702]) {
    blend(x, y, furDark, cov(segD(x, y, cx, 912, cx, 938) - 3) * 0.7);
  }
  // Front legs reaching toward the yarn.
  blend(x, y, fur, cov(segD(x, y, 430, 806, 408, 912) - 44));
  blend(x, y, fur, cov(segD(x, y, 596, 806, 652, 884) - 44));
  blend(x, y, cream, cov(ellipseD(x, y, 408, 918, 50, 34, 0)));
  blend(x, y, cream, cov(ellipseD(x, y, 660, 890, 52, 36, 0.3)));
  blend(x, y, pink, cov(ellipseD(x, y, 408, 924, 17, 12, 0)) * 0.85);
  blend(x, y, pink, cov(ellipseD(x, y, 664, 896, 17, 12, 0.3)) * 0.85);
}

function head(x: number, y: number): void {
  // Ears first, then the big round head over their bases.
  blend(x, y, fur, cov(triD(x, y, 292, 372, 330, 128, 492, 268) - 26));
  blend(x, y, fur, cov(triD(x, y, 732, 372, 694, 128, 532, 268) - 26));
  blend(x, y, pink, cov(triD(x, y, 338, 330, 360, 196, 452, 278) - 16) * 0.95);
  blend(x, y, pink, cov(triD(x, y, 686, 330, 664, 196, 572, 278) - 16) * 0.95);
  blend(x, y, [255, 205, 214], cov(triD(x, y, 358, 312, 372, 228, 430, 278) - 10) * 0.9);
  blend(x, y, [255, 205, 214], cov(triD(x, y, 666, 312, 652, 228, 594, 278) - 10) * 0.9);
  blend(x, y, fur, cov(ellipseD(x, y, 512, 448, 282, 248, 0)));
  blend(x, y, furLight, cov(ellipseD(x, y, 452, 398, 225, 190, -0.2)) * 0.5);
  // Cream muzzle patch.
  blend(x, y, cream, cov(ellipseD(x, y, 512, 574, 168, 112, 0)) * 0.96);
  // Forehead tabby stripes.
  blend(x, y, stripe, cov(ellipseD(x, y, 512, 262, 17, 52, 0)) * 0.8);
  blend(x, y, stripe, cov(ellipseD(x, y, 440, 272, 15, 46, 0.28)) * 0.8);
  blend(x, y, stripe, cov(ellipseD(x, y, 584, 272, 15, 46, -0.28)) * 0.8);
  blend(x, y, stripe, cov(ellipseD(x, y, 372, 300, 13, 38, 0.55)) * 0.65);
  blend(x, y, stripe, cov(ellipseD(x, y, 652, 300, 13, 38, -0.55)) * 0.65);
  // Blush.
  blend(x, y, blush, cov(ellipseD(x, y, 322, 548, 62, 34, -0.15)) * 0.65);
  blend(x, y, blush, cov(ellipseD(x, y, 702, 548, 62, 34, 0.15)) * 0.65);
  // Huge glossy eyes gazing up at the butterfly.
  for (const cx of [408, 616]) {
    blend(x, y, [255, 255, 255], cov(ellipseD(x, y, cx, 452, 62, 76, 0)));
    blend(x, y, [196, 116, 44], cov(ellipseD(x, y, cx + 8, 444, 54, 68, 0)));
    blend(x, y, ink, cov(ellipseD(x, y, cx + 10, 440, 42, 56, 0)));
    blend(x, y, [255, 255, 255], cov(ellipseD(x, y, cx + 26, 414, 17, 21, -0.3)));
    blend(x, y, [255, 255, 255], cov(ellipseD(x, y, cx - 8, 470, 9, 11, 0)) * 0.95);
  }
  // Tiny nose and a small open smile.
  blend(x, y, pinkDeep, cov(triD(x, y, 488, 532, 536, 532, 512, 558) - 9));
  blend(x, y, [255, 190, 205], cov(ellipseD(x, y, 502, 538, 9, 5, -0.3)) * 0.9);
  blend(x, y, brown, cov(segD(x, y, 512, 556, 512, 574) - 4));
  const mouth: number[][] = [[512, 574], [492, 592], [468, 590], [456, 576]];
  const mouth2: number[][] = [[512, 574], [532, 592], [556, 590], [568, 576]];
  for (let k: number = 0; k < 3; k++) {
    blend(x, y, brown, cov(segD(x, y, mouth[k][0], mouth[k][1], mouth[k + 1][0], mouth[k + 1][1]) - 4.5));
    blend(x, y, brown, cov(segD(x, y, mouth2[k][0], mouth2[k][1], mouth2[k + 1][0], mouth2[k + 1][1]) - 4.5));
  }
  blend(x, y, pink, cov(ellipseD(x, y, 512, 604, 24, 15, 0)) * 0.9);
  // Whiskers.
  const whisk: number[][] = [
    [352, 540, 196, 512], [350, 568, 204, 572], [356, 596, 228, 632],
    [672, 540, 828, 512], [674, 568, 820, 572], [668, 596, 796, 632],
  ];
  for (const w of whisk) {
    blend(x, y, [255, 255, 255], cov(segD(x, y, w[0], w[1], w[2], w[3]) - 3.2) * 0.9);
  }
  // A tiny flower tucked by one ear.
  flower(x, y, 676, 252, 24, [255, 160, 188]);
}

function yarn(x: number, y: number): void {
  blend(x, y, [176, 96, 86], cov(ellipseD(x, y, 796, 940, 104, 26, 0)) * 0.35);
  blend(x, y, pink, cov(ellipseD(x, y, 792, 848, 98, 98, 0)));
  blend(x, y, [252, 183, 197], cov(ellipseD(x, y, 758, 812, 62, 54, -0.4)) * 0.7);
  const arcs: number[][][] = [
    [[716, 790], [780, 748], [856, 782], [886, 848]],
    [[706, 848], [772, 806], [852, 830], [888, 884]],
    [[730, 916], [792, 868], [862, 886], [884, 922]],
    [[748, 762], [742, 848], [782, 926]],
    [[824, 758], [806, 848], [838, 930]],
  ];
  for (const arc of arcs) {
    for (let k: number = 0; k < arc.length - 1; k++) {
      blend(x, y, pinkDeep, cov(segD(x, y, arc[k][0], arc[k][1], arc[k + 1][0], arc[k + 1][1]) - 5) * 0.75);
    }
  }
  // Loose strand curling from the ball to the kitten's paw.
  const strand: number[][] = [[706, 884], [640, 930], [560, 946], [500, 922], [472, 884], [506, 862]];
  for (let k: number = 0; k < strand.length - 1; k++) {
    blend(x, y, pinkDeep, cov(segD(x, y, strand[k][0], strand[k][1], strand[k + 1][0], strand[k + 1][1]) - 4.5) * 0.9);
  }
}

function render(): void {
  for (let y: number = 0; y < H; y++) {
    for (let x: number = 0; x < W; x++) {
      background(x, y);
      decorations(x, y);
      tailAndBody(x, y);
      head(x, y);
      yarn(x, y);
    }
  }
}

const crcTable: number[] = [];
for (let n: number = 0; n < 256; n++) {
  let c: number = n;
  for (let k: number = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable.push(c >>> 0);
}
function crc32(buf: Buffer): number {
  let c: number = 0xffffffff;
  for (let i: number = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len: Buffer = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body: Buffer = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc: Buffer = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}
function encodePng(): Buffer {
  const raw: Buffer = Buffer.alloc(H * (1 + W * 3));
  for (let y: number = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0;
    for (let x: number = 0; x < W; x++) {
      const si: number = (y * W + x) * 3;
      const di: number = y * (1 + W * 3) + 1 + x * 3;
      raw[di] = clamp(Math.round(px[si]), 0, 255);
      raw[di + 1] = clamp(Math.round(px[si + 1]), 0, 255);
      raw[di + 2] = clamp(Math.round(px[si + 2]), 0, 255);
    }
  }
  const ihdr: Buffer = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

try {
  render();
  const outDir: string = process.env.MAKEFUN_OUTPUT_DIR || path.join(process.cwd(), "output");
  fs.mkdirSync(outDir, { recursive: true, mode: 0o755 });
  const outFile: string = path.join(outDir, "entry.png");
  fs.writeFileSync(outFile, encodePng(), { mode: 0o644 });
  try { fs.chmodSync(outFile, 0o644); } catch { /* best effort */ }
} catch {
  try {
    const outDir: string = process.env.MAKEFUN_OUTPUT_DIR || path.join(process.cwd(), "output");
    fs.mkdirSync(outDir, { recursive: true, mode: 0o755 });
    fs.writeFileSync(path.join(outDir, "entry.png"), encodePng(), { mode: 0o644 });
  } catch { /* exit 0 regardless */ }
}
process.exit(0);
