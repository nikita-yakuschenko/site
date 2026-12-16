declare module 'next/dist/compiled/node-html-parser/index.js' {
  export type HtmlNode = {
    nodeType: number
    rawTagName?: string
    attributes?: Record<string, string>
    childNodes: HtmlNode[]
    remove: () => void
    removeAttribute: (name: string) => void
    setAttribute: (name: string, value: string) => void
    replaceWith: (...nodes: HtmlNode[]) => void
    toString: () => string
  }
  export type ParseHtml = (html: string) => HtmlNode
  export const parse: ParseHtml
  // Пакет собран как CJS с __esModule: под webpack дефолтный импорт — сама
  // функция parse, под Node ESM — module.exports, где parse лежит полем.
  const parser: ParseHtml
  export default parser
}
