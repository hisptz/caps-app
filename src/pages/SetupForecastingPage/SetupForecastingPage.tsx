import { emptyDatasetDraft, type DatasetDraft } from '@chap-blocks/ui/datasets'
import { useAlert, useDataEngine } from '@dhis2/app-runtime'
import i18n from '@dhis2/d2-i18n'
import { Button, IconArrowLeft16, NoticeBox } from '@dhis2/ui'
import { zodResolver } from '@hookform/resolvers/zod'
import React, { useEffect, useMemo, useState } from 'react'
import { FormProvider, useForm, useWatch } from 'react-hook-form'
import { useNavigate, useParams } from 'react-router'
import { DatasetStep } from './components/DatasetStep'
import { EvaluationStep } from './components/EvaluationStep'
import { ReviewStep } from './components/ReviewStep'
import { StagesStep } from './components/StagesStep'
import classes from './SetupForecastingPage.module.css'
import { CapsApiError } from '@/capsApi/client'
import {
    useChapModelsQuery,
    useDatasetVariables,
} from '@/modules/chap-onboarding/hooks/useOnboardingData'
import {
    onboardingFormSchema,
    type OnboardingFormValues,
} from '@/modules/chap-onboarding/schemas/onboardingFormSchema'
import {
    DEFAULT_EVALUATION,
    DEFAULT_STAGES,
    fromOnboardingParams,
    toOnboardingParams,
} from '@/modules/chap-onboarding/utils/onboardingDraft'
import {
    useTemplateMutations,
    useTemplatePreviewQuery,
    useWorkflowQuery,
    useWorkflowTemplateSetupQuery,
} from '@/modules/workflows/hooks/useWorkflows'
import pageClasses from '@/pages/PipelineDetailPage/PipelineDetailPage.module.css'
import { PageLoader } from '@/shared/components/ui/PageLoader'
import shellClasses from '@/shared/components/ui/PageShell/PageShell.module.css'
import {
    CHAP_ONBOARDING_TEMPLATE,
    type OnboardingEvaluation,
    type OnboardingParams,
    type OnboardingPrediction,
    type TemplateIssue,
    type WorkflowTemplateSetup,
} from '@/shared/types/caps'

type Step = 'dataset' | 'stages' | 'evaluation' | 'review'

const STEP_LABEL: Record<Step, string> = {
    dataset: i18n.t('Dataset'),
    stages: i18n.t('Stages'),
    evaluation: i18n.t('Evaluation'),
    review: i18n.t('Review'),
}

type ErrorBody = {
    code?: string
    details?: {
        errors?: TemplateIssue[]
        editedPipelines?: WorkflowTemplateSetup['editedPipelines']
    }
}

function errorBody(err: unknown): ErrorBody | undefined {
    return err instanceof CapsApiError && typeof err.body === 'object'
        ? (err.body as ErrorBody)
        : undefined
}

/** CHAP model ids are numbers; saved parameters may hold them as strings */
function formEvaluation(
    evaluation: OnboardingEvaluation
): OnboardingFormValues['evaluation'] {
    return { ...evaluation, modelIds: evaluation.modelIds.map(Number) }
}

const DEFAULT_VALUES: OnboardingFormValues = {
    description: '',
    stages: DEFAULT_STAGES,
    evaluation: formEvaluation(DEFAULT_EVALUATION),
}

/**
 * Set up forecasting: define a CHAP dataset, choose what CAPS does around it, and create the
 * onboarding workflow (ingest → dataset → review → evaluations). Also edits such a workflow.
 */
