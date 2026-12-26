import {
    DatasetBuilder,
    type DatasetDraft,
    type DatasetLocationPickerProps,
    type DatasetVariable,
} from '@chap-blocks/ui/datasets'
import i18n from '@dhis2/d2-i18n'
import { NoticeBox } from '@dhis2/ui'
import { OrgUnitSelector } from '@hisptz/dhis2-ui'
import React, { useMemo } from 'react'
import classes from '../SetupForecastingPage.module.css'
import {
    targetColumnOf,
    toDatasetModels,
    unreadColumns,
} from '@/modules/chap-onboarding/utils/onboardingDraft'
import { useOrgUnitPaths } from '@/shared/components/HandlerConfigForms/useOrgUnitPaths'
import type { ChapModel } from '@/shared/types/caps'

const PERIOD_TYPES = [
    { id: 'MONTHLY' as const, name: i18n.t('Monthly') },
    { id: 'WEEKLY' as const, name: i18n.t('Weekly') },
]

/** The DHIS2 org unit tree in place of the block's own picker; the dataset covers the units chosen. */
function DatasetOrgUnitPicker({
    selected,
    onChange,
    disabled,
    error,
}: DatasetLocationPickerProps): React.ReactElement {
    const { orgUnits, rememberSelection } = useOrgUnitPaths(selected)
    return (
        <div
            aria-disabled={disabled}
            style={disabled ? { pointerEvents: 'none', opacity: 0.6 } : {}}
        >
            <OrgUnitSelector
                searchable
                value={{ orgUnits }}
                onUpdate={(selection) => {
                    const units = selection.orgUnits ?? []
                    rememberSelection(units)
                    onChange(units.map(({ id }) => id))
                }}
            />
            {error && (
                <p className={classes.fieldError}>
                    {i18n.t('Choose the org units the dataset covers')}
                </p>
            )}
        </div>
    )
}

const renderLocations = (props: DatasetLocationPickerProps) => (
    <DatasetOrgUnitPicker {...props} />
)

type Props = {
    initialDraft: DatasetDraft
    /** The latest edit, for the column name check */
    draft: DatasetDraft
    variables: DatasetVariable[]
    models: ChapModel[]
    modelsError?: string
    geoserviceError: boolean
    onChange: (draft: DatasetDraft) => void
    onNext: (draft: DatasetDraft) => void
    onCancel: () => void
}

/** Step 1: CHAP's DatasetBuilder, fed with CAPS's variables and CHAP's models. */
export function DatasetStep({
    initialDraft,
    draft,
    variables,
    models,
    modelsError,
    geoserviceError,
    onChange,
    onNext,
    onCancel,
}: Props): React.ReactElement {
    const datasetModels = useMemo(() => toDatasetModels(models), [models])
    const warnings = unreadColumns(
        draft.columns.map((c) => c.name.trim()),
        targetColumnOf(draft),
        models
    )

    return (
        <div className={classes.panel}>
            <h3 className={classes.panelTitle}>
                {i18n.t('Define the dataset')}
            </h3>
            <p className={classes.lead}>
                {i18n.t(
                    'What CHAP will learn from: where, when, and which columns. CAPS reads every column for you when the onboarding run builds the dataset.'
                )}
            </p>
            {geoserviceError && (
                <NoticeBox warning title={i18n.t('No climate data to offer')}>
                    {i18n.t(
                        'Open Geo Service could not be reached, so its tables are missing from the data you can choose.'
                    )}
                </NoticeBox>
            )}
            <DatasetBuilder
                variables={variables}
                periodTypes={PERIOD_TYPES}
                renderLocations={renderLocations}
                models={datasetModels}
                initialDraft={initialDraft}
                onChange={onChange}
                onSubmit={onNext}
                onCancel={onCancel}
                submitLabel={i18n.t('Next: stages')}
            >
                {modelsError && (
                    <NoticeBox
                        warning
                        title={i18n.t('CHAP models unavailable')}
                    >
                        {modelsError}
                    </NoticeBox>
                )}
                {warnings.length > 0 && (
                    <NoticeBox warning title={i18n.t('Columns no model reads')}>
                        <ul className={classes.issues}>
                            {warnings.map(({ column, suggestion }) => (
                                <li key={column}>
                                    {suggestion
                                        ? i18n.t(
                                              'No model reads "{{column}}". Did you mean "{{suggestion}}"?',
                                              { column, suggestion }
                                          )
                                        : i18n.t(
                                              'No model reads "{{column}}".',
                                              {
                                                  column,
                                              }
                                          )}
                                </li>
                            ))}
                        </ul>
                    </NoticeBox>
                )}
            </DatasetBuilder>
        </div>
    )
}
