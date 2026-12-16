import { headers } from 'next/headers'

export async function searchOrigin(): Promise<string> {
  const hostname = (await headers()).get('host')?.toLowerCase().split(':')[0]
  if (hostname === 'msk.avgst.ru') return 'https://msk.avgst.ru'
  return 'https://avgst.ru'
}
