import type {
    BacktestParameter,
    ChapDatasetRow,
    ChapModel,
    ConnectorRunListRow,
    ConnectorTriggerOn,
    AnalyticsTrend,
    Evaluation,
    PredictionSetup,
    ExecutionLog,
    Pipeline,
    PipelineDuration,
    PipelineExecution,
    PipelineSchedule,
    PipelineStep,
    MergeTriggerRule,
    SkippedWorkflowStart,
    TopError,
    TopFailingStep,
    WorkflowRun,
    ClimatePredictionParams,
    RunPeriodRange,
    StepOutsideRange,
    WorkflowDetail,
} from '@/shared/types/caps'

/** POST /connectors */
export interface CreateConnectorBody {
    name: string
    description?: string
    sourcePipelineId: string
    targetPipelineId: string
    otherwisePipelineId?: string | null
    on: ConnectorTriggerOn
    condition?: unknown
    inputMapping: Record<string, string>
    delayMinutes: number
    isActive: boolean
}

/** PUT /connectors/:id — the source pipeline cannot change. */
export type UpdateConnectorBody = Partial<
    Omit<CreateConnectorBody, 'sourcePipelineId' | 'description'>
> & { description?: string | null }

/** POST /workflows */
export interface CreateWorkflowBody {
    name: string
    description?: string
    isActive: boolean
    cronExpr?: string | null
}

/** PUT /workflows/:id */
export type UpdateWorkflowBody = Partial<
    Omit<CreateWorkflowBody, 'description'>
> & { description?: string | null }

/** GET /workflows/:id/runs */
export interface ListWorkflowRunsResponse {
    items: WorkflowRun[]
    pagination: CapsPagination
}

/** POST /workflows/:id/run */
export interface StartWorkflowResponse {
    workflowRunId: string
    started: Array<{ pipelineId: string; executionId: string }>
    skipped: SkippedWorkflowStart[]
    /** Steps that kept their own window in a fixed-range run */
    outsideRange: StepOutsideRange[]
}

/** POST /workflows/:id/run */
export interface RunWorkflowBody {
    period?: RunPeriodRange
}

/** POST /templates/:template/workflows */
export interface CreateWorkflowFromTemplateBody<P = ClimatePredictionParams> {
    params: P
    backfill?: RunPeriodRange
    /** Run once now; left out, the template decides (CHAP onboarding runs straight away) */
    start?: boolean
}

export interface CreateWorkflowFromTemplateResponse {
    workflow: WorkflowDetail
    backfillRun: StartWorkflowResponse | null
}

/** PUT /workflows/:id/template */
export interface UpdateWorkflowTemplateSetupBody<P = ClimatePredictionParams> {
    params: P
    /** Overwrite pipelines changed by hand */
    force?: boolean
}

/** POST /merges */
export interface CreateMergeBody {
    name: string
    description?: string
    workflowId: string
    sourcePipelineIds: string[]
    targetPipelineId: string
    triggerRule: MergeTriggerRule
    timeoutMinutes: number
    condition?: unknown
    isActive: boolean
}

/** PUT /merges/:id — the workflow cannot change. */
export type UpdateMergeBody = Partial<
    Omit<CreateMergeBody, 'workflowId' | 'description'>
> & { description?: string | null }

/** POST /pipelines/:id/duplicate */
export interface DuplicatePipelineBody {
    name: string
}

/** GET /connectors/:id/runs */
export interface ListConnectorRunsResponse {
    items: ConnectorRunListRow[]
    pagination: CapsPagination
}

/** Pagination object returned by CAPS list endpoints */
export interface CapsPagination {
    page: number
    pageSize: number
    total: number
    pages: number
}

export interface ListPipelinesResponse {
    pipelines: Pipeline[]
    pagination: CapsPagination
}

export interface PipelineDetailResponse extends Pipeline {
    config?: Record<string, unknown>
    steps: PipelineStep[]
    schedules: PipelineSchedule[]
}

/** List row shape: pipeline may only include `name` */
export interface ExecutionListRow {
    id: string
    pipelineId: string
    scheduleId: string | null
    status: PipelineExecution['status']
    context: Record<string, unknown>
    currentStepIndex: number
    triggeredBy: string | null
    startedAt: string | null
    finishedAt: string | null
    createdAt: string
    updatedAt?: string
    pipeline?: PipelineExecution['pipeline']
}

export interface ListExecutionsResponse {
    executions: ExecutionListRow[]
    pagination: CapsPagination
}

/** Pipeline-detail executions tab row (same shape as the monitoring list). */
export type PipelineExecutionSummary = ExecutionListRow

export type ExecutionDetailResponse = PipelineExecution & {
    logs: ExecutionLog[]
}

