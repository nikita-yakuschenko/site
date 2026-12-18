import test from 'node:test'
import assert from 'node:assert/strict'
import { REGISTERED_BLOCKS, isRegisteredBlock } from '../../src/blocks/registry.ts'
import { isQuizStandaloneEnabled } from '../../src/lib/quiz-standalone.ts'

function withFlag(value, fn) {
  const previous = process.env.QUIZ_STANDALONE_ENABLED
  if (value === undefined) delete process.env.QUIZ_STANDALONE_ENABLED
  else process.env.QUIZ_STANDALONE_ENABLED = value
  try {
    return fn()
  } finally {
    if (previous === undefined) delete process.env.QUIZ_STANDALONE_ENABLED
    else process.env.QUIZ_STANDALONE_ENABLED = previous
  }
}

test('без флага блок quiz не зарегистрирован, остальные блоки на месте', () => {
  withFlag(undefined, () => {
    assert.equal(isQuizStandaloneEnabled(), false)
    assert.equal(isRegisteredBlock('quiz'), false)
    assert.equal(isRegisteredBlock('hero'), true)
    assert.equal(isRegisteredBlock('textSection'), true)
  })
})

test('с QUIZ_STANDALONE_ENABLED=1 блок quiz зарегистрирован', () => {
  withFlag('1', () => {
    assert.equal(isQuizStandaloneEnabled(), true)
    assert.equal(isRegisteredBlock('quiz'), true)
    // Тип RegisteredBlock не сужается: quiz остаётся в реестре всегда.
    assert.ok(REGISTERED_BLOCKS.includes('quiz'))
  })
})

test('квиз включает только точное значение 1', () => {
  for (const value of ['0', 'true', '', '01', ' 1', 'yes']) {
    withFlag(value, () => {
      assert.equal(isRegisteredBlock('quiz'), false, `значение ${JSON.stringify(value)}`)
    })
  }
})
