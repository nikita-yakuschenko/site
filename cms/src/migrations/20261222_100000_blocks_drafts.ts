import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

/**
 * Черновики блоков. Текст блока правится отдельной записью, поэтому без версий
 * «Сохранить» сразу меняло опубликованный текст на сайте.
 * Существующие блоки уже опубликованы: каждому нужна копия в версиях с latest=true,
 * иначе он исчезнет из списка админки, который читает только версии.
 * Версии повторяют и вложенные списки комплектаций (таблицы _cfg_*_v).
 */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`CREATE TYPE "public"."enum_blocks_status" AS ENUM('draft', 'published');

CREATE TYPE "public"."enum__blocks_v_version_parts_action" AS ENUM('link', 'form');

CREATE TYPE "public"."enum__blocks_v_version_status" AS ENUM('draft', 'published');

CREATE TABLE "_cfg_p_low_inc_v" (
	"_order" integer NOT NULL,
	"_parent_id" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"text" varchar,
	"_uuid" varchar
);


CREATE TABLE "_cfg_p_low_gift_v" (
	"_order" integer NOT NULL,
	"_parent_id" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"text" varchar,
	"_uuid" varchar
);


CREATE TABLE "_cfg_p_low_dtl_itm_v" (
	"_order" integer NOT NULL,
	"_parent_id" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"text" varchar,
	"_uuid" varchar
);


CREATE TABLE "_cfg_p_low_grp_itm_v" (
	"_order" integer NOT NULL,
	"_parent_id" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"text" varchar,
	"_uuid" varchar
);


CREATE TABLE "_cfg_p_low_grp_v" (
	"_order" integer NOT NULL,
	"_parent_id" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"title" varchar,
	"_uuid" varchar
);


CREATE TABLE "_cfg_p_low_dtl_v" (
	"_order" integer NOT NULL,
	"_parent_id" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"title" varchar,
	"lead" varchar,
	"_uuid" varchar
);


CREATE TABLE "_cfg_p_middle_inc_v" (
	"_order" integer NOT NULL,
	"_parent_id" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"text" varchar,
	"_uuid" varchar
);


CREATE TABLE "_cfg_p_middle_gift_v" (
	"_order" integer NOT NULL,
	"_parent_id" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"text" varchar,
	"_uuid" varchar
);


CREATE TABLE "_cfg_p_middle_dtl_itm_v" (
	"_order" integer NOT NULL,
	"_parent_id" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"text" varchar,
	"_uuid" varchar
);


CREATE TABLE "_cfg_p_middle_grp_itm_v" (
	"_order" integer NOT NULL,
	"_parent_id" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"text" varchar,
	"_uuid" varchar
);


CREATE TABLE "_cfg_p_middle_grp_v" (
	"_order" integer NOT NULL,
	"_parent_id" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"title" varchar,
	"_uuid" varchar
);


CREATE TABLE "_cfg_p_middle_dtl_v" (
	"_order" integer NOT NULL,
	"_parent_id" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"title" varchar,
	"lead" varchar,
	"_uuid" varchar
);


CREATE TABLE "_cfg_p_high_inc_v" (
	"_order" integer NOT NULL,
	"_parent_id" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"text" varchar,
	"_uuid" varchar
);


CREATE TABLE "_cfg_p_high_gift_v" (
	"_order" integer NOT NULL,
	"_parent_id" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"text" varchar,
	"_uuid" varchar
);


CREATE TABLE "_cfg_p_high_dtl_itm_v" (
	"_order" integer NOT NULL,
	"_parent_id" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"text" varchar,
	"_uuid" varchar
);


CREATE TABLE "_cfg_p_high_grp_itm_v" (
	"_order" integer NOT NULL,
	"_parent_id" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"text" varchar,
	"_uuid" varchar
);


CREATE TABLE "_cfg_p_high_grp_v" (
	"_order" integer NOT NULL,
	"_parent_id" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"title" varchar,
	"_uuid" varchar
);


CREATE TABLE "_cfg_p_high_dtl_v" (
	"_order" integer NOT NULL,
	"_parent_id" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"title" varchar,
	"lead" varchar,
	"_uuid" varchar
);


CREATE TABLE "_cfg_m_low_inc_v" (
	"_order" integer NOT NULL,
	"_parent_id" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"text" varchar,
	"_uuid" varchar
);


CREATE TABLE "_cfg_m_low_gift_v" (
	"_order" integer NOT NULL,
	"_parent_id" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"text" varchar,
	"_uuid" varchar
);


CREATE TABLE "_cfg_m_low_dtl_itm_v" (
	"_order" integer NOT NULL,
	"_parent_id" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"text" varchar,
	"_uuid" varchar
);


CREATE TABLE "_cfg_m_low_grp_itm_v" (
	"_order" integer NOT NULL,
	"_parent_id" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"text" varchar,
	"_uuid" varchar
);


CREATE TABLE "_cfg_m_low_grp_v" (
	"_order" integer NOT NULL,
	"_parent_id" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"title" varchar,
	"_uuid" varchar
);


CREATE TABLE "_cfg_m_low_dtl_v" (
	"_order" integer NOT NULL,
	"_parent_id" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"title" varchar,
	"lead" varchar,
	"_uuid" varchar
);


CREATE TABLE "_cfg_m_middle_inc_v" (
	"_order" integer NOT NULL,
	"_parent_id" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"text" varchar,
	"_uuid" varchar
);


CREATE TABLE "_cfg_m_middle_gift_v" (
	"_order" integer NOT NULL,
	"_parent_id" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"text" varchar,
	"_uuid" varchar
);


CREATE TABLE "_cfg_m_middle_dtl_itm_v" (
	"_order" integer NOT NULL,
	"_parent_id" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"text" varchar,
	"_uuid" varchar
);


CREATE TABLE "_cfg_m_middle_grp_itm_v" (
	"_order" integer NOT NULL,
	"_parent_id" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"text" varchar,
	"_uuid" varchar
);


CREATE TABLE "_cfg_m_middle_grp_v" (
	"_order" integer NOT NULL,
	"_parent_id" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"title" varchar,
	"_uuid" varchar
);


CREATE TABLE "_cfg_m_middle_dtl_v" (
	"_order" integer NOT NULL,
	"_parent_id" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"title" varchar,
	"lead" varchar,
	"_uuid" varchar
);


CREATE TABLE "_cfg_m_high_inc_v" (
	"_order" integer NOT NULL,
	"_parent_id" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"text" varchar,
	"_uuid" varchar
);


CREATE TABLE "_cfg_m_high_gift_v" (
	"_order" integer NOT NULL,
	"_parent_id" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"text" varchar,
	"_uuid" varchar
);


CREATE TABLE "_cfg_m_high_dtl_itm_v" (
	"_order" integer NOT NULL,
	"_parent_id" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"text" varchar,
	"_uuid" varchar
);


CREATE TABLE "_cfg_m_high_grp_itm_v" (
	"_order" integer NOT NULL,
	"_parent_id" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"text" varchar,
	"_uuid" varchar
);


CREATE TABLE "_cfg_m_high_grp_v" (
	"_order" integer NOT NULL,
	"_parent_id" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"title" varchar,
	"_uuid" varchar
);


CREATE TABLE "_cfg_m_high_dtl_v" (
	"_order" integer NOT NULL,
	"_parent_id" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"title" varchar,
	"lead" varchar,
	"_uuid" varchar
);


CREATE TABLE "_cfg_f_low_inc_v" (
	"_order" integer NOT NULL,
	"_parent_id" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"text" varchar,
	"_uuid" varchar
);


CREATE TABLE "_cfg_f_low_gift_v" (
	"_order" integer NOT NULL,
	"_parent_id" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"text" varchar,
	"_uuid" varchar
);


CREATE TABLE "_cfg_f_low_dtl_itm_v" (
	"_order" integer NOT NULL,
	"_parent_id" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"text" varchar,
	"_uuid" varchar
);


CREATE TABLE "_cfg_f_low_grp_itm_v" (
	"_order" integer NOT NULL,
	"_parent_id" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"text" varchar,
	"_uuid" varchar
);


CREATE TABLE "_cfg_f_low_grp_v" (
	"_order" integer NOT NULL,
	"_parent_id" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"title" varchar,
	"_uuid" varchar
);


CREATE TABLE "_cfg_f_low_dtl_v" (
	"_order" integer NOT NULL,
	"_parent_id" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"title" varchar,
	"lead" varchar,
	"_uuid" varchar
);


CREATE TABLE "_cfg_f_middle_inc_v" (
	"_order" integer NOT NULL,
	"_parent_id" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"text" varchar,
	"_uuid" varchar
);


CREATE TABLE "_cfg_f_middle_gift_v" (
	"_order" integer NOT NULL,
	"_parent_id" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"text" varchar,
	"_uuid" varchar
);


CREATE TABLE "_cfg_f_middle_dtl_itm_v" (
	"_order" integer NOT NULL,
	"_parent_id" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"text" varchar,
	"_uuid" varchar
);


CREATE TABLE "_cfg_f_middle_grp_itm_v" (
	"_order" integer NOT NULL,
	"_parent_id" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"text" varchar,
	"_uuid" varchar
);


CREATE TABLE "_cfg_f_middle_grp_v" (
	"_order" integer NOT NULL,
	"_parent_id" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"title" varchar,
	"_uuid" varchar
);


CREATE TABLE "_cfg_f_middle_dtl_v" (
	"_order" integer NOT NULL,
	"_parent_id" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"title" varchar,
	"lead" varchar,
	"_uuid" varchar
);


CREATE TABLE "_cfg_f_high_inc_v" (
	"_order" integer NOT NULL,
	"_parent_id" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"text" varchar,
	"_uuid" varchar
);


CREATE TABLE "_cfg_f_high_gift_v" (
	"_order" integer NOT NULL,
	"_parent_id" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"text" varchar,
	"_uuid" varchar
);


CREATE TABLE "_cfg_f_high_dtl_itm_v" (
	"_order" integer NOT NULL,
	"_parent_id" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"text" varchar,
	"_uuid" varchar
);


CREATE TABLE "_cfg_f_high_grp_itm_v" (
	"_order" integer NOT NULL,
	"_parent_id" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"text" varchar,
	"_uuid" varchar
);


CREATE TABLE "_cfg_f_high_grp_v" (
	"_order" integer NOT NULL,
	"_parent_id" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"title" varchar,
	"_uuid" varchar
);


CREATE TABLE "_cfg_f_high_dtl_v" (
	"_order" integer NOT NULL,
	"_parent_id" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"title" varchar,
	"lead" varchar,
	"_uuid" varchar
);


CREATE TABLE "_blocks_v_version_parts" (
	"_order" integer NOT NULL,
	"_parent_id" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"key" varchar,
	"title" varchar,
	"text" varchar,
	"text_more" varchar,
	"href" varchar,
	"action" "enum__blocks_v_version_parts_action" DEFAULT 'form',
	"link" varchar,
	"form_id" integer,
	"quiz_id" integer,
	"image_id" integer,
	"image_mobile_id" integer,
	"_uuid" varchar
);


CREATE TABLE "_blocks_v" (
	"id" serial PRIMARY KEY NOT NULL,
	"parent_id" integer,
	"version_title" varchar,
	"version_configuration_templates_panel_low_lead" varchar DEFAULT 'Основа дома. Силовой каркас с утеплением из сухой строганой доски. Изготавливаем на своём производстве.',
	"version_configuration_templates_panel_middle_lead" varchar DEFAULT 'Завершённый образ дома. Силовой каркас, кровля, окна и входные двери, наружная отделка.',
	"version_configuration_templates_panel_high_lead" varchar DEFAULT 'Архитектура дома выполнена согласно проекту: большие окна, терраса и внутренняя отделка стен.',
	"version_configuration_templates_modular_low_lead" varchar DEFAULT 'Завершённый образ дома. Силовой каркас, кровля, окна и входные двери, наружная отделка.',
	"version_configuration_templates_modular_middle_lead" varchar DEFAULT 'Архитектура дома выполнена согласно проекту: большие окна, терраса и внутренняя отделка стен.',
	"version_configuration_templates_modular_high_lead" varchar DEFAULT 'Чистовая отделка стен, потолков и пола, в ванной — керамогранит, подключены инженерные коммуникации и электрика. Вам остаётся только выбрать мебель.',
	"version_configuration_templates_frame_low_includes_title" varchar DEFAULT 'Всё необходимое для начала:',
	"version_configuration_templates_frame_low_lead" varchar DEFAULT 'Основа для дальнейшего обустройства дома.',
	"version_configuration_templates_frame_middle_includes_title" varchar DEFAULT 'Дополнительно к стартовой комплектации:',
	"version_configuration_templates_frame_middle_lead" varchar DEFAULT 'Готовый снаружи, ваш замысел внутри.',
	"version_configuration_templates_frame_high_includes_title" varchar DEFAULT 'Дополнительно к тёплому контуру:',
	"version_configuration_templates_frame_high_lead" varchar DEFAULT 'Готовый дом с внутренней отделкой.',
	"version_key" varchar,
	"version_source" varchar,
	"version_export_name" varchar,
	"version_defaults" jsonb,
	"version_updated_at" timestamp(3) with time zone,
	"version_created_at" timestamp(3) with time zone,
	"version__status" "enum__blocks_v_version_status" DEFAULT 'draft',
	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
	"latest" boolean
);


CREATE TABLE "_blocks_v_rels" (
	"id" serial PRIMARY KEY NOT NULL,
	"order" integer,
	"parent_id" integer NOT NULL,
	"path" varchar NOT NULL,
	"forms_id" integer
);


ALTER TABLE "blocks" ADD COLUMN "_status" "enum_blocks_status" DEFAULT 'draft';
-- У коллекции с черновиками Payload разрешает пустые обязательные поля в основной
-- таблице: черновик сохраняется в версии, а published-строка заполняется позже.
ALTER TABLE "blocks" ALTER COLUMN "title" DROP NOT NULL;

ALTER TABLE "_cfg_p_low_inc_v" ADD CONSTRAINT "_cfg_p_low_inc_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_blocks_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_cfg_p_low_gift_v" ADD CONSTRAINT "_cfg_p_low_gift_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_blocks_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_cfg_p_low_dtl_itm_v" ADD CONSTRAINT "_cfg_p_low_dtl_itm_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_cfg_p_low_dtl_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_cfg_p_low_grp_itm_v" ADD CONSTRAINT "_cfg_p_low_grp_itm_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_cfg_p_low_grp_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_cfg_p_low_grp_v" ADD CONSTRAINT "_cfg_p_low_grp_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_cfg_p_low_dtl_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_cfg_p_low_dtl_v" ADD CONSTRAINT "_cfg_p_low_dtl_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_blocks_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_cfg_p_middle_inc_v" ADD CONSTRAINT "_cfg_p_middle_inc_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_blocks_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_cfg_p_middle_gift_v" ADD CONSTRAINT "_cfg_p_middle_gift_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_blocks_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_cfg_p_middle_dtl_itm_v" ADD CONSTRAINT "_cfg_p_middle_dtl_itm_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_cfg_p_middle_dtl_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_cfg_p_middle_grp_itm_v" ADD CONSTRAINT "_cfg_p_middle_grp_itm_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_cfg_p_middle_grp_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_cfg_p_middle_grp_v" ADD CONSTRAINT "_cfg_p_middle_grp_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_cfg_p_middle_dtl_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_cfg_p_middle_dtl_v" ADD CONSTRAINT "_cfg_p_middle_dtl_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_blocks_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_cfg_p_high_inc_v" ADD CONSTRAINT "_cfg_p_high_inc_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_blocks_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_cfg_p_high_gift_v" ADD CONSTRAINT "_cfg_p_high_gift_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_blocks_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_cfg_p_high_dtl_itm_v" ADD CONSTRAINT "_cfg_p_high_dtl_itm_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_cfg_p_high_dtl_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_cfg_p_high_grp_itm_v" ADD CONSTRAINT "_cfg_p_high_grp_itm_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_cfg_p_high_grp_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_cfg_p_high_grp_v" ADD CONSTRAINT "_cfg_p_high_grp_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_cfg_p_high_dtl_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_cfg_p_high_dtl_v" ADD CONSTRAINT "_cfg_p_high_dtl_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_blocks_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_cfg_m_low_inc_v" ADD CONSTRAINT "_cfg_m_low_inc_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_blocks_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_cfg_m_low_gift_v" ADD CONSTRAINT "_cfg_m_low_gift_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_blocks_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_cfg_m_low_dtl_itm_v" ADD CONSTRAINT "_cfg_m_low_dtl_itm_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_cfg_m_low_dtl_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_cfg_m_low_grp_itm_v" ADD CONSTRAINT "_cfg_m_low_grp_itm_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_cfg_m_low_grp_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_cfg_m_low_grp_v" ADD CONSTRAINT "_cfg_m_low_grp_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_cfg_m_low_dtl_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_cfg_m_low_dtl_v" ADD CONSTRAINT "_cfg_m_low_dtl_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_blocks_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_cfg_m_middle_inc_v" ADD CONSTRAINT "_cfg_m_middle_inc_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_blocks_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_cfg_m_middle_gift_v" ADD CONSTRAINT "_cfg_m_middle_gift_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_blocks_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_cfg_m_middle_dtl_itm_v" ADD CONSTRAINT "_cfg_m_middle_dtl_itm_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_cfg_m_middle_dtl_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_cfg_m_middle_grp_itm_v" ADD CONSTRAINT "_cfg_m_middle_grp_itm_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_cfg_m_middle_grp_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_cfg_m_middle_grp_v" ADD CONSTRAINT "_cfg_m_middle_grp_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_cfg_m_middle_dtl_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_cfg_m_middle_dtl_v" ADD CONSTRAINT "_cfg_m_middle_dtl_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_blocks_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_cfg_m_high_inc_v" ADD CONSTRAINT "_cfg_m_high_inc_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_blocks_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_cfg_m_high_gift_v" ADD CONSTRAINT "_cfg_m_high_gift_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_blocks_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_cfg_m_high_dtl_itm_v" ADD CONSTRAINT "_cfg_m_high_dtl_itm_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_cfg_m_high_dtl_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_cfg_m_high_grp_itm_v" ADD CONSTRAINT "_cfg_m_high_grp_itm_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_cfg_m_high_grp_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_cfg_m_high_grp_v" ADD CONSTRAINT "_cfg_m_high_grp_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_cfg_m_high_dtl_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_cfg_m_high_dtl_v" ADD CONSTRAINT "_cfg_m_high_dtl_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_blocks_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_cfg_f_low_inc_v" ADD CONSTRAINT "_cfg_f_low_inc_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_blocks_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_cfg_f_low_gift_v" ADD CONSTRAINT "_cfg_f_low_gift_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_blocks_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_cfg_f_low_dtl_itm_v" ADD CONSTRAINT "_cfg_f_low_dtl_itm_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_cfg_f_low_dtl_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_cfg_f_low_grp_itm_v" ADD CONSTRAINT "_cfg_f_low_grp_itm_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_cfg_f_low_grp_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_cfg_f_low_grp_v" ADD CONSTRAINT "_cfg_f_low_grp_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_cfg_f_low_dtl_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_cfg_f_low_dtl_v" ADD CONSTRAINT "_cfg_f_low_dtl_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_blocks_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_cfg_f_middle_inc_v" ADD CONSTRAINT "_cfg_f_middle_inc_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_blocks_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_cfg_f_middle_gift_v" ADD CONSTRAINT "_cfg_f_middle_gift_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_blocks_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_cfg_f_middle_dtl_itm_v" ADD CONSTRAINT "_cfg_f_middle_dtl_itm_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_cfg_f_middle_dtl_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_cfg_f_middle_grp_itm_v" ADD CONSTRAINT "_cfg_f_middle_grp_itm_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_cfg_f_middle_grp_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_cfg_f_middle_grp_v" ADD CONSTRAINT "_cfg_f_middle_grp_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_cfg_f_middle_dtl_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_cfg_f_middle_dtl_v" ADD CONSTRAINT "_cfg_f_middle_dtl_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_blocks_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_cfg_f_high_inc_v" ADD CONSTRAINT "_cfg_f_high_inc_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_blocks_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_cfg_f_high_gift_v" ADD CONSTRAINT "_cfg_f_high_gift_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_blocks_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_cfg_f_high_dtl_itm_v" ADD CONSTRAINT "_cfg_f_high_dtl_itm_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_cfg_f_high_dtl_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_cfg_f_high_grp_itm_v" ADD CONSTRAINT "_cfg_f_high_grp_itm_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_cfg_f_high_grp_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_cfg_f_high_grp_v" ADD CONSTRAINT "_cfg_f_high_grp_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_cfg_f_high_dtl_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_cfg_f_high_dtl_v" ADD CONSTRAINT "_cfg_f_high_dtl_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_blocks_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_blocks_v_version_parts" ADD CONSTRAINT "_blocks_v_version_parts_form_id_forms_id_fk" FOREIGN KEY ("form_id") REFERENCES "public"."forms"("id") ON DELETE set null ON UPDATE no action;

ALTER TABLE "_blocks_v_version_parts" ADD CONSTRAINT "_blocks_v_version_parts_quiz_id_quizzes_id_fk" FOREIGN KEY ("quiz_id") REFERENCES "public"."quizzes"("id") ON DELETE set null ON UPDATE no action;

ALTER TABLE "_blocks_v_version_parts" ADD CONSTRAINT "_blocks_v_version_parts_image_id_media_id_fk" FOREIGN KEY ("image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;

ALTER TABLE "_blocks_v_version_parts" ADD CONSTRAINT "_blocks_v_version_parts_image_mobile_id_media_id_fk" FOREIGN KEY ("image_mobile_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;

ALTER TABLE "_blocks_v_version_parts" ADD CONSTRAINT "_blocks_v_version_parts_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_blocks_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_blocks_v" ADD CONSTRAINT "_blocks_v_parent_id_blocks_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."blocks"("id") ON DELETE set null ON UPDATE no action;

ALTER TABLE "_blocks_v_rels" ADD CONSTRAINT "_blocks_v_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."_blocks_v"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "_blocks_v_rels" ADD CONSTRAINT "_blocks_v_rels_forms_fk" FOREIGN KEY ("forms_id") REFERENCES "public"."forms"("id") ON DELETE cascade ON UPDATE no action;

CREATE INDEX "_cfg_p_low_inc_v_order_idx" ON "_cfg_p_low_inc_v" USING btree ("_order");

CREATE INDEX "_cfg_p_low_inc_v_parent_id_idx" ON "_cfg_p_low_inc_v" USING btree ("_parent_id");

CREATE INDEX "_cfg_p_low_gift_v_order_idx" ON "_cfg_p_low_gift_v" USING btree ("_order");

CREATE INDEX "_cfg_p_low_gift_v_parent_id_idx" ON "_cfg_p_low_gift_v" USING btree ("_parent_id");

CREATE INDEX "_cfg_p_low_dtl_itm_v_order_idx" ON "_cfg_p_low_dtl_itm_v" USING btree ("_order");

CREATE INDEX "_cfg_p_low_dtl_itm_v_parent_id_idx" ON "_cfg_p_low_dtl_itm_v" USING btree ("_parent_id");

CREATE INDEX "_cfg_p_low_grp_itm_v_order_idx" ON "_cfg_p_low_grp_itm_v" USING btree ("_order");

CREATE INDEX "_cfg_p_low_grp_itm_v_parent_id_idx" ON "_cfg_p_low_grp_itm_v" USING btree ("_parent_id");

CREATE INDEX "_cfg_p_low_grp_v_order_idx" ON "_cfg_p_low_grp_v" USING btree ("_order");

CREATE INDEX "_cfg_p_low_grp_v_parent_id_idx" ON "_cfg_p_low_grp_v" USING btree ("_parent_id");

CREATE INDEX "_cfg_p_low_dtl_v_order_idx" ON "_cfg_p_low_dtl_v" USING btree ("_order");

CREATE INDEX "_cfg_p_low_dtl_v_parent_id_idx" ON "_cfg_p_low_dtl_v" USING btree ("_parent_id");

CREATE INDEX "_cfg_p_middle_inc_v_order_idx" ON "_cfg_p_middle_inc_v" USING btree ("_order");

CREATE INDEX "_cfg_p_middle_inc_v_parent_id_idx" ON "_cfg_p_middle_inc_v" USING btree ("_parent_id");

CREATE INDEX "_cfg_p_middle_gift_v_order_idx" ON "_cfg_p_middle_gift_v" USING btree ("_order");

CREATE INDEX "_cfg_p_middle_gift_v_parent_id_idx" ON "_cfg_p_middle_gift_v" USING btree ("_parent_id");

CREATE INDEX "_cfg_p_middle_dtl_itm_v_order_idx" ON "_cfg_p_middle_dtl_itm_v" USING btree ("_order");

CREATE INDEX "_cfg_p_middle_dtl_itm_v_parent_id_idx" ON "_cfg_p_middle_dtl_itm_v" USING btree ("_parent_id");

CREATE INDEX "_cfg_p_middle_grp_itm_v_order_idx" ON "_cfg_p_middle_grp_itm_v" USING btree ("_order");

CREATE INDEX "_cfg_p_middle_grp_itm_v_parent_id_idx" ON "_cfg_p_middle_grp_itm_v" USING btree ("_parent_id");

CREATE INDEX "_cfg_p_middle_grp_v_order_idx" ON "_cfg_p_middle_grp_v" USING btree ("_order");

CREATE INDEX "_cfg_p_middle_grp_v_parent_id_idx" ON "_cfg_p_middle_grp_v" USING btree ("_parent_id");

CREATE INDEX "_cfg_p_middle_dtl_v_order_idx" ON "_cfg_p_middle_dtl_v" USING btree ("_order");

CREATE INDEX "_cfg_p_middle_dtl_v_parent_id_idx" ON "_cfg_p_middle_dtl_v" USING btree ("_parent_id");

CREATE INDEX "_cfg_p_high_inc_v_order_idx" ON "_cfg_p_high_inc_v" USING btree ("_order");

CREATE INDEX "_cfg_p_high_inc_v_parent_id_idx" ON "_cfg_p_high_inc_v" USING btree ("_parent_id");

CREATE INDEX "_cfg_p_high_gift_v_order_idx" ON "_cfg_p_high_gift_v" USING btree ("_order");

CREATE INDEX "_cfg_p_high_gift_v_parent_id_idx" ON "_cfg_p_high_gift_v" USING btree ("_parent_id");

CREATE INDEX "_cfg_p_high_dtl_itm_v_order_idx" ON "_cfg_p_high_dtl_itm_v" USING btree ("_order");

CREATE INDEX "_cfg_p_high_dtl_itm_v_parent_id_idx" ON "_cfg_p_high_dtl_itm_v" USING btree ("_parent_id");

CREATE INDEX "_cfg_p_high_grp_itm_v_order_idx" ON "_cfg_p_high_grp_itm_v" USING btree ("_order");

CREATE INDEX "_cfg_p_high_grp_itm_v_parent_id_idx" ON "_cfg_p_high_grp_itm_v" USING btree ("_parent_id");

CREATE INDEX "_cfg_p_high_grp_v_order_idx" ON "_cfg_p_high_grp_v" USING btree ("_order");

CREATE INDEX "_cfg_p_high_grp_v_parent_id_idx" ON "_cfg_p_high_grp_v" USING btree ("_parent_id");

CREATE INDEX "_cfg_p_high_dtl_v_order_idx" ON "_cfg_p_high_dtl_v" USING btree ("_order");

CREATE INDEX "_cfg_p_high_dtl_v_parent_id_idx" ON "_cfg_p_high_dtl_v" USING btree ("_parent_id");

CREATE INDEX "_cfg_m_low_inc_v_order_idx" ON "_cfg_m_low_inc_v" USING btree ("_order");

CREATE INDEX "_cfg_m_low_inc_v_parent_id_idx" ON "_cfg_m_low_inc_v" USING btree ("_parent_id");

CREATE INDEX "_cfg_m_low_gift_v_order_idx" ON "_cfg_m_low_gift_v" USING btree ("_order");

CREATE INDEX "_cfg_m_low_gift_v_parent_id_idx" ON "_cfg_m_low_gift_v" USING btree ("_parent_id");

CREATE INDEX "_cfg_m_low_dtl_itm_v_order_idx" ON "_cfg_m_low_dtl_itm_v" USING btree ("_order");

CREATE INDEX "_cfg_m_low_dtl_itm_v_parent_id_idx" ON "_cfg_m_low_dtl_itm_v" USING btree ("_parent_id");

CREATE INDEX "_cfg_m_low_grp_itm_v_order_idx" ON "_cfg_m_low_grp_itm_v" USING btree ("_order");

CREATE INDEX "_cfg_m_low_grp_itm_v_parent_id_idx" ON "_cfg_m_low_grp_itm_v" USING btree ("_parent_id");

CREATE INDEX "_cfg_m_low_grp_v_order_idx" ON "_cfg_m_low_grp_v" USING btree ("_order");

CREATE INDEX "_cfg_m_low_grp_v_parent_id_idx" ON "_cfg_m_low_grp_v" USING btree ("_parent_id");

CREATE INDEX "_cfg_m_low_dtl_v_order_idx" ON "_cfg_m_low_dtl_v" USING btree ("_order");

CREATE INDEX "_cfg_m_low_dtl_v_parent_id_idx" ON "_cfg_m_low_dtl_v" USING btree ("_parent_id");

CREATE INDEX "_cfg_m_middle_inc_v_order_idx" ON "_cfg_m_middle_inc_v" USING btree ("_order");

CREATE INDEX "_cfg_m_middle_inc_v_parent_id_idx" ON "_cfg_m_middle_inc_v" USING btree ("_parent_id");

CREATE INDEX "_cfg_m_middle_gift_v_order_idx" ON "_cfg_m_middle_gift_v" USING btree ("_order");

CREATE INDEX "_cfg_m_middle_gift_v_parent_id_idx" ON "_cfg_m_middle_gift_v" USING btree ("_parent_id");

CREATE INDEX "_cfg_m_middle_dtl_itm_v_order_idx" ON "_cfg_m_middle_dtl_itm_v" USING btree ("_order");

CREATE INDEX "_cfg_m_middle_dtl_itm_v_parent_id_idx" ON "_cfg_m_middle_dtl_itm_v" USING btree ("_parent_id");

CREATE INDEX "_cfg_m_middle_grp_itm_v_order_idx" ON "_cfg_m_middle_grp_itm_v" USING btree ("_order");

CREATE INDEX "_cfg_m_middle_grp_itm_v_parent_id_idx" ON "_cfg_m_middle_grp_itm_v" USING btree ("_parent_id");

CREATE INDEX "_cfg_m_middle_grp_v_order_idx" ON "_cfg_m_middle_grp_v" USING btree ("_order");

CREATE INDEX "_cfg_m_middle_grp_v_parent_id_idx" ON "_cfg_m_middle_grp_v" USING btree ("_parent_id");

CREATE INDEX "_cfg_m_middle_dtl_v_order_idx" ON "_cfg_m_middle_dtl_v" USING btree ("_order");

CREATE INDEX "_cfg_m_middle_dtl_v_parent_id_idx" ON "_cfg_m_middle_dtl_v" USING btree ("_parent_id");

CREATE INDEX "_cfg_m_high_inc_v_order_idx" ON "_cfg_m_high_inc_v" USING btree ("_order");

CREATE INDEX "_cfg_m_high_inc_v_parent_id_idx" ON "_cfg_m_high_inc_v" USING btree ("_parent_id");

CREATE INDEX "_cfg_m_high_gift_v_order_idx" ON "_cfg_m_high_gift_v" USING btree ("_order");

CREATE INDEX "_cfg_m_high_gift_v_parent_id_idx" ON "_cfg_m_high_gift_v" USING btree ("_parent_id");

CREATE INDEX "_cfg_m_high_dtl_itm_v_order_idx" ON "_cfg_m_high_dtl_itm_v" USING btree ("_order");

CREATE INDEX "_cfg_m_high_dtl_itm_v_parent_id_idx" ON "_cfg_m_high_dtl_itm_v" USING btree ("_parent_id");

CREATE INDEX "_cfg_m_high_grp_itm_v_order_idx" ON "_cfg_m_high_grp_itm_v" USING btree ("_order");

CREATE INDEX "_cfg_m_high_grp_itm_v_parent_id_idx" ON "_cfg_m_high_grp_itm_v" USING btree ("_parent_id");

CREATE INDEX "_cfg_m_high_grp_v_order_idx" ON "_cfg_m_high_grp_v" USING btree ("_order");

CREATE INDEX "_cfg_m_high_grp_v_parent_id_idx" ON "_cfg_m_high_grp_v" USING btree ("_parent_id");

CREATE INDEX "_cfg_m_high_dtl_v_order_idx" ON "_cfg_m_high_dtl_v" USING btree ("_order");

CREATE INDEX "_cfg_m_high_dtl_v_parent_id_idx" ON "_cfg_m_high_dtl_v" USING btree ("_parent_id");

CREATE INDEX "_cfg_f_low_inc_v_order_idx" ON "_cfg_f_low_inc_v" USING btree ("_order");

CREATE INDEX "_cfg_f_low_inc_v_parent_id_idx" ON "_cfg_f_low_inc_v" USING btree ("_parent_id");

CREATE INDEX "_cfg_f_low_gift_v_order_idx" ON "_cfg_f_low_gift_v" USING btree ("_order");

CREATE INDEX "_cfg_f_low_gift_v_parent_id_idx" ON "_cfg_f_low_gift_v" USING btree ("_parent_id");

CREATE INDEX "_cfg_f_low_dtl_itm_v_order_idx" ON "_cfg_f_low_dtl_itm_v" USING btree ("_order");

CREATE INDEX "_cfg_f_low_dtl_itm_v_parent_id_idx" ON "_cfg_f_low_dtl_itm_v" USING btree ("_parent_id");

CREATE INDEX "_cfg_f_low_grp_itm_v_order_idx" ON "_cfg_f_low_grp_itm_v" USING btree ("_order");

CREATE INDEX "_cfg_f_low_grp_itm_v_parent_id_idx" ON "_cfg_f_low_grp_itm_v" USING btree ("_parent_id");

CREATE INDEX "_cfg_f_low_grp_v_order_idx" ON "_cfg_f_low_grp_v" USING btree ("_order");

CREATE INDEX "_cfg_f_low_grp_v_parent_id_idx" ON "_cfg_f_low_grp_v" USING btree ("_parent_id");

CREATE INDEX "_cfg_f_low_dtl_v_order_idx" ON "_cfg_f_low_dtl_v" USING btree ("_order");

CREATE INDEX "_cfg_f_low_dtl_v_parent_id_idx" ON "_cfg_f_low_dtl_v" USING btree ("_parent_id");

CREATE INDEX "_cfg_f_middle_inc_v_order_idx" ON "_cfg_f_middle_inc_v" USING btree ("_order");

CREATE INDEX "_cfg_f_middle_inc_v_parent_id_idx" ON "_cfg_f_middle_inc_v" USING btree ("_parent_id");

CREATE INDEX "_cfg_f_middle_gift_v_order_idx" ON "_cfg_f_middle_gift_v" USING btree ("_order");

CREATE INDEX "_cfg_f_middle_gift_v_parent_id_idx" ON "_cfg_f_middle_gift_v" USING btree ("_parent_id");

CREATE INDEX "_cfg_f_middle_dtl_itm_v_order_idx" ON "_cfg_f_middle_dtl_itm_v" USING btree ("_order");

CREATE INDEX "_cfg_f_middle_dtl_itm_v_parent_id_idx" ON "_cfg_f_middle_dtl_itm_v" USING btree ("_parent_id");

CREATE INDEX "_cfg_f_middle_grp_itm_v_order_idx" ON "_cfg_f_middle_grp_itm_v" USING btree ("_order");

CREATE INDEX "_cfg_f_middle_grp_itm_v_parent_id_idx" ON "_cfg_f_middle_grp_itm_v" USING btree ("_parent_id");

CREATE INDEX "_cfg_f_middle_grp_v_order_idx" ON "_cfg_f_middle_grp_v" USING btree ("_order");

CREATE INDEX "_cfg_f_middle_grp_v_parent_id_idx" ON "_cfg_f_middle_grp_v" USING btree ("_parent_id");

CREATE INDEX "_cfg_f_middle_dtl_v_order_idx" ON "_cfg_f_middle_dtl_v" USING btree ("_order");

CREATE INDEX "_cfg_f_middle_dtl_v_parent_id_idx" ON "_cfg_f_middle_dtl_v" USING btree ("_parent_id");

CREATE INDEX "_cfg_f_high_inc_v_order_idx" ON "_cfg_f_high_inc_v" USING btree ("_order");

CREATE INDEX "_cfg_f_high_inc_v_parent_id_idx" ON "_cfg_f_high_inc_v" USING btree ("_parent_id");

CREATE INDEX "_cfg_f_high_gift_v_order_idx" ON "_cfg_f_high_gift_v" USING btree ("_order");

CREATE INDEX "_cfg_f_high_gift_v_parent_id_idx" ON "_cfg_f_high_gift_v" USING btree ("_parent_id");

CREATE INDEX "_cfg_f_high_dtl_itm_v_order_idx" ON "_cfg_f_high_dtl_itm_v" USING btree ("_order");

CREATE INDEX "_cfg_f_high_dtl_itm_v_parent_id_idx" ON "_cfg_f_high_dtl_itm_v" USING btree ("_parent_id");

CREATE INDEX "_cfg_f_high_grp_itm_v_order_idx" ON "_cfg_f_high_grp_itm_v" USING btree ("_order");

CREATE INDEX "_cfg_f_high_grp_itm_v_parent_id_idx" ON "_cfg_f_high_grp_itm_v" USING btree ("_parent_id");

CREATE INDEX "_cfg_f_high_grp_v_order_idx" ON "_cfg_f_high_grp_v" USING btree ("_order");

CREATE INDEX "_cfg_f_high_grp_v_parent_id_idx" ON "_cfg_f_high_grp_v" USING btree ("_parent_id");

CREATE INDEX "_cfg_f_high_dtl_v_order_idx" ON "_cfg_f_high_dtl_v" USING btree ("_order");

CREATE INDEX "_cfg_f_high_dtl_v_parent_id_idx" ON "_cfg_f_high_dtl_v" USING btree ("_parent_id");

CREATE INDEX "_blocks_v_version_parts_order_idx" ON "_blocks_v_version_parts" USING btree ("_order");

CREATE INDEX "_blocks_v_version_parts_parent_id_idx" ON "_blocks_v_version_parts" USING btree ("_parent_id");

CREATE INDEX "_blocks_v_version_parts_form_idx" ON "_blocks_v_version_parts" USING btree ("form_id");

CREATE INDEX "_blocks_v_version_parts_quiz_idx" ON "_blocks_v_version_parts" USING btree ("quiz_id");

CREATE INDEX "_blocks_v_version_parts_image_idx" ON "_blocks_v_version_parts" USING btree ("image_id");

CREATE INDEX "_blocks_v_version_parts_image_mobile_idx" ON "_blocks_v_version_parts" USING btree ("image_mobile_id");

CREATE INDEX "_blocks_v_parent_idx" ON "_blocks_v" USING btree ("parent_id");

CREATE INDEX "_blocks_v_version_version_key_idx" ON "_blocks_v" USING btree ("version_key");

CREATE INDEX "_blocks_v_version_version_updated_at_idx" ON "_blocks_v" USING btree ("version_updated_at");

CREATE INDEX "_blocks_v_version_version_created_at_idx" ON "_blocks_v" USING btree ("version_created_at");

CREATE INDEX "_blocks_v_version_version__status_idx" ON "_blocks_v" USING btree ("version__status");

CREATE INDEX "_blocks_v_created_at_idx" ON "_blocks_v" USING btree ("created_at");

CREATE INDEX "_blocks_v_updated_at_idx" ON "_blocks_v" USING btree ("updated_at");

CREATE INDEX "_blocks_v_latest_idx" ON "_blocks_v" USING btree ("latest");

CREATE INDEX "_blocks_v_rels_order_idx" ON "_blocks_v_rels" USING btree ("order");

CREATE INDEX "_blocks_v_rels_parent_idx" ON "_blocks_v_rels" USING btree ("parent_id");

CREATE INDEX "_blocks_v_rels_path_idx" ON "_blocks_v_rels" USING btree ("path");

CREATE INDEX "_blocks_v_rels_forms_id_idx" ON "_blocks_v_rels" USING btree ("forms_id");

UPDATE "blocks" SET "_status" = 'published';

INSERT INTO "_blocks_v" (
	"parent_id", "version_title",
	"version_configuration_templates_panel_low_lead", "version_configuration_templates_panel_middle_lead", "version_configuration_templates_panel_high_lead",
	"version_configuration_templates_modular_low_lead", "version_configuration_templates_modular_middle_lead", "version_configuration_templates_modular_high_lead",
	"version_configuration_templates_frame_low_lead", "version_configuration_templates_frame_low_includes_title",
	"version_configuration_templates_frame_middle_lead", "version_configuration_templates_frame_middle_includes_title",
	"version_configuration_templates_frame_high_lead", "version_configuration_templates_frame_high_includes_title",
	"version_key", "version_source", "version_export_name", "version_defaults",
	"version_created_at", "version_updated_at", "version__status", "latest"
)
SELECT
	b."id", b."title",
	b."configuration_templates_panel_low_lead", b."configuration_templates_panel_middle_lead", b."configuration_templates_panel_high_lead",
	b."configuration_templates_modular_low_lead", b."configuration_templates_modular_middle_lead", b."configuration_templates_modular_high_lead",
	b."configuration_templates_frame_low_lead", b."configuration_templates_frame_low_includes_title",
	b."configuration_templates_frame_middle_lead", b."configuration_templates_frame_middle_includes_title",
	b."configuration_templates_frame_high_lead", b."configuration_templates_frame_high_includes_title",
	b."key", b."source", b."export_name", b."defaults",
	b."created_at", b."updated_at", 'published', true
FROM "blocks" b
WHERE NOT EXISTS (SELECT 1 FROM "_blocks_v" v WHERE v."parent_id" = b."id");

INSERT INTO "_blocks_v_version_parts" (
	"_order", "_parent_id", "key", "title", "text", "text_more", "href", "action", "link", "form_id", "quiz_id", "image_id", "image_mobile_id"
)
SELECT
	p."_order", v."id", p."key", p."title", p."text", p."text_more", p."href",
	p."action"::text::"enum__blocks_v_version_parts_action", p."link", p."form_id", p."quiz_id", p."image_id", p."image_mobile_id"
FROM "blocks_parts" p
JOIN "_blocks_v" v ON v."parent_id" = p."_parent_id";

INSERT INTO "_blocks_v_rels" ("order", "parent_id", "path", "forms_id")
SELECT r."order", v."id", r."path", r."forms_id"
FROM "blocks_rels" r
JOIN "_blocks_v" v ON v."parent_id" = r."parent_id";

INSERT INTO "_cfg_p_middle_inc_v" ("_order", "text", "_parent_id")
SELECT m."_order", m."text", bv."id"
FROM "cfg_p_middle_inc" m
JOIN "_blocks_v" bv ON bv."parent_id" = m."_parent_id" AND bv."latest";

INSERT INTO "_cfg_p_middle_gift_v" ("_order", "text", "_parent_id")
SELECT m."_order", m."text", bv."id"
FROM "cfg_p_middle_gift" m
JOIN "_blocks_v" bv ON bv."parent_id" = m."_parent_id" AND bv."latest";

INSERT INTO "_cfg_p_middle_dtl_v" ("_order", "title", "lead", "_parent_id")
SELECT m."_order", m."title", m."lead", bv."id"
FROM "cfg_p_middle_dtl" m
JOIN "_blocks_v" bv ON bv."parent_id" = m."_parent_id" AND bv."latest";

INSERT INTO "_cfg_p_low_inc_v" ("_order", "text", "_parent_id")
SELECT m."_order", m."text", bv."id"
FROM "cfg_p_low_inc" m
JOIN "_blocks_v" bv ON bv."parent_id" = m."_parent_id" AND bv."latest";

INSERT INTO "_cfg_p_low_gift_v" ("_order", "text", "_parent_id")
SELECT m."_order", m."text", bv."id"
FROM "cfg_p_low_gift" m
JOIN "_blocks_v" bv ON bv."parent_id" = m."_parent_id" AND bv."latest";

INSERT INTO "_cfg_p_low_dtl_v" ("_order", "title", "lead", "_parent_id")
SELECT m."_order", m."title", m."lead", bv."id"
FROM "cfg_p_low_dtl" m
JOIN "_blocks_v" bv ON bv."parent_id" = m."_parent_id" AND bv."latest";

INSERT INTO "_cfg_p_high_inc_v" ("_order", "text", "_parent_id")
SELECT m."_order", m."text", bv."id"
FROM "cfg_p_high_inc" m
JOIN "_blocks_v" bv ON bv."parent_id" = m."_parent_id" AND bv."latest";

INSERT INTO "_cfg_p_high_gift_v" ("_order", "text", "_parent_id")
SELECT m."_order", m."text", bv."id"
FROM "cfg_p_high_gift" m
JOIN "_blocks_v" bv ON bv."parent_id" = m."_parent_id" AND bv."latest";

INSERT INTO "_cfg_p_high_dtl_v" ("_order", "title", "lead", "_parent_id")
SELECT m."_order", m."title", m."lead", bv."id"
FROM "cfg_p_high_dtl" m
JOIN "_blocks_v" bv ON bv."parent_id" = m."_parent_id" AND bv."latest";

INSERT INTO "_cfg_m_middle_inc_v" ("_order", "text", "_parent_id")
SELECT m."_order", m."text", bv."id"
FROM "cfg_m_middle_inc" m
JOIN "_blocks_v" bv ON bv."parent_id" = m."_parent_id" AND bv."latest";

INSERT INTO "_cfg_m_middle_gift_v" ("_order", "text", "_parent_id")
SELECT m."_order", m."text", bv."id"
FROM "cfg_m_middle_gift" m
JOIN "_blocks_v" bv ON bv."parent_id" = m."_parent_id" AND bv."latest";

INSERT INTO "_cfg_m_middle_dtl_v" ("_order", "title", "lead", "_parent_id")
SELECT m."_order", m."title", m."lead", bv."id"
FROM "cfg_m_middle_dtl" m
JOIN "_blocks_v" bv ON bv."parent_id" = m."_parent_id" AND bv."latest";

INSERT INTO "_cfg_m_low_inc_v" ("_order", "text", "_parent_id")
SELECT m."_order", m."text", bv."id"
FROM "cfg_m_low_inc" m
JOIN "_blocks_v" bv ON bv."parent_id" = m."_parent_id" AND bv."latest";

INSERT INTO "_cfg_m_low_gift_v" ("_order", "text", "_parent_id")
SELECT m."_order", m."text", bv."id"
FROM "cfg_m_low_gift" m
JOIN "_blocks_v" bv ON bv."parent_id" = m."_parent_id" AND bv."latest";

INSERT INTO "_cfg_m_low_dtl_v" ("_order", "title", "lead", "_parent_id")
SELECT m."_order", m."title", m."lead", bv."id"
FROM "cfg_m_low_dtl" m
JOIN "_blocks_v" bv ON bv."parent_id" = m."_parent_id" AND bv."latest";

INSERT INTO "_cfg_m_high_inc_v" ("_order", "text", "_parent_id")
SELECT m."_order", m."text", bv."id"
FROM "cfg_m_high_inc" m
JOIN "_blocks_v" bv ON bv."parent_id" = m."_parent_id" AND bv."latest";

INSERT INTO "_cfg_m_high_gift_v" ("_order", "text", "_parent_id")
SELECT m."_order", m."text", bv."id"
FROM "cfg_m_high_gift" m
JOIN "_blocks_v" bv ON bv."parent_id" = m."_parent_id" AND bv."latest";

INSERT INTO "_cfg_m_high_dtl_v" ("_order", "title", "lead", "_parent_id")
SELECT m."_order", m."title", m."lead", bv."id"
FROM "cfg_m_high_dtl" m
JOIN "_blocks_v" bv ON bv."parent_id" = m."_parent_id" AND bv."latest";

INSERT INTO "_cfg_f_middle_inc_v" ("_order", "text", "_parent_id")
SELECT m."_order", m."text", bv."id"
FROM "cfg_f_middle_inc" m
JOIN "_blocks_v" bv ON bv."parent_id" = m."_parent_id" AND bv."latest";

INSERT INTO "_cfg_f_middle_gift_v" ("_order", "text", "_parent_id")
SELECT m."_order", m."text", bv."id"
FROM "cfg_f_middle_gift" m
JOIN "_blocks_v" bv ON bv."parent_id" = m."_parent_id" AND bv."latest";

INSERT INTO "_cfg_f_middle_dtl_v" ("_order", "title", "lead", "_parent_id")
SELECT m."_order", m."title", m."lead", bv."id"
FROM "cfg_f_middle_dtl" m
JOIN "_blocks_v" bv ON bv."parent_id" = m."_parent_id" AND bv."latest";

INSERT INTO "_cfg_f_low_inc_v" ("_order", "text", "_parent_id")
SELECT m."_order", m."text", bv."id"
FROM "cfg_f_low_inc" m
JOIN "_blocks_v" bv ON bv."parent_id" = m."_parent_id" AND bv."latest";

INSERT INTO "_cfg_f_low_gift_v" ("_order", "text", "_parent_id")
SELECT m."_order", m."text", bv."id"
FROM "cfg_f_low_gift" m
JOIN "_blocks_v" bv ON bv."parent_id" = m."_parent_id" AND bv."latest";

INSERT INTO "_cfg_f_low_dtl_v" ("_order", "title", "lead", "_parent_id")
SELECT m."_order", m."title", m."lead", bv."id"
FROM "cfg_f_low_dtl" m
JOIN "_blocks_v" bv ON bv."parent_id" = m."_parent_id" AND bv."latest";

INSERT INTO "_cfg_f_high_inc_v" ("_order", "text", "_parent_id")
SELECT m."_order", m."text", bv."id"
FROM "cfg_f_high_inc" m
JOIN "_blocks_v" bv ON bv."parent_id" = m."_parent_id" AND bv."latest";

INSERT INTO "_cfg_f_high_gift_v" ("_order", "text", "_parent_id")
SELECT m."_order", m."text", bv."id"
FROM "cfg_f_high_gift" m
JOIN "_blocks_v" bv ON bv."parent_id" = m."_parent_id" AND bv."latest";

INSERT INTO "_cfg_f_high_dtl_v" ("_order", "title", "lead", "_parent_id")
SELECT m."_order", m."title", m."lead", bv."id"
FROM "cfg_f_high_dtl" m
JOIN "_blocks_v" bv ON bv."parent_id" = m."_parent_id" AND bv."latest";

INSERT INTO "_cfg_p_middle_grp_v" ("_order", "title", "_parent_id")
SELECT m."_order", m."title", v0."id"
FROM "cfg_p_middle_grp" m
JOIN "cfg_p_middle_dtl" p0 ON p0."id" = m."_parent_id"
JOIN "_blocks_v" bv ON bv."parent_id" = p0."_parent_id" AND bv."latest"
JOIN "_cfg_p_middle_dtl_v" v0 ON v0."_parent_id" = bv."id" AND v0."_order" = p0."_order";

INSERT INTO "_cfg_p_middle_dtl_itm_v" ("_order", "text", "_parent_id")
SELECT m."_order", m."text", v0."id"
FROM "cfg_p_middle_dtl_itm" m
JOIN "cfg_p_middle_dtl" p0 ON p0."id" = m."_parent_id"
JOIN "_blocks_v" bv ON bv."parent_id" = p0."_parent_id" AND bv."latest"
JOIN "_cfg_p_middle_dtl_v" v0 ON v0."_parent_id" = bv."id" AND v0."_order" = p0."_order";

INSERT INTO "_cfg_p_low_grp_v" ("_order", "title", "_parent_id")
SELECT m."_order", m."title", v0."id"
FROM "cfg_p_low_grp" m
JOIN "cfg_p_low_dtl" p0 ON p0."id" = m."_parent_id"
JOIN "_blocks_v" bv ON bv."parent_id" = p0."_parent_id" AND bv."latest"
JOIN "_cfg_p_low_dtl_v" v0 ON v0."_parent_id" = bv."id" AND v0."_order" = p0."_order";

INSERT INTO "_cfg_p_low_dtl_itm_v" ("_order", "text", "_parent_id")
SELECT m."_order", m."text", v0."id"
FROM "cfg_p_low_dtl_itm" m
JOIN "cfg_p_low_dtl" p0 ON p0."id" = m."_parent_id"
JOIN "_blocks_v" bv ON bv."parent_id" = p0."_parent_id" AND bv."latest"
JOIN "_cfg_p_low_dtl_v" v0 ON v0."_parent_id" = bv."id" AND v0."_order" = p0."_order";

INSERT INTO "_cfg_p_high_grp_v" ("_order", "title", "_parent_id")
SELECT m."_order", m."title", v0."id"
FROM "cfg_p_high_grp" m
JOIN "cfg_p_high_dtl" p0 ON p0."id" = m."_parent_id"
JOIN "_blocks_v" bv ON bv."parent_id" = p0."_parent_id" AND bv."latest"
JOIN "_cfg_p_high_dtl_v" v0 ON v0."_parent_id" = bv."id" AND v0."_order" = p0."_order";

INSERT INTO "_cfg_p_high_dtl_itm_v" ("_order", "text", "_parent_id")
SELECT m."_order", m."text", v0."id"
FROM "cfg_p_high_dtl_itm" m
JOIN "cfg_p_high_dtl" p0 ON p0."id" = m."_parent_id"
JOIN "_blocks_v" bv ON bv."parent_id" = p0."_parent_id" AND bv."latest"
JOIN "_cfg_p_high_dtl_v" v0 ON v0."_parent_id" = bv."id" AND v0."_order" = p0."_order";

INSERT INTO "_cfg_m_middle_grp_v" ("_order", "title", "_parent_id")
SELECT m."_order", m."title", v0."id"
FROM "cfg_m_middle_grp" m
JOIN "cfg_m_middle_dtl" p0 ON p0."id" = m."_parent_id"
JOIN "_blocks_v" bv ON bv."parent_id" = p0."_parent_id" AND bv."latest"
JOIN "_cfg_m_middle_dtl_v" v0 ON v0."_parent_id" = bv."id" AND v0."_order" = p0."_order";

INSERT INTO "_cfg_m_middle_dtl_itm_v" ("_order", "text", "_parent_id")
SELECT m."_order", m."text", v0."id"
FROM "cfg_m_middle_dtl_itm" m
JOIN "cfg_m_middle_dtl" p0 ON p0."id" = m."_parent_id"
JOIN "_blocks_v" bv ON bv."parent_id" = p0."_parent_id" AND bv."latest"
JOIN "_cfg_m_middle_dtl_v" v0 ON v0."_parent_id" = bv."id" AND v0."_order" = p0."_order";

INSERT INTO "_cfg_m_low_grp_v" ("_order", "title", "_parent_id")
SELECT m."_order", m."title", v0."id"
FROM "cfg_m_low_grp" m
JOIN "cfg_m_low_dtl" p0 ON p0."id" = m."_parent_id"
JOIN "_blocks_v" bv ON bv."parent_id" = p0."_parent_id" AND bv."latest"
JOIN "_cfg_m_low_dtl_v" v0 ON v0."_parent_id" = bv."id" AND v0."_order" = p0."_order";

INSERT INTO "_cfg_m_low_dtl_itm_v" ("_order", "text", "_parent_id")
SELECT m."_order", m."text", v0."id"
FROM "cfg_m_low_dtl_itm" m
JOIN "cfg_m_low_dtl" p0 ON p0."id" = m."_parent_id"
JOIN "_blocks_v" bv ON bv."parent_id" = p0."_parent_id" AND bv."latest"
JOIN "_cfg_m_low_dtl_v" v0 ON v0."_parent_id" = bv."id" AND v0."_order" = p0."_order";

INSERT INTO "_cfg_m_high_grp_v" ("_order", "title", "_parent_id")
SELECT m."_order", m."title", v0."id"
FROM "cfg_m_high_grp" m
JOIN "cfg_m_high_dtl" p0 ON p0."id" = m."_parent_id"
JOIN "_blocks_v" bv ON bv."parent_id" = p0."_parent_id" AND bv."latest"
JOIN "_cfg_m_high_dtl_v" v0 ON v0."_parent_id" = bv."id" AND v0."_order" = p0."_order";

INSERT INTO "_cfg_m_high_dtl_itm_v" ("_order", "text", "_parent_id")
SELECT m."_order", m."text", v0."id"
FROM "cfg_m_high_dtl_itm" m
JOIN "cfg_m_high_dtl" p0 ON p0."id" = m."_parent_id"
JOIN "_blocks_v" bv ON bv."parent_id" = p0."_parent_id" AND bv."latest"
JOIN "_cfg_m_high_dtl_v" v0 ON v0."_parent_id" = bv."id" AND v0."_order" = p0."_order";

INSERT INTO "_cfg_f_middle_grp_v" ("_order", "title", "_parent_id")
SELECT m."_order", m."title", v0."id"
FROM "cfg_f_middle_grp" m
JOIN "cfg_f_middle_dtl" p0 ON p0."id" = m."_parent_id"
JOIN "_blocks_v" bv ON bv."parent_id" = p0."_parent_id" AND bv."latest"
JOIN "_cfg_f_middle_dtl_v" v0 ON v0."_parent_id" = bv."id" AND v0."_order" = p0."_order";

INSERT INTO "_cfg_f_middle_dtl_itm_v" ("_order", "text", "_parent_id")
SELECT m."_order", m."text", v0."id"
FROM "cfg_f_middle_dtl_itm" m
JOIN "cfg_f_middle_dtl" p0 ON p0."id" = m."_parent_id"
JOIN "_blocks_v" bv ON bv."parent_id" = p0."_parent_id" AND bv."latest"
JOIN "_cfg_f_middle_dtl_v" v0 ON v0."_parent_id" = bv."id" AND v0."_order" = p0."_order";

INSERT INTO "_cfg_f_low_grp_v" ("_order", "title", "_parent_id")
SELECT m."_order", m."title", v0."id"
FROM "cfg_f_low_grp" m
JOIN "cfg_f_low_dtl" p0 ON p0."id" = m."_parent_id"
JOIN "_blocks_v" bv ON bv."parent_id" = p0."_parent_id" AND bv."latest"
JOIN "_cfg_f_low_dtl_v" v0 ON v0."_parent_id" = bv."id" AND v0."_order" = p0."_order";

INSERT INTO "_cfg_f_low_dtl_itm_v" ("_order", "text", "_parent_id")
SELECT m."_order", m."text", v0."id"
FROM "cfg_f_low_dtl_itm" m
JOIN "cfg_f_low_dtl" p0 ON p0."id" = m."_parent_id"
JOIN "_blocks_v" bv ON bv."parent_id" = p0."_parent_id" AND bv."latest"
JOIN "_cfg_f_low_dtl_v" v0 ON v0."_parent_id" = bv."id" AND v0."_order" = p0."_order";

INSERT INTO "_cfg_f_high_grp_v" ("_order", "title", "_parent_id")
SELECT m."_order", m."title", v0."id"
FROM "cfg_f_high_grp" m
JOIN "cfg_f_high_dtl" p0 ON p0."id" = m."_parent_id"
JOIN "_blocks_v" bv ON bv."parent_id" = p0."_parent_id" AND bv."latest"
JOIN "_cfg_f_high_dtl_v" v0 ON v0."_parent_id" = bv."id" AND v0."_order" = p0."_order";

INSERT INTO "_cfg_f_high_dtl_itm_v" ("_order", "text", "_parent_id")
SELECT m."_order", m."text", v0."id"
FROM "cfg_f_high_dtl_itm" m
JOIN "cfg_f_high_dtl" p0 ON p0."id" = m."_parent_id"
JOIN "_blocks_v" bv ON bv."parent_id" = p0."_parent_id" AND bv."latest"
JOIN "_cfg_f_high_dtl_v" v0 ON v0."_parent_id" = bv."id" AND v0."_order" = p0."_order";

INSERT INTO "_cfg_p_middle_grp_itm_v" ("_order", "text", "_parent_id")
SELECT m."_order", m."text", v1."id"
FROM "cfg_p_middle_grp_itm" m
JOIN "cfg_p_middle_grp" p0 ON p0."id" = m."_parent_id"
JOIN "cfg_p_middle_dtl" p1 ON p1."id" = p0."_parent_id"
JOIN "_blocks_v" bv ON bv."parent_id" = p1."_parent_id" AND bv."latest"
JOIN "_cfg_p_middle_dtl_v" v0 ON v0."_parent_id" = bv."id" AND v0."_order" = p1."_order"
JOIN "_cfg_p_middle_grp_v" v1 ON v1."_parent_id" = v0."id" AND v1."_order" = p0."_order";

INSERT INTO "_cfg_p_low_grp_itm_v" ("_order", "text", "_parent_id")
SELECT m."_order", m."text", v1."id"
FROM "cfg_p_low_grp_itm" m
JOIN "cfg_p_low_grp" p0 ON p0."id" = m."_parent_id"
JOIN "cfg_p_low_dtl" p1 ON p1."id" = p0."_parent_id"
JOIN "_blocks_v" bv ON bv."parent_id" = p1."_parent_id" AND bv."latest"
JOIN "_cfg_p_low_dtl_v" v0 ON v0."_parent_id" = bv."id" AND v0."_order" = p1."_order"
JOIN "_cfg_p_low_grp_v" v1 ON v1."_parent_id" = v0."id" AND v1."_order" = p0."_order";

INSERT INTO "_cfg_p_high_grp_itm_v" ("_order", "text", "_parent_id")
SELECT m."_order", m."text", v1."id"
FROM "cfg_p_high_grp_itm" m
JOIN "cfg_p_high_grp" p0 ON p0."id" = m."_parent_id"
JOIN "cfg_p_high_dtl" p1 ON p1."id" = p0."_parent_id"
JOIN "_blocks_v" bv ON bv."parent_id" = p1."_parent_id" AND bv."latest"
JOIN "_cfg_p_high_dtl_v" v0 ON v0."_parent_id" = bv."id" AND v0."_order" = p1."_order"
JOIN "_cfg_p_high_grp_v" v1 ON v1."_parent_id" = v0."id" AND v1."_order" = p0."_order";

INSERT INTO "_cfg_m_middle_grp_itm_v" ("_order", "text", "_parent_id")
SELECT m."_order", m."text", v1."id"
FROM "cfg_m_middle_grp_itm" m
JOIN "cfg_m_middle_grp" p0 ON p0."id" = m."_parent_id"
JOIN "cfg_m_middle_dtl" p1 ON p1."id" = p0."_parent_id"
JOIN "_blocks_v" bv ON bv."parent_id" = p1."_parent_id" AND bv."latest"
JOIN "_cfg_m_middle_dtl_v" v0 ON v0."_parent_id" = bv."id" AND v0."_order" = p1."_order"
JOIN "_cfg_m_middle_grp_v" v1 ON v1."_parent_id" = v0."id" AND v1."_order" = p0."_order";

INSERT INTO "_cfg_m_low_grp_itm_v" ("_order", "text", "_parent_id")
SELECT m."_order", m."text", v1."id"
FROM "cfg_m_low_grp_itm" m
JOIN "cfg_m_low_grp" p0 ON p0."id" = m."_parent_id"
JOIN "cfg_m_low_dtl" p1 ON p1."id" = p0."_parent_id"
JOIN "_blocks_v" bv ON bv."parent_id" = p1."_parent_id" AND bv."latest"
JOIN "_cfg_m_low_dtl_v" v0 ON v0."_parent_id" = bv."id" AND v0."_order" = p1."_order"
JOIN "_cfg_m_low_grp_v" v1 ON v1."_parent_id" = v0."id" AND v1."_order" = p0."_order";

INSERT INTO "_cfg_m_high_grp_itm_v" ("_order", "text", "_parent_id")
SELECT m."_order", m."text", v1."id"
FROM "cfg_m_high_grp_itm" m
JOIN "cfg_m_high_grp" p0 ON p0."id" = m."_parent_id"
JOIN "cfg_m_high_dtl" p1 ON p1."id" = p0."_parent_id"
JOIN "_blocks_v" bv ON bv."parent_id" = p1."_parent_id" AND bv."latest"
JOIN "_cfg_m_high_dtl_v" v0 ON v0."_parent_id" = bv."id" AND v0."_order" = p1."_order"
JOIN "_cfg_m_high_grp_v" v1 ON v1."_parent_id" = v0."id" AND v1."_order" = p0."_order";

INSERT INTO "_cfg_f_middle_grp_itm_v" ("_order", "text", "_parent_id")
SELECT m."_order", m."text", v1."id"
FROM "cfg_f_middle_grp_itm" m
JOIN "cfg_f_middle_grp" p0 ON p0."id" = m."_parent_id"
JOIN "cfg_f_middle_dtl" p1 ON p1."id" = p0."_parent_id"
JOIN "_blocks_v" bv ON bv."parent_id" = p1."_parent_id" AND bv."latest"
JOIN "_cfg_f_middle_dtl_v" v0 ON v0."_parent_id" = bv."id" AND v0."_order" = p1."_order"
JOIN "_cfg_f_middle_grp_v" v1 ON v1."_parent_id" = v0."id" AND v1."_order" = p0."_order";

INSERT INTO "_cfg_f_low_grp_itm_v" ("_order", "text", "_parent_id")
SELECT m."_order", m."text", v1."id"
FROM "cfg_f_low_grp_itm" m
JOIN "cfg_f_low_grp" p0 ON p0."id" = m."_parent_id"
JOIN "cfg_f_low_dtl" p1 ON p1."id" = p0."_parent_id"
JOIN "_blocks_v" bv ON bv."parent_id" = p1."_parent_id" AND bv."latest"
JOIN "_cfg_f_low_dtl_v" v0 ON v0."_parent_id" = bv."id" AND v0."_order" = p1."_order"
JOIN "_cfg_f_low_grp_v" v1 ON v1."_parent_id" = v0."id" AND v1."_order" = p0."_order";

INSERT INTO "_cfg_f_high_grp_itm_v" ("_order", "text", "_parent_id")
SELECT m."_order", m."text", v1."id"
FROM "cfg_f_high_grp_itm" m
JOIN "cfg_f_high_grp" p0 ON p0."id" = m."_parent_id"
JOIN "cfg_f_high_dtl" p1 ON p1."id" = p0."_parent_id"
JOIN "_blocks_v" bv ON bv."parent_id" = p1."_parent_id" AND bv."latest"
JOIN "_cfg_f_high_dtl_v" v0 ON v0."_parent_id" = bv."id" AND v0."_order" = p1."_order"
JOIN "_cfg_f_high_grp_v" v1 ON v1."_parent_id" = v0."id" AND v1."_order" = p0."_order";`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`DROP TABLE "_cfg_p_low_inc_v" CASCADE;
DROP TABLE "_cfg_p_low_gift_v" CASCADE;
DROP TABLE "_cfg_p_low_dtl_itm_v" CASCADE;
DROP TABLE "_cfg_p_low_grp_itm_v" CASCADE;
DROP TABLE "_cfg_p_low_grp_v" CASCADE;
DROP TABLE "_cfg_p_low_dtl_v" CASCADE;
DROP TABLE "_cfg_p_middle_inc_v" CASCADE;
DROP TABLE "_cfg_p_middle_gift_v" CASCADE;
DROP TABLE "_cfg_p_middle_dtl_itm_v" CASCADE;
DROP TABLE "_cfg_p_middle_grp_itm_v" CASCADE;
DROP TABLE "_cfg_p_middle_grp_v" CASCADE;
DROP TABLE "_cfg_p_middle_dtl_v" CASCADE;
DROP TABLE "_cfg_p_high_inc_v" CASCADE;
DROP TABLE "_cfg_p_high_gift_v" CASCADE;
DROP TABLE "_cfg_p_high_dtl_itm_v" CASCADE;
DROP TABLE "_cfg_p_high_grp_itm_v" CASCADE;
DROP TABLE "_cfg_p_high_grp_v" CASCADE;
DROP TABLE "_cfg_p_high_dtl_v" CASCADE;
DROP TABLE "_cfg_m_low_inc_v" CASCADE;
DROP TABLE "_cfg_m_low_gift_v" CASCADE;
DROP TABLE "_cfg_m_low_dtl_itm_v" CASCADE;
DROP TABLE "_cfg_m_low_grp_itm_v" CASCADE;
DROP TABLE "_cfg_m_low_grp_v" CASCADE;
DROP TABLE "_cfg_m_low_dtl_v" CASCADE;
DROP TABLE "_cfg_m_middle_inc_v" CASCADE;
DROP TABLE "_cfg_m_middle_gift_v" CASCADE;
DROP TABLE "_cfg_m_middle_dtl_itm_v" CASCADE;
DROP TABLE "_cfg_m_middle_grp_itm_v" CASCADE;
DROP TABLE "_cfg_m_middle_grp_v" CASCADE;
DROP TABLE "_cfg_m_middle_dtl_v" CASCADE;
DROP TABLE "_cfg_m_high_inc_v" CASCADE;
DROP TABLE "_cfg_m_high_gift_v" CASCADE;
DROP TABLE "_cfg_m_high_dtl_itm_v" CASCADE;
DROP TABLE "_cfg_m_high_grp_itm_v" CASCADE;
DROP TABLE "_cfg_m_high_grp_v" CASCADE;
DROP TABLE "_cfg_m_high_dtl_v" CASCADE;
DROP TABLE "_cfg_f_low_inc_v" CASCADE;
DROP TABLE "_cfg_f_low_gift_v" CASCADE;
DROP TABLE "_cfg_f_low_dtl_itm_v" CASCADE;
DROP TABLE "_cfg_f_low_grp_itm_v" CASCADE;
DROP TABLE "_cfg_f_low_grp_v" CASCADE;
DROP TABLE "_cfg_f_low_dtl_v" CASCADE;
DROP TABLE "_cfg_f_middle_inc_v" CASCADE;
DROP TABLE "_cfg_f_middle_gift_v" CASCADE;
DROP TABLE "_cfg_f_middle_dtl_itm_v" CASCADE;
DROP TABLE "_cfg_f_middle_grp_itm_v" CASCADE;
DROP TABLE "_cfg_f_middle_grp_v" CASCADE;
DROP TABLE "_cfg_f_middle_dtl_v" CASCADE;
DROP TABLE "_cfg_f_high_inc_v" CASCADE;
DROP TABLE "_cfg_f_high_gift_v" CASCADE;
DROP TABLE "_cfg_f_high_dtl_itm_v" CASCADE;
DROP TABLE "_cfg_f_high_grp_itm_v" CASCADE;
DROP TABLE "_cfg_f_high_grp_v" CASCADE;
DROP TABLE "_cfg_f_high_dtl_v" CASCADE;
DROP TABLE "_blocks_v_version_parts" CASCADE;
DROP TABLE "_blocks_v" CASCADE;
DROP TABLE "_blocks_v_rels" CASCADE;
UPDATE "blocks" SET "title" = 'Без названия' WHERE "title" IS NULL;
ALTER TABLE "blocks" ALTER COLUMN "title" SET NOT NULL;
ALTER TABLE "blocks" DROP COLUMN "_status";
DROP TYPE "public"."enum_blocks_status";
DROP TYPE "public"."enum__blocks_v_version_parts_action";
DROP TYPE "public"."enum__blocks_v_version_status";`)
}
