import i18n from '@dhis2/d2-i18n'
import {
    Button,
    ButtonStrip,
    CircularLoader,
    NoticeBox,
    Tag,
    TextAreaField,
} from '@dhis2/ui'
import React from 'react'
import { Controller, useFormContext } from 'react-hook-form'
import classes from '../SetupForecastingPage.module.css'
import type { OnboardingFormValues } from '@/modules/chap-onboarding/schemas/onboardingFormSchema'
import type {
    OnboardingParams,
    TemplateIssue,
    TemplatePipelineRole,
    TemplatePlanJoin,
    TemplatePreview,
    WorkflowTemplateSetup,
} from '@/shared/types/caps'

type Props = {
    editing: boolean
    /** What still stops the wizard before the engine can check it */
    blockers: string[]
    preview: TemplatePreview<OnboardingParams> | undefined
    checking: boolean
    previewError: string | null
    pending: boolean
    rootError?: string
    edited: WorkflowTemplateSetup['editedPipelines'] | null
    onBack: () => void
    onCreate: (start: boolean) => void
    onSave: (force: boolean) => void
}

function IssueList({ issues }: { issues: Array<TemplateIssue | string> }) {
    return (
        <ul className={classes.issues}>
            {issues.map((issue, index) => (
                <li key={index}>
                    {typeof issue === 'string' ? issue : issue.message}
                </li>
            ))}
        </ul>
    )
}

function joinText(
    join: TemplatePlanJoin,
    nameOf: (role: TemplatePipelineRole) => string
): string {
    if (join.kind === 'merge') {
        return i18n.t(
            '{{sources}} run at the same time; {{target}} starts once all have succeeded.',
            {
                sources: join.sources.map(nameOf).join(', '),
                target: nameOf(join.target),
            }
        )
    }
    return join.requiresApproval
        ? i18n.t(
              '{{target}} waits for someone to review the data after {{source}}.',
              { source: nameOf(join.source), target: nameOf(join.target) }
          )
        : i18n.t('{{target}} starts once {{source}} has succeeded.', {
              source: nameOf(join.source),
              target: nameOf(join.target),
          })
}

/** Step 4: what the onboarding run does, the engine's checks, then create. */
export function ReviewStep({
    editing,
    blockers,
    preview,
    checking,
    previewError,
    pending,
    rootError,
    edited,
    onBack,
    onCreate,
    onSave,
}: Props): React.ReactElement {
    const { control } = useFormContext<OnboardingFormValues>()
    const plan = blockers.length === 0 ? preview?.plan : undefined
    const errors = blockers.length === 0 ? (preview?.errors ?? []) : []
    const nameOf = (role: TemplatePipelineRole) =>
        plan?.pipelines.find((p) => p.role === role)?.name ?? role
    const joins = plan?.joins ?? (plan?.join ? [plan.join] : [])
    const targets = new Set(joins.map((j) => j.target))
    const blocked =
        blockers.length > 0 || errors.length > 0 || !plan || checking

    return (
        <div className={classes.panel}>
            <div className={classes.phase}>
                <h3 className={classes.panelTitle}>
                    {i18n.t('Review the onboarding run')}
                </h3>
                {checking && <CircularLoader extrasmall />}
            </div>
            <p className={classes.lead}>
                {i18n.t(
                    'CAPS creates these pipelines in one workflow. Routine predictions come later, once you pick an evaluation in CHAP and create a prediction setup from it.'
                )}
            </p>

            {blockers.length > 0 && (
                <NoticeBox error title={i18n.t('To fix in earlier steps')}>
                    <IssueList issues={blockers} />
                </NoticeBox>
            )}
            {previewError && (
                <NoticeBox error title={i18n.t('Could not check the setup')}>
                    {previewError}
                </NoticeBox>
            )}
            {errors.length > 0 && (
                <NoticeBox error title={i18n.t('To fix before saving')}>
                    <IssueList issues={errors} />
                </NoticeBox>
            )}
            {preview &&
                blockers.length === 0 &&
                preview.warnings.length > 0 && (
                    <NoticeBox warning title={i18n.t('Worth checking')}>
                        <IssueList issues={preview.warnings} />
                    </NoticeBox>
                )}

            {plan && (
                <ol className={classes.plan}>
                    {plan.pipelines.map((pipeline) => (
                        <li key={pipeline.role}>
                            <div className={classes.listRow}>
                                <strong>{pipeline.name}</strong>
                                {!targets.has(pipeline.role) && (
                                    <Tag neutral>
                                        {i18n.t('Starts the run')}
                                    </Tag>
                                )}
                            </div>
                            <ol className={classes.list}>
                                {pipeline.steps.map((step, index) => (
                                    <li key={index} title={step.description}>
                                        {step.name}
                                    </li>
                                ))}
                            </ol>
                        </li>
                    ))}
                </ol>
            )}
            {plan && joins.length > 0 && (
                <ul className={classes.list}>
                    {joins.map((join, index) => (
                        <li key={join.key ?? index} className={classes.muted}>
                            {joinText(join, nameOf)}
                        </li>
                    ))}
                </ul>
            )}

            <Controller
                name="description"
                control={control}
                render={({ field }) => (
                    <TextAreaField
                        label={i18n.t('Description (optional)')}
                        value={field.value ?? ''}
                        onChange={({ value }) => field.onChange(value)}
                        rows={2}
                    />
                )}
            />

            {rootError && (
                <NoticeBox error title={i18n.t('Not saved')}>
                    {rootError}
                </NoticeBox>
            )}
            {edited && (
                <NoticeBox warning title={i18n.t('Pipelines changed by hand')}>
                    <p>
                        {i18n.t('Saving replaces the steps of {{names}}.', {
                            names: edited.map((p) => p.name).join(', '),
                        })}
                    </p>
                    <Button
                        small
                        destructive
                        loading={pending}
                        onClick={() => onSave(true)}
                    >
                        {i18n.t('Replace their changes')}
                    </Button>
                </NoticeBox>
            )}

            <ButtonStrip>
                <Button onClick={onBack}>{i18n.t('Back')}</Button>
                {editing ? (
                    <Button
                        primary
                        loading={pending}
                        disabled={blocked}
                        onClick={() => onSave(false)}
                    >
                        {i18n.t('Save setup')}
                    </Button>
                ) : (
                    <>
                        <Button
                            loading={pending}
                            disabled={blocked}
                            onClick={() => onCreate(false)}
                        >
                            {i18n.t('Create without starting')}
                        </Button>
                        <Button
                            primary
                            loading={pending}
                            disabled={blocked}
                            onClick={() => onCreate(true)}
                        >
                            {i18n.t('Create and start onboarding')}
                        </Button>
                    </>
                )}
            </ButtonStrip>
        </div>
    )
}
