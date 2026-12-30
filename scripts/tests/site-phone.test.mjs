import test from 'node:test'
import assert from 'node:assert/strict'
import { phoneForHost } from '../../src/lib/site.ts'
import { telHref } from '../../src/lib/phone.ts'

// Одна сборка на два хоста: номер выбирается по запросу, как счётчик Метрики.
test('телефон сайта выбирается по домену запроса', () => {
  for (const host of ['avgst.ru', 'www.avgst.ru', 'localhost:3000', 'dev01.avgst.ru', '127.0.0.1', null, undefined]) {
    assert.equal(phoneForHost(host), '+7 (831) 266-66-45', String(host))
    assert.equal(telHref(phoneForHost(host)), 'tel:+78312666645', String(host))
  }
  for (const host of ['msk.avgst.ru', 'msk.avgst.ru:443', 'MSK.AVGST.RU']) {
    assert.equal(phoneForHost(host), '+7 (495) 492-77-60', host)
    assert.equal(telHref(phoneForHost(host)), 'tel:+74954927760', host)
  }
})
