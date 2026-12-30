import { test, expect } from '@playwright/test'

// Одна сборка обслуживает два домена: номер выбирается по Host, а не по сборке.
// Проверяем именно заголовок Host: так же ходят запросы к продакшену за балансировщиком.
const cases = [
  {
    host: 'avgst.ru',
    phone: '+7 (831) 266-66-45',
    tel: 'tel:+78312666645',
    foreign: ['+7 (495) 492-77-60', 'tel:+74954927760'],
  },
  {
    host: 'msk.avgst.ru',
    phone: '+7 (495) 492-77-60',
    tel: 'tel:+74954927760',
    foreign: ['+7 (831) 266-66-45', 'tel:+78312666645'],
  },
] as const

for (const { host, phone, tel, foreign } of cases) {
  test(`телефон на ${host} один и тот же в шапке и подвале`, async ({ request }) => {
    const response = await request.get('/contacts', { headers: { host } })
    expect(response.ok()).toBe(true)
    const html = await response.text()
    const headerPhone = html.match(/class="site-header__phone"[^>]*>[\s\S]*?<\/a>/)?.[0]
    const footerPhone = html.match(/class="footer-contacts__row footer-contacts__row--link"[^>]*>[\s\S]*?<\/a>/)?.[0]
    expect(headerPhone).toContain(phone)
    expect(headerPhone).toContain(tel)
    expect(footerPhone).toContain(phone)
    expect(footerPhone).toContain(tel)
    for (const other of foreign) {
      expect(headerPhone).not.toContain(other)
      expect(footerPhone).not.toContain(other)
    }
  })
}
