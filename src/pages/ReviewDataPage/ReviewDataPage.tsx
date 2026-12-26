import { useAlert, useDataEngine } from '@dhis2/app-runtime'
import i18n from '@dhis2/d2-i18n'
import {
    Button,
    ButtonStrip,
    DataTable,
    DataTableBody,
    DataTableCell,
    DataTableColumnHeader,
    DataTableHead,
    DataTableRow,
    IconArrowLeft16,
    NoticeBox,
    SingleSelectField,
    SingleSelectOption,
    TextAreaField,
} from '@dhis2/ui'
import { useQuery } from '@tanstack/react-query'
import React, { useMemo, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import classes from './ReviewDataPage.module.css'
import {
    useChapDatasetRowsQuery,
    useConnectorRunDecision,
    useCurrentUserName,
} from '@/modules/chap-onboarding/hooks/useOnboardingData'
import {
    datasetIdOf,
    summarizeDataset,
} from '@/modules/chap-onboarding/utils/onboardingRun'
import { useExecutionDetailQuery } from '@/modules/monitoring/hooks/capsMonitoringHooks'
import {
    useWorkflowQuery,
    useWorkflowRunQuery,
    useWorkflowRunsQuery,
} from '@/modules/workflows/hooks/useWorkflows'
import pageClasses from '@/pages/PipelineDetailPage/PipelineDetailPage.module.css'
import { PageLoader } from '@/shared/components/ui/PageLoader'
import shellClasses from '@/shared/components/ui/PageShell/PageShell.module.css'

const formatNumber = (value: number | null) =>
    value === null
        ? '–'
        : value.toLocaleString(undefined, { maximumFractionDigits: 2 })

/** Names of the dataset's org units, read from DHIS2. */
function useOrgUnitNames(ids: string[]): Map<string, string> {
    const engine = useDataEngine()
    const { data } = useQuery({
        queryKey: ['dhis2', 'orgUnitNames', ids],
        queryFn: async () => {
            const result = (await engine.query({
                orgUnits: {
                    resource: 'organisationUnits',
                    params: {
                        fields: 'id,displayName',
                        filter: `id:in:[${ids.join(',')}]`,
                        paging: false,
                    },
                },
            })) as {
                orgUnits: {
                    organisationUnits?: Array<{
                        id: string
                        displayName: string
                    }>
                }
            }
            return result.orgUnits.organisationUnits ?? []
        },
        enabled: ids.length > 0,
        staleTime: Infinity,
    })
    return useMemo(
        () => new Map((data ?? []).map((ou) => [ou.id, ou.displayName])),
        [data]
    )
}

/**
 * Review the dataset the onboarding run built in CHAP, then let the evaluations go on or
 * stop the run. Opened from the workflow page while its connector waits for approval.
 */
const ReviewDataPage: React.FC = () => {
    const { id, connectorRunId } = useParams<{
        id: string
        connectorRunId: string
    }>()
    const [searchParams] = useSearchParams()
    const engine = useDataEngine()
    const navigate = useNavigate()
    const { show } = useAlert(
        ({ message }) => message,
        ({ type }) => ({ ...type, duration: 6000 })
    )
    const [note, setNote] = useState('')
    const [orgUnit, setOrgUnit] = useState<string | undefined>()
    const [decisionError, setDecisionError] = useState<string | null>(null)

    const workflowQuery = useWorkflowQuery(engine, id)
    const runs = useWorkflowRunsQuery(engine, id, { page: 1, pageSize: 1 })
    const latestRun = useWorkflowRunQuery(engine, runs.data?.items[0]?.id)
    const waiting = latestRun.data?.waitingConnectorRuns.find(
        (r) => r.id === connectorRunId
    )
    const open = waiting?.status === 'AWAITING_APPROVAL'
    const executionId =
        searchParams.get('execution') ?? waiting?.sourceExecutionId
    const execution = useExecutionDetailQuery(engine, executionId ?? undefined)
    const datasetId = datasetIdOf(execution.data)
    const rowsQuery = useChapDatasetRowsQuery(engine, datasetId)
    const decidedBy = useCurrentUserName()
    const { approve, reject } = useConnectorRunDecision(engine)

    const summary = useMemo(
        () =>
            rowsQuery.data?.rows
                ? summarizeDataset(rowsQuery.data.rows, rowsQuery.data.columns)
                : null,
        [rowsQuery.data]
    )
    const names = useOrgUnitNames(summary?.orgUnits ?? [])
    const shownOrgUnit = orgUnit ?? summary?.orgUnits[0]
    const shownRows = useMemo(
        () =>
            (rowsQuery.data?.rows ?? [])
                .filter((r) => r.location === shownOrgUnit)
                .sort((a, b) => a.time_period.localeCompare(b.time_period)),
        [rowsQuery.data, shownOrgUnit]
    )

    const loading =
        workflowQuery.isLoading ||
        runs.isLoading ||
        (Boolean(runs.data?.items[0]) && latestRun.isLoading)
    if (loading) {
        return <PageLoader />
    }

    const decide = (kind: 'approve' | 'reject') => {
        if (!connectorRunId) {
            return
        }
        setDecisionError(null)
        const mutation = kind === 'approve' ? approve : reject
        mutation.mutate(
            {
                id: connectorRunId,
                body: {
                    ...(decidedBy ? { decidedBy } : {}),
                    ...(note.trim() ? { note: note.trim() } : {}),
                },
            },
            {
                onSuccess: () => {
                    show({
                        message:
                            kind === 'approve'
                                ? i18n.t('Data approved; evaluations start now')
                                : i18n.t('Onboarding stopped'),
                        type: { success: true },
                    })
                    navigate(`/workflows/${id}`)
                },
                onError: (err) =>
                    setDecisionError(
                        err instanceof Error
                            ? err.message
                            : i18n.t('Could not record the decision')
                    ),
            }
        )
    }

    const columns = rowsQuery.data?.columns ?? []
    const pending = approve.isPending || reject.isPending

    return (
        <div className={shellClasses.pageRoot}>
            <div className={pageClasses.breadcrumb}>
                <Button
                    small
                    icon={<IconArrowLeft16 />}
                    onClick={() => navigate(`/workflows/${id}`)}
                >
                    {workflowQuery.data?.name ?? i18n.t('Workflow')}
                </Button>
            </div>
            <div className={pageClasses.header}>
                <div>
                    <h2>{i18n.t('Review data')}</h2>
                    <p className={pageClasses.description}>
                        {i18n.t(
                            'The values CHAP stored for the dataset. Check that they look right before the evaluations use them.'
                        )}
                    </p>
                </div>
            </div>

            {!open && (
                <NoticeBox title={i18n.t('Nothing waits for review')}>
                    {i18n.t(
                        'This review was already decided, or the run moved on. The data below is shown as it is.'
                    )}
                </NoticeBox>
            )}
            {execution.isError && (
                <NoticeBox error title={i18n.t('Could not load the run')}>
                    {execution.error instanceof Error
                        ? execution.error.message
                        : null}
                </NoticeBox>
            )}
            {execution.data && datasetId === undefined && (
                <NoticeBox warning title={i18n.t('No dataset found')}>
                    {i18n.t(
                        'The run did not record which CHAP dataset it built.'
                    )}
                </NoticeBox>
            )}
            {rowsQuery.isLoading && datasetId !== undefined && <PageLoader />}
            {rowsQuery.data?.error && (
                <NoticeBox error title={i18n.t('Could not read the dataset')}>
                    {rowsQuery.data.error}
                </NoticeBox>
            )}

            {summary && (
                <>
                    <p className={classes.facts}>
                        {i18n.t(
                            'Dataset {{id}} · {{orgUnits}} org units · {{periods}} periods ({{first}} – {{last}}) · {{rows}} rows',
                            {
                                id: datasetId,
                                orgUnits: summary.orgUnits.length,
                                periods: summary.periods.length,
                                first: summary.periods[0] ?? '',
                                last: summary.periods.at(-1) ?? '',
                                rows: summary.rows,
                            }
                        )}
                    </p>

                    <h3 className={classes.sectionTitle}>
                        {i18n.t('Columns')}
                    </h3>
                    <DataTable>
                        <DataTableHead>
                            <DataTableRow>
                                <DataTableColumnHeader>
                                    {i18n.t('Column')}
                                </DataTableColumnHeader>
                                <DataTableColumnHeader align="right">
                                    {i18n.t('Missing')}
                                </DataTableColumnHeader>
                                <DataTableColumnHeader align="right">
                                    {i18n.t('Min')}
                                </DataTableColumnHeader>
                                <DataTableColumnHeader align="right">
                                    {i18n.t('Mean')}
                                </DataTableColumnHeader>
                                <DataTableColumnHeader align="right">
                                    {i18n.t('Max')}
                                </DataTableColumnHeader>
                            </DataTableRow>
                        </DataTableHead>
                        <DataTableBody>
                            {summary.columns.map((column) => (
                                <DataTableRow key={column.name}>
                                    <DataTableCell>
                                        <code>{column.name}</code>
                                    </DataTableCell>
                                    <DataTableCell
                                        align="right"
                                        error={column.missing > 0}
                                    >
                                        {summary.rows > 0
                                            ? i18n.t('{{count}} ({{share}}%)', {
                                                  count: column.missing,
                                                  share: Math.round(
                                                      (100 * column.missing) /
                                                          summary.rows
                                                  ),
                                              })
                                            : '–'}
                                    </DataTableCell>
                                    <DataTableCell align="right">
                                        {formatNumber(column.min)}
                                    </DataTableCell>
                                    <DataTableCell align="right">
                                        {formatNumber(column.mean)}
                                    </DataTableCell>
                                    <DataTableCell align="right">
                                        {formatNumber(column.max)}
                                    </DataTableCell>
                                </DataTableRow>
                            ))}
                        </DataTableBody>
                    </DataTable>

                    <h3 className={classes.sectionTitle}>{i18n.t('Values')}</h3>
                    <div className={classes.filter}>
                        <SingleSelectField
                            label={i18n.t('Org unit')}
                            filterable
                            noMatchText={i18n.t('No org units match')}
                            selected={shownOrgUnit}
                            onChange={({ selected }) => setOrgUnit(selected)}
                        >
                            {summary.orgUnits.map((ou) => (
                                <SingleSelectOption
                                    key={ou}
                                    value={ou}
                                    label={names.get(ou) ?? ou}
                                />
                            ))}
                        </SingleSelectField>
                    </div>
                    <div className={classes.tableScroll}>
                        <DataTable>
                            <DataTableHead>
                                <DataTableRow>
                                    <DataTableColumnHeader>
                                        {i18n.t('Period')}
                                    </DataTableColumnHeader>
                                    {columns.map((name) => (
                                        <DataTableColumnHeader
                                            key={name}
                                            align="right"
                                        >
                                            {name}
                                        </DataTableColumnHeader>
                                    ))}
                                </DataTableRow>
                            </DataTableHead>
                            <DataTableBody>
                                {shownRows.map((row) => (
                                    <DataTableRow key={row.time_period}>
                                        <DataTableCell>
                                            {row.time_period}
                                        </DataTableCell>
                                        {columns.map((name) => {
                                            const value = row[name]
                                            const empty =
                                                value === null ||
                                                value === undefined ||
                                                value === ''
                                            return (
                                                <DataTableCell
                                                    key={name}
                                                    align="right"
                                                    error={empty}
                                                >
                                                    {empty
                                                        ? '–'
                                                        : formatNumber(
                                                              Number(value)
                                                          )}
                                                </DataTableCell>
                                            )
                                        })}
                                    </DataTableRow>
                                ))}
                            </DataTableBody>
                        </DataTable>
                    </div>
                </>
            )}

            {open && (
                <div className={classes.decision}>
                    <TextAreaField
                        label={i18n.t('Note (optional)')}
                        helpText={i18n.t(
                            'Kept with the decision, e.g. why the run was stopped.'
                        )}
                        value={note}
                        onChange={({ value }) => setNote(value ?? '')}
                        rows={2}
                    />
                    {decisionError && (
                        <NoticeBox error title={i18n.t('Not recorded')}>
                            {decisionError}
                        </NoticeBox>
                    )}
                    <ButtonStrip>
                        <Button
                            primary
                            loading={approve.isPending}
                            disabled={pending}
                            onClick={() => decide('approve')}
                        >
                            {i18n.t('Looks right: run evaluations')}
                        </Button>
                        <Button
                            destructive
                            loading={reject.isPending}
                            disabled={pending}
                            onClick={() => decide('reject')}
                        >
                            {i18n.t('Stop onboarding')}
                        </Button>
                    </ButtonStrip>
                </div>
            )}
        </div>
    )
}

export default ReviewDataPage
