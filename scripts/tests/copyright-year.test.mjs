import test from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { copyrightEndYear, copyrightYears } from '../../src/lib/site.ts'
import { bindReactContent } from '../../src/lib/cms/react-content.ts'

// Год в подвале — московский календарь, а не часы сервера или браузера.
test('год копирайта меняется в полночь 1 января по Москве', () => {
  const cases = [
    ['2026-12-31T23:59:00+03:00', 2026],
    ['2027-01-01T00:01:00+03:00', 2027],
    // Граница UTC: Москва уже 2027, а UTC ещё 2026.
    ['2026-12-31T20:59:00Z', 2026],
    ['2026-12-31T21:01:00Z', 2027],
    ['2026-01-01T00:00:00+03:00', 2026],
    ['2027-01-01T00:00:00+03:00', 2027],
  ]
  for (const [instant, year] of cases) {
    assert.equal(copyrightEndYear(new Date(instant)), year, instant)
    assert.equal(copyrightYears(new Date(instant)), `2014 - ${year}`, instant)
  }
})

test('раньше года основания диапазон схлопывается в 2014', () => {
  assert.equal(copyrightYears(new Date('2013-12-31T23:59:00+03:00')), '2014')
  assert.equal(copyrightYears(new Date('2014-01-01T00:00:00+03:00')), '2014')
})

// CMS хранит «2014 - 2026» целиком: код подменяет текст части, ключ остаётся.
test('сохранённый в CMS год подменяется вычисленным диапазоном', () => {
  const key = 'footer.content.0.children.3'
  const tree = createElement('p', null, '© ', 'Авангард Строй Нижний Новгород', ' ', '2014 - 2026')
  const { content, fields } = bindReactContent('footer', tree, [{ key, title: 'Текст', text: '2014 - 2026' }], false, { [key]: '2014 - 2027' })
  assert.deepEqual(content.props.children, ['© ', 'Авангард Строй Нижний Новгород', ' ', '2014 - 2027'])
  assert.ok(fields.some(field => field.key === key), 'позиционный ключ части не сдвигается')
})
