import i18n from '@dhis2/d2-i18n'
import { InputField, SingleSelectField, SingleSelectOption } from '@dhis2/ui'
import React, { useMemo } from 'react'
import { Controller, useFormContext, useWatch } from 'react-hook-form'
import { ConfigLabeledControl } from './ConfigLabeledControl'
import classes from './ThresholdGenerationConfig.module.css'
import { ThresholdRepeatableFieldList } from './ThresholdRepeatableFieldList'
import type { PipelineStepFormWithHandlerValues } from '@/modules/pipeline-detail/schemas/stepFormSchema'
import {
    DEFAULT_YEARS_TO_INCLUDE,
    RELATIVE_YEAR_OPTIONS,
    THRESHOLD_PERIOD_TYPE_VALUES,
    thresholdPeriodTypeLabel,
} from '@/modules/threshold-generation/constants'
import {
    formSectionGrids,
    SegmentedControl,
} from '@/shared/components/ui/FormPrimitives'

type YearsMode = 'fixed' | 'relative'

const YEARS_MODE_OPTIONS: Array<{ value: YearsMode; label: string }> = [
    { value: 'relative', label: i18n.t('Relative to run date') },
    { value: 'fixed', label: i18n.t('Fixed years') },
]

/** Relative years offered here: this year (January runs) or next year (December runs). */
const THRESHOLD_YEAR_OPTIONS = RELATIVE_YEAR_OPTIONS.filter((o) => o.value >= 0)

function parseYearsToInclude(raw: string): number {
    const parsed = Number.parseInt(raw, 10)
    if (Number.isNaN(parsed) || parsed < 1) {
        return DEFAULT_YEARS_TO_INCLUDE
    }
    return parsed
}

function clampYearsToInclude(value: unknown): number {
    if (typeof value === 'number' && Number.isInteger(value)) {
        return value < 1 ? 1 : value
    }
    return DEFAULT_YEARS_TO_INCLUDE
}

const YEAR_OPTIONS_COUNT = 20

export function ThresholdPeriodFields(): React.ReactElement {
    const { control, getValues, setValue } =
        useFormContext<PipelineStepFormWithHandlerValues>()

    const periodMode = useWatch({ control, name: 'handlerConfig.period.mode' })
    const yearsMode: YearsMode =
        periodMode === 'relative' ? 'relative' : 'fixed'
    const yearOffset = useWatch({
        control,
        name: 'handlerConfig.period.yearOffset',
    }) as number | undefined

    function switchYearsMode(next: YearsMode): void {
        const period = {
            ...((getValues('handlerConfig.period') as
                | Record<string, unknown>
                | undefined) ?? {}),
        }
        delete period.mode
        delete period.years
        delete period.yearOffset
        const nextPeriod =
            next === 'relative'
                ? { ...period, mode: 'relative', yearOffset: 0 }
                : { ...period, years: [''] }
        setValue('handlerConfig.period', nextPeriod, {
            shouldDirty: true,
            shouldValidate: false,
        })
    }

    const yearOptions = useMemo(() => {
        // Start one year ahead so thresholds can be generated for next year.
        const firstYear = new Date().getFullYear() + 1
        return Array.from({ length: YEAR_OPTIONS_COUNT }, (_, i) => {
            const year = String(firstYear - i)
            return { label: year, value: year }
        })
    }, [])

    return (
        <>
            <div className={formSectionGrids.grid2}>
                <Controller
                    name="handlerConfig.period.periodType"
                    control={control}
                    render={({ field, fieldState }) => (
                        <SingleSelectField
                            label={i18n.t('Period type')}
                            required
                            selected={
                                typeof field.value === 'string'
                                    ? field.value
                                    : ''
                            }
                            onChange={({ selected }) =>
                                field.onChange(selected)
                            }
                            onBlur={field.onBlur}
                            error={Boolean(fieldState.error)}
                            validationText={fieldState.error?.message}
                        >
                            {THRESHOLD_PERIOD_TYPE_VALUES.map((pt) => (
                                <SingleSelectOption
                                    key={pt}
                                    value={pt}
                                    label={thresholdPeriodTypeLabel(pt)}
                                />
                            ))}
                        </SingleSelectField>
                    )}
                />

                <Controller
                    name="handlerConfig.period.yearsToInclude"
                    control={control}
                    render={({ field, fieldState }) => (
                        <InputField
                            label={i18n.t('Years to include')}
                            type="number"
                            value={
                                field.value !== undefined &&
                                field.value !== null
                                    ? String(field.value)
                                    : String(DEFAULT_YEARS_TO_INCLUDE)
                            }
                            onChange={({ value: v }) =>
                                field.onChange(
                                    v === ''
                                        ? DEFAULT_YEARS_TO_INCLUDE
                                        : parseYearsToInclude(v!)
                                )
                            }
                            onBlur={() => {
                                field.onChange(clampYearsToInclude(field.value))
                                field.onBlur()
                            }}
                            helpText={i18n.t(
                                'Sliding history window used per calculation.'
                            )}
                            error={Boolean(fieldState.error)}
                            validationText={fieldState.error?.message}
                        />
                    )}
                />
            </div>

            <div className={classes.periodYearsBlock}>
                <ConfigLabeledControl label={i18n.t('Years to generate')}>
                    <SegmentedControl
                        name="threshold-years-mode"
                        value={yearsMode}
                        options={YEARS_MODE_OPTIONS}
                        onChange={switchYearsMode}
                        aria-label={i18n.t('Years to generate')}
                    />
                </ConfigLabeledControl>

                {yearsMode === 'relative' ? (
                    <Controller
                        name="handlerConfig.period.yearOffset"
                        control={control}
                        render={({ field, fieldState }) => (
                            <SingleSelectField
                                label={i18n.t('Year')}
                                selected={String(field.value ?? 0)}
                                onChange={({ selected }) =>
                                    field.onChange(Number(selected))
                                }
                                onBlur={field.onBlur}
                                helpText={i18n.t(
                                    'Worked out each time the step runs: a run in {{year}} with “This year” generates {{year}}.',
                                    {
                                        year: new Date().getFullYear(),
                                        nsSeparator: '~~',
                                    }
                                )}
                                error={Boolean(fieldState.error)}
                                validationText={fieldState.error?.message}
                            >
                                {THRESHOLD_YEAR_OPTIONS.map((o) => (
                                    <SingleSelectOption
                                        key={o.value}
                                        value={String(o.value)}
                                        label={
                                            o.label +
                                            ` (${new Date().getFullYear() + o.value})`
                                        }
                                    />
                                ))}
                            </SingleSelectField>
                        )}
                    />
                ) : (
                    <ThresholdRepeatableFieldList
                        name="handlerConfig.period.years"
                        sectionLabel={i18n.t('Years')}
                        itemLabel={i18n.t('Year')}
                        addLabel={i18n.t('Add year')}
                        helpText={i18n.t('Years to generate thresholds for.')}
                        options={yearOptions}
                    />
                )}
                {yearsMode === 'relative' && yearOffset === 1 && (
                    <p className={classes.periodHint}>
                        {i18n.t(
                            'Next year’s thresholds use history up to the run date, so the current year’s last periods may not be complete yet.'
                        )}
                    </p>
                )}
            </div>
        </>
    )
}
