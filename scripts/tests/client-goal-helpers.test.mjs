import test from 'node:test'
import assert from 'node:assert/strict'
import { advanceWatched, VIDEO_GOAL_SECONDS } from '../../src/lib/video-watch.ts'
import { uuid } from '../../src/lib/uuid.ts'

test('watch counts played seconds only, a seek jump is not a view', () => {
  let played = 0
  for (let time = 0.25; time <= 20; time += 0.25) played = advanceWatched(time - 0.25, time, played)
  assert.equal(played, 20)
  assert.ok(played < VIDEO_GOAL_SECONDS)
  // Перемотка вперёд и назад: ни скачок, ни возврат в счёт не идут.
  assert.equal(advanceWatched(20, 45, played), 20)
  assert.equal(advanceWatched(45, 10, played), 20)
  // После перемотки обычное воспроизведение снова считается.
  assert.equal(advanceWatched(20, 20.25, played), 20.25)
})

test('watch reaches the 30 second goal by playing, not by opening the modal', () => {
  let played = 0
  for (let time = 0; time < 30; time += 0.25) played = advanceWatched(time, time + 0.25, played)
  assert.ok(played >= VIDEO_GOAL_SECONDS)
})

test('uuid keeps the v4 format and does not repeat without crypto.randomUUID', () => {
  // http-стенд: защищённого контекста нет, остаётся только getRandomValues.
  crypto.randomUUID = undefined
  try {
    const ids = new Set()
    for (let index = 0; index < 5000; index += 1) {
      const id = uuid()
      assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
      ids.add(id)
    }
    assert.equal(ids.size, 5000)
  } finally {
    delete crypto.randomUUID
  }
  assert.match(uuid(), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
})
