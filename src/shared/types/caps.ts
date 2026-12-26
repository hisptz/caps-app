/** A CHAP evaluation (backtest). `predictionSetupId` is null until one is created in CHAP. */
export interface Evaluation {
    id: number
    name: string
    modelId: string
    modelDisplayName: string
    datasetName: string
    periodType: string | null
    created: string | null
    predictionSetupId: number | null
    predictionSetupName?: string | null
}

export interface CovariateSource {
    covariate: string
    dataElementId: string
}

export interface QuantileTarget {
    quantile: string
    dataElementId: string
}
export interface PredictionSetup {
    id: number
    name: string
    created: string | null
    backtestId: number
    configuredModel: { id: number; name: string }
    startPeriod: string | null
    orgUnits: string[]
    covariateSources: CovariateSource[]
    periodType: string | null
    scheduleCronExpression: string | null
    scheduleEnabled: boolean
    quantileTargets: QuantileTarget[]
}

export type ConcurrencyPolicy = 'ALLOW' | 'SKIP' | 'REPLACE'
export type ScheduleStatus = 'ACTIVE' | 'PAUSED'
export type PipelineExecutionStatus =
    | 'PENDING'
    | 'RUNNING'
    | 'AWAITING_STEP'
    | 'COMPLETED'
    | 'FAILED'
    | 'CANCELLED'
    | 'PAUSED'
export type StepExecutionStatus =
    | 'PENDING'
    | 'RUNNING'
    | 'SUCCEEDED'
    | 'FAILED'
    | 'TIMED_OUT'
    | 'SKIPPED'
export type TaskExecutionStatus = 'PENDING' | 'RUNNING' | 'SUCCEEDED' | 'FAILED'
export type LogLevel = 'DEBUG' | 'INFO' | 'WARN' | 'ERROR'
export type EmbeddedPipeline = { name: string } & Partial<Pipeline>

export interface Pipeline {
    id: string
    name: string
    description: string | null
    isActive: boolean
    concurrencyPolicy: ConcurrencyPolicy
    config?: Record<string, unknown> | null
    createdAt: string
    updatedAt: string
    _count: {
        steps: number
        executions: number
        schedules: number
    }
    /** The workflow this pipeline belongs to (at most one). */
    workflowId?: string | null
    workflow?: { id: string; name: string } | null
}

export interface PipelineStep {
    id: string
    pipelineId: string
    name: string
    description: string | null
    handlerKey: string
    stepOrder: number
    maxRetries: number
    retryDelayMs: number
    inputSchema: unknown | null
    handlerConfig: Record<string, unknown> | null
}

export interface PipelineSchedule {
    id: string
    pipelineId: string
    name: string
    description: string | null
    status: ScheduleStatus
    cronExpr: string
    inputContext: Record<string, unknown> | null
    lastRunAt: string | null
    nextRunAt: string | null
    createdAt: string
}

export interface PipelineExecution {
    id: string
    pipelineId: string
    scheduleId: string | null
    status: PipelineExecutionStatus
    context: Record<string, unknown>
    currentStepIndex: number
    triggeredBy: string | null
    startedAt: string | null
    finishedAt: string | null
    createdAt: string
    pipeline?: EmbeddedPipeline
    stepExecutions?: StepExecution[]
    /** Connectors passed through to reach this execution (0 = started directly). */
    chainDepth?: number
    /** Detail only: the connector run that started this execution. */
    incomingConnectorRun?: IncomingConnectorRun | null
    /** Detail only: what this execution's connectors decided when it finished. */
    outgoingConnectorRuns?: OutgoingConnectorRun[]
    /** The workflow run this execution is part of; null when started on its own. */
    workflowRunId?: string | null
    /** Detail only. */
    workflowRun?: {
        id: string
        createdAt: string
        workflow: { id: string; name: string }
    } | null
}

export type StepAttemptKind = 'AUTOMATIC' | 'MANUAL'

export type RetryBlockedReason =
    | 'EXECUTION_NOT_FAILED'
    | 'ATTEMPT_NOT_FAILED'
    | 'NOT_CURRENT_STEP'
    | 'NOT_LATEST_ATTEMPT'
    | 'MISSING_STEP_SNAPSHOT'
    | 'ACTIVE_ATTEMPT_EXISTS'
    | 'NOT_RETRYABLE'
    | 'RETRY_IN_PROGRESS'
    | 'IDEMPOTENCY_KEY_CONFLICT'

