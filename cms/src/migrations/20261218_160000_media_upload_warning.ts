import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

// Пометка о восстановленной загрузке: CMS перекодирует неполный файл и сохраняет
// предупреждение, чтобы редактор видел его в карточке изображения.
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`ALTER TABLE "media" ADD COLUMN "upload_warning" varchar;`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`ALTER TABLE "media" DROP COLUMN "upload_warning";`)
}