/** POST /monitoring/step-executions/:id/retry */
export interface RetryStepExecutionBody {
    idempotencyKey: string
}

export interface RetryStepExecutionResponse {
    executionId: string
    sourceStepExecutionId: string
    replacementStepExecutionId: string
    retryCommandId: string
    status: 'ACCEPTED'
    reused: boolean
}

export interface DeadLettersResponse {
    logs: ExecutionLog[]
    pagination: CapsPagination
}

export type TrendsResponse = AnalyticsTrend[]
export type TopErrorsResponse = TopError[]
export type TopFailingStepsResponse = TopFailingStep[]
export type DurationsResponse = PipelineDuration[]

/** POST /monitoring/pipelines/:id/trigger success body */
export interface TriggerPipelineResponse {
    executionId: string
    skipped: boolean
    skipReason?: string
}

/** Subset of CHAP fields from GET /system/info (caps.chap.info) */
export type ChapSystemInfo = {
    chap_core_version?: string
    python_version?: string
    revision?: string
    server_date?: string
    server_time_zone_id?: string
    auth_required?: boolean
}

export type ClimateApiInfo = {
    app_version: string
    python_version: string
    uvicorn_version: string
    read_only?: boolean
}

/** Subset of DHIS2 system info — excludes DB URLs, JVM args, etc. */
export interface DhisSystemInfoSummary {
    version?: string
    contextPath?: string
    systemName?: string
    serverDate?: string
    revision?: string
}

export interface ConnectedSystemBlock<T> {
    connected: boolean
    info?: T | null
}

export interface CapsSystemInfoPayload {
    version: string
    chap: ConnectedSystemBlock<ChapSystemInfo>
    dhis: ConnectedSystemBlock<DhisSystemInfoSummary>
    climateApi: ConnectedSystemBlock<ClimateApiInfo>
}

/** GET /system/info */
export interface SystemInfoResponse {
    success: boolean
    caps: CapsSystemInfoPayload
}

export interface SourceRouteTestResponse {
    routeCode: string
    reachable: boolean
    user?: { username: string | null; displayName: string | null }
    system?: {
        systemName: string | null
        version: string | null
        revision: string | null
        contextPath: string | null
        serverDate: string | null
        analyticsUpTo: string | null
    }
    error?: string
    code?: string
}

export type OrgUnitMatchValue = 'id' | 'code'

export type RemoteItemType = 'DATA_ELEMENT' | 'INDICATOR' | 'PROGRAM_INDICATOR'

/** PULL: instance → staging. PUSH: staging → instance. */
export type MappingDirection = 'PULL' | 'PUSH'

/** A remote item of a connected instance paired with a staging data element. */
export interface InstanceMapping {
    remoteItem: string
    remoteItemType: RemoteItemType
    stagingDataElement: string
    direction: MappingDirection
}

/** A pull or push step that goes through a connected instance. */
export interface InstanceStepUsage {
    stepId: string
    stepName: string
    handlerKey: string
    direction: MappingDirection
    pipelineId: string
    pipelineName: string
    fromTemplate: boolean
    /** Staging data elements a mapped step moves. */
    mapped: string[] | null
    /** Older steps that still list their own items: how many. */
    legacyItems: number | null
}

/** GET /instances/:code */
export interface InstanceDetail {
    routeCode: string
    /** False until the instance's settings are saved once. */
    configured: boolean
    orgUnitMatch: OrgUnitMatchValue
    mappings: InstanceMapping[]
    steps: InstanceStepUsage[]
}

/** GET /instances */
export interface InstanceSummary {
    routeCode: string
    orgUnitMatch: OrgUnitMatchValue
    mappings: number
    updatedAt: string
}

export interface PutInstanceBody {
    orgUnitMatch: OrgUnitMatchValue
    mappings: InstanceMapping[]
}

/** GET /mappings: every instance's mappings. */
export interface MappingWithInstance extends InstanceMapping {
    routeCode: string
}

export interface CreatePipelineBody {
    name: string
    description?: string
    isActive: boolean
    concurrencyPolicy: 'ALLOW' | 'SKIP' | 'REPLACE'
    config?: Record<string, unknown>
}

export type UpdatePipelineBody = Partial<CreatePipelineBody>

export interface CreateStepBody {
    name: string
    description?: string
    handlerKey: string
    stepOrder: number
    maxRetries?: number
    retryDelayMs?: number
    handlerConfig?: Record<string, unknown>
    inputSchema?: Record<string, unknown>
}

export type UpdateStepBody = Partial<CreateStepBody>

export interface CreateScheduleBody {
    name: string
    description?: string
    cronExpr: string
    inputContext?: Record<string, unknown>
}

export interface UpdateScheduleBody {
    name?: string
    description?: string | null
    cronExpr?: string
    inputContext?: Record<string, unknown>
}

