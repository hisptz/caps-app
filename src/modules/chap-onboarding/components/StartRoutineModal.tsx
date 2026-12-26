import { useAlert, useDataEngine } from '@dhis2/app-runtime'
import i18n from '@dhis2/d2-i18n'
import {
    Button,
    ButtonStrip,
    Checkbox,
    InputField,
    Modal,
    ModalActions,
    ModalContent,
    ModalTitle,
    NoticeBox,
    Radio,
} from '@dhis2/ui'
import React, { useState } from 'react'
import { defaultPredictionCron } from '../utils/onboardingRun'
import { CapsApiError } from '@/capsApi/client'
import { useRunWorkflow } from '@/modules/workflows/hooks/useRunWorkflow'
import { useTemplateMutations } from '@/modules/workflows/hooks/useWorkflows'
import type {
    Evaluation,
    OnboardingParams,
    WorkflowTemplateSetup,
} from '@/shared/types/caps'

type Props = {
    workflowId: string
    params: OnboardingParams
    /** This workflow's evaluations that have a prediction setup in CHAP */
    evaluations: Evaluation[]
    onClose: () => void
}

const toCount = (value: string | undefined) =>
    value === undefined || value === '' ? Number.NaN : Number(value)

/** Switch an onboarding workflow to routine predictions with the setup made from the chosen evaluation. */
export function StartRoutineModal({
    workflowId,
    params,
    evaluations,
    onClose,
}: Props): React.ReactElement {
    const engine = useDataEngine()
    const { show } = useAlert(
        ({ message }) => message,
        ({ type }) => ({ ...type, duration: 6000 })
    )
    const { updateSetupMutation } = useTemplateMutations(engine)
    const { run } = useRunWorkflow()
    const [evaluationId, setEvaluationId] = useState<number | undefined>(
        evaluations[0]?.id
    )
    const [cronExpr, setCronExpr] = useState(
        defaultPredictionCron(params.periodType)
    )
    const [periodsAhead, setPeriodsAhead] = useState('3')
    const [recentPeriods, setRecentPeriods] = useState('3')
    const [runNow, setRunNow] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [edited, setEdited] = useState<
        WorkflowTemplateSetup['editedPipelines'] | null
    >(null)

    const chosen = evaluations.find((e) => e.id === evaluationId)
    const ahead = toCount(periodsAhead)
    const recent = toCount(recentPeriods)
    const valid =
        chosen?.predictionSetupId != null &&
        Number.isInteger(ahead) &&
        ahead >= 1 &&
        Number.isInteger(recent) &&
        recent >= 1 &&
        cronExpr.trim().split(/\s+/).length === 5

    const submit = (force: boolean) => {
        if (!valid || chosen?.predictionSetupId == null) {
            return
        }
        setError(null)
        setEdited(null)
        updateSetupMutation.mutate(
            {
                id: workflowId,
                body: {
                    params: {
                        ...params,
                        prediction: {
                            predictionSetupId: chosen.predictionSetupId,
                            periodsAhead: ahead,
                            recentPeriods: recent,
                            cronExpr: cronExpr.trim(),
                        },
                    },
                    force,
                },
            },
            {
                onSuccess: () => {
                    show({
                        message: i18n.t('Routine predictions are on'),
                        type: { success: true },
                    })
                    if (runNow) {
                        run(workflowId)
                    }
                    onClose()
                },
                onError: (err) => {
                    const body =
                        err instanceof CapsApiError &&
                        typeof err.body === 'object'
                            ? (err.body as {
                                  code?: string
                                  details?: {
                                      errors?: Array<{ message: string }>
                                      editedPipelines?: WorkflowTemplateSetup['editedPipelines']
                                  }
                              })
                            : undefined
                    if (
                        body?.code === 'template_edited' &&
                        body.details?.editedPipelines
                    ) {
                        setEdited(body.details.editedPipelines)
                        return
                    }
                    setError(
                        body?.details?.errors?.length
                            ? body.details.errors
                                  .map((e) => e.message)
                                  .join(' ')
                            : err instanceof Error
                              ? err.message
                              : i18n.t('Could not start routine predictions')
                    )
                },
            }
        )
    }

    const pending = updateSetupMutation.isPending

    return (
        <Modal position="middle" onClose={onClose}>
            <ModalTitle>{i18n.t('Start routine predictions')}</ModalTitle>
            <ModalContent>
                <p>
                    {i18n.t(
                        'CAPS keeps fetching climate and disease data for recent periods and runs the prediction setup on schedule. The dataset and evaluation pipelines are retired from this workflow.'
                    )}
                </p>
                <h4>{i18n.t('Prediction setup')}</h4>
                {evaluations.map((evaluation) => (
                    <Radio
                        key={evaluation.id}
                        name="evaluation"
                        value={String(evaluation.id)}
                        label={i18n.t(
                            '{{setup}} — {{model}} (evaluation {{id}})',
                            {
                                setup:
                                    evaluation.predictionSetupName ??
                                    i18n.t('Setup {{id}}', {
                                        id: evaluation.predictionSetupId,
                                    }),
                                model: evaluation.modelDisplayName,
                                id: evaluation.id,
                            }
                        )}
                        checked={evaluationId === evaluation.id}
                        onChange={() => setEvaluationId(evaluation.id)}
                    />
                ))}
                <InputField
                    label={i18n.t('Schedule (cron)')}
                    helpText={i18n.t(
                        'Defaults to a few days after each period ends, once its data is in.'
                    )}
                    value={cronExpr}
                    onChange={({ value }) => setCronExpr(value ?? '')}
                />
                <InputField
                    type="number"
                    min="1"
                    label={i18n.t('Recent periods to fetch each run')}
                    value={recentPeriods}
                    onChange={({ value }) => setRecentPeriods(value ?? '')}
                />
                <InputField
                    type="number"
                    min="1"
                    label={i18n.t('Periods ahead to predict')}
                    value={periodsAhead}
                    onChange={({ value }) => setPeriodsAhead(value ?? '')}
                />
                <Checkbox
                    label={i18n.t('Run a prediction now')}
                    checked={runNow}
                    onChange={({ checked }) => setRunNow(checked)}
                />
                {error && (
                    <NoticeBox error title={i18n.t('Not saved')}>
                        {error}
                    </NoticeBox>
                )}
                {edited && (
                    <NoticeBox
                        warning
                        title={i18n.t('Pipelines changed by hand')}
                    >
                        <p>
                            {i18n.t('Saving replaces the steps of {{names}}.', {
                                names: edited.map((p) => p.name).join(', '),
                            })}
                        </p>
                        <Button
                            small
                            destructive
                            loading={pending}
                            onClick={() => submit(true)}
                        >
                            {i18n.t('Replace their changes')}
                        </Button>
                    </NoticeBox>
                )}
            </ModalContent>
            <ModalActions>
                <ButtonStrip end>
                    <Button onClick={onClose}>{i18n.t('Cancel')}</Button>
                    <Button
                        primary
                        loading={pending}
                        disabled={!valid}
                        onClick={() => submit(false)}
                    >
                        {i18n.t('Start routine predictions')}
                    </Button>
                </ButtonStrip>
            </ModalActions>
        </Modal>
    )
}
