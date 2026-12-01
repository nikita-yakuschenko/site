<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Фирменный стиль

Не использовать декоративные надзаголовки: короткие слоганы или подписи мелким цветным текстом над основным заголовком секции. Секции начинаются с основного заголовка без такой дополнительной строки.

Для новых секций использовать существующую типографику `.section h1` и `.section h2` (24–30 px). Не вводить увеличенные размеры заголовков по референсу. Перед изменениями сверяться с аналогичными блоками проекта.

В инфографике использовать термин «Ручная стройка» вместо «Ручное строительство».

## Выпуски в GitHub Actions

- Один выпуск одного ресурса (сайт или CMS) — один запуск соответствующего workflow. Собрать все изменения для выпуска, проверить их локально и отправить одним пушем. Перед пушем сверить фильтры `on.push.paths` обоих workflow. Если правка нужна только одному ресурсу, держать её в файлах этого ресурса, чтобы не запустить второй выпуск.
- При сбое перезапустить упавшие задания того же запуска, если устранение причины не требует менять исходный коммит. GitHub Actions при повторе использует тот же SHA. Если исправление требует нового коммита, проверить его локально и сделать один новый запуск для исправленного выпуска.
- Если запуск отменён по нашему решению, дождаться статуса `cancelled`, удалить запуск из GitHub Actions и проверить, что он исчез из списка. Активный выпуск, который уже обновляет продакшен, не отменять ради очистки очереди.
