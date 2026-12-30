import type { Metadata } from 'next'
import { ContactsSection } from '../../components/block-renderer'
import { SiteChrome } from '../../components/site-chrome'
import { copy, footerAboutFor } from '../../lib/copy'
import { SITE } from '../../lib/site'
import { siteContacts } from '../../server/site-contacts'

export const metadata: Metadata = {
  title: copy.contacts,
  description:
    'Контакты «Авангард Строй»: телефон, почта и адрес офиса в Нижнем Новгороде, адрес производства и карта. Напишите или позвоните — ответим по проектам и срокам.',
  alternates: { canonical: '/contacts' },
}

/* Отдельной страницы контактов в навигации нет, но адрес /contacts ищут
   старые ссылки и поисковые роботы. Поэтому здесь тот же блок контактов,
   что на главной, без нового текста. */
export default async function ContactsPage() {
  const contacts = await siteContacts()
  return (
    <SiteChrome
      name={SITE.name}
      email={SITE.contacts.email}
      address={SITE.contacts.address}
      navigation={[...SITE.navigation]}
      overlay={false}
      footer={SITE.footer.legal}
      about={footerAboutFor(SITE.name)}
    >
      <main>
        <ContactsSection
          block={{ blockType: 'contactsSection', showEyebrow: false, heading: copy.contacts, body: copy.contactsBody, useSiteContacts: true }}
          contacts={contacts}
          siteId={SITE.id}
          headingTag="h1"
        />
      </main>
    </SiteChrome>
  )
}
