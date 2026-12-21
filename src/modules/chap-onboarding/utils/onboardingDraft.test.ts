import {
    buildDatasetVariables,
    geoserviceVariableId,
    instanceVariableId,
    stagingVariableId,
} from './datasetVariables'
import {
    DEFAULT_EVALUATION,
    DEFAULT_STAGES,
    fromOnboardingParams,
    runnableModels,
    toDatasetModels,
    toOnboardingParams,
    unreadColumns,
    type OnboardingWizardState,
} from './onboardingDraft'
import type { GeoservicePipeline } from '@/capsApi/types'
import type { ChapModel } from '@/shared/types/caps'

const CASES = 'fbfJHSPpUQD'
const POP = 'WUg3MYWQ7pt'

function pipeline(
    id: string,
    destination: { plugin: string; settings: Record<string, unknown> },
    reducer?: string
): GeoservicePipeline {
    const { plugin, settings } = destination
    return {
        spec: {
            id,
            name: id === 'rain' ? 'Total precipitation' : null,
            workflow: { id: 'agg', arguments: reducer ? { reducer } : {} },
            destination: { plugin, settings },
            delivery: { mode: 'live', policy: 'manual' },
        },
        inputs: [
            {
                kind: 'features',
                id: 'districts',
                name: 'Districts',
                parameter: 'features',
            },
        ],
        workflow: { id: 'agg', title: 'Aggregate', arguments: {} },
    } as unknown as GeoservicePipeline
}

const { variables, sources } = buildDatasetVariables({
    dataElements: [
        { id: CASES, displayName: 'Malaria cases' },
        { id: POP, displayName: 'Population' },
    ],
    mappings: [
        {
            routeCode: 'caps-src-hmis',
            remoteItem: 'remoteCases',
            remoteItemType: 'DATA_ELEMENT',
            stagingDataElement: CASES,
            direction: 'PULL',
        },
        {
            routeCode: 'caps-src-hmis',
            remoteItem: 'x',
            remoteItemType: 'DATA_ELEMENT',
            stagingDataElement: POP,
            direction: 'PUSH',
        },
    ] as never,
    instances: [{ code: 'caps-src-hmis', name: 'Health portal' }],
    pipelines: [
        pipeline(
            'rain',
            { plugin: 'table', settings: { dataset_id: 'rain_districts' } },
            'sum'
        ),
        pipeline('rain-dhis2', { plugin: 'dhis2', settings: {} }),
    ],
})

function state(
    overrides: Partial<OnboardingWizardState> = {}
): OnboardingWizardState {
    return {
        draft: {
            name: ' Malaria south ',
            periodType: 'MONTHLY',
            startPeriod: '201901',
            endPeriod: '202512',
            locationIds: ['OrgUnitAa01'],
            targetColumn: 'disease_cases',
            columns: [
                {
                    name: 'disease_cases',
                    variableId: instanceVariableId('caps-src-hmis', CASES),
                },
                { name: 'rainfall', variableId: geoserviceVariableId('rain') },
                { name: 'population', variableId: stagingVariableId(POP) },
            ],
        },
        stages: DEFAULT_STAGES,
        evaluation: { ...DEFAULT_EVALUATION, modelIds: [3] },
        prediction: null,
        ...overrides,
    }
}

const model = (overrides: Partial<ChapModel>): ChapModel => ({
    id: 1,
    name: 'm',
    displayName: 'M',
    description: null,
    supportedPeriodType: 'any',
    covariates: [],
    additionalContinuousCovariates: [],
    target: 'disease_cases',
    archived: false,
    ...overrides,
})

describe('buildDatasetVariables', () => {
    it('offers table pipelines, pulled data and staging data elements, each with its source', () => {
        expect(variables).toEqual([
            {
                id: 'ogs:rain',
                name: 'Total precipitation (sum)',
                source: 'Open Geo Service',
            },
            {
                id: `pull:caps-src-hmis:${CASES}`,
                name: 'Malaria cases',
                source: 'Health portal',
            },
            { id: `de:${CASES}`, name: 'Malaria cases', source: 'This DHIS2' },
            { id: `de:${POP}`, name: 'Population', source: 'This DHIS2' },
        ])
        expect(sources.get('ogs:rain')).toEqual({
            kind: 'geoservice',
            pipelineId: 'rain',
            tableId: 'rain_districts',
            collection: 'districts',
            reducer: 'sum',
        })
    })
})