/** JSON Schema object from GET /handlers (draft-2020-12). */
export type HandlerJsonSchema = Record<string, unknown>

/** Connector conditions compare counts with a number */
export type HandlerOutputType = 'number'

/** One field of a step's result (`step_<n>_output.<key>`). */
export type HandlerOutputField = {
    key: string
    label: string
    type: HandlerOutputType
}

/** A step's result: listed fields, or its input passed through unchanged. */
export type HandlerOutputs =
    | { fields: HandlerOutputField[] }
    | { passThrough: true }

export type HandlerDescriptor = {
    key: string
    displayName: string
    description: string
    tags: string[]
    queueName: string
    schemas?: {
        config?: HandlerJsonSchema
        context?: HandlerJsonSchema
    }
    /** Missing on engines older than pipeline connectors */
    outputs?: HandlerOutputs
}

export type ListHandlersResponse = {
    handlers: HandlerDescriptor[]
}

export interface ListEvaluationsResponse {
    evaluations: Evaluation[]
    error?: string
    code?: string
}

/** `setup` is null when the evaluation has no prediction setup in CHAP yet. */
export interface GetPredictionSetupResponse {
    setup: PredictionSetup | null
    error?: string
    code?: string
}

export function paginationToPageCount(p: CapsPagination): number {
    return Math.max(1, p.pages)
}

export type ClimateTemporalExtent = {
    start?: string | null
    end?: string | null
}

/** The subset of a STAC 1.1 collection (with the datacube and CF extensions) CAPS reads. */
export type StacCollection = {
    type: 'Collection'
    id: string
    stac_extensions?: string[]
    title?: string
    description?: string
    license?: string
    keywords?: string[]
    extent?: {
        spatial?: { bbox?: number[][] }
        temporal?: { interval?: Array<[string | null, string | null]> }
    }
    'cube:dimensions'?: Record<
        string,
        {
            type: string
            extent?: unknown[]
            step?: string | number | null
            /** Listed when there is no step, e.g. for dekads. */
            values?: unknown[]
        }
    >
    'cube:variables'?: Record<
        string,
        {
            type?: string
            unit?: string
            description?: string
            'cf:standard_name'?: string
        }
    >
    providers?: Array<{ name: string; url?: string }>
    assets?: Record<
        string,
        { href: string; type?: string; title?: string; roles?: string[] }
    >
    renders?: Record<string, { 'open_climate_service:variable'?: string }>
    links?: Array<{ rel: string; href: string; type?: string; title?: string }>
}

export type StacCollectionListResponse = {
    collections: StacCollection[]
}

/** A published climate collection, flattened from STAC for display and pipeline config. */
export type ClimateCollection = {
    id: string
    title: string
    description?: string
    variable?: string
    units?: string
    variables: Array<{ name: string; unit?: string; standardName?: string }>
    /** Derived from the temporal step: daily, weekly, monthly…, dekadal, or irregular. */
    periodType?: string
    extent: { temporal: ClimateTemporalExtent; bbox?: number[] }
    providers: Array<{ name: string; url?: string }>
    license?: string
}

export type ClimateTemplateSpatialExtent = {
    bbox: [number, number, number, number]
}

export type ClimateTemplateTemporalExtent = {
    begin: string
    end: string
    resolution?: string
}

export type ClimateTemplateExtents = {
    spatial: ClimateTemplateSpatialExtent
    temporal: ClimateTemplateTemporalExtent
}

export type ClimateTemplateSync = {
    kind: string
}

export type ClimateTemplateIngestion = {
    plugin: string
    params: Record<string, unknown>
}

export type ClimateDataSource = {
    id: string
    name: string
    short_name?: string | null
    variable: string
    period_type: string
    temporal_direction?: string
    sync?: ClimateTemplateSync
    extents?: ClimateTemplateExtents
    ingestion?: ClimateTemplateIngestion
}

export type CreateClimateIngestionRequest = {
    dataset_id: string
    start?: string | null
    end?: string | null
    overwrite?: boolean
    publish?: boolean
}

export type ClimateIngestionResponse = {
    ingestion_id: string
    status: string
}

export type ClimateAsyncJobAcceptedResponse = {
    jobId: string
    status: 'accepted'
    ingestion_id?: string
}

export type ClimateJobStatus =
    | 'accepted'
    | 'running'
    | 'retrying'
    | 'successful'
    | 'failed'
    | 'cancelled'

export type ClimateJobRecord = {
    jobID: string
    processID: string
    type: string
    status: ClimateJobStatus
    createdAt: string
    startedAt?: string | null
    finishedAt?: string | null
    progress?: {
        done?: number | null
        total?: number | null
        percent?: number | null
        message?: string | null
    }
    error?: { type: string; message: string } | null
    cancelRequested: boolean
    links?: Array<{ href: string; rel: string; title?: string }>
}

