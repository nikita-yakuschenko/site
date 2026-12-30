#!/bin/sh
# serve — веб-сервер. migrate — одноразовая миграция без HTTP.
set -eu
mode="${1:-serve}"
case "$mode" in
  serve)
    cd /app
    exec node cms/server.js
    ;;
  migrate)
    cd /opt/release/cms
    exec node scripts/release-migrate.mjs
    ;;
  bootstrap)
    cd /opt/release/cms
    exec node scripts/bootstrap-migration-history.mjs
    ;;
  metrica)
    # Офлайн-конверсии: без METRICA_OFFLINE_SEND только считает и печатает отчёт.
    # Запуск из /opt/release/cms: там полное дерево с исходниками, в /app — только standalone.
    cd /opt/release/cms
    exec node_modules/.bin/tsx scripts/metrica-offline.ts
    ;;
  *)
    echo "Неизвестный режим контейнера: $mode" >&2
    exit 64
    ;;
esac
