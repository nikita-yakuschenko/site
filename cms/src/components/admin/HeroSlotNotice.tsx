'use client'

import { useDocumentInfo, useField } from '@payloadcms/ui'
import { useEffect, useRef, useState } from 'react'
import { projectHeroSlotTransferredMessage, projectHeroSlotTransferHolder, type ProjectHeroSlot } from '../../config/project-hero-slot'

type Holder = { slot: ProjectHeroSlot; holder: string }

// A draft may claim a catalog slot while another published project still holds
// it. Publishing succeeds and moves the slot, so the form only reports where it
// came from, once the project is published.
export function HeroSlotNotice() {
  const { value } = useField<number | null>({ path: 'hero_product' })
  const { id, lastUpdateTime, hasPublishedDoc } = useDocumentInfo()
  const slot: ProjectHeroSlot | null = value === 1 || value === 2 ? value : null
  // On an already published document a slot can only have been taken away, not
  // won by this publish, so that state must not produce a transfer message.
  const publishedOnLoad = useRef(hasPublishedDoc)
  const [holder, setHolder] = useState<string | null>(null)
  const [pending, setPending] = useState<Holder | null>(null)

  useEffect(() => {
    if (!slot) return
    const controller = new AbortController()
    // lastUpdateTime refreshes the lookup after a publish, when the holder changes.
    const query = `where[hero_product][equals]=${slot}&where[_status][equals]=published&limit=1&depth=0&select[name]=true&select[slug]=true&_=${lastUpdateTime}`
    fetch(`/api/projects?${query}`, { credentials: 'include', signal: controller.signal })
      .then(response => response.ok ? response.json() : null)
      .then((result: { docs?: { id?: unknown; name?: unknown; slug?: unknown }[] } | null) => {
        const doc = result?.docs?.[0]
        const name = String(doc?.name || doc?.slug || '')
        const other = doc && doc.id != null && String(doc.id) !== String(id) && name ? name : null
        setHolder(other)
        if (other && !publishedOnLoad.current) setPending({ slot, holder: other })
      })
      .catch(() => {})
    return () => controller.abort()
  }, [slot, id, lastUpdateTime])

  const transferredFrom = projectHeroSlotTransferHolder(pending, slot, holder, Boolean(hasPublishedDoc))
  if (!transferredFrom) return null
  return <p role="status" className="shadcn-surface rounded-md border border-border bg-muted px-3 py-2 text-sm">
    {projectHeroSlotTransferredMessage(transferredFrom)}
  </p>
}
