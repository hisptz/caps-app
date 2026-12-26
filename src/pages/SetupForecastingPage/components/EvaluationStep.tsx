import type { DatasetDraft } from '@chap-blocks/ui/datasets'
import { useDataEngine } from '@dhis2/app-runtime'
import i18n from '@dhis2/d2-i18n'
import {
    Button,
    ButtonStrip,
    Checkbox,
    InputField,
    NoticeBox,
    SingleSelectField,
    SingleSelectOption,
} from '@dhis2/ui'
import React, { useEffect } from 'react'
import { Controller, useFormContext } from 'react-hook-form'
import classes from '../SetupForecastingPage.module.css'
import { useBacktestParametersQuery } from '@/modules/chap-onboarding/hooks/useOnboardingData'
import type { OnboardingFormValues } from '@/modules/chap-onboarding/schemas/onboardingFormSchema'
import {
    modelColumns,
    runnableModels,
    targetColumnOf,
} from '@/modules/chap-onboarding/utils/onboardingDraft'
import type { ChapModel } from '@/shared/types/caps'

/** CHAP's weather providers that forecast; `observed` reads the window's own data, so it is left out. */
const WEATHER_PROVIDERS = [
    {
        value: 'climatology',
        label: i18n.t('Climatology (average of past years)'),
    },
    {
        value: 'damped_persistence',
        label: i18n.t('Damped persistence (recent values, fading to average)'),
    },
    {
        value: 'mstl_arima',
        label: i18n.t('MSTL + ARIMA (seasonal time-series forecast)'),
    },
]

const SETTINGS = ['nPeriods', 'nSplits', 'stride'] as const
type Setting = (typeof SETTINGS)[number]

/** CHAP's backtest parameter names for the form's settings */
const CHAP_NAME: Record<Setting, string> = {
    nPeriods: 'nPeriods',
    nSplits: 'nSplits',
    stride: 'stride',
}

const SETTING_LABEL: Record<Setting, string> = {
    nPeriods: i18n.t('Periods ahead to predict'),
    nSplits: i18n.t('Number of splits'),
    stride: i18n.t('Periods between splits'),
}

type Props = {
    draft: DatasetDraft
    models: ChapModel[]
    modelsLoading: boolean
    /** Keep saved settings when editing; a new setup takes CHAP's defaults */
    useChapDefaults: boolean
    onBack: () => void
    onNext: () => void
}

function missingFor(model: ChapModel, columns: Set<string>): string[] {
    return modelColumns(model).filter((name) => !columns.has(name))
}

