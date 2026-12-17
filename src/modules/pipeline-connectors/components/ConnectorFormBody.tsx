import i18n from '@dhis2/d2-i18n'
import {
    Button,
    IconAdd16,
    InputField,
    SingleSelectField,
    SingleSelectOption,
    SwitchField,
    NoticeBox,
} from '@dhis2/ui'
import React from 'react'
import {
    Controller,
    useFieldArray,
    useFormContext,
    useWatch,
} from 'react-hook-form'
import { ConnectorConditionRow } from './ConnectorConditionRow'
import design from './ConnectorDesign.module.css'
import classes from './ConnectorModal.module.css'
import { ConnectorPreview } from './ConnectorPreview'
import { ConnectorTypeCards } from './ConnectorTypeCards'
import type { HandlerDescriptor } from '@/capsApi/types'
import type { ConnectorFormValues } from '@/modules/pipeline-connectors/schemas/connectorFormSchema'
import { NO_ESCAPE } from '@/modules/pipeline-connectors/utils/connectorLabels'
import { stepOutputFields } from '@/modules/pipeline-connectors/utils/stepOutputs'
import {
    FormSection,
    formSectionGrids,
    SegmentedControl,
} from '@/shared/components/ui/FormPrimitives'
import type { PipelineRef, PipelineStep } from '@/shared/types/caps'

/** A pipeline the connector could start; `blockedBy` greys it out with the reason */
export type ConnectorTargetOption = PipelineRef & { blockedBy?: string }

type Props = {
    sourceName: string
    targetOptions: ConnectorTargetOption[]
    targetOptionsLoading: boolean
    sourceSteps: PipelineStep[]
    handlers: HandlerDescriptor[]
    isEdit?: boolean
    onChooseWaitForSeveral?: () => void
}

const ON_OPTIONS = [
    { value: 'COMPLETED' as const, label: () => i18n.t('Succeeds') },
    { value: 'FAILED' as const, label: () => i18n.t('Fails') },
    { value: 'FINISHED' as const, label: () => i18n.t('Either way') },
]

const needsEngine = () => i18n.t('Needs an engine update')

function pipelineOptionLabel(pipeline: ConnectorTargetOption): string {
    if (pipeline.blockedBy) {
        return i18n.t('{{name}} (in workflow “{{workflow}}”)', {
            name: pipeline.name,
            workflow: pipeline.blockedBy,
            interpolation: NO_ESCAPE,
        })
    }
    return pipeline.isActive === false
        ? i18n.t('{{name}} (inactive)', {
              name: pipeline.name,
              interpolation: NO_ESCAPE,
          })
        : pipeline.name
}

