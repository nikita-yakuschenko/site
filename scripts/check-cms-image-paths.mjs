// CMS собирается в отдельном образе из cms/, src/lib/ и src/data/webp-assets.json.
// Правка любого общего файла, который CMS импортирует прямо или по цепочке, обязана
// запускать выпуск CMS: иначе рабочая CMS останется на старом образе, а сайт и CMS
// разойдутся по логике. Список путей в cms-image.yml поддерживается вручную, поэтому
// здесь он сверяется с фактическими зависимостями кода.
//
// Типовые импорты (import type) не считаются зависимостями образа: сборщик их стирает,
// и в рантайм CMS они не попадают. Файлы данных ищутся и в импортах, и в чтении
// readFile/readFileSync по литеральному пути внутри репозитория.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, extname, join, relative, resolve, sep } from 'node:path'

const root = resolve(process.env.GITHUB_WORKSPACE || process.cwd())
const cmsRoot = join(root, 'cms')
const workflow = join(root, '.github', 'workflows', 'cms-image.yml')

// cms/scripts — ручные инструменты, которые запускаются из полного репозитория,
// а не из образа. Их импорты всё равно проверяем: tsc включает scripts/**/*.ts.
const sourceDirs = ['src', 'tests', 'scripts'].map(name => join(cmsRoot, name)).filter(existsSync)
const codeExtensions = ['.ts', '.tsx', '.js', '.mjs', '.cjs', '.jsx']
const dataExtensions = new Set(['.json', '.csv', '.txt', '.yml', '.yaml'])

// Широкие пути возвращают проблему, которую эта проверка закрывает.
const forbidden = ['src/**', 'src/lib/**']

const problems = []

function normalize(file) {
  return relative(root, file).split(sep).join('/')
}

function walk(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.next' || entry.name === '.git') continue
    const full = join(dir, entry.name)
    if (entry.isDirectory()) walk(full, out)
    else if (codeExtensions.includes(extname(entry.name))) out.push(full)
  }
  return out
}

function resolveModule(fromFile, specifier) {
  if (!specifier.startsWith('.')) return null
  const base = resolve(dirname(fromFile), specifier)
  for (const candidate of [base, ...codeExtensions.map(ext => base + ext), base + '.json', join(base, 'index.ts'), join(base, 'index.tsx'), join(base, 'index.js')]) {
    try {
      if (statSync(candidate).isFile()) return candidate
    } catch { /* следующий вариант расширения */ }
  }
  return null
}

