'use client'

import { IconX } from '@tabler/icons-react'
import { useCallback, useEffect, useId, useRef, type SyntheticEvent } from 'react'
import { useViewerClose } from './use-viewer-close';
import { ViewerPassport } from './viewer-passport';
import { copy } from '../lib/copy'
import { trackMetricaAction } from '../lib/metrica-form-goals'

function playerSeconds(data: unknown): number | null {
  let payload = data
  if (typeof data === 'string') {
    try { payload = JSON.parse(data) } catch { return null }
  }
  if (!payload || typeof payload !== 'object') return null
  const record = payload as Record<string, unknown>
  const nested = record.value && typeof record.value === 'object' ? record.value as Record<string, unknown>
    : record.data && typeof record.data === 'object' ? record.data as Record<string, unknown> : null
  const candidates = [record.currentTime, record.time, record.seconds, nested?.currentTime, nested?.time, nested?.seconds]
  for (const value of candidates) {
    if (typeof value !== 'number' || !Number.isFinite(value)) continue
    const seconds = value > 7200 ? value / 1000 : value
    if (seconds >= 0 && seconds <= 7200) return seconds
  }
  return null
}

/** Модалка с iframe: один хром для обзоров и отзывов. */
export function VideoLightbox({
  title,
  embedSrc,
  mediaKind = 'embed',
  onClose,
}: {
  title: string
  embedSrc: string
  mediaKind?: 'embed' | 'video' | 'audio'
  onClose: () => void
}) {
  const { closing, close } = useViewerClose(onClose);
  const titleId = useId()

  /* Цель одна на открытие: и postMessage плеера, и таймер ниже зовут её через
     этот страж, поэтому раньше 30 секунд и дважды она не уйдёт. */
  const watched = useRef(false)
  const markWatched = useCallback(() => {
    if (watched.current) return
    watched.current = true
    trackMetricaAction('video_30s')
  }, [])

  useEffect(() => {
    trackMetricaAction('video_play')
    const onMessage = (event: MessageEvent) => {
      if (watched.current || !/kinescope\.io|vk\.com|vkvideo\.ru/.test(event.origin)) return
      const seconds = playerSeconds(event.data)
      if (seconds === null || seconds < 30) return
      markWatched()
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [markWatched])

  useEffect(() => {
    /* Внешний iframe не всегда присылает текущее время, а autoplay=1 уже
       запустил ролик. Тогда 30 видимых секунд — единственный доступный
       признак просмотра; паузу так не отличить.
       short: пауза на iframe-ролике тоже засчитывается. */
    if (mediaKind !== 'embed') return
    const timer = window.setTimeout(() => {
      if (document.visibilityState === 'visible') markWatched()
    }, 30_000)
    return () => window.clearTimeout(timer)
  }, [markWatched, mediaKind])

  /* Нативный <video>/<audio> точнее любого таймера: берём время плеера. */
  const onTimeUpdate = (event: SyntheticEvent<HTMLMediaElement>) => {
    if (event.currentTarget.currentTime >= 30) markWatched()
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close()
    }
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [close])

  return (
    <div
      className="lightbox"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={close}
    >
      <ViewerPassport active={!closing} />
      <div
        className={mediaKind === 'audio' ? 'factory-video__modal factory-video__modal--audio' : 'factory-video__modal'}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="factory-video__overlay">
          <p id={titleId}>{title}</p>
          <button
            type="button"
            className="factory-video__close"
            aria-label={copy.close}
            onClick={close}
          >
            <IconX size={20} stroke={2.2} />
          </button>
        </div>
        {mediaKind === 'audio' ? <audio controls src={embedSrc} onTimeUpdate={onTimeUpdate} /> : mediaKind === 'video' ? (
          <video controls playsInline src={embedSrc} onTimeUpdate={onTimeUpdate} />
        ) : (
          <iframe
            title={title}
            src={embedSrc}
            allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
            allowFullScreen
          />
        )}
      </div>
    </div>
  )
}

export function kinescopeEmbed(id: string): string {
  return `https://kinescope.io/embed/${id}?autoplay=1&muted=0`
}

/** Embed VK Video: oid отрицательный у сообщества, id ролика. */
export function vkEmbed(oid: number, id: string): string {
  return `https://vk.com/video_ext.php?oid=${oid}&id=${id}&hd=2&autoplay=1`
}

export type ReviewEmbed =
  | { provider: 'kinescope'; id: string }
  | { provider: 'vk'; oid: number; id: string }

export function reviewEmbedSrc(video: ReviewEmbed): string {
  if (video.provider === 'vk') return vkEmbed(video.oid, video.id)
  return kinescopeEmbed(video.id)
}
