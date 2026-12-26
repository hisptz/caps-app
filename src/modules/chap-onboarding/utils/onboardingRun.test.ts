import {
    backtestsOf,
    datasetIdOf,
    defaultPredictionCron,
    evaluatePipelineOf,
    onboardingEvaluations,
    summarizeDataset,
} from './onboardingRun'
import type {
    Evaluation,
    PipelineExecution,
    WorkflowDetail,
} from '@/shared/types/caps'

const step = (output: Record<string, unknown> | null) =>
    ({ output }) as NonNullable<PipelineExecution['stepExecutions']>[number]

const evaluation = (
    id: number,
    predictionSetupId: number | null
): Evaluation => ({
    id,
    name: `e${id}`,
    modelId: 'm',
    modelDisplayName: 'Model',
    datasetName: 'd',
    periodType: 'month',
    created: null,
    predictionSetupId,
})

describe('onboardingRun', () => {
    it('finds the pipeline that waits for evaluations', () => {
        const workflow = {
            pipelines: [
                { id: 'a', steps: [{ handlerKey: 'chap-dataset-create' }] },
                { id: 'b', steps: [{ handlerKey: 'chap-evaluation-poll' }] },
            ],
        } as unknown as WorkflowDetail
        expect(evaluatePipelineOf(workflow)?.id).toBe('b')
        expect(evaluatePipelineOf({ pipelines: [] })).toBeUndefined()
    })

    it('reads the backtests and dataset id from step outputs', () => {
        const execution = {
            stepExecutions: [
                step({ jobId: 'x' }),
                step({
                    datasetId: 12,
                    backtests: [
                        { configuredModelId: 3, jobId: 'j', backtestId: 40 },
                        { configuredModelId: 4, jobId: 'k' },
                    ],
                }),
                step(null),
            ],
        }
        expect(backtestsOf(execution)).toEqual([
            { configuredModelId: 3, backtestId: 40 },
        ])
        expect(datasetIdOf(execution)).toBe(12)
        expect(backtestsOf(undefined)).toEqual([])
        expect(datasetIdOf({ stepExecutions: [step({})] })).toBeUndefined()
    })

    it("keeps only this workflow's evaluations, those with a setup first", () => {
        const result = onboardingEvaluations(
            [
                { configuredModelId: 1, backtestId: 2 },
                { configuredModelId: 1, backtestId: 3 },
            ],
            [evaluation(1, 9), evaluation(2, null), evaluation(3, 7)]
        )
        expect(result.map((e) => e.id)).toEqual([3, 2])
    })

    it('summarizes missing values and ranges per column', () => {
        const summary = summarizeDataset(
            [
                { location: 'B', time_period: '202402', rain: 2, cases: 5 },
                { location: 'A', time_period: '202401', rain: null, cases: 1 },
                { location: 'A', time_period: '202402', rain: 4, cases: 3 },
            ],
            ['rain', 'cases']
        )
        expect(summary.orgUnits).toEqual(['A', 'B'])
        expect(summary.periods).toEqual(['202401', '202402'])
        expect(summary.columns[0]).toEqual({
            name: 'rain',
            missing: 1,
            min: 2,
            max: 4,
            mean: 3,
        })
        expect(summary.columns[1]?.missing).toBe(0)
    })

    it('schedules predictions by period type', () => {
        expect(defaultPredictionCron('WEEKLY')).toBe('0 6 * * 2')
        expect(defaultPredictionCron('MONTHLY')).toBe('0 6 8 * *')
    })
})
