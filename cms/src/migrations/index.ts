import * as migration_20261218_160000_media_upload_warning from './20261218_160000_media_upload_warning';
import * as migration_20261217_120000_project_media_links from './20261217_120000_project_media_links';
import * as migration_20261218_120000_b24_auth from './20261218_120000_b24_auth';
import * as migration_20261218_150000_quizzes from './20261218_150000_quizzes';
import * as migration_20261221_120000_quiz_texts from './20261221_120000_quiz_texts';
import * as migration_20261224_120000_lead_delivery_error from './20261224_120000_lead_delivery_error';
import * as migration_20261230_120000_metrica_offline_conversions from './20261230_120000_metrica_offline_conversions';
import * as migration_20261230_130000_plan_cut3d from './20261230_130000_plan_cut3d';
import * as migration_20261230_180000_metrica_offline_status from './20261230_180000_metrica_offline_status';
import * as migration_20261218_150000_bitrix_lead_delivery from './20261218_150000_bitrix_lead_delivery';
import * as migration_20261217_130000_journal_reactions from './20261217_130000_journal_reactions';
import * as migration_20261209_150000_frame_regulation_copy from './20261209_150000_frame_regulation_copy';
import * as migration_20261209_140000_december_frame_prices from './20261209_140000_december_frame_prices';
import * as migration_20261209_130000_price_settlement_keys from './20261209_130000_price_settlement_keys';
import * as migration_20261209_120000_configuration_keys from './20261209_120000_configuration_keys';
import * as migration_20261113_120000_whatsapp_dialogs from './20261113_120000_whatsapp_dialogs';
import * as migration_20261107_200000_partner_cabinet from './20261107_200000_partner_cabinet';
import * as migration_20261106_100000_messenger_settings from './20261106_100000_messenger_settings';
import * as migration_20261027_090000_request_limits from './20261027_090000_request_limits';
import * as migration_20261026_220000_frame_copy from './20261026_220000_frame_copy';
import * as migration_20261026_200000_project_publication from './20261026_200000_project_publication';
import * as migration_20261024_220000_frame_configurations from './20261024_220000_frame_configurations';
import * as migration_20261026_180000_lead_classification from './20261026_180000_lead_classification';
import * as migration_20261014_074208_initial_record_ids from './20261014_074208_initial_record_ids';
import * as migration_20261014_094638_pages_drafts from './20261014_094638_pages_drafts';
import * as migration_20261014_105148_block_part_content from './20261014_105148_block_part_content';
import * as migration_20261014_111009_hero_background from './20261014_111009_hero_background';
import * as migration_20261014_160000_reconcile_schema from './20261014_160000_reconcile_schema';
import * as migration_20261014_164500_product_code from './20261014_164500_product_code';
import * as migration_20261015_093000_promo_slot_action from './20261015_093000_promo_slot_action';
import * as migration_20261015_235500_project_reactions from './20261015_235500_project_reactions';
import * as migration_20261016_095500_special_msk_price from './20261016_095500_special_msk_price';
import * as migration_20261016_105500_price_history from './20261016_105500_price_history';
import * as migration_20261016_151900_aframe_series from './20261016_151900_aframe_series';
import * as migration_20261016_174800_special_dealer_price from './20261016_174800_special_dealer_price';
import * as migration_20261017_201500_project_views from './20261017_201500_project_views';
import * as migration_20261018_090000_roistat_delivery from './20261018_090000_roistat_delivery';
import * as migration_20261018_100000_lead_submission_title from './20261018_100000_lead_submission_title';
import * as migration_20261018_120000_roistat_settings from './20261018_120000_roistat_settings';
import * as migration_20261018_140000_yandex_settings from './20261018_140000_yandex_settings';
import * as migration_20261019_130000_stories from './20261019_130000_stories';
import * as migration_20261019_150000_story_duration from './20261019_150000_story_duration';
import * as migration_20261019_160000_story_related_card from './20261019_160000_story_related_card';
import * as migration_20261019_170000_story_video_meta from './20261019_170000_story_video_meta';
import * as migration_20261023_160000_frame_technology from './20261023_160000_frame_technology';
import * as migration_20261023_180000_hero_product from './20261023_180000_hero_product';
import * as migration_20261024_160000_automation from './20261024_160000_automation';

