import type { DatasetDraft } from '@chap-blocks/ui/datasets'
import i18n from '@dhis2/d2-i18n'
import {
    Button,
    ButtonStrip,
    NoticeBox,
    Radio,
    SingleSelectField,
    SingleSelectOption,
    Switch,
    Tag,
} from '@dhis2/ui'
import React from 'react'
import { Controller, useFormContext, useWatch } from 'react-hook-form'
import classes from '../SetupForecastingPage.module.css'
import type { GeoservicePipeline } from '@/capsApi/types'
import type { OnboardingFormValues } from '@/modules/chap-onboarding/schemas/onboardingFormSchema'
import {
    geoservicePipelineName,
    type VariableSource,
} from '@/modules/chap-onboarding/utils/datasetVariables'
import {
    targetColumnOf,
    targetSourceOf,
} from '@/modules/chap-onboarding/utils/onboardingDraft'
import { FormSection } from '@/shared/components/ui/FormPrimitives'
import { UserGroupSelector } from '@/shared/components/UserGroupSelector/UserGroupSelector'
import { UserSelector } from '@/shared/components/UserSelector/UserSelector'

type Props = {
    draft: DatasetDraft
    sources: Map<string, VariableSource>
    pipelines: GeoservicePipeline[]
    dataElements: Array<{ id: string; displayName: string }>
    onBack: () => void
    onNext: () => void
}

function RecipientsFields({
    name,
}: {
    name: 'stages.modellers' | 'stages.onFailure'
}): React.ReactElement {
    const { control } = useFormContext<OnboardingFormValues>()
    return (
        <>
            <Controller
                name={`${name}.users`}
                control={control}
                render={({ field }) => (
                    <UserSelector
                        label={i18n.t('Users')}
                        selected={field.value}
                        onChange={field.onChange}
                    />
                )}
            />
            <Controller
                name={`${name}.userGroups`}
                control={control}
                render={({ field }) => (
                    <UserGroupSelector
                        label={i18n.t('User groups')}
                        selected={field.value}
                        onChange={field.onChange}
                    />
                )}
            />
        </>
    )
}

