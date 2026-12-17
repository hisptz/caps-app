import { useAlert, useDataEngine } from '@dhis2/app-runtime'
import i18n from '@dhis2/d2-i18n'
import {
    Button,
    ButtonStrip,
    IconAdd16,
    IconLock16,
    InputField,
    Modal,
    ModalActions,
    ModalContent,
    ModalTitle,
    NoticeBox,
    SingleSelectField,
    SingleSelectOption,
    SwitchField,
    TextAreaField,
} from '@dhis2/ui'
import { zodResolver } from '@hookform/resolvers/zod'
import React, { useEffect, useMemo } from 'react'
import {
    Controller,
    FormProvider,
    useFieldArray,
    useForm,
    useFormContext,
    useWatch,
} from 'react-hook-form'
import classes from './Workflows.module.css'
import { useHandlersQuery } from '@/modules/handlers/hooks/useHandlersQuery'
import { ConnectorConditionRow } from '@/modules/pipeline-connectors/components/ConnectorConditionRow'
import design from '@/modules/pipeline-connectors/components/ConnectorDesign.module.css'
import { ConnectorPreview } from '@/modules/pipeline-connectors/components/ConnectorPreview'
import { NO_ESCAPE } from '@/modules/pipeline-connectors/utils/connectorLabels'
import { rowsArePickable } from '@/modules/pipeline-connectors/utils/stepOutputs'
import { useMergeMutations } from '@/modules/workflows/hooks/useWorkflows'
import {
    defaultMergeFormValues,
    mergeFormSchema,
    mergeFormValuesToCreateBody,
    mergeFormValuesToUpdateBody,
    mergeToFormValues,
    type MergeFormValues,
} from '@/modules/workflows/schemas/mergeFormSchema'
import {
    FormSection,
    formSectionGrids,
    RadioCardGroup,
    SegmentedControl,
} from '@/shared/components/ui/FormPrimitives'
import type {
    PipelineMerge,
    PipelineStep,
    WorkflowDetail,
} from '@/shared/types/caps'

type Props = {
    open: boolean
    workflow: WorkflowDetail
    /** Edit this merge; create a new one when absent */
    merge?: PipelineMerge | null
    /** Preselected pipelines to wait for, e.g. from the diagram */
    initialSourceIds?: string[]
    /** Preselected pipeline to start */
    initialTargetId?: string
    /** Name typed before switching here from the other connector form */
    initialName?: string
    onClose: () => void
}

const FORM_ID = 'merge-form'

/** Steps of the chosen sources, in order, each labelled with its pipeline. */
function sourceSteps(
    workflow: WorkflowDetail,
    sourceIds: string[]
): { steps: PipelineStep[]; labels: Map<string, string> } {
    const steps: PipelineStep[] = []
    const labels = new Map<string, string>()
    for (const id of sourceIds) {
        const pipeline = workflow.pipelines.find((p) => p.id === id)
        pipeline?.steps.forEach((step, index) => {
            steps.push(step)
            labels.set(
                step.id,
                i18n.t('{{pipeline}} › Step {{number}}: {{name}}', {
                    nsSeparator: '~~',
                    pipeline: pipeline.name,
                    number: index + 1,
                    name: step.name,
                    interpolation: NO_ESCAPE,
                })
            )
        })
    }
    return { steps, labels }
}

