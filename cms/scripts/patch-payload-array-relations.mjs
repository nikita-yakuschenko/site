// Postgres обрезает имена идентификаторов до 63 байт, а Payload собирает
// SQL-алиас вложенного массива как "<алиас родителя>_<relationName>".
// Штатная проверка в getArrayRelationName смотрит только длину пути поля и не
// учитывает префикс таблицы версий: у блоков с черновиками глубина
// "_blocks_v_version_configurationTemplates_..." превышает лимит, два алиаса
// комплектаций усекаются до одного имени, и запрос падает с 42712
// checkNameSpaceConflicts. Для полей с dbName имя таблицы уже короткое и
// уникальное — используем его вместо длинного пути.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const file = join(process.cwd(), 'node_modules', '@payloadcms', 'drizzle', 'dist', 'utilities', 'getArrayRelationName.js')
const original = 'if (field.dbName && path.length > 63) {'
const patched = 'if (field.dbName) {'

let source
try {
  source = readFileSync(file, 'utf8')
} catch {
  throw new Error(`Не найден ${file}: обновите патч под новую версию @payloadcms/drizzle`)
}

if (source.includes(patched)) {
  console.log('Payload: имена relation-алиасов массивов уже сокращены')
  process.exit(0)
}

if (!source.includes(original)) {
  throw new Error(`${file}: ожидаемая строка "${original}" не найдена, патч нужно обновить`)
}

writeFileSync(file, source.replace(original, patched))
console.log('Payload: сокращены relation-алиасы массивов с dbName')
