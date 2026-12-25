-- Batch A (D25, D26): restore unreadable redirect document titles.
--
-- Source of human names: public.projects.name for the project the redirect points to
-- (the same names the catalog renders). For docs 43-51 both title and meta_title were
-- destroyed by a 2026-12-01 import and are set from the project. Doc 37 keeps its
-- existing meta_title ("Переадресация"); only the technical title is replaced.
-- Doc 37 already had a draft with the same human title, so this only aligns the
-- published row with what the editor intended.
--
-- URLs are NOT touched: route and redirect keep their values, so the redirect
-- registry and every 308 response stay byte-identical.
--
-- The latest saved version row per document is updated to the same values, because
-- the Payload editor loads the document with ?draft=true and would otherwise keep
-- showing the old snapshot from _pages_v.
--
-- Dry run (default, transaction is rolled back):
--   psql "$DATABASE_URL" -f cms/scripts/audit224-restore-redirect-titles.sql
-- Apply:
--   psql "$DATABASE_URL" -v apply=1 -f cms/scripts/audit224-restore-redirect-titles.sql
--
-- Idempotent: a second run updates zero rows. The rollback statements are printed
-- to stdout before the commit/rollback decision; keep them with the release log.

\set ON_ERROR_STOP on
BEGIN;

CREATE TEMP TABLE audit224_titles_before ON COMMIT DROP AS
SELECT p.id, p.title, p.meta_title, p.updated_at
FROM pages p
WHERE p.id IN (37, 43, 44, 45, 46, 47, 48, 49, 50, 51);

-- The version row Payload serves for ?draft=true is the most recently updated one.
CREATE TEMP TABLE audit224_versions_before ON COMMIT DROP AS
SELECT DISTINCT ON (v.parent_id)
       v.id, v.parent_id, v.version_title, v.version_meta_title, v.version_updated_at
FROM _pages_v v
WHERE v.parent_id IN (37, 43, 44, 45, 46, 47, 48, 49, 50, 51)
ORDER BY v.parent_id, v.version_updated_at DESC, v.version_created_at DESC, v.id DESC;

-- project_slug is the CMS record; expected_redirect is the public URL the editor set.
-- Both are guarded so the update only touches exactly these redirect documents.
CREATE TEMP TABLE audit224_titles_target ON COMMIT DROP AS
SELECT * FROM (VALUES
    (43, 'sweden-124',   '/catalog/sweden-124',   true),
    (44, 'ecohouse-120', '/catalog/ecohouse-120', true),
    (45, 'barnhouse-79', '/catalog/barnhouse-79', true),
    (46, 'a-frame-52',   '/catalog/a-frame-52',   true),
    (47, 'a-frame-54',   '/catalog/a-frame-54',   true),
    (48, 'scandy-106',   '/catalog/scandy-106',   true),
    (49, 'scandy-78',    '/catalog/scandy-78',    true),
    (50, 'scandy-85',    '/catalog/scandy-85',    true),
    (51, 'scandy-89',    '/catalog/scandy-89',    true),
    (37, 'sweden-150',   '/catalog/sweden-150',   false)
) AS v(id, project_slug, expected_redirect, overwrite_meta);

UPDATE pages p
SET title = pr.name,
    meta_title = CASE WHEN t.overwrite_meta THEN pr.name ELSE p.meta_title END,
    updated_at = now()
FROM audit224_titles_target t
JOIN projects pr ON pr.slug = t.project_slug
WHERE p.id = t.id
  AND p.kind = 'redirect'
  AND p.redirect = t.expected_redirect
  AND (
    p.title IS DISTINCT FROM pr.name
    OR (t.overwrite_meta AND p.meta_title IS DISTINCT FROM pr.name)
  );

UPDATE _pages_v v
SET version_title = p.title,
    version_meta_title = p.meta_title,
    version_updated_at = now()
FROM audit224_versions_before b
JOIN pages p ON p.id = b.parent_id
WHERE v.id = b.id
  AND (
    v.version_title IS DISTINCT FROM p.title
    OR v.version_meta_title IS DISTINCT FROM p.meta_title
  );

\echo '--- planned/actual result (old -> new) ---'
SELECT b.id,
       b.title      AS old_title,
       p.title      AS new_title,
       b.meta_title AS old_meta_title,
       p.meta_title AS new_meta_title,
       (p.redirect = t.expected_redirect) AS redirect_target_matches
FROM audit224_titles_before b
JOIN pages p ON p.id = b.id
JOIN audit224_titles_target t ON t.id = b.id
ORDER BY b.id;

\echo '--- latest version row now matches the document ---'
SELECT b.parent_id, b.version_title AS old_version_title, v.version_title AS new_version_title
FROM audit224_versions_before b
JOIN _pages_v v ON v.id = b.id
ORDER BY b.parent_id;

\echo '--- remaining question-mark titles in pages ---'
SELECT count(*) FILTER (WHERE title LIKE '%?%' OR meta_title LIKE '%?%') AS broken_titles
FROM pages;

\echo '--- redirect rows (URLs must stay 29) ---'
SELECT count(*) AS redirect_rows FROM pages WHERE redirect IS NOT NULL;

\echo '--- rollback SQL (run on the same database to undo) ---'
SELECT format(
         'UPDATE pages SET title = %L, meta_title = %L, updated_at = %L WHERE id = %s;',
         b.title, b.meta_title, b.updated_at, b.id)
FROM audit224_titles_before b
ORDER BY b.id;
SELECT format(
         'UPDATE _pages_v SET version_title = %L, version_meta_title = %L, version_updated_at = %L WHERE id = %s;',
         b.version_title, b.version_meta_title, b.version_updated_at, b.id)
FROM audit224_versions_before b
ORDER BY b.parent_id;

\if :{?apply}
COMMIT;
\else
ROLLBACK;
\endif
