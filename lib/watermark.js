// Adds the Chifche Cars logo to listing photos on the server, so photos
// from the app and from the bot are marked the same way and it can't be skipped.
// To change the look, replace lib/assets/watermark.png (white mark on a transparent background).
import fs from 'node:fs';
import sharp from 'sharp';

let markPng = null;
function mark() {
  if (!markPng) markPng = fs.readFileSync(new URL('./assets/watermark.png', import.meta.url));
  return markPng;
}

async function fade(png, width, opacity) {
  const { data, info } = await sharp(png).resize({ width }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 3; i < data.length; i += 4) data[i] = Math.round(data[i] * opacity);
  return sharp(data, { raw: info }).png().toBuffer();
}

// position: 'bottom-right' | 'bottom-left' | 'center'; size: width of the mark as % of the photo (10-60).
// Returns a JPEG buffer.
// If anything goes wrong, the photo is still saved (resized, without the mark).
export async function watermark(input, { enabled = true, position = 'bottom-right', size = 30 } = {}) {
  const base = sharp(input, { failOn: 'none' }).rotate().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true });
  if (!enabled) return base.clone().jpeg({ quality: 82, mozjpeg: true }).toBuffer();
  try {
    const img = await base.clone().toBuffer({ resolveWithObject: true });
    const { width, height } = img.info;
    const center = position === 'center';
    const pct = Math.min(60, Math.max(10, Number(size) || 30)) / 100;
    const w = Math.max(80, Math.min(width - 10, Math.round(width * (center ? Math.min(0.9, pct * 1.8) : pct))));
    const wm = await fade(mark(), w, center ? 0.45 : 0.85);
    const wmH = (await sharp(wm).metadata()).height;
    const m = Math.round(Math.min(width, height) * 0.03);
    const left = center ? Math.round((width - w) / 2) : position === 'bottom-left' ? m : width - w - m;
    const top = center ? Math.round((height - wmH) / 2) : height - wmH - m;
    return await sharp(img.data).composite([{ input: wm, left: Math.max(0, left), top: Math.max(0, top) }]).jpeg({ quality: 82, mozjpeg: true }).toBuffer();
  } catch (e) {
    console.error('watermark failed', e);
    return base.clone().jpeg({ quality: 82 }).toBuffer();
  }
}
