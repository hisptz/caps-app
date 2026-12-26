import type {
    ChapDatasetRow,
    Evaluation,
    PipelineExecution,
    WorkflowDetail,
    WorkflowMember,
} from '@/shared/types/caps'

/** Handler keys of the onboarding steps the app reads results from */
export const EVALUATION_POLL_HANDLER = 'chap-evaluation-poll'
export const DATASET_CREATE_HANDLER = 'chap-dataset-create'

/** The onboarding workflow's pipeline that waits for the evaluations, if it still has one. */
export function evaluatePipelineOf(
    workflow: Pick<WorkflowDetail, 'pipelines'>
): WorkflowMember | undefined {
    return workflow.pipelines.find((p) =>
        p.steps.some((s) => s.handlerKey === EVALUATION_POLL_HANDLER)
    )
}

export type OnboardingBacktest = {
    configuredModelId: number
    backtestId: number
}

/** The backtests an evaluate execution stored in CHAP, from its wait step's output. */
export function backtestsOf(
    execution: Pick<PipelineExecution, 'stepExecutions'> | undefined
): OnboardingBacktest[] {
    for (const step of [...(execution?.stepExecutions ?? [])].reverse()) {
        const backtests = step.output?.backtests
        if (Array.isArray(backtests)) {
            return backtests.flatMap((b) =>
                b &&
                typeof b === 'object' &&
                typeof (b as OnboardingBacktest).backtestId === 'number'
                    ? [
                          {
                              configuredModelId: Number(
                                  (b as OnboardingBacktest).configuredModelId
                              ),
                              backtestId: (b as OnboardingBacktest).backtestId,
                          },
                      ]
                    : []
            )
        }
    }
    return []
}

/** The CHAP dataset an execution built: the last step output naming a numeric `datasetId`. */
export function datasetIdOf(
    execution: Pick<PipelineExecution, 'stepExecutions'> | undefined
): number | undefined {
    for (const step of [...(execution?.stepExecutions ?? [])].reverse()) {
        const id = step.output?.datasetId
        if (typeof id === 'number') {
            return id
        }
    }
    return undefined
}

/** This workflow's evaluations, as CHAP lists them, the ones with a prediction setup first. */
export function onboardingEvaluations(
    backtests: OnboardingBacktest[],
    evaluations: Evaluation[]
): Evaluation[] {
    const ids = new Set(backtests.map((b) => b.backtestId))
    return evaluations
        .filter((e) => ids.has(e.id))
        .sort(
            (a, b) =>
                Number(b.predictionSetupId !== null) -
                    Number(a.predictionSetupId !== null) || a.id - b.id
        )
}

export type ColumnSummary = {
    name: string
    /** Rows with no value */
    missing: number
    min: number | null
    max: number | null
    mean: number | null
}

export type DatasetSummary = {
    orgUnits: string[]
    periods: string[]
    rows: number
    columns: ColumnSummary[]
}

/** What a reviewer checks first: how much is there, what is missing, and the value ranges. */
export function summarizeDataset(
    rows: ChapDatasetRow[],
    columns: string[]
): DatasetSummary {
    const orgUnits = [...new Set(rows.map((r) => r.location))].sort()
    const periods = [...new Set(rows.map((r) => r.time_period))].sort()
    return {
        orgUnits,
        periods,
        rows: rows.length,
        columns: columns.map((name) => {
            let missing = 0
            let sum = 0
            let count = 0
            let min: number | null = null
            let max: number | null = null
            for (const row of rows) {
                const raw = row[name]
                const value =
                    raw === null || raw === undefined || raw === ''
                        ? Number.NaN
                        : Number(raw)
                if (!Number.isFinite(value)) {
                    missing += 1
                    continue
                }
                sum += value
                count += 1
                min = min === null ? value : Math.min(min, value)
                max = max === null ? value : Math.max(max, value)
            }
            return {
                name,
                missing,
                min,
                max,
                mean: count > 0 ? sum / count : null,
            }
        }),
    }
}

/** A sensible schedule for routine predictions: after each period has closed and its data is in. */
export function defaultPredictionCron(periodType: string): string {
    return periodType === 'WEEKLY' ? '0 6 * * 2' : '0 6 8 * *'
}
