/**
 * Renders Waka PNG app icons from inline SVG using Playwright + Chrome.
 * Usage: PLAYWRIGHT_CHROME=/usr/bin/google-chrome node scripts/generate-icons.mjs
 */
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const glyph = (scale = 1, offset = 0) => `
  <g transform="translate(${offset} ${offset}) scale(${scale})">
    <path d="M16 44L24 20L32 36L40 20L48 44" stroke="#F8F7F2" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <circle cx="48" cy="18" r="5" fill="#F4D84B"/>
  </g>`;

// Standard icon: rounded square
const standard = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#123D32"/>${glyph()}</svg>`;
// Apple touch icon: full bleed square (iOS applies its own mask)
const apple = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#123D32"/>${glyph()}</svg>`;
// Maskable: full bleed, glyph scaled into the 80% safe zone
const maskable = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#123D32"/>${glyph(0.72, 9)}</svg>`;

const targets = [
  { file: 'public/icons/icon-192.png', svg: standard, size: 192 },
  { file: 'public/icons/icon-512.png', svg: standard, size: 512 },
  { file: 'public/icons/maskable-512.png', svg: maskable, size: 512 },
  { file: 'public/icons/apple-touch-icon.png', svg: apple, size: 180 },
];

mkdirSync('public/icons', { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROME || undefined });
for (const t of targets) {
  const page = await browser.newPage({ viewport: { width: t.size, height: t.size } });
  await page.setContent(
    `<html><body style="margin:0;background:transparent">${t.svg.replace('<svg ', `<svg width="${t.size}" height="${t.size}" `)}</body></html>`
  );
  await page.screenshot({ path: t.file, omitBackground: true, clip: { x: 0, y: 0, width: t.size, height: t.size } });
  await page.close();
  console.log('wrote', t.file);
}
await browser.close();
