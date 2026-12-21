'use client'

import {
  ChevronIcon,
  DefaultListView,
  Gutter,
  ListControls,
  ListSelection,
  PageControls,
  Popup,
  PopupList,
  RelationshipProvider,
  SelectionProvider,
  SelectMany,
  TableColumnsProvider,
  useAuth,
  useConfig,
  useListDrawerContext,
  useListQuery,
  useTranslation,
  useWindowInfo,
} from '@payloadcms/ui'
import { ListHeader } from '@payloadcms/ui/elements/ListHeader'
import { NoListResults } from '@payloadcms/ui/elements/NoListResults'
import { getTranslation } from '@payloadcms/translations'
import { formatAdminURL } from 'payload/shared'
import type { ListViewClientProps } from 'payload'
import React, { Fragment } from 'react'

const baseClass = 'collection-list'

// Квиз — разновидность формы, поэтому создаётся из того же раздела.
function CreateMenu({ hasCreatePermission, newDocumentURL }: { hasCreatePermission: boolean; newDocumentURL: string }) {
  const { permissions } = useAuth()
  const { config: { routes: { admin: adminRoute } } } = useConfig()
  const { t } = useTranslation()
  if (!hasCreatePermission && !permissions?.collections?.quizzes?.create) return null
  return (
    <Popup
      button={
        <span className="btn__content">
          <span className="btn__label">{t('general:createNew')}</span>
          <span className="btn__icon"><ChevronIcon /></span>
        </span>
      }
      buttonClassName="btn btn--style-pill btn--icon btn--icon-position-right"
      buttonSize="small"
      horizontalAlign="right"
      noBackground
      render={() => (
        <PopupList.ButtonGroup>
          {hasCreatePermission ? <PopupList.Button href={newDocumentURL}>Форма</PopupList.Button> : null}
          {permissions?.collections?.quizzes?.create ? (
            <PopupList.Button href={formatAdminURL({ adminRoute, path: '/collections/quizzes/create' })}>Квиз</PopupList.Button>
          ) : null}
        </PopupList.ButtonGroup>
      )}
    />
  )
}

export function FormsListView(props: ListViewClientProps) {
  const { isInDrawer } = useListDrawerContext()
  // В выборе связи форма остаётся стандартным списком Payload.
  if (isInDrawer) return <DefaultListView {...props} />
  return <FormsList {...props} />
}

function FormsList(props: ListViewClientProps) {
  const {
    AfterList,
    AfterListTable,
    beforeActions,
    BeforeList,
    BeforeListTable,
    collectionSlug,
    columnState,
    Description,
    disableBulkDelete,
    disableBulkEdit,
    disableQueryPresets,
    enableRowSelections,
    hasCreatePermission,
    hasDeletePermission,
    hasTrashPermission,
    listMenuItems,
    newDocumentURL,
    queryPreset,
    queryPresetPermissions,
    renderedFilters,
    resolvedFilterOptions,
    Table,
    viewType,
  } = props
  const { getEntityConfig } = useConfig()
  const { data, isGroupingBy } = useListQuery()
  const { onBulkSelect } = useListDrawerContext()
  const { i18n } = useTranslation()
  const { breakpoints: { s: smallBreak } } = useWindowInfo()
  const collectionConfig = getEntityConfig({ collectionSlug })
  const docs = data?.docs
  const selectionActions = enableRowSelections && typeof onBulkSelect === 'function'
    ? [...(beforeActions ?? []), <SelectMany key="select-many" onClick={onBulkSelect} />]
    : beforeActions
  return (
    <Fragment>
      <TableColumnsProvider collectionSlug={collectionSlug} columnState={columnState}>
        <div className={`${baseClass} ${baseClass}--${collectionSlug}`}>
          <SelectionProvider docs={docs ?? []} totalDocs={data?.totalDocs ?? 0}>
            {BeforeList}
            <Gutter className={`${baseClass}__wrap`}>
              <ListHeader
                Actions={[!smallBreak && !isGroupingBy && (
                  <ListSelection
                    collectionConfig={collectionConfig}
                    disableBulkDelete={disableBulkDelete}
                    disableBulkEdit={disableBulkEdit}
                    hasDeletePermission={hasDeletePermission}
                    hasTrashPermission={hasTrashPermission}
                    key="list-selection"
                    label={getTranslation(collectionConfig.labels.plural, i18n)}
                    showSelectAllAcrossPages={!isGroupingBy}
                    viewType={viewType}
                  />
                )].filter(Boolean)}
                AfterListHeaderContent={Description}
                title={getTranslation(collectionConfig.labels.plural, i18n)}
                TitleActions={hasCreatePermission ? [<CreateMenu hasCreatePermission={hasCreatePermission} key="create-menu" newDocumentURL={newDocumentURL} />] : []}
              />
              <ListControls
                beforeActions={selectionActions}
                collectionConfig={collectionConfig}
                collectionSlug={collectionSlug}
                disableQueryPresets={collectionConfig?.enableQueryPresets !== true || disableQueryPresets}
                listMenuItems={listMenuItems}
                queryPreset={queryPreset}
                queryPresetPermissions={queryPresetPermissions}
                renderedFilters={renderedFilters}
                resolvedFilterOptions={resolvedFilterOptions}
              />
              {BeforeListTable}
              {(docs?.length ?? 0) > 0 && (
                <div className={`${baseClass}__tables`}>
                  <RelationshipProvider>{Table}</RelationshipProvider>
                </div>
              )}
              {(docs?.length ?? 0) === 0 && (
                <NoListResults
                  Actions={hasCreatePermission ? [<CreateMenu hasCreatePermission={hasCreatePermission} key="create-menu" newDocumentURL={newDocumentURL} />] : []}
                  Message={<><h3>{i18n.t('general:noResultsFound')}</h3><p>{i18n.t('general:noResultsDescription')}</p></>}
                />
              )}
              {AfterListTable}
              {(docs?.length ?? 0) > 0 && !isGroupingBy && (
                <PageControls
                  AfterPageControls={smallBreak ? (
                    <div className={`${baseClass}__list-selection`}>
                      <ListSelection
                        collectionConfig={collectionConfig}
                        disableBulkDelete={disableBulkDelete}
                        disableBulkEdit={disableBulkEdit}
                        hasDeletePermission={hasDeletePermission}
                        hasTrashPermission={hasTrashPermission}
                        label={getTranslation(collectionConfig.labels.plural, i18n)}
                        showSelectAllAcrossPages={!isGroupingBy}
                        viewType={viewType}
                      />
                      <div className={`${baseClass}__list-selection-actions`}>{selectionActions}</div>
                    </div>
                  ) : null}
                  collectionConfig={collectionConfig}
                />
              )}
            </Gutter>
            {AfterList}
          </SelectionProvider>
        </div>
      </TableColumnsProvider>
    </Fragment>
  )
}