const SetupForecastingPage: React.FC = () => {
    const { id } = useParams<{ id?: string }>()
    const editing = Boolean(id)
    const engine = useDataEngine()
    const navigate = useNavigate()
    const { show } = useAlert(
        ({ message }) => message,
        ({ type }) => ({ ...type, duration: 6000 })
    )

    const variables = useDatasetVariables(engine)
    const models = useChapModelsQuery(engine)
    const workflowQuery = useWorkflowQuery(engine, id)
    const setupQuery = useWorkflowTemplateSetupQuery<OnboardingParams>(
        engine,
        id,
        editing
    )
    const { createFromTemplateMutation, updateSetupMutation } =
        useTemplateMutations(engine)

    const [step, setStep] = useState<Step>('dataset')
    const [draft, setDraft] = useState<DatasetDraft>(() =>
        emptyDatasetDraft('MONTHLY')
    )
    const [prediction, setPrediction] = useState<OnboardingPrediction | null>(
        null
    )
    const [loaded, setLoaded] = useState(!editing)
    const [edited, setEdited] = useState<
        WorkflowTemplateSetup['editedPipelines'] | null
    >(null)

    const form = useForm<OnboardingFormValues>({
        resolver: zodResolver(onboardingFormSchema),
        defaultValues: DEFAULT_VALUES,
    })

    // Editing starts from the saved parameters
    useEffect(() => {
        if (setupQuery.data && !loaded) {
            const state = fromOnboardingParams(setupQuery.data.params)
            setDraft(state.draft)
            setPrediction(state.prediction)
            form.reset({
                description: state.description ?? '',
                stages: state.stages,
                evaluation: formEvaluation(state.evaluation),
            })
            form.clearErrors()
            setLoaded(true)
        }
    }, [setupQuery.data, loaded, form])

    const values = useWatch({ control: form.control })
    const evaluate = values.stages?.evaluate ?? true
    const steps: Step[] = evaluate
        ? ['dataset', 'stages', 'evaluation', 'review']
        : ['dataset', 'stages', 'review']

    const built = useMemo(() => {
        if (step !== 'review') {
            return null
        }
        const formValues = form.getValues()
        return toOnboardingParams(
            {
                draft,
                description: formValues.description || undefined,
                stages: formValues.stages,
                evaluation: formValues.evaluation,
                prediction,
            },
            variables.sources
        )
    }, [step, draft, prediction, variables.sources, values, form])
    const params = built?.params ?? null
    const preview = useTemplatePreviewQuery<OnboardingParams>(
        engine,
        CHAP_ONBOARDING_TEMPLATE,
        params
    )

    const back = editing ? `/workflows/${id}` : '/workflows/new'
    const goTo = (next: Step) => {
        form.clearErrors('root')
        setEdited(null)
        setStep(next)
        window.scrollTo({ top: 0 })
    }
    const after = (current: Step) => steps[steps.indexOf(current) + 1]!
    const before = (current: Step) => steps[steps.indexOf(current) - 1]!

    const onError = (err: unknown, fallback: string) => {
        const body = errorBody(err)
        if (body?.code === 'template_edited' && body.details?.editedPipelines) {
            setEdited(body.details.editedPipelines)
            return
        }
        form.setError('root', {
            message: body?.details?.errors?.length
                ? body.details.errors.map((e) => e.message).join(' ')
                : err instanceof Error
                  ? err.message
                  : fallback,
        })
    }

    const create = (start: boolean) => {
        if (!params) {
            return
        }
        createFromTemplateMutation.mutate(
            {
                template: CHAP_ONBOARDING_TEMPLATE,
                body: { params, start },
            },
            {
                onSuccess: ({ workflow }) => {
                    show({
                        message: start
                            ? i18n.t('Workflow created; onboarding started')
                            : i18n.t('Workflow created'),
                        type: { success: true },
                    })
                    navigate(`/workflows/${workflow.id}`)
                },
                onError: (err) =>
                    onError(err, i18n.t('Could not create the workflow')),
            }
        )
    }

    const save = (force: boolean) => {
        if (!params || !id) {
            return
        }
        setEdited(null)
        updateSetupMutation.mutate(
            { id, body: { params, force } },
            {
                onSuccess: () => {
                    show({
                        message: i18n.t('Workflow setup updated'),
                        type: { success: true },
                    })
                    navigate(`/workflows/${id}`)
                },
                onError: (err) =>
                    onError(err, i18n.t('Could not update the setup')),
            }
        )
    }

    if (
        variables.isLoading ||
        (editing && (workflowQuery.isLoading || setupQuery.isLoading)) ||
        !loaded
    ) {
        if (editing && (setupQuery.isError || workflowQuery.isError)) {
            const err = setupQuery.error ?? workflowQuery.error
            return (
                <div className={shellClasses.pageRoot}>
                    <NoticeBox error title={i18n.t('Could not load the setup')}>
                        {err instanceof Error ? err.message : null}
                    </NoticeBox>
                </div>
            )
        }
        return <PageLoader />
    }
    if (editing && setupQuery.data?.template !== CHAP_ONBOARDING_TEMPLATE) {
        return (
            <div className={shellClasses.pageRoot}>
                <NoticeBox error title={i18n.t('Not a forecasting setup')}>
                    {i18n.t(
                        'This workflow was not made by “Set up forecasting”.'
                    )}
                </NoticeBox>
            </div>
        )
    }

    const pending =
        createFromTemplateMutation.isPending || updateSetupMutation.isPending
    const current = steps.includes(step) ? step : 'review'
    const modelsError =
        models.data?.error ??
        (models.isError
            ? i18n.t('CHAP could not be reached for its models.')
            : undefined)

    return (
        <div className={shellClasses.pageRoot}>
            <div className={pageClasses.breadcrumb}>
                <Button
                    small
                    icon={<IconArrowLeft16 />}
                    onClick={() => navigate(back)}
                >
                    {editing
                        ? (workflowQuery.data?.name ?? i18n.t('Workflow'))
                        : i18n.t('Templates')}
                </Button>
            </div>
            <div className={pageClasses.header}>
                <div>
                    <h2>
                        {editing
                            ? i18n.t('Edit forecasting setup')
                            : i18n.t('Set up forecasting')}
                    </h2>
                    <p className={pageClasses.description}>
                        {i18n.t(
                            'Build a CHAP dataset from your data, evaluate models on it, then start routine predictions with the one you pick.'
                        )}
                    </p>
                </div>
            </div>

            {editing && prediction && (
                <NoticeBox title={i18n.t('Routine predictions are on')}>
                    {i18n.t(
                        'This workflow already runs predictions; saving keeps them as they are.'
                    )}
                </NoticeBox>
            )}
            {editing && setupQuery.data?.editedPipelines.length ? (
                <NoticeBox warning title={i18n.t('Changed by hand')}>
                    {i18n.t(
                        'Saving replaces changes made to {{names}} since the setup made them.',
                        {
                            names: setupQuery.data.editedPipelines
                                .map((p) => p.name)
                                .join(', '),
                        }
                    )}
                </NoticeBox>
            ) : null}

            <ol className={classes.steps}>
                {steps.map((s, index) => {
                    const done = index < steps.indexOf(current)
                    return (
                        <li
                            key={s}
                            className={[
                                classes.step,
                                s === current ? classes.stepCurrent : '',
                                done ? classes.stepDone : '',
                            ].join(' ')}
                        >
                            <span className={classes.stepNum}>{index + 1}</span>
                            {STEP_LABEL[s]}
                        </li>
                    )
                })}
            </ol>

            <FormProvider {...form}>
                {current === 'dataset' && (
                    <DatasetStep
                        initialDraft={draft}
                        draft={draft}
                        variables={variables.variables}
                        models={models.data?.models ?? []}
                        modelsError={modelsError}
                        geoserviceError={variables.geoserviceError}
                        onChange={setDraft}
                        onNext={(next) => {
                            setDraft(next)
                            goTo('stages')
                        }}
                        onCancel={() => navigate(back)}
                    />
                )}
                {current === 'stages' && (
                    <StagesStep
                        draft={draft}
                        sources={variables.sources}
                        pipelines={variables.pipelines}
                        dataElements={variables.dataElements}
                        onBack={() => goTo('dataset')}
                        onNext={() => goTo(after('stages'))}
                    />
                )}
                {current === 'evaluation' && (
                    <EvaluationStep
                        draft={draft}
                        models={models.data?.models ?? []}
                        modelsLoading={models.isLoading}
                        useChapDefaults={!editing}
                        onBack={() => goTo('stages')}
                        onNext={() => goTo('review')}
                    />
                )}
                {current === 'review' && (
                    <ReviewStep
                        editing={editing}
                        blockers={built?.errors ?? []}
                        preview={params ? preview.data : undefined}
                        checking={preview.isFetching}
                        previewError={
                            preview.isError
                                ? preview.error instanceof Error
                                    ? preview.error.message
                                    : i18n.t('The engine did not answer')
                                : null
                        }
                        pending={pending}
                        rootError={form.formState.errors.root?.message}
                        edited={edited}
                        onBack={() => goTo(before('review'))}
                        onCreate={create}
                        onSave={save}
                    />
                )}
            </FormProvider>
        </div>
    )
}

export default SetupForecastingPage
