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
  // В бандле Next default — это сама функция parse, а в Node ESM — весь
  // module.exports. Импортировать default нельзя: форма зависит от сборки.
  export function parse(html: string): HtmlNode
}
