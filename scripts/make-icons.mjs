#!/usr/bin/env node
/**
 * Renders the Folio app icon set with no dependencies.
 *
 * App stores reject icons with transparency, so every PNG is fully opaque and
 * drawn at its target size from geometry rather than upscaled from a bitmap.
 * The mark is a folio sheet with a folded corner over ruled lines.
 *
 *   node scripts/make-icons.mjs
 *
 * Writes iOS, Android (legacy + adaptive foreground), the web icon and a
 * 512px store listing icon.
 */
import { writeFileSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { deflateSync } from 'node:zlib'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

const PINE = [0x26, 0x47, 0x3c]
const PAPER = [0xf4, 0xf3, 0xec]
const HAIR = [0xd9, 0xd6, 0xc8]

const clamp01 = (n) => (n < 0 ? 0 : n > 1 ? 1 : n)
const mix = (a, b, t) => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
]

/* ---------- shapes, in a 1024 × 1024 design space ---------- */

function roundRect(px, py, x, y, w, h, r) {
  const dx = Math.max(x + r - px, 0, px - (x + w - r))
  const dy = Math.max(y + r - py, 0, py - (y + h - r))
  return Math.hypot(dx, dy) - r <= 0 ? 1 : 0
}

function capsule(px, py, x1, y1, x2, y2, r) {
  const dx = x2 - x1
  const dy = y2 - y1
  const len = dx * dx + dy * dy || 1
  const t = clamp01(((px - x1) * dx + (py - y1) * dy) / len)
  return Math.hypot(px - (x1 + dx * t), py - (y1 + dy * t)) <= r ? 1 : 0
}

/** the folded corner: triangle above the diagonal from (600,208) to (812,420) */
function fold(px, py) {
  return px >= 600 && py >= 208 && px - 600 <= py - 208 && px <= 812 && py <= 420 ? 1 : 0
}

/**
 * A colour at a point, as [r,g,b,a] with a in 0..1. `transparent` leaves the
 * background out, which the Android adaptive foreground needs.
 */
function shade(px, py, transparent) {
  let rgb = transparent ? null : PINE
  let a = transparent ? 0 : 1

  const sheet = roundRect(px, py, 252, 208, 560, 664, 48)
  if (sheet) {
    rgb = PAPER
    a = 1
  }
  if (fold(px, py)) {
    rgb = HAIR
    a = 1
  }

  const ruled =
    capsule(px, py, 392, 520, 664, 520, 17) ||
    capsule(px, py, 392, 616, 664, 616, 17) ||
    capsule(px, py, 392, 712, 560, 712, 17)
  if (ruled) {
    rgb = mix(PINE, PAPER, 0.34)
    a = 1
  }

  return a === 0 ? [0, 0, 0, 0] : [...rgb.map((c) => Math.round(c)), 1]
}

/** renders `size` square, 3× supersampled for clean edges */
function render(size, transparent = false) {
  const s = 1024 / size
  const SS = 3
  const out = Buffer.alloc(size * size * 4)

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0
      let g = 0
      let b = 0
      let a = 0
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const px = (x + (sx + 0.5) / SS) * s
          const py = (y + (sy + 0.5) / SS) * s
          const [cr, cg, cb, ca] = shade(px, py, transparent)
          r += cr * ca
          g += cg * ca
          b += cb * ca
          a += ca
        }
      }
      const n = SS * SS
      const i = (y * size + x) * 4
      out[i] = a ? Math.round(r / a) : 0
      out[i + 1] = a ? Math.round(g / a) : 0
      out[i + 2] = a ? Math.round(b / a) : 0
      out[i + 3] = Math.round((a / n) * 255)
    }
  }
  return out
}

/* ---------- a minimal PNG encoder ---------- */

const CRC_TABLE = (() => {
  const table = new Int32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c
  }
  return table
})()

function crc32(buf) {
  let c = 0xffffffff
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([len, body, crc])
}

function png(size, rgba) {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // RGBA
  const raw = Buffer.alloc(size * (size * 4 + 1))
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0 // no filter
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4)
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

/* ---------- launch screens ---------- */

/**
 * A launch screen is the mark, small and centred, on the paper background.
 *
 * The images are drawn here rather than upscaled from one file: Android needs a
 * differently shaped image per orientation and density, and a stretched bitmap
 * shows its seams immediately on a tall phone.
 *
 * Android 12+ ignores the bitmap, but the plain `splash.png` is still the window
 * background on older versions, so the 9-patch files are written from geometry
 * too instead of being replaced with a single flat colour.
 */
function splashPixel(px, py, w, h) {
  const bg = mix(PINE, PAPER, 0.14)
  // mark occupies about a third of the short side
  const markSize = Math.min(w, h) * 0.34
  const cx = w / 2
  const cy = h / 2
  const s = 1024 / markSize
  const mx = (px - (cx - markSize / 2)) * s
  const my = (py - (cy - markSize / 2)) * s
  if (mx < 0 || my < 0 || mx > 1024 || my > 1024) return [...bg.map(Math.round), 1]

  let rgb = bg
  if (roundRect(mx, my, 252, 208, 560, 664, 48)) rgb = PAPER
  if (fold(mx, my)) rgb = HAIR
  const ruled =
    capsule(mx, my, 392, 520, 664, 520, 17) ||
    capsule(mx, my, 392, 616, 664, 616, 17) ||
    capsule(mx, my, 392, 712, 560, 712, 17)
  if (ruled) rgb = mix(PINE, PAPER, 0.34)
  return [...rgb.map(Math.round), 1]
}

