import { join } from "node:path";
import sharp from "sharp";
import type { BrandVoice, BusinessProfile } from "../localContent.types.js";
import { FILM } from "../localContent.config.js";

const FONT = join(process.cwd(), "assets/fonts/BeVietnamPro-Bold.ttf");

function escapeXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function textSvg(opts: {
  width: number;
  height: number;
  lines: string[];
  fontSize: number;
  anchorY: number;
  fill?: string;
}): Buffer {
  const { width, height, lines, fontSize, anchorY, fill = "#ffffff" } = opts;
  const tspans = lines
    .map(
      (line, i) =>
        `<tspan x="48" dy="${i === 0 ? 0 : fontSize * 1.25}">${escapeXml(line)}</tspan>`,
    )
    .join("");
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
  <style>@font-face{font-family:BeV;src:url('file://${FONT}');}</style>
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#000" stop-opacity="0"/>
      <stop offset="100%" stop-color="#000" stop-opacity="0.78"/>
    </linearGradient>
  </defs>
  <rect x="0" y="${height * 0.45}" width="${width}" height="${height * 0.55}" fill="url(#g)"/>
  <text x="48" y="${anchorY}" font-family="BeV, sans-serif" font-size="${fontSize}" font-weight="700" fill="${fill}">${tspans}</text>
</svg>`;
  return Buffer.from(svg);
}

function wrap(text: string, maxChars: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (next.length > maxChars && cur) {
      lines.push(cur);
      cur = w;
    } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines.slice(0, 6);
}

export async function postImage(
  photo: Buffer,
  lines: { offer: string; signal?: string; cta: string },
  _brand: BrandVoice,
): Promise<Buffer> {
  const W = 1080;
  const H = 1350;
  const base = await sharp(photo).resize(W, H, { fit: "cover" }).jpeg().toBuffer();
  const textLines = [
    ...wrap(lines.offer, 36),
    ...(lines.signal ? wrap(lines.signal, 36) : []),
    ...wrap(lines.cta, 36),
  ];
  const overlay = await sharp(
    textSvg({ width: W, height: H, lines: textLines, fontSize: 42, anchorY: H - 280 }),
  )
    .png()
    .toBuffer();
  return sharp(base)
    .composite([{ input: overlay, top: 0, left: 0 }])
    .jpeg({ quality: 88 })
    .toBuffer();
}

export async function overlayPng(
  kind: "hook" | "offer" | "signal" | "cta",
  text: string,
  w = FILM.width,
  h = FILM.height,
): Promise<Buffer> {
  const lines = wrap(text || kind.toUpperCase(), 28);
  return sharp(
    textSvg({ width: w, height: h, lines, fontSize: 36, anchorY: h - 220 }),
  )
    .png()
    .toBuffer();
}

export async function endCard(
  p: BusinessProfile,
  cta: string,
  _brand: BrandVoice,
): Promise<Buffer> {
  const w = FILM.width;
  const h = FILM.height;
  const lines = [
    p.offerings[0]?.name ? p.business_type : "GEO",
    `${p.street_address}, ${p.city}`,
    ...wrap(cta, 28),
  ];
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg">
  <rect width="100%" height="100%" fill="#1a120b"/>
  <text x="48" y="420" font-family="sans-serif" font-size="44" font-weight="700" fill="#f5e6d3">${lines
    .map(
      (line, i) =>
        `<tspan x="48" dy="${i === 0 ? 0 : 58}">${escapeXml(line)}</tspan>`,
    )
    .join("")}</text>
</svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}
