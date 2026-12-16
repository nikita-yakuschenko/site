import parserModule from 'next/dist/compiled/node-html-parser/index.js'

// Next-compiled node-html-parser — CJS с __esModule: в бандле дефолтный импорт
// это сама функция parse, а под Node ESM (юнит-тест) — module.exports с parse.
const parseHtml: (html: string) => HtmlNode = (parserModule as unknown as { parse?: (html: string) => HtmlNode }).parse ?? parserModule

// Статьи журнала уже проходят allowlist при импорте (scripts/import-journal.py),
// но рендер не должен доверять хранимому HTML: источник может быть изменён.
// DOMPurify не входит в зависимости сайта, а добавление пакета меняет
// package-lock; вместо него — строгий allowlist на парсере, который уже есть в
// Next.
const allowedTags = new Set([
  'p', 'br', 'div', 'span', 'h2', 'h3', 'h4', 'strong', 'b', 'em', 'i',
  'ul', 'ol', 'li', 'blockquote', 'figure', 'figcaption', 'img', 'a',
  'table', 'thead', 'tbody', 'tr', 'td', 'th', 'hr', 'dl', 'dt', 'dd',
])

const droppedTags = new Set([
  'script', 'style', 'iframe', 'object', 'embed', 'template', 'noscript',
  'svg', 'math', 'form', 'input', 'button', 'textarea', 'select', 'option',
  'link', 'meta', 'base', 'applet', 'frame', 'frameset',
])

const allowedAttributes: Record<string, Set<string>> = {
  a: new Set(['href', 'title']),
  img: new Set(['src', 'alt', 'loading', 'width', 'height', 'decoding']),
  td: new Set(['colspan', 'rowspan']),
  th: new Set(['colspan', 'rowspan', 'scope']),
}

const allowedClasses: Record<string, Set<string>> = {
  div: new Set(['journal-table-scroll']),
  table: new Set(['journal-comparison', 'journal-comparison-wide']),
  dl: new Set(['journal-faq']),
}

type HtmlNode = {
  nodeType: number
  rawTagName?: string
  attributes?: Record<string, string>
  childNodes: HtmlNode[]
  remove: () => void
  removeAttribute: (name: string) => void
  setAttribute: (name: string, value: string) => void
  replaceWith: (...nodes: HtmlNode[]) => void
}

function safeUrl(value: string, allowContact: boolean) {
  // Браузеры нормализуют "\" в "/" для http(s), поэтому "/\evil.com" — это
  // "//evil.com", то есть чужой хост. Проверяем уже нормализованное значение.
  const url = value.trim().replace(/\\/g, '/')
  if (url.startsWith('//')) return false
  if (url.startsWith('/')) return true
  if (allowContact && url.startsWith('#')) return true
  try {
    const parsed = new URL(url)
    if (parsed.protocol === 'https:') return true
    return allowContact && (parsed.protocol === 'mailto:' || parsed.protocol === 'tel:')
  } catch {
    return false
  }
}

function cleanAttributes(node: HtmlNode, tag: string) {
  const keep = new Set(allowedAttributes[tag] ?? [])
  if (allowedClasses[tag]) keep.add('class')
  for (const name of Object.keys(node.attributes ?? {})) {
    const key = name.toLowerCase()
    if (!keep.has(key)) {
      node.removeAttribute(name)
      continue
    }
    const value = node.attributes?.[name] ?? ''
    if (key === 'src' && !safeUrl(value, false)) node.removeAttribute(name)
    if (key === 'href' && !safeUrl(value, true)) node.removeAttribute(name)
  }

  const classes = allowedClasses[tag]
  const value = node.attributes?.class
  if (!classes || !value) {
    if (value !== undefined) node.removeAttribute('class')
    return
  }
  const kept = value.split(/\s+/).filter(name => classes.has(name))
  if (kept.length) node.setAttribute('class', kept.join(' '))
  else node.removeAttribute('class')
}

function cleanNode(node: HtmlNode) {
  if (node.nodeType === 3) return
  if (node.nodeType !== 1) {
    node.remove()
    return
  }
  const tag = (node.rawTagName ?? '').toLowerCase()
  if (droppedTags.has(tag)) {
    node.remove()
    return
  }
  if (!allowedTags.has(tag)) {
    for (const child of [...node.childNodes]) cleanNode(child)
    node.replaceWith(...node.childNodes)
    return
  }
  cleanAttributes(node, tag)
  for (const child of [...node.childNodes]) cleanNode(child)
}

export function sanitizeArticleHtml(html: string) {
  const root = parseHtml(html) as unknown as HtmlNode
  for (const child of [...root.childNodes]) cleanNode(child)
  return (root as unknown as { toString: () => string }).toString()
}
