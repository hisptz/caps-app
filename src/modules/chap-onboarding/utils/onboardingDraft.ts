import type { DatasetDraft, DatasetModel } from '@chap-blocks/ui/datasets'
import i18n from '@dhis2/d2-i18n'
import {
    geoserviceVariableId,
    instanceVariableId,
    stagingVariableId,
    type VariableSource,
} from './datasetVariables'
import type {
    ChapModel,
    Dhis2Recipients,
    OnboardingEvaluation,
    OnboardingParams,
    OnboardingPrediction,
} from '@/shared/types/caps'

/** The Stages step: what CAPS does around the dataset. */
export interface OnboardingStages {
    /** Also keep climate columns in DHIS2 data elements */
    storeClimateInDhis2: boolean
    /** Per climate column: its data element and the Open Geo Service pipeline that delivers it */
    climateStorage: Record<
        string,
        { dataElementId: string; pipelineId: string }
    >
    orgUnitMatch: 'id' | 'code'
    reviewData: boolean
    evaluate: boolean
    modellers: Dhis2Recipients
    onFailure: Dhis2Recipients
}

/** Everything the wizard collects. */
export interface OnboardingWizardState {
    draft: DatasetDraft
    description?: string
    stages: OnboardingStages
    evaluation: OnboardingEvaluation
    /** Kept as it is when editing a workflow already on routine predictions */
    prediction: OnboardingPrediction | null
}

const noOne: Dhis2Recipients = { users: [], userGroups: [] }

export const DEFAULT_EVALUATION: OnboardingEvaluation = {
    modelIds: [],
    nPeriods: 3,
    nSplits: 7,
    stride: 1,
    futureWeatherProvider: 'climatology',
}

export const DEFAULT_STAGES: OnboardingStages = {
    storeClimateInDhis2: false,
    climateStorage: {},
    orgUnitMatch: 'id',
    reviewData: true,
    evaluate: true,
    modellers: noOne,
    onFailure: noOne,
}

/** The chosen target while it names a column, otherwise `disease_cases` when there is one (as the block does). */
export function targetColumnOf(draft: DatasetDraft): string {
    const names = draft.columns.map((c) => c.name.trim())
    if (draft.targetColumn && names.includes(draft.targetColumn)) {
        return draft.targetColumn
    }
    return names.includes('disease_cases') ? 'disease_cases' : ''
}

/** Climate columns of the draft: the ones read from Open Geo Service. */
export function climateColumnsOf(
    draft: DatasetDraft,
    sources: Map<string, VariableSource>
): string[] {
    return draft.columns
        .filter((c) => sources.get(c.variableId)?.kind === 'geoservice')
        .map((c) => c.name.trim())
}

/** The data the target column comes from, or null when it is not chosen yet. */
export function targetSourceOf(
    draft: DatasetDraft,
    sources: Map<string, VariableSource>
): VariableSource | null {
    const target = targetColumnOf(draft)
    const column = draft.columns.find((c) => c.name.trim() === target)
    return (column && sources.get(column.variableId)) ?? null
}

export type ParamsResult =
    | { params: OnboardingParams; errors: [] }
    | { params: null; errors: string[] }

/** The template parameters the wizard stands for, or what still stops it. */
export function toOnboardingParams(
    state: OnboardingWizardState,
    sources: Map<string, VariableSource>
): ParamsResult {
    const { draft, stages, evaluation } = state
    const errors: string[] = []
    const target = targetColumnOf(draft)
    if (!target) {
        errors.push(i18n.t('Choose the column models predict'))
    }

    let disease: OnboardingParams['disease'] | null = null
    const climate: OnboardingParams['climate'] = []
    const covariates: OnboardingParams['covariates'] = []

    for (const column of draft.columns) {
        const name = column.name.trim()
        const source = sources.get(column.variableId)
        if (!source) {
            errors.push(
                i18n.t('Choose the data for column "{{name}}"', { name })
            )
            continue
        }
        if (name === target) {
            if (source.kind === 'geoservice') {
                errors.push(
                    i18n.t(
                        'The column models predict must come from DHIS2, not Open Geo Service'
                    )
                )
                continue
            }
            disease = {
                column: name,
                dataItemId: source.dataElementId,
                ...(source.kind === 'instance'
                    ? {
                          pull: {
                              routeCode: source.routeCode,
                              orgUnitMatch: stages.orgUnitMatch,
                          },
                      }
                    : {}),
            }
            continue
        }
        if (source.kind === 'geoservice') {
            const storage = stages.storeClimateInDhis2
                ? stages.climateStorage[name]
                : undefined
            if (
                stages.storeClimateInDhis2 &&
                !(storage?.dataElementId && storage.pipelineId)
            ) {
                errors.push(
                    i18n.t(
                        'Choose the data element and delivery pipeline for "{{name}}"',
                        { name }
                    )
                )
            }
            climate.push({
                name,
                pipelineId: source.pipelineId,
                tableId: source.tableId,
                collection: source.collection,
                ...(source.reducer ? { reducer: source.reducer } : {}),
                ...(storage?.dataElementId && storage.pipelineId
                    ? { dhis2: storage }
                    : {}),
            })
            continue
        }
        // Only the disease data is pulled; other DHIS2 columns are read from staging
        covariates.push({ name, dataItemId: source.dataElementId })
    }

    if (stages.evaluate && evaluation.modelIds.length === 0) {
        errors.push(i18n.t('Choose at least one model to evaluate'))
    }
    if (errors.length > 0 || !disease) {
        return { params: null, errors }
    }
    return {
        params: {
            name: draft.name.trim(),
            ...(state.description ? { description: state.description } : {}),
            periodType: draft.periodType as OnboardingParams['periodType'],
            orgUnit: { ids: draft.locationIds },
            history: { start: draft.startPeriod, end: draft.endPeriod },
            disease,
            climate,
            covariates,
            reviewData: stages.evaluate && stages.reviewData,
            evaluation: stages.evaluate ? evaluation : null,
            prediction: state.prediction,
            notify: {
                modellers: stages.modellers,
                onFailure: stages.onFailure,
            },
        },
        errors: [],
    }
}

