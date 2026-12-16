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
  const parser: { parse: (html: string) => HtmlNode }
  export default parser
}
