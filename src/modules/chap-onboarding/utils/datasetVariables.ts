import type { DatasetVariable } from '@chap-blocks/ui/datasets'
import i18n from '@dhis2/d2-i18n'
import type { GeoservicePipeline, MappingWithInstance } from '@/capsApi/types'

/**
 * Where CAPS reads a dataset column's values. The DatasetBuilder only chooses variables;
 * CAPS looks each chosen variable up here to know which template parameter it becomes.
 */
export type VariableSource =
    /** A data element in staging, read through analytics */
    | { kind: 'staging'; dataElementId: string }
    /** A staging data element pulled from a connected instance through its pull mapping */
    | {
          kind: 'instance'
          dataElementId: string
          routeCode: string
          instanceName: string
      }
    /** An Open Geo Service pipeline that writes the values into a table */
    | {
          kind: 'geoservice'
          pipelineId: string
          tableId: string
          collection: string
          reducer?: string
      }

export type DatasetVariables = {
    variables: DatasetVariable[]
    sources: Map<string, VariableSource>
}

export const stagingVariableId = (dataElementId: string) =>
    `de:${dataElementId}`
export const instanceVariableId = (routeCode: string, dataElementId: string) =>
    `pull:${routeCode}:${dataElementId}`
export const geoserviceVariableId = (pipelineId: string) => `ogs:${pipelineId}`

/** The table an Open Geo Service pipeline writes, with its feature collection; null for other destinations. */
export function geoserviceTableOf(pipeline: GeoservicePipeline): {
    tableId: string
    collection: string
    reducer?: string
} | null {
    if (pipeline.spec.destination.plugin !== 'table') {
        return null
    }
    const tableId = pipeline.spec.destination.settings['dataset_id']
    const collection = pipeline.inputs.find((i) => i.kind === 'features')?.id
    if (typeof tableId !== 'string' || !collection) {
        return null
    }
    const reducer = pipeline.spec.workflow.arguments['reducer']
    return {
        tableId,
        collection,
        ...(typeof reducer === 'string' && reducer ? { reducer } : {}),
    }
}

/** A pipeline's name as people know it: its own name, else its workflow's title, else its id. */
export function geoservicePipelineName(pipeline: GeoservicePipeline): string {
    return pipeline.spec.name || pipeline.workflow.title || pipeline.spec.id
}

/**
 * Everything the dataset can have columns of: climate from Open Geo Service tables, data
 * pulled from connected instances, and data elements already in staging.
 */
export function buildDatasetVariables({
    dataElements,
    mappings,
    instances,
    pipelines,
}: {
    /** Staging data elements */
    dataElements: Array<{ id: string; displayName: string }>
    mappings: MappingWithInstance[]
    /** Connected instances by route code, for their names */
    instances: Array<{ code: string; name: string }>
    pipelines: GeoservicePipeline[]
}): DatasetVariables {
    const variables: DatasetVariable[] = []
    const sources = new Map<string, VariableSource>()
    const nameOf = new Map(dataElements.map((d) => [d.id, d.displayName]))
    const instanceName = new Map(instances.map((i) => [i.code, i.name]))
    const openGeoService = i18n.t('Open Geo Service')

    for (const pipeline of pipelines) {
        const table = geoserviceTableOf(pipeline)
        if (!table) {
            continue
        }
        const id = geoserviceVariableId(pipeline.spec.id)
        const name = geoservicePipelineName(pipeline)
        variables.push({
            id,
            name: table.reducer ? `${name} (${table.reducer})` : name,
            source: openGeoService,
        })
        sources.set(id, {
            kind: 'geoservice',
            pipelineId: pipeline.spec.id,
            ...table,
        })
    }

    for (const mapping of mappings) {
        if (mapping.direction !== 'PULL') {
            continue
        }
        const id = instanceVariableId(
            mapping.routeCode,
            mapping.stagingDataElement
        )
        if (sources.has(id)) {
            continue
        }
        const instance =
            instanceName.get(mapping.routeCode) ?? mapping.routeCode
        variables.push({
            id,
            name:
                nameOf.get(mapping.stagingDataElement) ??
                mapping.stagingDataElement,
            source: instance,
        })
        sources.set(id, {
            kind: 'instance',
            dataElementId: mapping.stagingDataElement,
            routeCode: mapping.routeCode,
            instanceName: instance,
        })
    }

    const thisInstance = i18n.t('This DHIS2')
    for (const dataElement of dataElements) {
        const id = stagingVariableId(dataElement.id)
        variables.push({
            id,
            name: dataElement.displayName,
            source: thisInstance,
        })
        sources.set(id, { kind: 'staging', dataElementId: dataElement.id })
    }

    return { variables, sources }
}
