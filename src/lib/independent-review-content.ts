/* Четыре обзора канала «Малоэтажная Страна» на VK Video.
   Отдельный модуль: CMS читает только этот блок обзора, поэтому правки остальных
   текстов сайта в copy.ts не должны пересобирать образ CMS. */
export const independentReview = {
  eyebrow: "Независимый обзор",
  headingLines: ["Независимый", "взгляд на наши", "дома"],
  lead: "Популярный канал «Малоэтажная Страна» посетил наши дома и производство и делится экспертным мнением.",
  channelName: "Андрей Антипин",
  channelTagline: "автор канала Малоэтажная Страна",
  /* YouTube 269k + Shorts 108k + VK 59k + Telegram 30k + Дзен 6k ≈ 470k. */
  channelAudience: "~470 тыс. подписчиков",
  channelPhoto: "/persons/andrey-antipin.jpg",
  playlistLabel: "Ролики обзора",
  videos: [
    {
      provider: "vk" as const,
      oid: -71425780,
      id: "456240282",
      title: "Норвегия 115",
      subtitle: "Обзор дома по проекту",
      duration: "10:00",
      poster: "/media/reviews/review-norway.jpg",
      place: "Нижегородская область, деревня Гремячки",
      placeKind: "pin" as const,
    },
    {
      provider: "vk" as const,
      oid: -71425780,
      id: "456240239",
      title: "Барнхаус 113",
      subtitle: "Обзор дома по проекту",
      duration: "07:42",
      poster: "/media/reviews/review-barn.jpg",
      /* Дом в кадре слева: сдвиг фокуса, чтобы в 16:10 не уезжал к краю. */
      posterFocus: "28% 50%",
      place: "Нижегородская область, деревня Гремячки",
      placeKind: "pin" as const,
    },
    {
      provider: "vk" as const,
      oid: -71425780,
      id: "456240055",
      title: "Симпл 49",
      subtitle: "Обзор дома по проекту",
      duration: "11:06",
      poster: "/media/reviews/review-modular.jpg",
      place: "МО, Истринский район, КП Грин Лаундж",
      placeKind: "pin" as const,
    },
    {
      provider: "vk" as const,
      oid: -71425780,
      id: "456240256",
      title: "Производство домов",
      subtitle: "Как создаются наши дома",
      duration: "27:54",
      poster: "/media/reviews/review-prod.jpg",
      place: "Нижний Новгород, ул. Зайцева 31",
      placeKind: "factory" as const,
    },
  ],
} as const