/** Step 2: what CAPS does around the dataset. */
export function StagesStep({
    draft,
    sources,
    pipelines,
    dataElements,
    onBack,
    onNext,
}: Props): React.ReactElement {
    const { control, setError, clearErrors, getValues, formState } =
        useFormContext<OnboardingFormValues>()
    const storeInDhis2 = useWatch({
        control,
        name: 'stages.storeClimateInDhis2',
    })
    const evaluate = useWatch({ control, name: 'stages.evaluate' })

    const pipelineById = new Map(pipelines.map((p) => [p.spec.id, p]))
    const deliveryPipelines = pipelines.filter(
        (p) => p.spec.destination.plugin !== 'table'
    )
    const climate = draft.columns.flatMap((column) => {
        const source = sources.get(column.variableId)
        return source?.kind === 'geoservice'
            ? [{ name: column.name.trim(), source }]
            : []
    })
    const target = targetColumnOf(draft)
    const disease = targetSourceOf(draft, sources)
    const diseaseName =
        disease && disease.kind !== 'geoservice'
            ? (dataElements.find((d) => d.id === disease.dataElementId)
                  ?.displayName ?? disease.dataElementId)
            : target
    const pulledCovariates = draft.columns.filter(
        (c) =>
            c.name.trim() !== target &&
            sources.get(c.variableId)?.kind === 'instance'
    )

    const next = () => {
        clearErrors('stages.climateStorage')
        const values = getValues('stages')
        let ok = true
        if (values.storeClimateInDhis2) {
            for (const { name } of climate) {
                const storage = values.climateStorage[name]
                if (!storage?.dataElementId || !storage.pipelineId) {
                    setError(`stages.climateStorage.${name}`, {
                        message: i18n.t(
                            'Choose a data element and the pipeline that delivers it'
                        ),
                    })
                    ok = false
                }
            }
        }
        if (ok) {
            onNext()
        }
    }

    return (
        <div className={classes.panel}>
            <h3 className={classes.panelTitle}>
                {i18n.t('Choose what CAPS does')}
            </h3>
            <p className={classes.lead}>
                {i18n.t(
                    'Each stage becomes steps in the onboarding run. Data stages follow from the dataset’s columns; the rest you can switch off.'
                )}
            </p>

            <FormSection num={1} title={i18n.t('Climate data')}>
                {climate.length === 0 ? (
                    <p className={classes.help}>
                        {i18n.t('The dataset has no climate columns.')}
                    </p>
                ) : (
                    <>
                        <p className={classes.help}>
                            {i18n.t(
                                'CAPS runs each Open Geo Service pipeline over {{start}} – {{end}}. The values stay in Open Geo Service and go to CHAP directly, without a DHIS2 data element. The pipelines’ source datasets must already be ingested for these periods.',
                                {
                                    start: draft.startPeriod,
                                    end: draft.endPeriod,
                                }
                            )}
                        </p>
                        <ul className={classes.list}>
                            {climate.map(({ name, source }) => {
                                const pipeline = pipelineById.get(
                                    source.pipelineId
                                )
                                const live =
                                    pipeline?.spec.delivery.mode === 'live'
                                return (
                                    <li key={name} className={classes.listRow}>
                                        <span>
                                            <code>{name}</code> ·{' '}
                                            {pipeline
                                                ? geoservicePipelineName(
                                                      pipeline
                                                  )
                                                : source.pipelineId}
                                        </span>
                                        <span className={classes.muted}>
                                            {i18n.t('table {{table}}', {
                                                table: source.tableId,
                                            })}{' '}
                                            {live ? (
                                                <Tag positive>
                                                    {i18n.t('Live')}
                                                </Tag>
                                            ) : (
                                                <Tag negative>
                                                    {i18n.t('Not live')}
                                                </Tag>
                                            )}
                                        </span>
                                    </li>
                                )
                            })}
                        </ul>
                        <Controller
                            name="stages.storeClimateInDhis2"
                            control={control}
                            render={({ field }) => (
                                <Switch
                                    label={i18n.t(
                                        'Also store climate in DHIS2'
                                    )}
                                    checked={field.value}
                                    onChange={({ checked }) =>
                                        field.onChange(checked)
                                    }
                                />
                            )}
                        />
                        <p className={classes.help}>
                            {storeInDhis2
                                ? i18n.t(
                                      'Each column is also delivered to a data element, and CHAP records it as the column’s data source, so CHAP’s modeling app can run the setup too. It can’t be changed once the dataset is built.'
                                  )
                                : i18n.t(
                                      'Off: climate goes from Open Geo Service straight to CHAP.'
                                  )}
                        </p>
                        {storeInDhis2 &&
                            climate.map(({ name }) => (
                                <div key={name}>
                                    <div className={classes.storageRow}>
                                        <span className={classes.columnName}>
                                            {name}
                                        </span>
                                        <Controller
                                            name={`stages.climateStorage.${name}.dataElementId`}
                                            control={control}
                                            render={({ field }) => (
                                                <SingleSelectField
                                                    label={i18n.t(
                                                        'Data element'
                                                    )}
                                                    filterable
                                                    noMatchText={i18n.t(
                                                        'No data elements match'
                                                    )}
                                                    selected={
                                                        dataElements.some(
                                                            (d) =>
                                                                d.id ===
                                                                field.value
                                                        )
                                                            ? field.value
                                                            : undefined
                                                    }
                                                    onChange={({ selected }) =>
                                                        field.onChange(selected)
                                                    }
                                                >
                                                    {dataElements.map((d) => (
                                                        <SingleSelectOption
                                                            key={d.id}
                                                            value={d.id}
                                                            label={
                                                                d.displayName
                                                            }
                                                        />
                                                    ))}
                                                </SingleSelectField>
                                            )}
                                        />
                                        <Controller
                                            name={`stages.climateStorage.${name}.pipelineId`}
                                            control={control}
                                            render={({ field }) => (
                                                <SingleSelectField
                                                    label={i18n.t(
                                                        'Delivered by pipeline'
                                                    )}
                                                    filterable
                                                    noMatchText={i18n.t(
                                                        'No pipelines match'
                                                    )}
                                                    selected={
                                                        deliveryPipelines.some(
                                                            (p) =>
                                                                p.spec.id ===
                                                                field.value
                                                        )
                                                            ? field.value
                                                            : undefined
                                                    }
                                                    onChange={({ selected }) =>
                                                        field.onChange(selected)
                                                    }
                                                    helpText={i18n.t(
                                                        'An Open Geo Service pipeline that delivers this column to DHIS2'
                                                    )}
                                                >
                                                    {deliveryPipelines.map(
                                                        (p) => (
                                                            <SingleSelectOption
                                                                key={p.spec.id}
                                                                value={
                                                                    p.spec.id
                                                                }
                                                                label={geoservicePipelineName(
                                                                    p
                                                                )}
                                                            />
                                                        )
                                                    )}
                                                </SingleSelectField>
                                            )}
                                        />
                                    </div>
                                    {formState.errors.stages?.climateStorage?.[
                                        name
                                    ] && (
                                        <p className={classes.fieldError}>
                                            {
                                                formState.errors.stages
                                                    .climateStorage[name]
                                                    ?.message
                                            }
                                        </p>
                                    )}
                                </div>
                            ))}
                    </>
                )}
            </FormSection>

            <FormSection num={2} title={i18n.t('Disease data')}>
                {disease?.kind === 'instance' ? (
                    <>
                        <p className={classes.help}>
                            {i18n.t(
                                'Pulls "{{name}}" from {{instance}} using its pull mapping, uploads it to staging and runs analytics.',
                                {
                                    name: diseaseName,
                                    instance: disease.instanceName,
                                }
                            )}
                        </p>
                        <Controller
                            name="stages.orgUnitMatch"
                            control={control}
                            render={({ field }) => (
                                <div>
                                    <Radio
                                        label={i18n.t('Match org units by ID')}
                                        checked={field.value === 'id'}
                                        onChange={() => field.onChange('id')}
                                    />
                                    <Radio
                                        label={i18n.t(
                                            'Match org units by code'
                                        )}
                                        checked={field.value === 'code'}
                                        onChange={() => field.onChange('code')}
                                    />
                                </div>
                            )}
                        />
                    </>
                ) : (
                    <p className={classes.help}>
                        {i18n.t(
                            'Reads "{{name}}" from this DHIS2. Nothing is pulled.',
                            { name: diseaseName }
                        )}
                    </p>
                )}
                {pulledCovariates.length > 0 && (
                    <NoticeBox
                        title={i18n.t('Only the disease data is pulled')}
                    >
                        {i18n.t(
                            '{{columns}} will be read from staging as they are; pull them separately if they are not there yet.',
                            {
                                columns: pulledCovariates
                                    .map((c) => c.name)
                                    .join(', '),
                            }
                        )}
                    </NoticeBox>
                )}
            </FormSection>

            <FormSection num={3} title={i18n.t('Evaluation')}>
                <Controller
                    name="stages.evaluate"
                    control={control}
                    render={({ field }) => (
                        <Switch
                            label={i18n.t('Evaluate models in CHAP')}
                            checked={field.value}
                            onChange={({ checked }) => field.onChange(checked)}
                        />
                    )}
                />
                <p className={classes.help}>
                    {evaluate
                        ? i18n.t(
                              'CAPS runs the evaluations once the dataset is built and tells the modellers when they are done.'
                          )
                        : i18n.t(
                              'Off: CAPS stops once the dataset is in CHAP; you evaluate there yourself.'
                          )}
                </p>
                <Controller
                    name="stages.reviewData"
                    control={control}
                    render={({ field }) => (
                        <Switch
                            label={i18n.t('Review data before evaluating')}
                            checked={evaluate && field.value}
                            disabled={!evaluate}
                            onChange={({ checked }) => field.onChange(checked)}
                        />
                    )}
                />
                <p className={classes.help}>
                    {i18n.t(
                        'Pause after the dataset is built; someone checks the values CHAP stored and continues or stops.'
                    )}
                </p>
            </FormSection>

            <FormSection num={4} title={i18n.t('Notify people')}>
                <p className={classes.help}>
                    {i18n.t(
                        'Modellers get a DHIS2 message when the data waits for review, when the evaluations are ready, and after each prediction.'
                    )}
                </p>
                <RecipientsFields name="stages.modellers" />
                <p className={classes.help}>
                    {i18n.t('Told when any pipeline of the workflow fails:')}
                </p>
                <RecipientsFields name="stages.onFailure" />
            </FormSection>

            <ButtonStrip>
                <Button onClick={onBack}>{i18n.t('Back')}</Button>
                <Button primary onClick={next}>
                    {evaluate
                        ? i18n.t('Next: evaluation')
                        : i18n.t('Next: review')}
                </Button>
            </ButtonStrip>
        </div>
    )
}
