'use client'

import { useDocumentInfo, useForm, useFormModified, useFormProcessing, useFormSubmitted } from '@payloadcms/ui'
import { useEffect, useRef } from 'react'

// Payload clears `modified` on any submit response, then a failed publish also sets `isValid=false`.
// The draft itself is already saved, so the pair leaves Save draft disabled and the leave guard
// prompting although nothing was edited. Restore the flag that matches the real state.
export function DirtyStateGuard() {
  const { id } = useDocumentInfo()
  const { isValid, setModified, setIsValid } = useForm()
  const modified = useFormModified()
  const processing = useFormProcessing()
  const submitted = useFormSubmitted()
  // Edits that were in the browser when the submit started exist nowhere else
  const pending = useRef(false)

  useEffect(() => {
    if (modified) pending.current = true
    // The submit is over only once processing stops, so a response cannot clear this too early
    else if (isValid && !processing) pending.current = false
  }, [isValid, modified, processing])

  useEffect(() => {
    // A new record has no saved draft to fall back on, so Payload's own guard stays in charge
    if (!id || !submitted || processing || modified || isValid) return
    if (pending.current) return setModified(true)
    setIsValid(true)
    // The leave guard re-evaluates only when the modified flag changes, so drop and restore it
    setModified(true)
    window.setTimeout(() => setModified(false), 0)
  }, [id, isValid, modified, processing, setModified, setIsValid, submitted])
  return null
}
