// Generates the PNG app icons from public/icon.svg.
// Run after changing the icon:  npm run icons
import { readFile } from 'node:fs/promises'
import sharp from 'sharp'

const svg = await readFile(new URL('../public/icon.svg', import.meta.url))
const out = (name) => new URL(`../public/${name}`, import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')

// Regular icons: the artwork fills the square (iPhone and Android round the corners themselves).
for (const [name, size] of [
  ['apple-touch-icon.png', 180], // iPhone home screen
  ['icon-192.png', 192], // Android
  ['icon-512.png', 512], // Android splash / install
]) {
  await sharp(svg, { density: 300 }).resize(size, size).png().toFile(out(name))
  console.log('wrote', name)
}

// Maskable icon: Android may crop icons to a circle, so keep the gradient full-bleed but
// shrink everything drawn after the background into the central "safe zone" (80%).
const source = svg.toString()
const marker = '<rect width="1024" height="1024" fill="url(#glow)"/>'
if (!source.includes(marker)) throw new Error('icon.svg: background marker not found, update gen-icons.mjs')
const maskable = source
  .replace(marker, `${marker}\n  <g transform="translate(102.4 102.4) scale(0.8)">`)
  .replace('</svg>', '  </g>\n</svg>')
await sharp(Buffer.from(maskable), { density: 300 }).resize(512, 512).png().toFile(out('icon-maskable-512.png'))
console.log('wrote icon-maskable-512.png')
