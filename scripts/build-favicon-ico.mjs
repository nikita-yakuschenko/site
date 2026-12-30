import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'

// Browsers request /favicon.ico even when the page declares an SVG icon, so the
// ICO is generated from the same source. Regenerate after editing favicon.svg.
const root = process.cwd()
const source = path.join(root, 'public', 'favicon.svg')
const target = path.join(root, 'public', 'favicon.ico')
const sizes = [16, 32]

const svg = await readFile(source)
const pngs = await Promise.all(sizes.map(size => sharp(svg).resize(size, size).png().toBuffer()))

// ICO container with PNG payloads: 6-byte header, 16-byte entry per image.
const header = Buffer.alloc(6)
header.writeUInt16LE(0, 0)
header.writeUInt16LE(1, 2)
header.writeUInt16LE(pngs.length, 4)
let offset = header.length + pngs.length * 16
const entries = pngs.map((png, index) => {
  const entry = Buffer.alloc(16)
  entry.writeUInt8(sizes[index], 0)
  entry.writeUInt8(sizes[index], 1)
  entry.writeUInt8(0, 2)
  entry.writeUInt8(0, 3)
  entry.writeUInt16LE(1, 4)
  entry.writeUInt16LE(32, 6)
  entry.writeUInt32LE(png.length, 8)
  entry.writeUInt32LE(offset, 12)
  offset += png.length
  return entry
})
const ico = Buffer.concat([header, ...entries, ...pngs])
await writeFile(target, ico)

// Self-check: the written file must parse back to the expected number of PNG frames.
const written = await readFile(target)
const count = written.readUInt16LE(4)
if (written.readUInt16LE(2) !== 1 || count !== pngs.length) throw new Error('Unexpected ICO header')
for (let index = 0; index < count; index += 1) {
  const entry = written.subarray(6 + index * 16, 22 + index * 16)
  const length = entry.readUInt32LE(8)
  const start = entry.readUInt32LE(12)
  const meta = await sharp(written.subarray(start, start + length)).metadata()
  if (meta.format !== 'png' || meta.width !== sizes[index] || meta.height !== sizes[index]) {
    throw new Error(`ICO frame ${index} is ${meta.format} ${meta.width}x${meta.height}`)
  }
}
console.log(`Wrote ${path.relative(root, target)} (${sizes.join('+')}): ${ico.length} bytes`)