/** Identical upstream conflicts collapsed into one row (see caps-engine `groupConflicts`). */
export interface ErrorConflict {
    value: string
    count: number
    /** First few objects (UIDs, row refs) that hit this conflict */
    objects: string[]
}

/** Structured failure context stored next to the short `errorMessage` headline. */
export interface ErrorDetails {
    source?: string
    httpStatus?: number
    request?: string
    description?: string
    conflicts?: ErrorConflict[]
    totalConflicts?: number
    /** Original message when `errorMessage` was truncated */
    fullMessage?: string
    [key: string]: unknown
}

/** The error columns shared by step and task executions. */
export type ExecutionError = Pick<
    StepExecution,
    'errorMessage' | 'errorStack' | 'errorDetails'
>

export interface StepExecution {
    id: string
    executionId: string
    stepId: string
    status: StepExecutionStatus
    attemptNumber: number
    attemptKind?: StepAttemptKind
    stepSnapshot?: Record<string, unknown> | null
    input: Record<string, unknown> | null
    output: Record<string, unknown> | null
    errorMessage: string | null
    errorStack: string | null
    errorDetails?: ErrorDetails | null
    startedAt: string | null
    finishedAt: string | null
    /** Authoritative eligibility from GET /monitoring/execution/:id */
    retryable?: boolean
    retryBlockedReason?: RetryBlockedReason | null
    step?: PipelineStep
    taskExecutions?: TaskExecution[]
    logs?: ExecutionLog[]
}

export interface TaskExecution {
    id: string
    stepExecutionId: string
    name: string
    taskOrder: number
    status: TaskExecutionStatus
    input: Record<string, unknown> | null
    output: Record<string, unknown> | null
    errorMessage: string | null
    errorStack: string | null
    errorDetails?: ErrorDetails | null
    startedAt: string | null
    finishedAt: string | null
}

export interface ExecutionLog {
    id: string
    executionId: string
    stepExecutionId: string | null
    taskExecutionId: string | null
    level: LogLevel
    message: string
    metadata: Record<string, unknown> | null
    loggedAt: string
}

export interface DashboardData {
    last24h: {
        total: number
        completed: number
        failed: number
        running: number
        awaitingStep: number
    }
    stuckExecutions: PipelineExecution[]
    recentFailures: PipelineExecution[]
    /** Connector runs whose evaluation is more than 10 minutes late. */
    overdueConnectorRuns?: OverdueConnectorRun[]
}

/** Which source outcome makes a connector run. */
export type ConnectorTriggerOn = 'COMPLETED' | 'FAILED' | 'FINISHED'

export type ConnectorRunStatus =
    | 'WAITING'
    /** Parked until someone approves or rejects it (connectors with `requiresApproval`) */
    | 'AWAITING_APPROVAL'
    | 'FIRED'
    | 'NOT_MET'
    | 'SKIPPED'
    | 'FAILED'
    | 'CANCELLED'
    /** Someone stopped it at the approval; nothing was started */
    | 'REJECTED'

export interface PipelineRef {
    id: string
    name: string
    isActive?: boolean
}

/**
 * Starts the target pipeline when the source pipeline finishes and the rule is met, or the
 * otherwise pipeline (if any) when it is not.
 * `condition` is JSONLogic over `{ context, status }` of the source execution.
 */
export interface PipelineConnector {
    id: string
    name: string
    description: string | null
    sourcePipelineId: string
    targetPipelineId: string
    /** Started instead of the target when the rule is not met; null = nothing. */
    otherwisePipelineId: string | null
    on: ConnectorTriggerOn
    condition: unknown
    /** Target context path -> dot path into the source execution's context. */
    inputMapping: Record<string, string>
    delayMinutes: number
    isActive: boolean
    /** Each run waits for someone to approve it before the target starts. */
    requiresApproval?: boolean
    createdAt: string
    updatedAt: string
    sourcePipeline?: PipelineRef
    targetPipeline?: PipelineRef
    otherwisePipeline?: PipelineRef | null
    _count?: { runs: number }
    /** The latest connector run only (newest first, at most one). */
    runs?: LatestConnectorRun[]
}

export type LatestConnectorRun = Pick<
    ConnectorRun,
    | 'id'
    | 'status'
    | 'startedOtherwise'
    | 'reason'
    | 'checkAt'
    | 'evaluatedAt'
    | 'createdAt'