describe('toOnboardingParams', () => {
    it('pulls the target, reads climate from its table and the rest from staging', () => {
        const { params, errors } = toOnboardingParams(state(), sources)

        expect(errors).toEqual([])
        expect(params).toMatchObject({
            name: 'Malaria south',
            periodType: 'MONTHLY',
            orgUnit: { ids: ['OrgUnitAa01'] },
            history: { start: '201901', end: '202512' },
            disease: {
                column: 'disease_cases',
                dataItemId: CASES,
                pull: { routeCode: 'caps-src-hmis', orgUnitMatch: 'id' },
            },
            climate: [
                {
                    name: 'rainfall',
                    pipelineId: 'rain',
                    tableId: 'rain_districts',
                    collection: 'districts',
                    reducer: 'sum',
                },
            ],
            covariates: [{ name: 'population', dataItemId: POP }],
            reviewData: true,
            evaluation: { modelIds: [3] },
        })
    })

    it('needs a data element and delivery pipeline per climate column kept in DHIS2', () => {
        const stages = { ...DEFAULT_STAGES, storeClimateInDhis2: true }
        expect(toOnboardingParams(state({ stages }), sources).errors).toEqual([
            'Choose the data element and delivery pipeline for "rainfall"',
        ])

        const stored = {
            ...stages,
            climateStorage: {
                rainfall: {
                    dataElementId: 'RainDataEl1',
                    pipelineId: 'rain-dhis2',
                },
            },
        }
        expect(
            toOnboardingParams(state({ stages: stored }), sources).params
                ?.climate[0]
        ).toMatchObject({
            dhis2: { dataElementId: 'RainDataEl1', pipelineId: 'rain-dhis2' },
        })
    })

    it('refuses a target read from Open Geo Service', () => {
        const draft = { ...state().draft, targetColumn: 'rainfall' }
        expect(toOnboardingParams(state({ draft }), sources).errors).toEqual([
            'The column models predict must come from DHIS2, not Open Geo Service',
        ])
    })

    it('stops after the dataset, without a review, when evaluations are off', () => {
        const stages = { ...DEFAULT_STAGES, evaluate: false }
        const evaluation = { ...DEFAULT_EVALUATION, modelIds: [] }
        const { params } = toOnboardingParams(
            state({ stages, evaluation }),
            sources
        )
        expect(params).toMatchObject({ evaluation: null, reviewData: false })
    })

    it('round-trips through the saved parameters', () => {
        const { params } = toOnboardingParams(state(), sources)
        const back = fromOnboardingParams(params!)
        expect(toOnboardingParams(back, sources).params).toEqual(params)
    })
})

describe('models', () => {
    const ewars = model({
        id: 2,
        displayName: 'EWARS',
        covariates: ['rainfall', 'population'],
    })
    const weekly = model({
        id: 3,
        displayName: 'Weekly',
        supportedPeriodType: 'week',
    })

    it("gives the block each model's columns and period type", () => {
        expect(
            toDatasetModels([ewars, weekly, model({ id: 4, archived: true })])
        ).toEqual([
            {
                id: '2',
                name: 'EWARS',
                columns: ['rainfall', 'population', 'disease_cases'],
            },
            {
                id: '3',
                name: 'Weekly',
                columns: ['disease_cases'],
                periodTypes: ['WEEKLY'],
            },
        ])
    })

    it('lists the models that can run, evaluating the target as disease_cases', () => {
        const runnable = runnableModels(
            {
                columns: ['cases', 'rainfall', 'population'],
                targetColumn: 'cases',
                periodType: 'MONTHLY',
            },
            [ewars, weekly]
        )
        expect(runnable.map((m) => m.id)).toEqual([2])
    })

    it('warns about columns no model reads, with the likely name', () => {
        expect(
            unreadColumns(
                ['disease_cases', 'rainfal', 'soil'],
                'disease_cases',
                [ewars]
            )
        ).toEqual([
            { column: 'rainfal', suggestion: 'rainfall' },
            { column: 'soil', suggestion: null },
        ])
    })
})
