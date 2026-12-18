'use client'

import { useDocumentInfo, useForm, useFormFields, useFormModified, useFormProcessing, useFormSubmitted } from '@payloadcms/ui'
import { useEffect, useRef } from 'react'
import { changedKeys } from './formDiff'

// Payload clears `modified` on any submit response, then a failed publish also sets `isValid=false`.
// The draft itself is already saved, so the pair leaves Save draft disabled and the leave guard
// prompting although nothing was edited. Restore the flag that matches the real state.
// It also marks the form modified as soon as a field changes, even when the value returns to the
// loaded one, so compare the form to the document that was opened and clear the flag on a revert.
export function DirtyStateGuard() {
  const { id, initialData } = useDocumentInfo()
  const { getData, isValid, setModified, setIsValid } = useForm()
  const fields = useFormFields(([state]) => state)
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

  // A value returned to the loaded document is not an unsaved change any more
  useEffect(() => {
    if (!id || !initialData || !modified || processing) return
    if (changedKeys(getData() as Record<string, unknown>, initialData as Record<string, unknown>).length) return
    pending.current = false
    setModified(false)
  }, [fields, getData, id, initialData, modified, processing, setModified])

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