> & {
    targetExecution: { id: string; status: PipelineExecutionStatus } | null
}

/** One decision a connector made for one finished source execution. */
export interface ConnectorRun {
    id: string
    connectorId: string
    sourceExecutionId: string
    targetExecutionId: string | null
    status: ConnectorRunStatus
    /** FIRED because the rule was not met: the otherwise pipeline was started. */
    startedOtherwise: boolean
    sourceStatus: PipelineExecutionStatus
    checkAt: string
    evaluatedAt: string | null
    reason: string | null
    /** Set while it waits for approval */
    awaitingApprovalSince?: string | null
    /** Who approved or rejected it, as the app reported, and when */
    decidedBy?: string | null
    decidedAt?: string | null
    decisionNote?: string | null
    createdAt: string
    updatedAt: string
}

export type IncomingConnectorRun = ConnectorRun & {
    connector: { id: string; name: string }
    sourceExecution: {
        id: string
        status: PipelineExecutionStatus
        pipeline: { id: string; name: string }
    }
}

export type OutgoingConnectorRun = ConnectorRun & {
    connector: {
        id: string
        name: string
        targetPipeline: { id: string; name: string }
        otherwisePipeline: { id: string; name: string } | null
    }
    targetExecution: { id: string; status: PipelineExecutionStatus } | null
}

export type OverdueConnectorRun = ConnectorRun & {
    connector: {
        id: string
        name: string
        sourcePipeline: { name: string }
        targetPipeline: { name: string }
        otherwisePipeline: { name: string } | null
    }
}

export type ConnectorRunListRow = ConnectorRun & {
    sourceExecution: {
        id: string
        status: PipelineExecutionStatus
        finishedAt: string | null
    }
    targetExecution: {
        id: string
        status: PipelineExecutionStatus
        createdAt: string
    } | null
}

export interface AnalyticsTrend {
    date: string
    status: PipelineExecutionStatus
    count: number
}

export interface TopError {
    errorMessage: string
    occurrenceCount: number
}

export interface TopFailingStep {
    stepName: string
    pipelineName: string
    failureCount: number
    avgAttempts: number
}

export interface PipelineDuration {
    pipelineName: string
    avgDurationSeconds: number
    p95DurationSeconds: number
    runCount: number
}

export interface ApiPagination {
    page: number
    pageSize: number
    total: number
    pageCount: number
}

/** Derived from a workflow run's executions; SKIPPED = nothing started. */
export type WorkflowRunStatus =
    | 'RUNNING'
    /** Nothing runs: a connector waits for someone to approve it */
    | 'AWAITING_APPROVAL'
    | 'COMPLETED'
    | 'FAILED'
    | 'CANCELLED'
    | 'SKIPPED'

/** A frame around pipelines with its own start; a pipeline is in at most one. */
export interface Workflow {
    id: string
    name: string
    description: string | null
    isActive: boolean
    cronExpr: string | null
    template: string | null
    lastRunAt: string | null
    nextRunAt: string | null
    createdAt: string
    updatedAt: string
}

/** A fixed range of weekly or monthly periods, e.g. to backfill history. */
export interface RunPeriodRange {
    periodType: 'WEEKLY' | 'MONTHLY'
    start: string
    end: string
}

/** A step that kept its own window in a fixed-range run, with why. */
export interface StepOutsideRange {
    pipelineName: string
    stepName: string
    reason: string
}

export interface WorkflowRunSummary {
    status: WorkflowRunStatus
    executionCount: number
    finishedAt: string | null
}

export interface SkippedWorkflowStart {
    pipelineId: string
    pipelineName: string
    reason: string
}

export interface WorkflowRun extends WorkflowRunSummary {
    id: string
    workflowId: string
    triggeredBy: string
    skipped: SkippedWorkflowStart[]
    /** Set when the run covered a fixed range instead of the steps' own windows. */
    period: RunPeriodRange | null
    createdAt: string
}

export interface WorkflowListItem extends Workflow {
    _count: { pipelines: number; runs: number }
    latestRun: ({ id: string; createdAt: string } & WorkflowRunSummary) | null
}

export interface WorkflowMember {
    id: string
    name: string
    description: string | null
    isActive: boolean
    _count: { steps: number }
    /** In order; names the step results connector conditions check */
    steps: PipelineStep[]
}

export type MergeTriggerRule = 'ALL_SUCCEEDED' | 'ALL_DONE'

