import { headers } from 'next/headers'
import { SITE, phoneForHost } from '../lib/site'

/**
 * Контакты сайта с телефоном по домену запроса.
 *
 * Одна сборка обслуживает avgst.ru и msk.avgst.ru, поэтому номер нельзя брать
 * из SITE.contacts.phone напрямую: на московском хосте он чужой.
 */
export async function siteContacts() {
  return { ...SITE.contacts, phone: phoneForHost((await headers()).get('host')) }
}
