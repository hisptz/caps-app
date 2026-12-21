import { useDataEngine } from '@dhis2/app-runtime'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import { buildDatasetVariables } from '../utils/datasetVariables'
import type { CapsDataEngine } from '@/capsApi/client'
import {
    approveConnectorRun,
    getChapDatasetRows,
    listBacktestParameters,
    listChapModels,
    rejectConnectorRun,
} from '@/capsApi/endpoints'
import { capsKeys } from '@/capsApi/queryKeys'
import type { ConnectorRunDecisionBody } from '@/capsApi/types'
import { useAllMappingsQuery } from '@/modules/connected-instances/hooks/useInstanceMappings'
import { useSourceRoutesQuery } from '@/modules/connected-instances/hooks/useSourceRoutes'
import { useGeoservicePipelinesQuery } from '@/modules/geoservice-pipelines/hooks/useGeoservicePipelines'

/** Aggregate data elements in staging; the builder's Data field filters them by name. */
function useStagingDataElementsQuery() {
    const engine = useDataEngine()
    return useQuery({
        queryKey: ['dhis2', 'dataElements', 'aggregate'],
        queryFn: async () => {
            const result = (await engine.query({
                dataElements: {
                    resource: 'dataElements',
                    params: {
                        fields: 'id,displayName',
                        filter: 'domainType:eq:AGGREGATE',
                        order: 'displayName:asc',
                        paging: false,
                    },
                },
            })) as {
                dataElements: {
                    dataElements?: Array<{ id: string; displayName: string }>
                }
            }
            return result.dataElements.dataElements ?? []
        },
        staleTime: 5 * 60 * 1000,
    })
}

/** Everything a dataset column can come from, and where CAPS reads each. */
export function useDatasetVariables(engine: CapsDataEngine) {
    const dataElements = useStagingDataElementsQuery()
    const mappings = useAllMappingsQuery(engine)
    const routes = useSourceRoutesQuery()
    const pipelines = useGeoservicePipelinesQuery(engine)

    const built = useMemo(
        () =>
            buildDatasetVariables({
                dataElements: dataElements.data ?? [],
                mappings: mappings.data ?? [],
                instances: routes.data ?? [],
                pipelines: pipelines.data ?? [],
            }),
        [dataElements.data, mappings.data, routes.data, pipelines.data]
    )
    return {
        ...built,
        /** Open Geo Service pipelines, also those that deliver to DHIS2 */
        pipelines: pipelines.data ?? [],
        dataElements: dataElements.data ?? [],
        isLoading:
            dataElements.isLoading ||
            mappings.isLoading ||
            routes.isLoading ||
            pipelines.isLoading,
        /** Open Geo Service could not be read; climate columns are missing */
        geoserviceError: pipelines.isError,
    }
}

export function useChapModelsQuery(engine: CapsDataEngine) {
    return useQuery({
        queryKey: capsKeys.chap.models(),
        queryFn: () => listChapModels(engine),
        staleTime: 5 * 60 * 1000,
    })
}

export function useBacktestParametersQuery(
    engine: CapsDataEngine,
    periodType: 'WEEKLY' | 'MONTHLY'
) {
    const chapPeriod = periodType === 'WEEKLY' ? 'week' : 'month'
    return useQuery({
        queryKey: capsKeys.chap.backtestParameters(chapPeriod),
        queryFn: () => listBacktestParameters(engine, chapPeriod),
        staleTime: 5 * 60 * 1000,
    })
}

export function useChapDatasetRowsQuery(
    engine: CapsDataEngine,
    datasetId: number | undefined
) {
    return useQuery({
        queryKey: capsKeys.chap.datasetRows(datasetId),
        queryFn: () => getChapDatasetRows(engine, datasetId!),
        enabled: typeof datasetId === 'number',
    })
}

/** The signed-in DHIS2 user, recorded as who approved or rejected a run. */
export function useCurrentUserName(): string | undefined {
    const engine = useDataEngine()
    const { data } = useQuery({
        queryKey: ['dhis2', 'me', 'name'],
        queryFn: async () => {
            const result = (await engine.query({
                me: { resource: 'me', params: { fields: 'username' } },
            })) as { me: { username?: string } }
            return result.me.username
        },
        staleTime: Infinity,
    })
    return data
}

/** Approve or reject a connector run that waits for approval. */
export function useConnectorRunDecision(engine: CapsDataEngine) {
    const queryClient = useQueryClient()
    const refresh = () =>
        queryClient.invalidateQueries({ queryKey: capsKeys.workflows.all() })
    const approve = useMutation({
        mutationFn: ({
            id,
            body,
        }: {
            id: string
            body: ConnectorRunDecisionBody
        }) => approveConnectorRun(engine, id, body),
        onSuccess: refresh,
    })
    const reject = useMutation({
        mutationFn: ({
            id,
            body,
        }: {
            id: string
            body: ConnectorRunDecisionBody
        }) => rejectConnectorRun(engine, id, body),
        onSuccess: refresh,
    })
    return { approve, reject }
}