import * as migration_20261123_130000_dealer_options from './20261123_130000_dealer_options';

export const migrations = [
  {
    up: migration_20261014_074208_initial_record_ids.up,
    down: migration_20261014_074208_initial_record_ids.down,
    name: '20261014_074208_initial_record_ids',
  },
  {
    up: migration_20261014_094638_pages_drafts.up,
    down: migration_20261014_094638_pages_drafts.down,
    name: '20261014_094638_pages_drafts',
  },
  {
    up: migration_20261014_105148_block_part_content.up,
    down: migration_20261014_105148_block_part_content.down,
    name: '20261014_105148_block_part_content',
  },
  {
    up: migration_20261014_111009_hero_background.up,
    down: migration_20261014_111009_hero_background.down,
    name: '20261014_111009_hero_background'
  },
  {
    up: migration_20261014_160000_reconcile_schema.up,
    down: migration_20261014_160000_reconcile_schema.down,
    name: '20261014_160000_reconcile_schema'
  },
  {
    up: migration_20261014_164500_product_code.up,
    down: migration_20261014_164500_product_code.down,
    name: '20261014_164500_product_code',
  },
  {
    up: migration_20261015_093000_promo_slot_action.up,
    down: migration_20261015_093000_promo_slot_action.down,
    name: '20261015_093000_promo_slot_action',
  },
  {
    up: migration_20261015_235500_project_reactions.up,
    down: migration_20261015_235500_project_reactions.down,
    name: '20261015_235500_project_reactions',
  },
  {
    up: migration_20261016_095500_special_msk_price.up,
    down: migration_20261016_095500_special_msk_price.down,
    name: '20261016_095500_special_msk_price',
  },
  {
    up: migration_20261016_105500_price_history.up,
    down: migration_20261016_105500_price_history.down,
    name: '20261016_105500_price_history',
  },
  {
    up: migration_20261016_151900_aframe_series.up,
    down: migration_20261016_151900_aframe_series.down,
    name: '20261016_151900_aframe_series',
  },
  {
    up: migration_20261016_174800_special_dealer_price.up,
    down: migration_20261016_174800_special_dealer_price.down,
    name: '20261016_174800_special_dealer_price',
  },
  {
    up: migration_20261017_201500_project_views.up,
    down: migration_20261017_201500_project_views.down,
    name: '20261017_201500_project_views',
  },
  {
    up: migration_20261018_090000_roistat_delivery.up,
    down: migration_20261018_090000_roistat_delivery.down,
    name: '20261018_090000_roistat_delivery',
  },
  {
    up: migration_20261018_100000_lead_submission_title.up,
    down: migration_20261018_100000_lead_submission_title.down,
    name: '20261018_100000_lead_submission_title',
  },
  {
    up: migration_20261018_120000_roistat_settings.up,
    down: migration_20261018_120000_roistat_settings.down,
    name: '20261018_120000_roistat_settings',
  },
  {
    up: migration_20261018_140000_yandex_settings.up,
    down: migration_20261018_140000_yandex_settings.down,
    name: '20261018_140000_yandex_settings',
  },
  {
    up: migration_20261019_130000_stories.up,
    down: migration_20261019_130000_stories.down,
    name: '20261019_130000_stories',
  },
  {
    up: migration_20261019_150000_story_duration.up,
    down: migration_20261019_150000_story_duration.down,
    name: '20261019_150000_story_duration',
  },
  {
    up: migration_20261019_160000_story_related_card.up,
    down: migration_20261019_160000_story_related_card.down,
    name: '20261019_160000_story_related_card',
  },
  {
    up: migration_20261019_170000_story_video_meta.up,
    down: migration_20261019_170000_story_video_meta.down,
    name: '20261019_170000_story_video_meta',
  },
  {
    up: migration_20261023_160000_frame_technology.up,
    down: migration_20261023_160000_frame_technology.down,
    name: '20261023_160000_frame_technology',
  },
  {
    up: migration_20261023_180000_hero_product.up,
    down: migration_20261023_180000_hero_product.down,
    name: '20261023_180000_hero_product',
  },
  {
    up: migration_20261024_160000_automation.up,
    down: migration_20261024_160000_automation.down,
    name: '20261024_160000_automation',
  },
  { up: migration_20261024_220000_frame_configurations.up, down: migration_20261024_220000_frame_configurations.down, name: '20261024_220000_frame_configurations' },
  { up: migration_20261026_180000_lead_classification.up, down: migration_20261026_180000_lead_classification.down, name: '20261026_180000_lead_classification' },
  { up: migration_20261026_200000_project_publication.up, down: migration_20261026_200000_project_publication.down, name: '20261026_200000_project_publication' },
  { up: migration_20261026_220000_frame_copy.up, down: migration_20261026_220000_frame_copy.down, name: '20261026_220000_frame_copy' },
 {up:migration_20261027_090000_request_limits.up,down:migration_20261027_090000_request_limits.down,name:'20261027_090000_request_limits'},
 {up:migration_20261106_100000_messenger_settings.up,down:migration_20261106_100000_messenger_settings.down,name:'20261106_100000_messenger_settings'},
 {up:migration_20261107_200000_partner_cabinet.up,down:migration_20261107_200000_partner_cabinet.down,name:'20261107_200000_partner_cabinet'},
  { up: migration_20261113_120000_whatsapp_dialogs.up, down: migration_20261113_120000_whatsapp_dialogs.down, name: '20261113_120000_whatsapp_dialogs' },
  { up: migration_20261123_130000_dealer_options.up, down: migration_20261123_130000_dealer_options.down, name: '20261123_130000_dealer_options' },
  { up: migration_20261209_120000_configuration_keys.up, down: migration_20261209_120000_configuration_keys.down, name: '20261209_120000_configuration_keys' },
  { up: migration_20261209_130000_price_settlement_keys.up, down: migration_20261209_130000_price_settlement_keys.down, name: '20261209_130000_price_settlement_keys' },
  { up: migration_20261209_140000_december_frame_prices.up, down: migration_20261209_140000_december_frame_prices.down, name: '20261209_140000_december_frame_prices' },
  { up: migration_20261209_150000_frame_regulation_copy.up, down: migration_20261209_150000_frame_regulation_copy.down, name: '20261209_150000_frame_regulation_copy' },
  { up: migration_20261217_120000_project_media_links.up, down: migration_20261217_120000_project_media_links.down, name: '20261217_120000_project_media_links' },
  { up: migration_20261217_130000_journal_reactions.up, down: migration_20261217_130000_journal_reactions.down, name: '20261217_130000_journal_reactions' },
  { up: migration_20261218_120000_b24_auth.up, down: migration_20261218_120000_b24_auth.down, name: '20261218_120000_b24_auth' },
  { up: migration_20261218_150000_bitrix_lead_delivery.up, down: migration_20261218_150000_bitrix_lead_delivery.down, name: '20261218_150000_bitrix_lead_delivery' },
  { up: migration_20261218_160000_media_upload_warning.up, down: migration_20261218_160000_media_upload_warning.down, name: '20261218_160000_media_upload_warning' },
  { up: migration_20261218_150000_quizzes.up, down: migration_20261218_150000_quizzes.down, name: '20261218_150000_quizzes' },
  { up: migration_20261221_120000_quiz_texts.up, down: migration_20261221_120000_quiz_texts.down, name: '20261221_120000_quiz_texts' },
  { up: migration_20261224_120000_lead_delivery_error.up, down: migration_20261224_120000_lead_delivery_error.down, name: '20261224_120000_lead_delivery_error' },
  { up: migration_20261230_120000_metrica_offline_conversions.up, down: migration_20261230_120000_metrica_offline_conversions.down, name: '20261230_120000_metrica_offline_conversions' },
  { up: migration_20261230_130000_plan_cut3d.up, down: migration_20261230_130000_plan_cut3d.down, name: '20261230_130000_plan_cut3d' },
  { up: migration_20261230_180000_metrica_offline_status.up, down: migration_20261230_180000_metrica_offline_status.down, name: '20261230_180000_metrica_offline_status' },
];
