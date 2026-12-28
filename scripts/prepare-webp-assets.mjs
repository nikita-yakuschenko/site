import { createHash } from 'node:crypto'
import { mkdir, readFile, readdir, writeFile, rename } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

export async function prepareWebpAssets(root = process.cwd()) {
  const directory = path.join(root, 'public')
  const generated = path.join(directory, 'generated', 'webp')
  const manifest = {}
  await mkdir(generated, { recursive: true })
  let before = 0, after = 0
  const imported = new Set()
  async function scanImports(folder) {
    let entries
    try { entries = await readdir(folder, { withFileTypes: true }) } catch (error) {
      if (error.code === 'ENOENT') return
      throw error
    }
    for (const entry of entries) {
      const file = path.join(folder, entry.name)
      if (entry.isDirectory()) await scanImports(file)
      else if (/\.tsx?$/.test(entry.name)) {
        const source = await readFile(file, 'utf8')
        for (const match of source.matchAll(/['"](?:\.\.\/)+public\/generated\/imports\/([^'"]+\.(?:jpe?g|png|avif))\.webp['"]/gi)) imported.add(match[1])
      }
    }
  }
  await scanImports(path.join(root, 'src'))
  async function visit(folder) {
    for (const entry of await readdir(folder, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        // Video frame sequences already have their own verified lossless WebP build.
        // Обложки журнала отдаются маршрутом как есть: конвертация увела бы
        // исходный JPEG из public-runtime, и локальный файл перестал бы находиться.
        if (folder === directory && ['generated', 'video', 'journal-covers'].includes(entry.name)) continue
        await visit(path.join(folder, entry.name))
        continue
      }
      if (!entry.isFile() || !/\.(jpe?g|png|avif)$/i.test(entry.name)) continue
      const source = path.join(folder, entry.name)
      const original = await readFile(source)
      const relative = path.relative(directory, source).split(path.sep).join('/')
      // Семья и цех показываются в ячейке уже этого размера. Меньший файл
      // с тем же кадрированием в CSS; остальные картинки кодируются как раньше.
      // Крупные статичные картинки отдаются по хешированному пути без оптимизатора:
      // готовим их сразу в размере слота, иначе браузер качает исходный WebP (до 2 МБ).
      const fits = [
        { test: /^img\/(?:онлайн|выставочн|архитектор|посадка)\.png$/, fit: { tag: 'webp-v2-art-512-q82', width: 512, quality: 82, lossless: false } },
        { test: /^media\/referral\/banner-mobile\.png$/, fit: { tag: 'webp-v2-referral-mobile-828-q82', width: 828, quality: 82, lossless: false } },
        { test: /^media\/referral\/banner-desktop\.jpg$/, fit: { tag: 'webp-v2-referral-desktop-1920-q80', width: 1920, quality: 80, lossless: false } },
        { test: /^media\/project-next-steps\/(?:visit-house|architects-consult)\.png$/, fit: { tag: 'webp-v2-next-steps-1200-q82', width: 1200, quality: 82, lossless: false } },
        { test: /^series\/(?:panel|barn|classic|modular)\.jpg$/, fit: { tag: 'webp-v2-series-1280-q80', width: 1280, quality: 80, lossless: false } },
        { test: /^persons\/family_1\.png$/, fit: { tag: 'webp-v2-family-1600-q82', width: 1600, quality: 82, lossless: false } },
        { test: /^production\/factory(?:-portrait)?\.jpg$/, fit: { tag: 'webp-v2-slot-1440-q80', width: 1440, quality: 80, lossless: false } },
      ]
      const catalogPromo = /^promo\/(?:catalog-(?:architect|exhibition|site-planning)(?:-mobile)?|(?:mobile_)?banner_ipoteka)\.png$/.test(relative)
      const fitted = catalogPromo
        ? { tag: 'webp-v3-catalog-promo-q85', width: null, quality: 85, lossless: false }
        : fits.find(entry => entry.test.test(relative))?.fit ?? null
      const digest = createHash('sha256').update(fitted ? fitted.tag : 'webp-v1-quality85-max2560-png-lossless').update(original).digest('hex').slice(0, 16)
      const output = `${relative.replace(/\.[^.]+$/, '')}-${digest}.webp`
      const destination = path.join(generated, output)
      await mkdir(path.dirname(destination), { recursive: true })
      let encoded
      try { encoded = await readFile(destination) } catch (error) {
        if (error.code !== 'ENOENT') throw error
        const png = /\.png$/i.test(entry.name)
        let image = sharp(original, { animated: true }).rotate()
        const maxWidth = fitted ? fitted.width : png ? null : 2560
        if (maxWidth) image = image.resize({ width: maxWidth, height: maxWidth, fit: 'inside', withoutEnlargement: true })
        encoded = await image.webp({ quality: fitted ? fitted.quality : 85, lossless: fitted ? fitted.lossless : png, effort: 4 }).toBuffer()
        const temporary = `${destination}.tmp`
        await writeFile(temporary, encoded)
        await rename(temporary, destination)
      }
      manifest[`/${relative}`] = `/generated/webp/${output.split('/').map(encodeURIComponent).join('/')}`
      if (imported.has(relative)) {
        const alias = path.join(directory, 'generated', 'imports', relative + '.webp')
        await mkdir(path.dirname(alias), { recursive: true })
        await writeFile(alias, encoded)
      }
      before += original.length; after += encoded.length
    }
  }
  await visit(directory)
  const sorted = Object.fromEntries(Object.entries(manifest).sort(([a], [b]) => a.localeCompare(b, 'en')))
  await mkdir(path.join(root, 'src', 'data'), { recursive: true })
  await writeFile(path.join(root, 'src', 'data', 'webp-assets.json'), JSON.stringify(sorted, null, 2) + '\n')
  console.log(`Stored WebP assets: ${Object.keys(manifest).length}; ${(before / 1e6).toFixed(1)} MB → ${(after / 1e6).toFixed(1)} MB`)
  return sorted
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await prepareWebpAssets()
