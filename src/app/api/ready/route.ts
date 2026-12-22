import { NextResponse } from 'next/server'
import { requestCMSJSON, decodeCatalog, requestId, recordCMSFailure } from '../../../server/cms-request'

export const dynamic = 'force-dynamic'

// Every probe reads the CMS itself: sharing one pending promise queued all later
// probes behind the same hung upstream call, so release verification never retried.
const CHECK_DEADLINE_MS = 3000
const CMS_TIMEOUT_MS = 2500

function bounded(check: Promise<boolean>, id: string): Promise<boolean> {
  return new Promise(resolve => {
    const timer = setTimeout(() => {
      recordCMSFailure('catalog.readiness', 'timeout', { requestId: id, route: '/api/ready' })
      resolve(false)
    }, CHECK_DEADLINE_MS)
    check.then(value => {
      clearTimeout(timer)
      resolve(value)
    }, () => {
      clearTimeout(timer)
      resolve(false)
    })
  })
}

export async function GET() {
  const id = requestId()
  const key = process.env.CMS_SITE_API_KEY || ''
  const origin = process.env.CMS_PUBLIC_URL || (process.env.NODE_ENV === 'production' ? 'https://cms.avgst.ru' : 'http://localhost:3001')
  if (!key) recordCMSFailure('catalog.readiness', 'not-configured', { requestId: id, route: '/api/ready' })
  const check = key ? requestCMSJSON('catalog.readiness', `${origin}/api/projects/catalog`, {
    headers: { Authorization: `Bearer ${key}` }, cache: 'no-store', signal: AbortSignal.timeout(CMS_TIMEOUT_MS),
  }, data => {
    decodeCatalog(data)
    return true
  }, { requestId: id, route: '/api/ready', fresh: true }).then(() => true) : Promise.resolve(false)
  const ready = await bounded(check, id)
  return NextResponse.json({ status: ready ? 'ready' : 'not-ready' }, {
    status: ready ? 200 : 503,
    headers: { 'Cache-Control': 'no-store', 'X-Request-ID': id, ...(!ready ? { 'Retry-After': '2' } : {}) },
  })
}
