import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import yaml from 'js-yaml'

const group = 'production-release-gate'
// Файлы, которые обязаны держать гейт: пропажа файла из группы не должна проходить молча.
const required = ['site-image.yml', 'cms-image.yml', 'browser-production-audit.yml']
const root = process.env.GITHUB_WORKSPACE || process.cwd()
const dir = join(root, '.github', 'workflows')
const problems = []
const gates = new Set()

for (const file of readdirSync(dir).filter(name => /\.ya?ml$/.test(name))) {
  let doc
  try {
    doc = yaml.load(readFileSync(join(dir, file), 'utf8'))
  } catch (error) {
    problems.push(`${file}: YAML не разобран: ${error.message}`)
    continue
  }
  const entries = [{ where: file, block: doc?.concurrency }]
  for (const [job, definition] of Object.entries(doc?.jobs || {})) {
    entries.push({ where: `${file}#${job}`, block: definition?.concurrency })
  }
  for (const { where, block } of entries) {
    if (block === undefined) continue
    const value = typeof block === 'string' ? block : block?.group
    if (value === undefined) {
      problems.push(`${where}: concurrency без group`)
      continue
    }
    if (typeof value !== 'string') {
      problems.push(`${where}: группа задана выражением, проверить нельзя`)
      continue
    }
    if (value !== group) {
      if (value.includes(group)) problems.push(`${where}: группа задана выражением, проверить нельзя`)
      continue
    }
    gates.add(where.split('#')[0])
    if (block.queue !== 'max') {
      problems.push(`${where}: в группе ${group} нет queue: max — входящий запуск снова вытеснит ожидающий`)
    }
  }
}

for (const file of required) {
  if (!gates.has(file)) problems.push(`${file}: не найден в группе ${group}`)
}
if (gates.size === 0) problems.push(`ни один workflow не держит группу ${group}`)

if (problems.length > 0) {
  for (const problem of problems) console.error(problem)
  process.exit(1)
}
console.log(`release gate: ${[...gates].sort().join(', ')}; queue: max на месте`)
