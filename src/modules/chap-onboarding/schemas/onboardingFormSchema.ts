import i18n from '@dhis2/d2-i18n'
import { z } from 'zod'

const recipients = z.object({
    users: z.array(z.string()),
    userGroups: z.array(z.string()),
})

const count = (min: number) =>
    z
        .number({ message: i18n.t('Enter a number') })
        .int()
        .min(min, {
            message: i18n.t('At least {{min}}', { min }),
        })

/** CHAP weather providers that read the forecast window's own data cannot predict ahead. */
export const NON_FORECASTING_WEATHER = new Set(['observed'])

/** What the Stages and Evaluation steps edit; the dataset itself stays in the DatasetBuilder. */
export const onboardingFormSchema = z
    .object({
        description: z.string().max(1000).optional(),
        stages: z.object({
            storeClimateInDhis2: z.boolean(),
            climateStorage: z.record(
                z.string(),
                z.object({ dataElementId: z.string(), pipelineId: z.string() })
            ),
            orgUnitMatch: z.enum(['id', 'code']),
            reviewData: z.boolean(),
            evaluate: z.boolean(),
            modellers: recipients,
            onFailure: recipients,
        }),
        evaluation: z.object({
            modelIds: z.array(z.number()),
            nPeriods: count(1),
            nSplits: count(1),
            stride: count(1),
            futureWeatherProvider: z.string().min(1),
        }),
    })
    .superRefine((values, ctx) => {
        if (!values.stages.evaluate) {
            return
        }
        if (values.evaluation.modelIds.length === 0) {
            ctx.addIssue({
                code: 'custom',
                path: ['evaluation', 'modelIds'],
                message: i18n.t('Choose at least one model to evaluate'),
            })
        }
        if (
            NON_FORECASTING_WEATHER.has(values.evaluation.futureWeatherProvider)
        ) {
            ctx.addIssue({
                code: 'custom',
                path: ['evaluation', 'futureWeatherProvider'],
                message: i18n.t(
                    'This provider reads the forecast window’s own weather, so a setup made from these evaluations could not predict'
                ),
            })
        }
    })

export type OnboardingFormValues = z.infer<typeof onboardingFormSchema>