/** Step 3: which models CHAP evaluates on the dataset, and how. */
export function EvaluationStep({
    draft,
    models,
    modelsLoading,
    useChapDefaults,
    onBack,
    onNext,
}: Props): React.ReactElement {
    const engine = useDataEngine()
    const { control, trigger, setValue, getFieldState, formState } =
        useFormContext<OnboardingFormValues>()
    const parameters = useBacktestParametersQuery(
        engine,
        draft.periodType === 'WEEKLY' ? 'WEEKLY' : 'MONTHLY'
    )

    // CHAP's defaults for the period type, unless someone changed the settings already
    useEffect(() => {
        if (!useChapDefaults || !parameters.data) {
            return
        }
        for (const setting of SETTINGS) {
            const chap = parameters.data.parameters.find(
                (p) => p.name === CHAP_NAME[setting]
            )
            const value = Number(chap?.default)
            if (
                Number.isFinite(value) &&
                !getFieldState(`evaluation.${setting}`).isDirty
            ) {
                setValue(`evaluation.${setting}`, value)
            }
        }
    }, [useChapDefaults, parameters.data, getFieldState, setValue])

    const target = targetColumnOf(draft)
    const columns = draft.columns.map((c) => c.name.trim())
    const runnable = new Set(
        runnableModels(
            { columns, targetColumn: target, periodType: draft.periodType },
            models
        ).map((m) => m.id)
    )
    const seen = new Set([
        ...columns.filter((c) => c !== target),
        'disease_cases',
    ])
    const listed = models
        .filter((m) => !m.archived)
        .sort(
            (a, b) =>
                Number(runnable.has(b.id)) - Number(runnable.has(a.id)) ||
                (a.displayName || a.name).localeCompare(b.displayName || b.name)
        )
    const help = (setting: Setting) =>
        parameters.data?.parameters.find((p) => p.name === CHAP_NAME[setting])
            ?.description

    const next = async () => {
        if (await trigger('evaluation')) {
            onNext()
        }
    }

    return (
        <div className={classes.panel}>
            <h3 className={classes.panelTitle}>{i18n.t('Evaluate models')}</h3>
            <p className={classes.lead}>
                {i18n.t(
                    'CHAP backtests each model on the dataset: it trains on the past, predicts periods it already has, and scores the predictions. You compare the results in CHAP’s modeling app.'
                )}
            </p>

            <h4 className={classes.phaseTitle}>{i18n.t('Models')}</h4>
            {modelsLoading ? (
                <p className={classes.help}>{i18n.t('Loading CHAP models…')}</p>
            ) : listed.length === 0 ? (
                <NoticeBox warning title={i18n.t('No models')}>
                    {i18n.t('CHAP has no models configured.')}
                </NoticeBox>
            ) : (
                <Controller
                    name="evaluation.modelIds"
                    control={control}
                    render={({ field }) => (
                        <div className={classes.models}>
                            {listed.map((model) => {
                                const ok = runnable.has(model.id)
                                const missing = missingFor(model, seen)
                                const checked = field.value.includes(model.id)
                                return (
                                    <div
                                        key={model.id}
                                        className={classes.model}
                                    >
                                        <Checkbox
                                            label={
                                                model.displayName || model.name
                                            }
                                            checked={checked}
                                            disabled={!ok && !checked}
                                            onChange={({ checked: on }) =>
                                                field.onChange(
                                                    on
                                                        ? [
                                                              ...field.value,
                                                              model.id,
                                                          ]
                                                        : field.value.filter(
                                                              (id) =>
                                                                  id !==
                                                                  model.id
                                                          )
                                                )
                                            }
                                        />
                                        <span className={classes.muted}>
                                            {ok
                                                ? modelColumns(model).join(', ')
                                                : missing.length > 0
                                                  ? i18n.t(
                                                        'Needs {{columns}}',
                                                        {
                                                            columns:
                                                                missing.join(
                                                                    ', '
                                                                ),
                                                        }
                                                    )
                                                  : i18n.t(
                                                        'Does not support this period type'
                                                    )}
                                        </span>
                                    </div>
                                )
                            })}
                        </div>
                    )}
                />
            )}
            {formState.errors.evaluation?.modelIds && (
                <p className={classes.fieldError}>
                    {formState.errors.evaluation.modelIds.message}
                </p>
            )}

            <h4 className={classes.phaseTitle}>{i18n.t('Settings')}</h4>
            {parameters.isError && (
                <p className={classes.help}>
                    {i18n.t(
                        'CHAP’s defaults could not be read; check the values.'
                    )}
                </p>
            )}
            <div className={classes.settings}>
                {SETTINGS.map((setting) => (
                    <Controller
                        key={setting}
                        name={`evaluation.${setting}`}
                        control={control}
                        render={({ field, fieldState }) => (
                            <InputField
                                type="number"
                                min="1"
                                label={SETTING_LABEL[setting]}
                                helpText={help(setting)}
                                value={
                                    Number.isFinite(field.value)
                                        ? String(field.value)
                                        : ''
                                }
                                onChange={({ value }) =>
                                    field.onChange(
                                        value === ''
                                            ? Number.NaN
                                            : Number(value)
                                    )
                                }
                                error={Boolean(fieldState.error)}
                                validationText={fieldState.error?.message}
                            />
                        )}
                    />
                ))}
            </div>

            <Controller
                name="evaluation.futureWeatherProvider"
                control={control}
                render={({ field, fieldState }) => (
                    <SingleSelectField
                        label={i18n.t('Future weather')}
                        helpText={i18n.t(
                            'Weather for the periods being predicted. Models that read climate need it, since real forecasts are not stored for past periods.'
                        )}
                        selected={
                            WEATHER_PROVIDERS.some(
                                (p) => p.value === field.value
                            )
                                ? field.value
                                : undefined
                        }
                        onChange={({ selected }) => field.onChange(selected)}
                        error={Boolean(fieldState.error)}
                        validationText={fieldState.error?.message}
                    >
                        {WEATHER_PROVIDERS.map((p) => (
                            <SingleSelectOption
                                key={p.value}
                                value={p.value}
                                label={p.label}
                            />
                        ))}
                    </SingleSelectField>
                )}
            />

            <ButtonStrip>
                <Button onClick={onBack}>{i18n.t('Back')}</Button>
                <Button primary onClick={next}>
                    {i18n.t('Next: review')}
                </Button>
            </ButtonStrip>
        </div>
    )
}
