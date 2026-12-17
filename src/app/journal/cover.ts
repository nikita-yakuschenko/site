// Превью видео Rutube без обложки — поле thumbnail_url из https://rutube.ru/api/video/<id>/.
const rutubeCovers: Record<string, string> = {
  'norvegiya-l-v-tsifrah': 'https://pic.rtbcdn.ru/video/fb/67/fb6755c4b450f4564f3c09581dfc8c1c.jpg',
  'derevyannie-stropilnie-fermi-na-mzp': 'https://pic.rtbcdn.ru/video/3e/e4/3ee4e95156268c7540ac96cfeb061b49.jpg',
  'modulnii-dom-57-obzor-vnutri-i-snaruzhi': 'https://pic.rtbcdn.ru/video/eb/6a/eb6ade1c0599e0aa89de894697d8f9cf.jpg',
  'modulnii-dom-57-otziv-chast-3': 'https://pic.rtbcdn.ru/video/2d/2b/2d2bdaee068dd13907ca1afe4d3a4036.jpg',
  'modulnii-dom-banya-57': 'https://pic.rtbcdn.ru/video/2024-10-16/00/39/00399d7123c27d725d0d45fe7bf97478.jpg',
}

// Обложки YouTube идут через свой маршрут: img.youtube.com недоступен части читателей.
export function journalCoverSrc(cover: string, slug?: string) {
  if (!cover) return rutubeCovers[slug ?? ''] ?? ''
  const youtube = /^https?:\/\/(?:img\.youtube\.com|i\.ytimg\.com)\/vi\/([\w-]{11})\//.exec(cover)
  return youtube ? `/api/journal/cover/${youtube[1]}` : cover
}