/** The wizard state a saved workflow's parameters stand for, to edit its setup. */
export function fromOnboardingParams(
    params: OnboardingParams
): OnboardingWizardState {
    const pull = params.disease.pull
    return {
        draft: {
            name: params.name,
            periodType: params.periodType,
            startPeriod: params.history.start,
            endPeriod: params.history.end,
            locationIds: params.orgUnit.ids,
            targetColumn: params.disease.column,
            columns: [
                {
                    name: params.disease.column,
                    variableId: pull
                        ? instanceVariableId(
                              pull.routeCode,
                              params.disease.dataItemId
                          )
                        : stagingVariableId(params.disease.dataItemId),
                },
                ...params.climate.map((c) => ({
                    name: c.name,
                    variableId: geoserviceVariableId(c.pipelineId),
                })),
                ...params.covariates.map((c) => ({
                    name: c.name,
                    variableId: stagingVariableId(c.dataItemId),
                })),
            ],
        },
        description: params.description,
        stages: {
            storeClimateInDhis2: params.climate.some((c) => c.dhis2),
            climateStorage: Object.fromEntries(
                params.climate.flatMap((c) =>
                    c.dhis2 ? [[c.name, c.dhis2]] : []
                )
            ),
            orgUnitMatch: pull?.orgUnitMatch ?? 'id',
            reviewData: params.reviewData,
            evaluate: params.evaluation !== null,
            modellers: params.notify.modellers,
            onFailure: params.notify.onFailure,
        },
        evaluation: params.evaluation ?? DEFAULT_EVALUATION,
        prediction: params.prediction,
    }
}

// ------------------------------------------------------------
// Models
// ------------------------------------------------------------

/** Every column a model reads: covariates, extra continuous covariates and target (CHAP generates `gen:` ones). */
export function modelColumns(model: ChapModel): string[] {
    return [
        ...new Set([
            ...model.covariates,
            ...model.additionalContinuousCovariates,
            model.target,
        ]),
    ].filter((name) => !name.startsWith('gen:'))
}

const DHIS2_PERIOD_TYPES: Record<string, string> = {
    week: 'WEEKLY',
    month: 'MONTHLY',
    year: 'YEARLY',
}

function modelPeriodType(model: ChapModel): string | undefined {
    const period = model.supportedPeriodType?.toLowerCase()
    return !period || period === 'any'
        ? undefined
        : (DHIS2_PERIOD_TYPES[period] ?? period)
}

/** CHAP models as the DatasetBuilder's models panel takes them. */
export function toDatasetModels(models: ChapModel[]): DatasetModel[] {
    return models
        .filter((m) => !m.archived)
        .map((model) => {
            const periodType = modelPeriodType(model)
            return {
                id: String(model.id),
                name: model.displayName || model.name,
                columns: modelColumns(model),
                ...(periodType ? { periodTypes: [periodType] } : {}),
            }
        })
}

/**
 * Models that can run on the dataset: every column they read is there and the period type
 * fits. CHAP evaluates the target column as `disease_cases`.
 */
export function runnableModels(
    dataset: { columns: string[]; targetColumn: string; periodType: string },
    models: ChapModel[]
): ChapModel[] {
    const { columns, targetColumn, periodType } = dataset
    const seen = new Set([
        ...columns.filter((c) => c !== targetColumn),
        'disease_cases',
    ])
    return models.filter((model) => {
        if (model.archived) {
            return false
        }
        const period = modelPeriodType(model)
        if (period && period !== periodType) {
            return false
        }
        return modelColumns(model).every((name) => seen.has(name))
    })
}

function editDistance(a: string, b: string): number {
    const row = Array.from({ length: b.length + 1 }, (_, i) => i)
    for (let i = 1; i <= a.length; i++) {
        let previous = row[0]!
        row[0] = i
        for (let j = 1; j <= b.length; j++) {
            const current = row[j]!
            row[j] = Math.min(
                row[j]! + 1,
                row[j - 1]! + 1,
                previous + (a[i - 1] === b[j - 1] ? 0 : 1)
            )
            previous = current
        }
    }
    return row[b.length]!
}

export type ColumnWarning = { column: string; suggestion: string | null }

/**
 * Columns no model reads, as CHAP's modeling app warns: usually a typo or another name for a
 * covariate, e.g. "humidity" for "relative_humidity". The target column is left out, since
 * CHAP renames it for the evaluations.
 */
export function unreadColumns(
    columns: string[],
    targetColumn: string,
    models: ChapModel[]
): ColumnWarning[] {
    const known = [
        ...new Set(
            models.filter((m) => !m.archived).flatMap((m) => modelColumns(m))
        ),
    ]
    if (known.length === 0) {
        return []
    }
    return columns
        .filter(
            (name) => name && name !== targetColumn && !known.includes(name)
        )
        .map((column) => {
            const ranked = known
                .map((name) => ({
                    name,
                    score:
                        name.includes(column) || column.includes(name)
                            ? 0
                            : editDistance(column, name),
                }))
                .sort((a, b) => a.score - b.score)
            const best = ranked[0]
            return {
                column,
                suggestion: best && best.score <= 3 ? best.name : null,
            }
        })
}
