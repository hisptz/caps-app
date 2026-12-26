import { useDataEngine } from '@dhis2/app-runtime'
import i18n from '@dhis2/d2-i18n'
import { Button, NoticeBox } from '@dhis2/ui'
import { useQuery } from '@tanstack/react-query'
import React, { useState } from 'react'
import { useNavigate } from 'react-router'
import {
    backtestsOf,
    evaluatePipelineOf,
    onboardingEvaluations,
} from '../utils/onboardingRun'
import classes from './OnboardingPanel.module.css'
import { StartRoutineModal } from './StartRoutineModal'
import { listExecutions } from '@/capsApi/endpoints'
import { capsKeys } from '@/capsApi/queryKeys'
import { useExecutionDetailQuery } from '@/modules/monitoring/hooks/capsMonitoringHooks'
import {
    useWorkflowRunQuery,
    useWorkflowRunsQuery,
} from '@/modules/workflows/hooks/useWorkflows'
import { useEvaluationsQuery } from '@/shared/hooks/useEvaluationsQuery'
import type { OnboardingParams, WorkflowDetail } from '@/shared/types/caps'

type Phase = 'dataset' | 'review' | 'evaluate' | 'pick' | 'routine'

type Props = {
    workflow: WorkflowDetail
    params: OnboardingParams
}

/** Where a "Set up forecasting" workflow is, and what to do next. */
export function OnboardingPanel({
    workflow,
    params,
}: Props): React.ReactElement {
    const engine = useDataEngine()
    const navigate = useNavigate()
    const [showStart, setShowStart] = useState(false)

    const runs = useWorkflowRunsQuery(engine, workflow.id, {
        page: 1,
        pageSize: 1,
    })
    const latestRun = useWorkflowRunQuery(engine, runs.data?.items[0]?.id)
    const awaiting = latestRun.data?.waitingConnectorRuns.find(
        (r) => r.status === 'AWAITING_APPROVAL'
    )

    const evaluatePipeline = evaluatePipelineOf(workflow)
    const evaluated = useQuery({
        queryKey: [
            ...capsKeys.executions.all(),
            'onboarding-evaluate',
            evaluatePipeline?.id,
        ],
        queryFn: () =>
            listExecutions(engine, {
                pipelineId: evaluatePipeline!.id,
                status: 'COMPLETED',
                page: 1,
                pageSize: 1,
            }),
        enabled: Boolean(evaluatePipeline) && params.prediction === null,
    })
    const execution = useExecutionDetailQuery(
        engine,
        evaluated.data?.executions[0]?.id
    )
    const evaluationsQuery = useEvaluationsQuery(engine)
    const backtests = backtestsOf(execution.data)
    const allEvaluations = evaluationsQuery.data?.evaluations ?? []
    // Without CAPS evaluating, the modeller evaluates the dataset in CHAP by its name
    const ours =
        backtests.length > 0
            ? onboardingEvaluations(backtests, allEvaluations)
            : allEvaluations.filter((e) => e.datasetName === params.name)
    const withSetup = ours.filter((e) => e.predictionSetupId !== null)

    const phase: Phase = params.prediction
        ? 'routine'
        : awaiting
          ? 'review'
          : ours.length > 0
            ? 'pick'
            : latestRun.data?.status === 'RUNNING' &&
                latestRun.data.executions.some(
                    (e) => e.pipeline.id === evaluatePipeline?.id
                )
              ? 'evaluate'
              : 'dataset'

    const phases: Array<{ key: Phase; label: string }> = [
        { key: 'dataset', label: i18n.t('Build dataset') },
        ...(params.evaluation && params.reviewData
            ? [{ key: 'review' as const, label: i18n.t('Review data') }]
            : []),
        ...(params.evaluation
            ? [{ key: 'evaluate' as const, label: i18n.t('Evaluate') }]
            : []),
        { key: 'pick', label: i18n.t('Pick in CHAP') },
        { key: 'routine', label: i18n.t('Routine predictions') },
    ]
    const currentIndex = phases.findIndex((p) => p.key === phase)

    return (
        <div className={classes.panel}>
            <ol className={classes.phases}>
                {phases.map((p, index) => (
                    <li
                        key={p.key}
                        className={
                            index < currentIndex
                                ? classes.done
                                : index === currentIndex
                                  ? classes.current
                                  : undefined
                        }
                    >
                        {p.label}
                    </li>
                ))}
            </ol>

            {phase === 'review' && awaiting && (
                <NoticeBox warning title={i18n.t('Data waits for review')}>
                    <p className={classes.text}>
                        {i18n.t(
                            'The dataset is in CHAP. Check its values; the evaluations start once someone approves it.'
                        )}
                    </p>
                    <Button
                        small
                        primary
                        onClick={() =>
                            navigate(
                                `/workflows/${workflow.id}/review/${awaiting.id}?execution=${awaiting.sourceExecutionId}`
                            )
                        }
                    >
                        {i18n.t('Review data')}
                    </Button>
                </NoticeBox>
            )}
            {phase === 'pick' && (
                <NoticeBox
                    title={
                        withSetup.length > 0
                            ? i18n.t('Ready for routine predictions')
                            : i18n.t('Evaluations ready')
                    }
                >
                    <p className={classes.text}>
                        {withSetup.length > 0
                            ? i18n.t(
                                  'A prediction setup was made from {{count}} of this workflow’s evaluations. Start routine predictions with it.',
                                  { count: withSetup.length }
                              )
                            : i18n.t(
                                  '{{count}} evaluations are in CHAP. Compare them in CHAP’s modeling app and create a prediction setup from the best one; it shows up here.',
                                  { count: ours.length }
                              )}
                    </p>
                    {withSetup.length > 0 && (
                        <Button
                            small
                            primary
                            onClick={() => setShowStart(true)}
                        >
                            {i18n.t('Start routine predictions')}
                        </Button>
                    )}
                </NoticeBox>
            )}
            {phase === 'routine' && params.prediction && (
                <p className={classes.text}>
                    {i18n.t(
                        'Runs prediction setup {{id}} for {{ahead}} periods ahead on schedule.',
                        {
                            id: params.prediction.predictionSetupId,
                            ahead: params.prediction.periodsAhead,
                        }
                    )}
                </p>
            )}

            {showStart && (
                <StartRoutineModal
                    workflowId={workflow.id}
                    params={params}
                    evaluations={withSetup}
                    onClose={() => setShowStart(false)}
                />
            )}
        </div>
    )
}