export type MergeRunStatus =
    | 'WAITING'
    | 'FIRED'
    | 'NOT_MET'
    | 'SKIPPED'
    | 'FAILED'
    | 'TIMED_OUT'
    | 'CANCELLED'

/** Inside a workflow run, waits for several pipelines, then starts one more. */
export interface PipelineMerge {
    id: string
    name: string
    description: string | null
    workflowId: string
    targetPipelineId: string
    triggerRule: MergeTriggerRule
    timeoutMinutes: number
    /** JSONLogic over `{ context: { stepOutputs }, status }` of all sources. */
    condition: unknown
    isActive: boolean
    createdAt: string
    updatedAt: string
    targetPipeline?: PipelineRef
    sources: Array<{
        mergeId: string
        pipelineId: string
        /** From the merges list: with steps, to name what a condition checks */
        pipeline?: PipelineRef & { steps?: PipelineStep[] }
    }>
    workflow?: { id: string; name: string }
    runs?: Array<{
        id: string
        status: MergeRunStatus
        reason: string | null
        createdAt: string
    }>
}

export interface WorkflowDetail extends Workflow {
    pipelines: WorkflowMember[]
    connectors: PipelineConnector[]
    merges: PipelineMerge[]
    entryPipelineIds: string[]
}

export interface WorkflowRunDetail extends WorkflowRun {
    workflow: { id: string; name: string }
    executions: Array<{
        id: string
        status: PipelineExecutionStatus
        triggeredBy: string | null
        chainDepth: number
        startedAt: string | null
        finishedAt: string | null
        createdAt: string
        pipeline: { id: string; name: string }
    }>
    /** Each connector's decision in this run. */
    connectorRuns: Array<{
        id: string
        connectorId: string
        status: ConnectorRunStatus
        reason: string | null
        startedOtherwise: boolean
        targetExecutionId: string | null
    }>
    mergeRuns: Array<{
        id: string
        status: MergeRunStatus
        reason: string | null
        deadlineAt: string
        evaluatedAt: string | null
        targetExecutionId: string | null
        merge: { id: string; name: string; targetPipeline: { name: string } }
        arrivals: Array<{ pipelineId: string; status: PipelineExecutionStatus }>
    }>
    waitingConnectorRuns: Array<{
        id: string
        /** Missing from engines before approvals */
        status?: 'WAITING' | 'AWAITING_APPROVAL'
        awaitingApprovalSince?: string | null
        checkAt: string
        sourceExecutionId: string
        connector: {
            id: string
            name: string
            targetPipeline: { name: string }
        }
    }>
}

// ============================================================
// Workflow templates
// ============================================================

export interface WorkflowTemplate {
    id: string
    name: string
    description: string
}

export interface ClimateVariableParams {
    /** Open Geo Service dataset (an ingested collection) */
    datasetId: string
    /** Staging data element the values go into */
    dataElement: string
    aggregation: 'mean' | 'min' | 'max' | 'sum'
}

export interface TemplatePullItem {
    from: string
    fromType: 'DATA_ELEMENT' | 'INDICATOR' | 'PROGRAM_INDICATOR'
    into?: string
}

export type DiseaseParams =
    | { source: 'staging' }
    | {
          source: 'instance'
          routeCode: string
          /** Staging data elements pulled, from the instance's pull mappings */
          mapped?: string[]
          /** Workflows made before instance mappings list their own items */
          items?: TemplatePullItem[]
          orgUnitMatch?: 'id' | 'code'
      }

export interface ClimatePredictionParams {
    name: string
    description?: string
    cronExpr: string | null
    periodType: 'WEEKLY' | 'MONTHLY'
    orgUnit?: { level?: number; ids: string[] }
    recentPeriods: number
    climate: ClimateVariableParams[]
    disease: DiseaseParams
    prediction: {
        predictionSetupId: number
        periodsAhead: number
        notify: { users: string[]; userGroups: string[] }
    } | null
    runAnalytics?: boolean
    notify?: {
        onSuccess: { users: string[]; userGroups: string[] }
        onFailure: { users: string[]; userGroups: string[] }
    }
}

export interface TemplateIssue {
    path: string
    message: string
}

/** `dataset` and `evaluate` only come from the CHAP onboarding template */
export type TemplatePipelineRole =
    | 'climate'
    | 'disease'
    | 'prediction'
    | 'dataset'
    | 'evaluate'

