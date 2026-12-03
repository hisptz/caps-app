import { z } from 'zod'
import type { HandlerDescriptor } from '@/capsApi/types'
import {
    buildScheduleFormDefaults,
    createScheduleFormSchema,
    scheduleFormValuesToCreateBody,
    scheduleFormValuesToUpdateBody,
    scheduleToFormValues,
} from '@/modules/pipeline-detail/schemas/scheduleFormSchema'
import type { PipelineSchedule, PipelineStep } from '@/shared/types/caps'

const baseSchedule: PipelineSchedule = {
    id: 'sched-1',
    pipelineId: 'pipe-1',
    name: 'Daily run',
    description: 'Morning batch',
    status: 'ACTIVE',
    cronExpr: '0 2 * * *',
    inputContext: {
        steps: { 'step-a': { orgUnit: 'abc' } },
    },
    lastRunAt: null,
    nextRunAt: null,
    createdAt: '2026-01-01T00:00:00.000Z',
}

describe('scheduleToFormValues', () => {
    it('drops a copied pull period, keeps latest periods, and turns a fixed range into latest periods', () => {
        const relative = {
            mode: 'relative',
            periodType: 'MONTHLY',
            count: 3,
            offset: 1,
        }
        const ownLatest = { ...relative, count: 6 }
        const backfill = {
            mode: 'fixed',
            periodType: 'MONTHLY',
            start: '202401',
            end: '202412',
        }
        const pullStep = (id: string) =>
            ({
                id,
                handlerKey: 'dhis2-instance-pull',
                handlerConfig: { period: relative },
            }) as unknown as PipelineStep
        const values = scheduleToFormValues(
            {
                ...baseSchedule,
                inputContext: {
                    steps: {
                        copied: { period: relative },
                        latest: { period: ownLatest },
                        fixed: { period: backfill },
                    },
                },
            },
            [pullStep('copied'), pullStep('latest'), pullStep('fixed')]
        )
        expect(values.stepContexts).toEqual({
            copied: {},
            latest: { period: ownLatest },
            // Schedules no longer take a fixed range; it starts from the step's latest periods.
            fixed: { period: relative },
        })
    })

    it('maps cron schedule fields and stored step contexts', () => {
        expect(scheduleToFormValues(baseSchedule)).toEqual({
            name: 'Daily run',
            description: 'Morning batch',
            cronExpression: '0 2 * * *',
            stepContexts: { 'step-a': { orgUnit: 'abc' } },
        })
    })
})

describe('scheduleFormValuesToUpdateBody', () => {
    it('includes cronExpr for updates', () => {
        const values = scheduleToFormValues(baseSchedule)
        expect(scheduleFormValuesToUpdateBody(values)).toMatchObject({
            name: 'Daily run',
            description: 'Morning batch',
            cronExpr: '0 2 * * *',
            inputContext: { steps: { 'step-a': { orgUnit: 'abc' } } },
        })
    })
})

describe('scheduleFormValuesToCreateBody', () => {
    it('maps create payload from form values', () => {
        const values = scheduleToFormValues(baseSchedule)
        expect(scheduleFormValuesToCreateBody(values)).toEqual({
            name: 'Daily run',
            description: 'Morning batch',
            cronExpr: '0 2 * * *',
            inputContext: { steps: { 'step-a': { orgUnit: 'abc' } } },
        })
    })

    it('does not send type, intervalMs, or runAt', () => {
        const body = scheduleFormValuesToCreateBody(
            scheduleToFormValues(baseSchedule)
        )
        expect(body).not.toHaveProperty('type')
        expect(body).not.toHaveProperty('intervalMs')
        expect(body).not.toHaveProperty('runAt')
    })
})

describe('createScheduleFormSchema', () => {
    const schema = createScheduleFormSchema([], [])

    it('requires a cron expression', () => {
        const result = schema.safeParse({
            name: 'Daily run',
            description: '',
            cronExpression: '',
            stepContexts: {},
        })
        expect(result.success).toBe(false)
        if (!result.success) {
            expect(
                result.error.issues.some((i) => i.path[0] === 'cronExpression')
            ).toBe(true)
        }
    })

    it('accepts a cron-only form', () => {
        const result = schema.safeParse({
            name: 'Daily run',
            description: '',
            cronExpression: '0 6 * * *',
            stepContexts: {},
        })
        expect(result.success).toBe(true)
    })
})

describe('buildScheduleFormDefaults', () => {
    const predictionHandler: HandlerDescriptor = {
        key: 'prediction-trigger',
        displayName: 'Prediction Trigger',
        description: '',
        tags: [],
        queueName: 'step.prediction-trigger',
        schemas: {
            context: z.toJSONSchema(
                z.object({
                    period: z.object({
                        endPeriod: z.string().optional(),
                        periodOffset: z.number().int().optional(),
                        numberOfPeriodsToGenerate: z.number().default(3),
                    }),
                }),
                { target: 'draft-2020-12' }
            ) as Record<string, unknown>,
        },
    }
    const predictionStep: PipelineStep = {
        id: 'step-p',
        pipelineId: 'pipe-1',
        name: 'Predict',
        description: null,
        handlerKey: 'prediction-trigger',
        stepOrder: 0,
        maxRetries: 0,
        retryDelayMs: 0,
        inputSchema: null,
        handlerConfig: {
            backtestId: 2,
            predictionSetupId: 3,
            name: 'run',
            period: { endPeriod: '202604', numberOfPeriodsToGenerate: 6 },
        },
    }

    it("starts a prediction step on the latest period instead of the step's fixed one", () => {
        const defaults = buildScheduleFormDefaults(
            [predictionStep],
            [predictionHandler]
        )
        expect(defaults.stepContexts?.['step-p']).toEqual({
            period: { periodOffset: 1, numberOfPeriodsToGenerate: 6 },
        })
    })

    it("keeps a relative step's offset for a new schedule", () => {
        const relativeStep: PipelineStep = {
            ...predictionStep,
            handlerConfig: {
                ...predictionStep.handlerConfig,
                period: { periodOffset: 4, numberOfPeriodsToGenerate: 6 },
            },
        }
        const defaults = buildScheduleFormDefaults(
            [relativeStep],
            [predictionHandler]
        )
        expect(defaults.stepContexts?.['step-p']).toEqual({
            period: { periodOffset: 4, numberOfPeriodsToGenerate: 6 },
        })
    })

    it('leaves a pull step without a period, so it follows edits to the step', () => {
        const pullHandler: HandlerDescriptor = {
            ...predictionHandler,
            key: 'dhis2-instance-pull',
            queueName: 'step.dhis2-instance-pull',
            schemas: {
                context: z.toJSONSchema(
                    z.object({
                        period: z.record(z.string(), z.unknown()).optional(),
                    }),
                    { target: 'draft-2020-12' }
                ) as Record<string, unknown>,
            },
        }
        const pullStep: PipelineStep = {
            ...predictionStep,
            id: 'step-pull',
            handlerKey: 'dhis2-instance-pull',
            handlerConfig: {
                period: {
                    mode: 'relative',
                    periodType: 'MONTHLY',
                    count: 3,
                    offset: 1,
                },
            },
        }
        const defaults = buildScheduleFormDefaults([pullStep], [pullHandler])
        expect(defaults.stepContexts?.['step-pull']).toEqual({})
    })
})
