import assert from 'node:assert/strict'
import test from 'node:test'
import { frameMatrix } from '../../src/components/configuration-comparison/model/frame-data'
import { hasDifferences } from '../../src/components/configuration-comparison/model/types'

test('frame comparison uses independent construction and cumulative preparation stages', () => {
  assert.equal(frameMatrix.buildingTechnology, 'frame')
  assert.deepEqual(frameMatrix.packageIds, ['low', 'middle', 'high'])
  const rows = frameMatrix.sections.flatMap(s => s.elements)
  assert.equal(rows.length, 12)
  for (const row of rows) assert.deepEqual(Object.keys(row.values), ['low', 'middle', 'high'])
  const find = (id: string) => rows.find(r => r.id === id)!

  assert.equal(find('insulation').values.low?.status, 'excluded')
  assert.equal(find('insulation').values.middle?.status, 'included')
  assert.equal(hasDifferences(find('insulation'), frameMatrix.packageIds), true)

  // Описания лежат в ячейках, а не в иконке «i».
  assert.deepEqual(find('frame').info.technicalFacts, [])
  assert.match(find('frame').values.low!.technicalDetails.join(' '), /естественной влажности/)
  assert.match(find('frame').values.middle!.technicalDetails.join(' '), /камерной сушки/)
  assert.match(find('frame').values.middle!.technicalDetails.join(' '), /пакет из 3 досок 50 × 200/)
  assert.deepEqual(find('frame').values.middle, find('frame').values.high)
  assert.equal(hasDifferences(find('frame'), frameMatrix.packageIds), true)

  assert.equal(find('doors').values.middle?.displayValue, 'Металлическая входная дверь, неутеплённая.')
  assert.equal(find('doors').values.high?.displayValue, 'Металлическая входная дверь с терморазрывом.')
  assert.equal(find('terraceDoors').values.middle?.status, 'included')
  assert.equal(find('paint').values.high?.status, 'included')
  assert.equal(find('paint').values.middle?.status, 'excluded')

  assert.match(find('floor').values.high!.technicalDetails.join(' '), /ОСБ 12 мм/)
  assert.equal(find('wallsFinish').values.middle?.status, 'excluded')
  assert.equal(find('wallsFinish').values.high?.status, 'included')

  assert.doesNotMatch(JSON.stringify(frameMatrix), /панел|Rehau|OSB-3|доставк|50 км|ламинат/i)
  assert.equal(rows.some(row => row.id === 'terrace'), false)
  assert.doesNotMatch(find('facade').values.low!.technicalDetails.join(' '), /терраса/i)
  assert.doesNotMatch(find('facade').values.middle!.technicalDetails.join(' '), /терраса/i)
  assert.doesNotMatch(JSON.stringify(frameMatrix), /—/)
})
