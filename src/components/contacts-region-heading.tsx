'use client'

import { useRegionCode } from './region-bootstrap'
import { copy } from '../lib/copy'

/** Заголовок блока контактов: для МСК — головной офис в НН. */
export function ContactsRegionHeading({ as: Heading = 'h2' }: { as?: 'h1' | 'h2' }) {
  const region = useRegionCode()
  return (
    <Heading data-cms-content-connected>
      {region === 'msk' ? copy.contactsHeadOffice : copy.contacts}
    </Heading>
  )
}

export function ContactsRegionAddressLabel() {
  const region = useRegionCode()
  return <p data-cms-content-connected>{region === 'msk' ? copy.headOfficeCity : copy.addressLabel}</p>
}