export type ActiveClimateJob = {
    jobId: string
    kind: 'ingestion' | 'sync'
    datasetId: string | null
    status: ClimateJobStatus
    createdAt: string
}

export type ActiveClimateJobsResponse = {
    jobs: ActiveClimateJob[]
}

export type SyncClimateDatasetRequest = {
    end?: string | null
    publish?: boolean
}

export type ClimateSyncDetail = {
    source_dataset_id: string
    sync_kind: string
    action: string
    reason: string
    message: string
    current_start?: string | null
    current_end?: string | null
    target_end?: string | null
    target_end_source: string
    delta_start?: string | null
    delta_end?: string | null
}

export type ClimateSyncResponse = {
    sync_id?: string | null
    status: string
    message?: string | null
    sync_detail?: ClimateSyncDetail | null
}

// --- Open Geo Service pipelines (engine `/climate/pipelines`) ---

export type GeoserviceDeliveryMode = 'dry_run' | 'live' | 'paused'

export type GeoservicePipelineSpec = {
    id: string
    name?: string | null
    workflow: { id: string; arguments: Record<string, unknown> }
    destination: { plugin: string; settings: Record<string, unknown> }
    delivery: { mode: GeoserviceDeliveryMode; policy: 'on_update' | 'manual' }
}

export type GeoserviceValidationCheck = {
    id: string
    status: 'pass' | 'fail' | 'skip'
    message: string
}

export type GeoserviceDryRun = {
    ran_at: string
    start: string
    end: string
    values: number
    periods: string[]
    report?: Record<string, unknown> | null
    rendered_only?: boolean
    error?: string | null
}

export type GeoservicePipelineRunView = {
    run_id: string
    status: string
    mode: 'dry_run' | 'live'
    start: string
    end: string
    submitted_at?: string
    failure?: { stage: string; message: string } | null
    delivery_submitted?: number | null
    delivery_conflicts?: number | null
}

export type GeoservicePipeline = {
    spec: GeoservicePipelineSpec
    revision: number
    created_at: string
    updated_at?: string | null
    /** Whether the current bindings passed a dry run, which going live needs. */
    approved: boolean
    validation?: { valid: boolean; checks: GeoserviceValidationCheck[] } | null
    dry_run?: GeoserviceDryRun | null
    trigger: { policy: 'on_update' | 'manual'; datasets: string[] }
    inputs: Array<{
        kind: 'dataset' | 'features'
        id: string
        name: string
        parameter: string
    }>
    workflow: { id: string; title: string; arguments: Record<string, unknown> }
    destination: {
        plugin: string
        title: string
        settings: Array<{
            name: string
            title: string
            value?: unknown
            label?: string | null
            rows?: Array<
                Array<{
                    name: string
                    title: string
                    value?: unknown
                    label?: string | null
                }>
            > | null
        }>
    }
    latest_run?: GeoservicePipelineRunView | null
}

export type GeoserviceWorkflowParameterOption = {
    name: string
    description?: string
    schema: Record<string, unknown>
    default?: unknown
    required: boolean
}

export type GeoservicePipelineOptions = {
    workflows: Array<{
        id: string
        summary: string
        description?: string | null
        parameters: GeoserviceWorkflowParameterOption[]
        intervalParameters: string[]
    }>
    datasets: Array<{
        id: string
        name: string
        variable?: string
        periodType?: string
    }>
    collections: Array<{
        id: string
        name: string
        featureCount?: number | null
        geometryTypes: string[]
    }>
    connections: string[]
}

export type GeoservicePipelineCreateBody = {
    id: string
    name?: string | null
    workflow: { id: string; arguments: Record<string, unknown> }
    destination: { plugin: string; settings: Record<string, unknown> }
    delivery?: { mode?: GeoserviceDeliveryMode }
}

export type GeoservicePipelineChangeBody = Omit<
    GeoservicePipelineCreateBody,
    'id'
> & {
    revision: number
}

/** GET /chap/models */
export interface ListChapModelsResponse {
    models: ChapModel[]
    error?: string
    code?: string
}

/** GET /chap/backtest-parameters */
export interface ListBacktestParametersResponse {
    parameters: BacktestParameter[]
    error?: string
    code?: string
}

/** GET /chap/datasets/:id/rows; `rows` is null when CHAP has no such dataset */
export interface ChapDatasetRowsResponse {
    rows: ChapDatasetRow[] | null
    columns: string[]
    error?: string
    code?: string
}

/** POST /connectors/runs/:id/approve and /reject */
export interface ConnectorRunDecisionBody {
    /** Who decided, as the app knows them: the engine has no user of its own */
    decidedBy?: string
    note?: string
}