/** renders a w×h image, 2× supersampled */
function renderSplash(w, h) {
  const SS = 2
  const out = Buffer.alloc(w * h * 4)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const [cr, cg, cb] = splashPixel(x + (sx + 0.5) / SS, y + (sy + 0.5) / SS, w, h)
          r += cr; g += cg; b += cb
        }
      }
      const n = SS * SS
      const i = (y * w + x) * 4
      out[i] = Math.round(r / n)
      out[i + 1] = Math.round(g / n)
      out[i + 2] = Math.round(b / n)
      out[i + 3] = 255
    }
  }
  return out
}

function pngOf(w, h, rgba) {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w, 0)
  ihdr.writeUInt32BE(h, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  const raw = Buffer.alloc(h * (w * 4 + 1))
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0
    rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4)
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

/* ---------- the set ---------- */

const DENSITIES = [
  ['mdpi', 48],
  ['hdpi', 72],
  ['xhdpi', 96],
  ['xxhdpi', 144],
  ['xxxhdpi', 192],
]

const targets = [
  {
    // Contents.json names this file explicitly; a mismatch means Xcode shows no icon
    file: 'ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png',
    size: 1024,
  },
  ...DENSITIES.map(([d, size]) => ({ file: `android/app/src/main/res/mipmap-${d}/ic_launcher.png`, size })),
  ...DENSITIES.map(([d, size]) => ({
    file: `android/app/src/main/res/mipmap-${d}/ic_launcher_round.png`,
    size,
    round: true,
  })),
  // adaptive foreground: 108dp canvas at each density, mark inset to the safe zone
  ...DENSITIES.map(([d, size]) => ({
    file: `android/app/src/main/res/mipmap-${d}/ic_launcher_foreground.png`,
    size: Math.round(size * 2.25),
    transparent: true,
  })),
  { file: 'public/icon-512.png', size: 512 },
  { file: 'public/icon-192.png', size: 192 },
  // iOS ignores SVG and reads apple-touch-icon at 180px
  { file: 'public/icon-180.png', size: 180 },
  // Android crops maskable icons to a shape, so this one keeps the mark inside
  // the safe zone by drawing it smaller on the pine field
  { file: 'public/icon-512-maskable.png', size: 512, maskable: true },
  { file: 'store-assets/icon-512.png', size: 512 },
]

for (const t of targets) {
  const out = resolve(root, t.file)
  mkdirSync(dirname(out), { recursive: true })
  const rgba = t.maskable ? renderMaskable(t.size) : render(t.size, Boolean(t.transparent))
  if (t.round) {
    // mask to a circle for the round launcher icon
    for (let y = 0; y < t.size; y++) {
      for (let x = 0; x < t.size; x++) {
        const dx = x + 0.5 - t.size / 2
        const dy = y + 0.5 - t.size / 2
        if (Math.hypot(dx, dy) > t.size / 2) {
          const i = (y * t.size + x) * 4
          rgba[i + 3] = 0
        }
      }
    }
  }
  writeFileSync(out, png(t.size, rgba))
  console.log('wrote', t.file)
}

/**
 * A maskable icon: the full pine field with the mark shrunk into the middle 70%.
 * Android may crop to a circle, a squircle or anything else, so the mark must
 * sit inside that safe circle or its corners get bitten off.
 */
function renderMaskable(size) {
  const inner = Math.round(size * 0.7)
  const mark = render(inner)
  const out = Buffer.alloc(size * size * 4)
  const off = Math.floor((size - inner) / 2)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4
      const sy = y - off
      const sx = x - off
      if (sx >= 0 && sy >= 0 && sx < inner && sy < inner) {
        const j = (sy * inner + sx) * 4
        out[i] = mark[j]
        out[i + 1] = mark[j + 1]
        out[i + 2] = mark[j + 2]
        out[i + 3] = 255
      } else {
        out[i] = PINE[0]
        out[i + 1] = PINE[1]
        out[i + 2] = PINE[2]
        out[i + 3] = 255
      }
    }
  }
  return out
}

/* one launch screen per orientation and density, at the sizes Android expects */
const SPLASH = [
  ['drawable', 480, 800],
  ['drawable-land-mdpi', 480, 320],
  ['drawable-land-hdpi', 800, 480],
  ['drawable-land-xhdpi', 1280, 720],
  ['drawable-land-xxhdpi', 1600, 960],
  ['drawable-land-xxxhdpi', 1920, 1280],
  ['drawable-port-mdpi', 320, 480],
  ['drawable-port-hdpi', 480, 800],
  ['drawable-port-xhdpi', 720, 1280],
  ['drawable-port-xxhdpi', 960, 1600],
  ['drawable-port-xxxhdpi', 1280, 1920],
]

for (const [dir, w, h] of SPLASH) {
  const file = `android/app/src/main/res/${dir}/splash.png`
  writeFileSync(resolve(root, file), pngOf(w, h, renderSplash(w, h)))
  console.log('wrote', file)
}

/* iOS uses one image at three scales */
const iosSplash = resolve(root, 'ios/App/App/Assets.xcassets/Splash.imageset')
for (const [name, size] of [['splash-2732x2732.png', 2732], ['splash-2732x2732-1.png', 2732], ['splash-2732x2732-2.png', 2732]]) {
  writeFileSync(resolve(iosSplash, name), pngOf(size, size, renderSplash(size, size)))
  console.log('wrote ios Splash.imageset/' + name)
}

console.log('icons and launch screens done')
