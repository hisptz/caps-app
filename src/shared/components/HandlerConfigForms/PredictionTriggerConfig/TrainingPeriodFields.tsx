import i18n from '@dhis2/d2-i18n'
import { generateFixedPeriods } from '@dhis2/multi-calendar-dates'
import { InputField, SimpleSingleSelectField } from '@dhis2/ui'
import React, { useMemo, useState } from 'react'
import { useController } from 'react-hook-form'
import { get, set } from '../configHelpers'
import { ConfigLabeledControl } from '../ConfigLabeledControl'
import {
    lastCompletePeriodId,
    periodIdAtOffset,
} from '@/shared/components/HandlerConfigForms/PredictionTriggerConfig/periodIds'
import {
    formSectionGrids,
    SearchableSimpleSelectField,
    SegmentedControl,
} from '@/shared/components/ui/FormPrimitives'
import type { PredictionSetup } from '@/shared/types/caps'

export interface TrainingPeriodFieldsProps {
    setup: PredictionSetup
    name?: string
    /** Offer an end period relative to the current period, recomputed on every run. */
    rolling?: boolean
}

type EndMode = 'fixed' | 'relative'

const END_MODE_OPTIONS = [
    { value: 'fixed', label: i18n.t('Fixed period') },
    { value: 'relative', label: i18n.t('Relative to current period') },
] as const

/** Offset of the latest complete period: 1 = the one before the current period. */
const LATEST_OFFSET = 1
const YEARS_BACK = 10
type Dhis2PeriodType = Parameters<typeof generateFixedPeriods>[0]['periodType']

function dhis2PeriodType(periodType: string | null): Dhis2PeriodType {
    return periodType === 'week' ? 'WEEKLY' : 'MONTHLY'
}

/** Today as `YYYY-MM-DD` in local time, comparable with a period's `endDate`. */
function todayIso(): string {
    const now = new Date()
    return [
        now.getFullYear(),
        String(now.getMonth() + 1).padStart(2, '0'),
        String(now.getDate()).padStart(2, '0'),
    ].join('-')
}

function periodOptions(periodType: string | null, year: number) {
    const today = todayIso()
    return generateFixedPeriods({
        periodType: dhis2PeriodType(periodType),
        calendar: 'iso8601',
        year,
    })
        .filter((period) => period.endDate < today)
        .map((period) => ({ label: period.name, value: period.id }))
        .reverse()
}

function usePeriodName(
    periodId: string | null,
    periodType: string | null
): string {
    return useMemo(() => {
        if (!periodId) {
            return ''
        }
        const year = Number(periodId.slice(0, 4))
        if (!Number.isFinite(year)) {
            return periodId
        }
        const match = generateFixedPeriods({
            periodType: dhis2PeriodType(periodType),
            calendar: 'iso8601',
            year,
        }).find((period) => period.id === periodId)
        return match?.name ?? periodId
    }, [periodId, periodType])
}