export type TemplatePlanJoin =
    | {
          /** Missing from engines before several joins */
          key?: string
          kind: 'merge'
          /** Missing from engines before join names */
          name?: string
          sources: TemplatePipelineRole[]
          target: TemplatePipelineRole
      }
    | {
          key?: string
          kind: 'connector'
          name?: string
          source: TemplatePipelineRole
          target: TemplatePipelineRole
          requiresApproval?: boolean
      }

export interface TemplatePlan {
    workflow: {
        name: string
        description: string | null
        cronExpr: string | null
    }
    pipelines: Array<{
        role: TemplatePipelineRole
        name: string
        description: string
        steps: Array<{
            name: string
            /** Missing from engines before step descriptions */
            description?: string
            handlerKey: string
            handlerConfig: Record<string, unknown>
        }>
    }>
    /** The first join; null when the pipelines are not joined (one pipeline, or side by side) */
    join: TemplatePlanJoin | null
    /** Every join; missing from engines before several joins */
    joins?: TemplatePlanJoin[]
    /** The workflow runs once as soon as it is made */
    startOnCreate?: boolean
}

export interface TemplatePreview<P = ClimatePredictionParams> {
    params: P | null
    setup: {
        id: number
        name: string
        periodType: string | null
        orgUnits: string[]
        covariateSources: CovariateSource[]
    } | null
    plan: TemplatePlan | null
    errors: TemplateIssue[]
    warnings: TemplateIssue[]
}

export interface WorkflowTemplateSetup<P = ClimatePredictionParams> {
    template: string
    params: P
    editedPipelines: Array<{
        role: TemplatePipelineRole
        id: string
        name: string
    }>
}

// ============================================================
// CHAP onboarding template: dataset → review → evaluations → routine predictions
// ============================================================

export const CHAP_ONBOARDING_TEMPLATE = 'chap-onboarding'

export interface Dhis2Recipients {
    users: string[]
    userGroups: string[]
}

/** A climate column computed by an Open Geo Service pipeline into a table, read straight from it. */
export interface OnboardingClimateColumn {
    name: string
    label?: string
    /** The Open Geo Service pipeline that writes the column's table */
    pipelineId: string
    tableId: string
    collection: string
    reducer?: string
    /** Also kept in DHIS2: the data element, and the pipeline that delivers it there */
    dhis2?: { dataElementId: string; pipelineId: string }
}

export interface OnboardingEvaluation {
    modelIds: Array<number | string>
    nPeriods: number
    nSplits: number
    stride: number
    futureWeatherProvider: string
}

export interface OnboardingPrediction {
    predictionSetupId: number
    periodsAhead: number
    recentPeriods: number
    cronExpr: string | null
}

export interface OnboardingParams {
    name: string
    description?: string
    periodType: 'WEEKLY' | 'MONTHLY'
    orgUnit: { level?: number; ids: string[] }
    /** The periods the dataset covers, as DHIS2 period ids */
    history: { start: string; end: string }
    disease: {
        column: string
        dataItemId: string
        label?: string
        /** Pulled from a connected instance first; otherwise already in staging */
        pull?: { routeCode: string; orgUnitMatch?: 'id' | 'code' }
    }
    climate: OnboardingClimateColumn[]
    /** More columns already in staging, e.g. population */
    covariates: Array<{ name: string; dataItemId: string }>
    reviewData: boolean
    /** Null: onboarding ends once the dataset is in CHAP */
    evaluation: OnboardingEvaluation | null
    /** Set once a prediction setup is chosen: the workflow then predicts on a schedule */
    prediction: OnboardingPrediction | null
    notify: { modellers: Dhis2Recipients; onFailure: Dhis2Recipients }
}

/** A configured CHAP model, as choosing columns and models needs it (GET /chap/models). */
export interface ChapModel {
    id: number
    name: string
    displayName: string
    description: string | null
    /** "week", "month" or "any" */
    supportedPeriodType: string | null
    covariates: string[]
    additionalContinuousCovariates: string[]
    target: string
    archived: boolean
}

/** A backtest setting with CHAP's default (GET /chap/backtest-parameters). */
export interface BacktestParameter {
    name: string
    label: string
    description: string
    default: number | string
    type: string
    minimum?: number | null
}

/** One row per org unit and period, as CHAP stored the dataset; null for a missing value. */
export type ChapDatasetRow = {
    time_period: string
    location: string
} & Record<string, string | number | null>
