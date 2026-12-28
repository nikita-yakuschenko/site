'use client'

import Image, { type ImageProps } from 'next/image'
import { useState } from 'react'

// Локальной обложки может не быть, а внешний источник — не ответить.
// Тогда вместо битой картинки показываем нейтральный плейсхолдер журнала.
const placeholder = '/media/journal-cover-placeholder.svg'

export function CoverImage({ src, alt, onError, unoptimized, ...rest }: ImageProps) {
  const [failed, setFailed] = useState(false)
  return (
    <Image
      {...rest}
      src={failed ? placeholder : src}
      alt={alt}
      unoptimized={failed ? true : unoptimized}
      onError={event => {
        setFailed(true)
        onError?.(event)
      }}
    />
  )
}