export function TrainingPeriodFields({
    setup,
    name = 'handlerConfig.period',
    rolling = false,
}: TrainingPeriodFieldsProps): React.ReactElement {
    const { field, fieldState } = useController({ name })
    const latestId = lastCompletePeriodId(setup.periodType)
    const latestYear = Number(latestId.slice(0, 4))
    const period = (field.value ?? null) as Record<string, unknown> | null
    const periodOffset = period?.periodOffset
    const hasOffset = typeof periodOffset === 'number'
    const mode: EndMode = rolling && hasOffset ? 'relative' : 'fixed'
    const storedEnd = get(field.value, 'endPeriod')
    // Without the relative option an offset still shows the period it resolves to today.
    const endPeriod: string = hasOffset
        ? periodIdAtOffset(setup.periodType, periodOffset)
        : storedEnd
    const [offsetDraft, setOffsetDraft] = useState(() =>
        hasOffset ? String(periodOffset) : String(LATEST_OFFSET)
    )
    const [year, setYear] = useState(() => {
        const stored = Number(endPeriod.slice(0, 4))
        return stored > 0 ? Math.min(stored, latestYear) : latestYear
    })

    const fromName = usePeriodName(setup.startPeriod, setup.periodType)
    const endName = usePeriodName(endPeriod || null, setup.periodType)
    const options = useMemo(
        () => periodOptions(setup.periodType, year),
        [setup.periodType, year]
    )
    const years = useMemo(
        () =>
            Array.from({ length: YEARS_BACK }, (_, index) => {
                const value = latestYear - index
                return { label: String(value), value: String(value) }
            }),
        [latestYear]
    )
    const numberOfPeriodsToGenerate = period?.numberOfPeriodsToGenerate

    function handleModeChange(next: EndMode): void {
        if (next === mode) {
            return
        }
        if (next === 'relative') {
            const offset = Number(offsetDraft)
            const valid = Number.isInteger(offset) && offset >= LATEST_OFFSET
            if (!valid) {
                setOffsetDraft(String(LATEST_OFFSET))
            }
            field.onChange({
                periodOffset: valid ? offset : LATEST_OFFSET,
                numberOfPeriodsToGenerate,
            })
            return
        }
        const fixedEnd = endPeriod || latestId
        setYear(
            Math.min(Number(fixedEnd.slice(0, 4)) || latestYear, latestYear)
        )
        field.onChange({ endPeriod: fixedEnd, numberOfPeriodsToGenerate })
    }

    function handleEndChange(selected: string): void {
        field.onChange({ endPeriod: selected, numberOfPeriodsToGenerate })
    }

    function handleOffsetChange(value: string): void {
        setOffsetDraft(value)
        const offset = Number(value)
        if (!Number.isInteger(offset) || offset < LATEST_OFFSET) {
            return
        }
        field.onChange({ periodOffset: offset, numberOfPeriodsToGenerate })
    }

    const offsetIsValid =
        Number.isInteger(Number(offsetDraft)) &&
        Number(offsetDraft) >= LATEST_OFFSET
    const unitLabel =
        setup.periodType === 'week'
            ? i18n.t('Weeks back from the current week')
            : i18n.t('Months back from the current month')

    return (
        <>
            {rolling && (
                <ConfigLabeledControl
                    label={i18n.t('Training data ends on')}
                    helpText={
                        mode === 'relative'
                            ? i18n.t(
                                  'Moves forward with each run. A run today trains up to {{period}}.',
                                  { period: endName }
                              )
                            : i18n.t('Every run trains up to the same period.')
                    }
                >
                    <SegmentedControl
                        name="training-period-end-mode"
                        value={mode}
                        options={END_MODE_OPTIONS}
                        onChange={handleModeChange}
                        aria-label={i18n.t('Training data ends on')}
                    />
                </ConfigLabeledControl>
            )}
            <div className={formSectionGrids.grid2}>
                <InputField
                    label={i18n.t('From')}
                    helpText={i18n.t('First period of the training data.')}
                    value={fromName}
                    disabled
                    onChange={() => undefined}
                />
                {mode === 'relative' ? (
                    <InputField
                        label={unitLabel}
                        type="number"
                        min={String(LATEST_OFFSET)}
                        step="1"
                        required
                        value={offsetDraft}
                        error={!offsetIsValid}
                        validationText={
                            offsetIsValid
                                ? undefined
                                : i18n.t('Enter a whole number of 1 or more.')
                        }
                        helpText={i18n.t(
                            '1 ends on the last complete period. Use a higher number to leave out recent periods whose data is not fully imported yet.'
                        )}
                        onChange={({ value: v }) => handleOffsetChange(v ?? '')}
                    />
                ) : (
                    <div
                        style={{
                            display: 'flex',
                            gap: 8,
                            alignItems: 'flex-start',
                        }}
                    >
                        <div style={{ width: 96 }}>
                            <SimpleSingleSelectField
                                label={i18n.t('Year')}
                                name="trainingPeriodYear"
                                value={String(year)}
                                options={years}
                                onChange={(selected: string) =>
                                    setYear(Number(selected))
                                }
                            />
                        </div>
                        <div style={{ flex: 1 }}>
                            <SearchableSimpleSelectField
                                label={i18n.t('To')}
                                required
                                name="trainingPeriodEnd"
                                value={endPeriod || undefined}
                                options={options}
                                error={!!fieldState.error}
                                helpText={i18n.t(
                                    'Last period of the training data.'
                                )}
                                onChange={handleEndChange}
                            />
                        </div>
                    </div>
                )}
            </div>
            <div className={formSectionGrids.grid2}>
                <InputField
                    label={i18n.t('Number of periods to generate')}
                    type="number"
                    min="1"
                    required
                    helpText={i18n.t('Forecast horizon.')}
                    value={get(field.value, 'numberOfPeriodsToGenerate')}
                    onChange={({ value: v }) =>
                        field.onChange(
                            set(
                                field.value,
                                'numberOfPeriodsToGenerate',
                                Number(v)
                            )
                        )
                    }
                />
            </div>
        </>
    )
}