export function MergeModal({
    open,
    workflow,
    merge,
    initialSourceIds,
    initialTargetId,
    initialName,
    onClose,
}: Props): React.ReactElement | null {
    const engine = useDataEngine()
    const { data: handlers = [] } = useHandlersQuery(engine)
    const { createMergeMutation, updateMergeMutation } =
        useMergeMutations(engine)
    const { show } = useAlert(
        ({ message }) => message,
        ({ type }) => ({ ...type, duration: 3000 })
    )
    const form = useForm<MergeFormValues>({
        resolver: zodResolver(mergeFormSchema),
        defaultValues: defaultMergeFormValues,
        mode: 'onBlur',
    })
    const conditions = useFieldArray({
        control: form.control,
        name: 'ruleConditions',
    })
    const sourceIds = useWatch({
        control: form.control,
        name: 'sourcePipelineIds',
    })
    const ruleMode = useWatch({ control: form.control, name: 'ruleMode' })
    const targetId = useWatch({
        control: form.control,
        name: 'targetPipelineId',
    })
    const triggerRule = useWatch({ control: form.control, name: 'triggerRule' })
    const { steps, labels } = useMemo(
        () => sourceSteps(workflow, (sourceIds ?? []).filter(Boolean)),
        [workflow, sourceIds]
    )
    const isEdit = Boolean(merge)
    const rootError = form.formState.errors.root?.message
    const conditionsError =
        form.formState.errors.ruleConditions?.root?.message ??
        form.formState.errors.ruleConditions?.message

    useEffect(() => {
        if (!open) {
            return
        }
        if (merge) {
            const all = sourceSteps(
                workflow,
                merge.sources.map((s) => s.pipelineId)
            ).steps
            form.reset(
                mergeToFormValues(merge, (rows) =>
                    rowsArePickable(rows, all, handlers)
                )
            )
        } else {
            // Always at least two rows to fill in
            const ids = [...(initialSourceIds ?? [])]
            while (ids.length < 2) {
                ids.push('')
            }
            form.reset({
                ...defaultMergeFormValues,
                name: initialName ?? '',
                sourcePipelineIds: ids,
                targetPipelineId:
                    initialTargetId && !ids.includes(initialTargetId)
                        ? initialTargetId
                        : '',
            })
        }
        form.clearErrors()
        // Not on `handlers`: they load once, and resetting when they arrive would drop edits
    }, [
        open,
        merge,
        workflow,
        initialSourceIds,
        initialTargetId,
        initialName,
        form,
    ])

    if (!open) {
        return null
    }

    const onError = (err: unknown) =>
        form.setError('root', {
            type: 'server',
            message:
                err instanceof Error
                    ? err.message
                    : i18n.t('Could not save the connector. Try again.'),
        })
    const onSuccess = () => {
        show({
            message: isEdit
                ? i18n.t('Connector updated')
                : i18n.t('Connector created'),
            type: { success: true },
        })
        onClose()
    }

    function onSubmit(values: MergeFormValues) {
        if (merge) {
            updateMergeMutation.mutate(
                { id: merge.id, body: mergeFormValuesToUpdateBody(values) },
                { onSuccess, onError }
            )
        } else {
            createMergeMutation.mutate(
                mergeFormValuesToCreateBody(values, workflow.id),
                { onSuccess, onError }
            )
        }
    }

    const members = workflow.pipelines
    const nameOf = (id: string) => members.find((p) => p.id === id)?.name
    const targetName =
        nameOf(targetId ?? '') ?? i18n.t('the pipeline', { nsSeparator: '~~' })
    const sourceErrors = form.formState.errors.sourcePipelineIds

    return (
        <Modal large onClose={onClose} position="middle">
            <ModalTitle>
                {isEdit ? i18n.t('Edit connector') : i18n.t('Add connector')}
            </ModalTitle>
            <ModalContent>
                <p className={design.subtitle}>
                    {i18n.t(
                        'Starts one pipeline once the pipelines you list below have finished.'
                    )}
                </p>
                <FormProvider {...form}>
                    <form
                        id={FORM_ID}
                        className={classes.modalBody}
                        onSubmit={form.handleSubmit(onSubmit)}
                        noValidate
                    >
                        {rootError && (
                            <NoticeBox
                                error
                                title={i18n.t('Could not save the connector')}
                            >
                                {rootError}
                            </NoticeBox>
                        )}
                        <FormSection num={1} title={i18n.t('Identification')}>
                            <Controller
                                name="name"
                                control={form.control}
                                render={({ field, fieldState }) => (
                                    <InputField
                                        label={i18n.t('Name')}
                                        required
                                        placeholder={i18n.t(
                                            'e.g. Climate and disease data ready'
                                        )}
                                        value={field.value}
                                        onChange={({ value }) =>
                                            field.onChange(value ?? '')
                                        }
                                        onBlur={field.onBlur}
                                        error={Boolean(fieldState.error)}
                                        validationText={
                                            fieldState.error?.message
                                        }
                                    />
                                )}
                            />
                            <Controller
                                name="description"
                                control={form.control}
                                render={({ field }) => (
                                    <TextAreaField
                                        label={i18n.t('Description')}
                                        value={field.value ?? ''}
                                        onChange={({ value }) =>
                                            field.onChange(value ?? '')
                                        }
                                        rows={2}
                                    />
                                )}
                            />
                        </FormSection>

                        <FormSection
                            num={2}
                            title={i18n.t('Start')}
                            description={i18n.t(
                                'Which pipelines feed this connector, and what they start'
                            )}
                        >
                            <Controller
                                name="sourcePipelineIds"
                                control={form.control}
                                render={({ field }) => {
                                    const ids = field.value ?? []
                                    const setAt = (index: number, id: string) =>
                                        field.onChange(
                                            ids.map((old, i) =>
                                                i === index ? id : old
                                            )
                                        )
                                    return (
                                        <div className={design.sources}>
                                            {ids.map((id, index) => {
                                                const rowError = Array.isArray(
                                                    sourceErrors
                                                )
                                                    ? sourceErrors[index]
                                                          ?.message
                                                    : undefined
                                                return (
                                                    <div
                                                        key={index}
                                                        className={
                                                            design.source
                                                        }
                                                    >
                                                        <div
                                                            className={
                                                                design.sourceHead
                                                            }
                                                        >
                                                            {i18n.t(
                                                                'Source {{number}}',
                                                                {
                                                                    number:
                                                                        index +
                                                                        1,
                                                                }
                                                            )}
                                                            {ids.length > 2 && (
                                                                <Button
                                                                    small
                                                                    onClick={() =>
                                                                        field.onChange(
                                                                            ids.filter(
                                                                                (
                                                                                    _,
                                                                                    i
                                                                                ) =>
                                                                                    i !==
                                                                                    index
                                                                            )
                                                                        )
                                                                    }
                                                                >
                                                                    {i18n.t(
                                                                        'Remove'
                                                                    )}
                                                                </Button>
                                                            )}
                                                        </div>
                                                        <div
                                                            className={
                                                                design.sourceBody
                                                            }
                                                        >
                                                            <SingleSelectField
                                                                label={i18n.t(
                                                                    'From pipeline'
                                                                )}
                                                                required
                                                                filterable
                                                                noMatchText={i18n.t(
                                                                    'No pipelines match'
                                                                )}
                                                                selected={
                                                                    members.some(
                                                                        (p) =>
                                                                            p.id ===
                                                                            id
                                                                    )
                                                                        ? id
                                                                        : undefined
                                                                }
                                                                onChange={({
                                                                    selected,
                                                                }) =>
                                                                    setAt(
                                                                        index,
                                                                        selected ??
                                                                            ''
                                                                    )
                                                                }
                                                                error={Boolean(
                                                                    rowError
                                                                )}
                                                                validationText={
                                                                    rowError
                                                                }
                                                            >
                                                                {members
                                                                    .filter(
                                                                        (p) =>
                                                                            p.id ===
                                                                                id ||
                                                                            (p.id !==
                                                                                targetId &&
                                                                                !ids.includes(
                                                                                    p.id
                                                                                ))
                                                                    )
                                                                    .map(
                                                                        (p) => (
                                                                            <SingleSelectOption
                                                                                key={
                                                                                    p.id
                                                                                }
                                                                                value={
                                                                                    p.id
                                                                                }
                                                                                label={
                                                                                    p.name
                                                                                }
                                                                            />
                                                                        )
                                                                    )}
                                                            </SingleSelectField>
                                                            <span
                                                                className={
                                                                    design.sourceArrow
                                                                }
                                                                aria-hidden
                                                            >
                                                                →
                                                            </span>
                                                            {index === 0 ? (
                                                                <TargetSelect
                                                                    members={
                                                                        members
                                                                    }
                                                                    sourceIds={
                                                                        ids
                                                                    }
                                                                />
                                                            ) : (
                                                                <div
                                                                    className={
                                                                        design.fixedTarget
                                                                    }
                                                                >
                                                                    <span
                                                                        className={
                                                                            design.fixedLabel
                                                                        }
                                                                    >
                                                                        {i18n.t(
                                                                            'To pipeline'
                                                                        )}
                                                                    </span>
                                                                    <span
                                                                        className={
                                                                            design.fixedValue
                                                                        }
                                                                    >
                                                                        <IconLock16 />
                                                                        {nameOf(
                                                                            targetId ??
                                                                                ''
                                                                        ) ??
                                                                            '—'}
                                                                    </span>
                                                                    <span
                                                                        className={
                                                                            design.fixedHelp
                                                                        }
                                                                    >
                                                                        {i18n.t(
                                                                            'Fixed to the destination in source 1. A connector always ends at one pipeline.'
                                                                        )}
                                                                    </span>
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>
                                                )
                                            })}
                                            <button
                                                type="button"
                                                className={design.addSource}
                                                onClick={() =>
                                                    field.onChange([...ids, ''])
                                                }
                                            >
                                                <IconAdd16 />
                                                {i18n.t(
                                                    'Add another source pipeline'
                                                )}
                                            </button>
                                            {!Array.isArray(sourceErrors) &&
                                                sourceErrors?.message && (
                                                    <p
                                                        className={
                                                            design.errorText
                                                        }
                                                    >
                                                        {sourceErrors.message}
                                                    </p>
                                                )}
                                        </div>
                                    )
                                }}
                            />

                            <div>
                                <span className={design.fieldLabel}>
                                    {i18n.t('Start “{{name}}” when', {
                                        name: targetName,
                                        interpolation: NO_ESCAPE,
                                    })}
                                </span>
                                <RadioCardGroup
                                    name="merge-gate"
                                    value="every"
                                    columns={2}
                                    onChange={() => undefined}
                                    options={[
                                        {
                                            value: 'every',
                                            title: i18n.t(
                                                'Every source pipeline has finished as chosen'
                                            ),
                                            description: i18n.t(
                                                'It waits until all of them are done. Use this when it needs the data from each one.'
                                            ),
                                        },
                                        {
                                            value: 'any',
                                            title: i18n.t(
                                                'Any one of them has finished as chosen'
                                            ),
                                            description: i18n.t(
                                                'It starts with the first one to finish. Needs an engine update.'
                                            ),
                                            disabled: true,
                                        },
                                    ]}
                                />
                            </div>

                            <div className={formSectionGrids.grid2}>
                                <Controller
                                    name="triggerRule"
                                    control={form.control}
                                    render={({ field }) => (
                                        <div>
                                            <span className={design.fieldLabel}>
                                                {i18n.t(
                                                    'A source counts as finished when it'
                                                )}
                                            </span>
                                            <SegmentedControl
                                                name="merge-trigger-rule"
                                                aria-label={i18n.t(
                                                    'A source counts as finished when it'
                                                )}
                                                value={field.value}
                                                onChange={field.onChange}
                                                options={[
                                                    {
                                                        value: 'ALL_SUCCEEDED',
                                                        label: i18n.t(
                                                            'Succeeds'
                                                        ),
                                                    },
                                                    {
                                                        value: 'ALL_DONE',
                                                        label: i18n.t(
                                                            'Either way'
                                                        ),
                                                    },
                                                ]}
                                            />
                                        </div>
                                    )}
                                />
                                <Controller
                                    name="timeoutHours"
                                    control={form.control}
                                    render={({ field, fieldState }) => (
                                        <InputField
                                            label={i18n.t('Time limit (hours)')}
                                            type="number"
                                            min="1"
                                            value={field.value}
                                            onChange={({ value }) =>
                                                field.onChange(value ?? '')
                                            }
                                            onBlur={field.onBlur}
                                            error={Boolean(fieldState.error)}
                                            validationText={
                                                fieldState.error?.message ??
                                                i18n.t(
                                                    'Counted from the first source to finish; then it stops and says which one is missing.'
                                                )
                                            }
                                        />
                                    )}
                                />
                            </div>

                            <ConnectorPreview
                                shape={{
                                    kind: 'waitForSeveral',
                                    sources: (sourceIds ?? [])
                                        .map(nameOf)
                                        .filter(
                                            (name): name is string =>
                                                name !== undefined
                                        ),
                                    target: nameOf(targetId ?? ''),
                                    rule: triggerRule,
                                }}
                            />
                        </FormSection>

                        <FormSection
                            num={3}
                            title={i18n.t('Condition (optional)')}
                            description={i18n.t(
                                'Checks a value before the pipeline starts'
                            )}
                        >
                            <Controller
                                name="ruleMode"
                                control={form.control}
                                render={({ field }) => (
                                    <SegmentedControl
                                        name="merge-rule-mode"
                                        aria-label={i18n.t('Condition')}
                                        value={field.value}
                                        onChange={(next) => {
                                            if (
                                                next === 'conditions' &&
                                                conditions.fields.length === 0
                                            ) {
                                                conditions.append({
                                                    path: '',
                                                    operator: 'gt',
                                                    value: '0',
                                                })
                                            }
                                            field.onChange(next)
                                        }}
                                        options={[
                                            {
                                                value: 'always',
                                                label: i18n.t('Always start'),
                                            },
                                            {
                                                value: 'conditions',
                                                label: i18n.t('Only if…'),
                                            },
                                        ]}
                                    />
                                )}
                            />
                            {ruleMode === 'conditions' &&
                                (steps.length === 0 ? (
                                    <p className={classes.help}>
                                        {i18n.t(
                                            'Choose the pipelines to wait for first; their step results can be checked here.'
                                        )}
                                    </p>
                                ) : (
                                    <>
                                        {conditions.fields.map((row, index) => (
                                            <ConnectorConditionRow
                                                key={row.id}
                                                index={index}
                                                steps={steps}
                                                handlers={handlers}
                                                labelStep={(step, i) =>
                                                    labels.get(step.id) ??
                                                    String(i + 1)
                                                }
                                                onRemove={() =>
                                                    conditions.remove(index)
                                                }
                                            />
                                        ))}
                                        <div>
                                            <Button
                                                small
                                                icon={<IconAdd16 />}
                                                onClick={() =>
                                                    conditions.append({
                                                        path: '',
                                                        operator: 'gt',
                                                        value: '0',
                                                    })
                                                }
                                            >
                                                {i18n.t('Add condition')}
                                            </Button>
                                        </div>
                                    </>
                                ))}
                            {ruleMode === 'conditions' && conditionsError && (
                                <NoticeBox error>{conditionsError}</NoticeBox>
                            )}
                            {ruleMode === 'json' && (
                                <NoticeBox
                                    warning
                                    title={i18n.t(
                                        'This rule was written outside the app'
                                    )}
                                >
                                    {i18n.t(
                                        'It is kept as it is when you save. Choosing Always start or Only if… replaces it.'
                                    )}
                                </NoticeBox>
                            )}
                        </FormSection>

                        <Controller
                            name="isActive"
                            control={form.control}
                            render={({ field }) => (
                                <SwitchField
                                    checked={field.value}
                                    onChange={({ checked }) =>
                                        field.onChange(checked)
                                    }
                                    label={
                                        field.value
                                            ? i18n.t('Active')
                                            : i18n.t(
                                                  'Off (never starts anything)'
                                              )
                                    }
                                />
                            )}
                        />
                    </form>
                </FormProvider>
            </ModalContent>
            <ModalActions>
                <ButtonStrip end>
                    <Button type="button" onClick={onClose}>
                        {i18n.t('Cancel')}
                    </Button>
                    <Button
                        primary
                        type="submit"
                        form={FORM_ID}
                        icon={isEdit ? undefined : <IconAdd16 />}
                        loading={
                            createMergeMutation.isPending ||
                            updateMergeMutation.isPending
                        }
                    >
                        {isEdit
                            ? i18n.t('Save changes')
                            : i18n.t('Add connector')}
                    </Button>
                </ButtonStrip>
            </ModalActions>
        </Modal>
    )
}

/** The pipeline the connector starts, picked on the first source row. */
function TargetSelect({
    members,
    sourceIds,
}: {
    members: WorkflowDetail['pipelines']
    sourceIds: string[]
}): React.ReactElement {
    const { control } = useFormContext<MergeFormValues>()
    return (
        <Controller
            name="targetPipelineId"
            control={control}
            render={({ field, fieldState }) => (
                <SingleSelectField
                    label={i18n.t('To pipeline')}
                    filterable
                    noMatchText={i18n.t('No pipelines match')}
                    required
                    selected={
                        members.some((p) => p.id === field.value)
                            ? field.value
                            : undefined
                    }
                    onChange={({ selected }) => field.onChange(selected ?? '')}
                    error={Boolean(fieldState.error)}
                    validationText={fieldState.error?.message}
                >
                    {members
                        .filter((p) => !sourceIds.includes(p.id))
                        .map((p) => (
                            <SingleSelectOption
                                key={p.id}
                                value={p.id}
                                label={p.name}
                            />
                        ))}
                </SingleSelectField>
            )}
        />
    )
}