// Возвращает спецификаторы импортов и признак «только типы».
function importSpecifiers(text) {
  const found = []
  for (const match of text.matchAll(/(?:^|\n)\s*(import|export)\s+([^'"]*?)\s+from\s*(['"])([^'"]+)\3/g)) {
    const clause = match[2].trim()
    found.push({ specifier: match[4], typeOnly: clause.startsWith('type ') || allNamedSpecifiersAreTypes(clause) })
  }
  for (const match of text.matchAll(/(?:^|\n)\s*import\s+(['"])([^'"]+)\1/g)) {
    found.push({ specifier: match[2], typeOnly: false })
  }
  for (const match of text.matchAll(/\b(?:import|require)\s*\(\s*(['"])([^'"]+)\1\s*\)/g)) {
    found.push({ specifier: match[2], typeOnly: false })
  }
  return found
}

function allNamedSpecifiersAreTypes(clause) {
  if (!clause.startsWith('{') || !clause.endsWith('}')) return false
  const items = clause.slice(1, -1).split(',').map(item => item.trim()).filter(Boolean)
  return items.length > 0 && items.every(item => item.startsWith('type '))
}

const dependencies = new Map()
function addDependency(file, importedBy) {
  if (file.startsWith(cmsRoot + sep)) return
  const key = normalize(file)
  if (!dependencies.has(key)) dependencies.set(key, new Set())
  dependencies.get(key).add(importedBy)
}

const visited = new Set()
function scanFile(file, { follow }) {
  if (visited.has(file + '\0' + follow)) return
  visited.add(file + '\0' + follow)
  let text
  try {
    text = readFileSync(file, 'utf8')
  } catch {
    return
  }
  for (const { specifier, typeOnly } of importSpecifiers(text)) {
    const target = resolveModule(file, specifier)
    if (!target) continue
    const outside = !target.startsWith(cmsRoot + sep)
    if (outside && !typeOnly) addDependency(target, normalize(file))
    if (follow && !typeOnly) scanFile(target, { follow: true })
  }
  // Чтение файлов данных по литеральному пути (src/data/*.json и подобные).
  for (const match of text.matchAll(/(?:readFile|readFileSync)\s*\(\s*(['"])([^'"]+)\1/g)) {
    const literal = match[2]
    if (!dataExtensions.has(extname(literal))) continue
    const target = literal.startsWith('.') ? resolve(dirname(file), literal) : resolve(root, literal)
    if (!existsSync(target)) continue
    if (target.startsWith(cmsRoot + sep)) continue
    if (normalize(target).startsWith('public/')) continue
    addDependency(target, normalize(file))
  }
}

for (const dir of sourceDirs) {
  for (const file of walk(dir, [])) {
    scanFile(file, { follow: true })
  }
}

const listedDependencies = [...dependencies.keys()].sort()
const workflowText = readFileSync(workflow, 'utf8')

function workflowPaths(text) {
  const lines = text.split(/\r?\n/)
  const start = lines.findIndex(line => /^on:\s*$/.test(line))
  if (start < 0) throw new Error('cms-image.yml: не найден блок on:')
  let index = start + 1
  while (index < lines.length && !/^\S/.test(lines[index]) && !/^ {2}push:\s*$/.test(lines[index])) index += 1
  if (index >= lines.length || !/^ {2}push:\s*$/.test(lines[index])) throw new Error('cms-image.yml: у on: нет push:')
  index += 1
  while (index < lines.length && !/^ {4}paths:\s*$/.test(lines[index])) index += 1
  if (index >= lines.length) throw new Error('cms-image.yml: у push: нет paths:')
  const paths = []
  for (index += 1; index < lines.length; index += 1) {
    const match = lines[index].match(/^\s+-\s+(?:'([^']+)'|"([^"]+)"|(\S+))\s*$/)
    if (!match) break
    paths.push(match[1] || match[2] || match[3])
  }
  if (!paths.length) throw new Error('cms-image.yml: список paths пуст')
  return paths
}

const paths = workflowPaths(workflowText)

function globToRegExp(pattern) {
  let source = ''
  for (let index = 0; index < pattern.length; index += 1) {
    const char = pattern[index]
    if (char === '*') {
      if (pattern[index + 1] === '*') {
        source += '.*'
        index += 1
      } else {
        source += '[^/]*'
      }
    } else {
      source += char.replace(/[.+^${}()|[\]\\]/g, '\\$&')
    }
  }
  return new RegExp(`^${source}$`)
}

const matchers = paths.map(path => ({ path, match: globToRegExp(path) }))
function covered(file) {
  return matchers.find(({ match }) => match.test(file))
}

if (process.argv.includes('--list')) {
  for (const file of listedDependencies) console.log(file)
  process.exit(0)
}

for (const pattern of forbidden) {
  if (paths.includes(pattern)) problems.push(`cms-image.yml: путь '${pattern}' снова охватывает весь src — сузьте его до фактических зависимостей`)
}

for (const file of listedDependencies) {
  if (covered(file)) continue
  const importers = [...dependencies.get(file)].sort()
  problems.push(`cms-image.yml: нет пути для '${file}' (импортируют: ${importers.join(', ')})`)
}

if (problems.length > 0) {
  for (const problem of problems) console.error(problem)
  console.error(`Проверено путей: ${paths.length}; зависимостей CMS: ${listedDependencies.length}`)
  process.exit(1)
}
console.log(`CMS: ${listedDependencies.length} зависимостей вне cms покрыты ${paths.length} путями cms-image.yml`)
