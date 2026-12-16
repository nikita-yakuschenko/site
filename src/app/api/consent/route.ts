import { requirePublicRequestLimit, requestFailure } from '../../../lib/request-limits'
import { readJsonLimited } from '../../../lib/request-security'
import { appendConsentAuditEvent, consentAuditEvent, type ConsentAuditBody } from '../../../lib/consent-audit'
import { NextResponse } from "next/server";
import type { ConsentAction } from "../../../consent/types";

/**
 * Audit trail согласий. БД в контуре ещё нет — пишем JSONL в data/.
 * Когда появится Prisma/Payload, заменить адаптер без смены контракта API.
 *
 * IP пишется только как HMAC (ipHash), открытого адреса в файле нет.
 * Политика хранения и очистки: docs/consent-audit.md.
 */

type Body = ConsentAuditBody & {
  action?: ConsentAction;
};

export async function POST(request: Request) {
  try { await requirePublicRequestLimit(request, 'consent') } catch (error) { return requestFailure(error) }
  let body: Body;
  try {
    body = (await readJsonLimited(request, 8192)) as Body;
  } catch (error) {
    // Тело больше лимита — это 413, а не 400: статус несёт RequestLimitError.
    return requestFailure(error);
  }

  const action = body.action;
  if (
    action !== "accept_all" &&
    action !== "necessary_only" &&
    action !== "save_custom" &&
    action !== "update" &&
    action !== "revoke_optional"
  ) {
    return NextResponse.json({ error: "bad-action" }, { status: 400 });
  }

  const secret = process.env.CMS_SITE_API_KEY;
  if (!secret) return NextResponse.json({ error: "not-configured" }, { status: 503 });

  const event = consentAuditEvent(request, body, action, secret);

  try {
    await appendConsentAuditEvent(event);
  } catch {
    // Диск недоступен (read-only image) — не валим запрос пользователя.
    console.info("[consent-audit]", event.id, event.action);
  }

  return NextResponse.json({ ok: true, id: event.id });
}
