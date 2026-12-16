import test from 'node:test'
import assert from 'node:assert/strict'
import { sanitizeArticleHtml } from '../../src/lib/sanitize-article-html.ts'

test('article HTML drops scripts, event handlers and unsafe URLs', () => {
  const dirty = '<p onclick="alert(1)">ok</p><img src="https://example.test/a.webp" onerror="alert(2)"><script>alert(3)</script><a href="javascript:alert(4)">link</a>'
  const clean = sanitizeArticleHtml(dirty)
  assert.doesNotMatch(clean, /script|onerror|onclick|javascript:/i)
  assert.match(clean, /<p>ok<\/p>/)
  assert.match(clean, /src="https:\/\/example.test\/a.webp"/)
  assert.match(clean, /<a>link<\/a>/)
})

// Порядок байтов важен: браузер разбирает вложенный контекст иначе, и «безопасный»
// фрагмент внутри <noscript>/<svg> может стать исполняемым.
test('article HTML drops parser-confusing payloads whole', () => {
  const payloads = [
    '<!--<script>alert(1)</script>--><p>ok</p>',
    '<svg><script>alert(1)</script><a href="https://ok.test">x</a></svg><p>ok</p>',
    '<style>body{background:url(javascript:alert(1))}</style><p>ok</p>',
    '<noscript><p title="</noscript><img src=x onerror=alert(1)>">x</p></noscript>',
  ]
  for (const payload of payloads) {
    const clean = sanitizeArticleHtml(payload)
    assert.doesNotMatch(clean, /<script|<style|<svg|onerror=|javascript:/i, payload)
  }
})

test('article HTML removes unsafe attributes regardless of case and encoding', () => {
  assert.equal(sanitizeArticleHtml('<img SRC="https://ok.test/a.webp" ONERROR="alert(1)">'), '<img SRC="https://ok.test/a.webp">')
  assert.equal(sanitizeArticleHtml('<img src="data:text/html;base64,PHNjcmlwdD4=">'), '<img>')
  assert.equal(sanitizeArticleHtml('<a href="//evil.test/x">x</a>'), '<a>x</a>')
  // Браузер читает "\" как "/": "/\evil.test" — это "//evil.test", то есть чужой хост.
  assert.equal(sanitizeArticleHtml('<a href="/\\evil.test/x">x</a>'), '<a>x</a>')
  assert.equal(sanitizeArticleHtml('<img src="/\\evil.test/pixel.png">'), '<img>')
  assert.equal(sanitizeArticleHtml('<a href="java&#x73;cript:alert(1)">x</a>'), '<a>x</a>')
  assert.equal(sanitizeArticleHtml('<p style="background:url(javascript:alert(1))">ok</p>'), '<p>ok</p>')
})

test('article HTML keeps allowlisted markup and styling hooks', () => {
  const source = '<div class="journal-table-scroll"><table class="journal-comparison"><tr><td>1</td></tr></table></div><div class="evil">x</div><h1>title</h1>'
  assert.equal(
    sanitizeArticleHtml(source),
    '<div class="journal-table-scroll"><table class="journal-comparison"><tr><td>1</td></tr></table></div><div>x</div>title',
  )
})

test('article HTML keeps links, tables and FAQ markup used by the journal', () => {
  const source = '<a href="https://ok.test/a" title="t">a</a><a href="mailto:a@b.test">m</a><a href="tel:+100">p</a>'
    + '<table><thead><tr><th colspan="2">h</th></tr></thead><tbody><tr><td rowspan="2">1</td></tr></tbody></table>'
    + '<dl class="journal-faq"><dt>q</dt><dd>a</dd></dl>'
  assert.equal(
    sanitizeArticleHtml(source),
    '<a href="https://ok.test/a" title="t">a</a><a href="mailto:a@b.test">m</a><a href="tel:+100">p</a>'
      + '<table><thead><tr><th colspan="2">h</th></tr></thead><tbody><tr><td rowspan="2">1</td></tr></tbody></table>'
      + '<dl class="journal-faq"><dt>q</dt><dd>a</dd></dl>',
  )
})

test('article HTML leaves text content and entities intact', () => {
  assert.equal(sanitizeArticleHtml('<p>a &lt; b &amp; c</p>'), '<p>a &lt; b &amp; c</p>')
  assert.equal(sanitizeArticleHtml('just text & more'), 'just text & more')
  assert.equal(sanitizeArticleHtml(''), '')
})