export function ConnectorFormBody({
    sourceName,
    targetOptions,
    targetOptionsLoading,
    sourceSteps,
    handlers,
    isEdit = false,
    onChooseWaitForSeveral,
}: Props): React.ReactElement {
    const { control, getValues, setValue, formState } =
        useFormContext<ConnectorFormValues>()
    const conditions = useFieldArray({ control, name: 'ruleConditions' })
    const kind = useWatch({ control, name: 'kind' })
    const ruleMode = useWatch({ control, name: 'ruleMode' })
    const targetPipelineId = useWatch({ control, name: 'targetPipelineId' })
    const otherwisePipelineId = useWatch({
        control,
        name: 'otherwisePipelineId',
    })

    const startStepChecks = () => {
        if (conditions.fields.length === 0) {
            conditions.append({ path: '', operator: 'gt', value: '0' })
        }
        setValue('ruleMode', 'conditions', { shouldValidate: false })
    }

    const switchKind = (next: ConnectorFormValues['kind']) => {
        setValue('kind', next, { shouldValidate: false })
        if (next === 'decision') {
            if (getValues('ruleMode') === 'always') {
                startStepChecks()
            }
            return
        }
        setValue('ruleMode', 'always', { shouldValidate: false })
        setValue('ruleConditions', [], { shouldValidate: false })
        setValue('otherwisePipelineId', '', { shouldValidate: false })
    }

    // Until the handler list loads, assume there is something to check
    const hasCheckableSteps =
        handlers.length === 0 ||
        sourceSteps.some(
            (_, i) =>
                (stepOutputFields(sourceSteps, i, handlers) ?? []).length > 0
        )

    const conditionsError =
        formState.errors.ruleConditions?.root?.message ??
        formState.errors.ruleConditions?.message

    const nameOf = (id: string) => targetOptions.find((p) => p.id === id)?.name

    const pipelineSelect = (
        name: 'targetPipelineId' | 'otherwisePipelineId',
        label: string,
        options: {
            required?: boolean
            exclude?: string
            help?: string
        } = {}
    ) => (
        <Controller
            name={name}
            control={control}
            render={({ field, fieldState }) => (
                <SingleSelectField
                    label={label}
                    required={options.required}
                    placeholder={
                        options.required ? undefined : i18n.t('Nothing')
                    }
                    clearable={!options.required}
                    clearText={i18n.t('Clear')}
                    filterable
                    noMatchText={i18n.t('No pipelines match')}
                    loading={targetOptionsLoading}
                    selected={
                        targetOptions.some((p) => p.id === field.value)
                            ? field.value
                            : undefined
                    }
                    onChange={({ selected }) => field.onChange(selected ?? '')}
                    error={Boolean(fieldState.error)}
                    validationText={fieldState.error?.message ?? options.help}
                >
                    {targetOptions
                        .filter((p) => p.id !== options.exclude)
                        .map((pipeline) => (
                            <SingleSelectOption
                                key={pipeline.id}
                                value={pipeline.id}
                                label={pipelineOptionLabel(pipeline)}
                                disabled={Boolean(pipeline.blockedBy)}
                            />
                        ))}
                </SingleSelectField>
            )}
        />
    )

    return (
        <>
            <FormSection num={1} title={i18n.t('Identification')}>
                <div className={formSectionGrids.grid2}>
                    <Controller
                        name="name"
                        control={control}
                        render={({ field, fieldState }) => (
                            <InputField
                                label={i18n.t('Name')}
                                required
                                placeholder={i18n.t(
                                    'e.g. Check data before analytics'
                                )}
                                value={field.value}
                                onChange={({ value }) =>
                                    field.onChange(value ?? '')
                                }
                                onBlur={field.onBlur}
                                error={Boolean(fieldState.error)}
                                validationText={fieldState.error?.message}
                            />
                        )}
                    />
                    <Controller
                        name="description"
                        control={control}
                        render={({ field }) => (
                            <InputField
                                label={i18n.t('Description')}
                                value={field.value ?? ''}
                                onChange={({ value }) =>
                                    field.onChange(value ?? '')
                                }
                            />
                        )}
                    />
                </div>
            </FormSection>

            <FormSection
                num={2}
                title={i18n.t('Connector type')}
                description={i18n.t('How the next pipelines start')}
            >
                <ConnectorTypeCards
                    value={kind}
                    onChange={(type) => {
                        if (type === 'waitForSeveral') {
                            onChooseWaitForSeveral?.()
                        } else if (type === 'sequence' || type === 'decision') {
                            switchKind(type)
                        }
                    }}
                    unavailable={{
                        parallel: needsEngine(),
                        ...(isEdit || !onChooseWaitForSeveral
                            ? {
                                  waitForSeveral: i18n.t(
                                      'Add it as a new connector'
                                  ),
                              }
                            : {}),
                    }}
                />
                <div className={formSectionGrids.grid2}>
                    <Controller
                        name="on"
                        control={control}
                        render={({ field }) => (
                            <div>
                                <span className={classes.fieldLabel}>
                                    {i18n.t(
                                        'Run this connector when “{{name}}”',
                                        {
                                            name: sourceName,
                                            interpolation: NO_ESCAPE,
                                        }
                                    )}
                                </span>
                                <SegmentedControl
                                    name="connector-on"
                                    aria-label={i18n.t(
                                        'Run this connector when the pipeline'
                                    )}
                                    value={field.value}
                                    onChange={field.onChange}
                                    options={ON_OPTIONS.map((o) => ({
                                        value: o.value,
                                        label: o.label(),
                                    }))}
                                />
                            </div>
                        )}
                    />
                    <Controller
                        name="delayMinutes"
                        control={control}
                        render={({ field, fieldState }) => (
                            <InputField
                                label={i18n.t('Wait first (minutes)')}
                                type="number"
                                min="0"
                                value={field.value}
                                onChange={({ value }) =>
                                    field.onChange(value ?? '')
                                }
                                onBlur={field.onBlur}
                                error={Boolean(fieldState.error)}
                                validationText={
                                    fieldState.error?.message ??
                                    i18n.t('0 = start right away')
                                }
                            />
                        )}
                    />
                </div>
            </FormSection>

            {kind === 'sequence' && (
                <FormSection
                    num={3}
                    title={i18n.t('Start')}
                    description={i18n.t('The pipeline that runs next')}
                >
                    {pipelineSelect('targetPipelineId', i18n.t('Then start'), {
                        required: true,
                    })}
                </FormSection>
            )}

            {kind === 'decision' && (
                <>
                    <FormSection
                        num={3}
                        title={i18n.t('Condition')}
                        description={i18n.t('The question that picks the path')}
                    >
                        <div>
                            <span className={classes.fieldLabel}>
                                {i18n.t('Check')}
                            </span>
                            <SegmentedControl
                                name="connector-check"
                                aria-label={i18n.t('What to check')}
                                value="step"
                                onChange={() => undefined}
                                options={[
                                    {
                                        value: 'dhis2',
                                        label: i18n.t(
                                            'Data available in DHIS2'
                                        ),
                                        disabled: true,
                                    },
                                    {
                                        value: 'step',
                                        label: i18n.t(
                                            'Count reported by a step'
                                        ),
                                    },
                                ]}
                            />
                            <p className={classes.help}>
                                {i18n.t(
                                    'Checking DHIS2 directly needs an engine update. Until then, add a Data check step to “{{name}}” and check the count it reports.',
                                    {
                                        name: sourceName,
                                        interpolation: NO_ESCAPE,
                                    }
                                )}
                            </p>
                        </div>

                        {ruleMode === 'conditions' && !hasCheckableSteps && (
                            <NoticeBox title={i18n.t('Nothing to check')}>
                                {i18n.t(
                                    'None of this pipeline’s steps report a count to check. Add a step that does, or use a sequence.'
                                )}
                            </NoticeBox>
                        )}

                        {ruleMode === 'conditions' && hasCheckableSteps && (
                            <>
                                <p className={classes.help}>
                                    {i18n.t(
                                        'Each condition compares a count from one of this pipeline’s steps in the run that just finished with a number, e.g. “Values imported is more than 0”.'
                                    )}
                                </p>
                                {conditions.fields.length > 1 && (
                                    <Controller
                                        name="ruleMatch"
                                        control={control}
                                        render={({ field }) => (
                                            <SegmentedControl
                                                name="connector-rule-match"
                                                aria-label={i18n.t(
                                                    'How to combine conditions'
                                                )}
                                                value={field.value}
                                                onChange={field.onChange}
                                                options={[
                                                    {
                                                        value: 'all',
                                                        label: i18n.t(
                                                            'All must be true'
                                                        ),
                                                    },
                                                    {
                                                        value: 'any',
                                                        label: i18n.t(
                                                            'Any one is enough'
                                                        ),
                                                    },
                                                ]}
                                            />
                                        )}
                                    />
                                )}
                                <div className={classes.rows}>
                                    {conditions.fields.map((row, index) => (
                                        <ConnectorConditionRow
                                            key={row.id}
                                            index={index}
                                            steps={sourceSteps}
                                            handlers={handlers}
                                            onRemove={() =>
                                                conditions.remove(index)
                                            }
                                        />
                                    ))}
                                </div>
                                <div>
                                    <Button
                                        small
                                        icon={<IconAdd16 />}
                                        onClick={() =>
                                            conditions.append({
                                                path: '',
                                                operator: 'eq',
                                                value: '',
                                            })
                                        }
                                    >
                                        {i18n.t('Add condition')}
                                    </Button>
                                </div>
                            </>
                        )}

                        {ruleMode === 'json' && (
                            <NoticeBox
                                warning
                                title={i18n.t(
                                    'This rule was written outside the app'
                                )}
                            >
                                <p className={classes.help}>
                                    {i18n.t(
                                        'It is kept as it is when you save.'
                                    )}
                                </p>
                                <pre className={classes.rulePreview}>
                                    {getValues('ruleJson')}
                                </pre>
                                <Button small onClick={startStepChecks}>
                                    {i18n.t('Replace with step checks')}
                                </Button>
                            </NoticeBox>
                        )}

                        {conditionsError && (
                            <p className={classes.error}>{conditionsError}</p>
                        )}
                    </FormSection>

                    <FormSection
                        num={4}
                        title={i18n.t('Paths')}
                        description={i18n.t('Only one path runs')}
                    >
                        <div className={design.paths}>
                            <div className={`${design.path} ${design.pathYes}`}>
                                {pipelineSelect(
                                    'targetPipelineId',
                                    i18n.t('If yes, start'),
                                    { required: true }
                                )}
                            </div>
                            <div className={`${design.path} ${design.pathNo}`}>
                                {pipelineSelect(
                                    'otherwisePipelineId',
                                    i18n.t('If no, start'),
                                    {
                                        exclude: targetPipelineId,
                                        help: i18n.t(
                                            'Leave empty to start nothing'
                                        ),
                                    }
                                )}
                            </div>
                        </div>
                    </FormSection>
                </>
            )}

            <div className={design.afterSections}>
                <ConnectorPreview
                    shape={
                        kind === 'decision'
                            ? {
                                  kind: 'decision',
                                  source: sourceName,
                                  yes: nameOf(targetPipelineId),
                                  no: nameOf(otherwisePipelineId),
                              }
                            : {
                                  kind: 'sequence',
                                  source: sourceName,
                                  target: nameOf(targetPipelineId),
                              }
                    }
                />

                <Controller
                    name="isActive"
                    control={control}
                    render={({ field }) => (
                        <SwitchField
                            checked={field.value}
                            onChange={({ checked }) => field.onChange(checked)}
                            label={
                                field.value
                                    ? i18n.t('Active')
                                    : i18n.t('Off (never starts anything)')
                            }
                        />
                    )}
                />
            </div>
        </>
    )
}
