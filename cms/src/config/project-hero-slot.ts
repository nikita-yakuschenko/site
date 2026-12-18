export type ProjectHeroSlot = 1 | 2

// Publishing is never blocked by an occupied catalog slot: the last publication
// wins it. The editor only needs to be told which project lost the slot, after
// the publish has already succeeded.
export function projectHeroSlotTransferredMessage(holderName: string): string {
  return `Проект опубликован. Закрепление в каталоге перешло от проекта «${holderName}».`
}

export function projectHeroSlotTransferHolder(
  pending: { slot: ProjectHeroSlot; holder: string } | null,
  slot: number | null,
  currentHolder: string | null,
  published: boolean,
): string | null {
  if (!published || !pending || pending.slot !== slot || currentHolder) return null
  return pending.holder
}
