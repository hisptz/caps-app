import i18n from '@dhis2/d2-i18n'
import { SingleSelectField, SingleSelectOption } from '@dhis2/ui'
import React from 'react'
import { Controller, useFormContext, useWatch } from 'react-hook-form'
import { ConfigLabeledControl } from './ConfigLabeledControl'
import { PullPeriodFields } from './Dhis2InstancePullConfig/PullPeriodFields'
import type { PullPeriodType } from '@/modules/dhis2-instance-pull/schemas/config'
import { RELATIVE_YEAR_OPTIONS } from '@/modules/threshold-generation/constants'
import {
    formSectionGrids,
    SegmentedControl,
} from '@/shared/components/ui/FormPrimitives'

/** Mirrors caps-engine dataCheckPeriodSchema: a pull's periods, or a whole calendar year. */
type Mode = 'relative' | 'fixed' | 'year'

const MODE_OPTIONS: Array<{ value: Mode; label: string }> = [
    { value: 'relative', label: i18n.t('Latest periods') },
    { value: 'year', label: i18n.t('Whole year') },
    { value: 'fixed', label: i18n.t('Fixed range') },
]

const TYPE_OPTIONS: Array<{ value: PullPeriodType; label: string }> = [
    { value: 'MONTHLY', label: i18n.t('Monthly') },
    { value: 'WEEKLY', label: i18n.t('Weekly') },
]

function defaultPeriod(
    mode: Mode,
    periodType: PullPeriodType
): Record<string, unknown> {
    switch (mode) {
        case 'relative':
            return { mode, periodType, count: 1, offset: 1 }
        case 'year':
            return { mode, periodType, yearOffset: -1 }
        case 'fixed':
            return { mode, periodType, start: '', end: '' }
    }
}

/**
 * Periods for the data check: the latest N, a fixed range, or every week or month of one
 * calendar year counted from the run date (e.g. last year, to see whether it is complete).
 */
export function DataCheckPeriodFields({
    name,
}: {
    name: string
}): React.ReactElement {
    const { setValue } = useFormContext()
    const period = useWatch({ name }) as
        | { mode?: Mode; periodType?: PullPeriodType }
        | undefined
    const mode: Mode = period?.mode ?? 'relative'
    const periodType: PullPeriodType = period?.periodType ?? 'MONTHLY'

    function reset(nextMode: Mode, nextType: PullPeriodType) {
        setValue(name, defaultPeriod(nextMode, nextType), {
            shouldDirty: true,
            shouldValidate: false,
        })
    }

    return (
        <>
            <ConfigLabeledControl label={i18n.t('Periods to check')}>
                <SegmentedControl
                    name={`${name}-mode`}
                    value={mode}
                    options={MODE_OPTIONS}
                    onChange={(next) => reset(next, periodType)}
                    aria-label={i18n.t('Periods to check')}
                />
            </ConfigLabeledControl>

            {mode === 'year' ? (
                <>
                    <ConfigLabeledControl label={i18n.t('Period type')}>
                        <SegmentedControl
                            name={`${name}-type`}
                            value={periodType}
                            options={TYPE_OPTIONS}
                            onChange={(next) => reset('year', next)}
                            aria-label={i18n.t('Period type')}
                        />
                    </ConfigLabeledControl>
                    <div className={formSectionGrids.grid2}>
                        <Controller
                            name={`${name}.yearOffset`}
                            render={({ field, fieldState }) => (
                                <SingleSelectField
                                    label={i18n.t('Year')}
                                    selected={String(field.value ?? -1)}
                                    onChange={({ selected }) =>
                                        field.onChange(Number(selected))
                                    }
                                    onBlur={field.onBlur}
                                    helpText={i18n.t(
                                        'Counted from the run date. Every week or month of that year is checked.'
                                    )}
                                    error={Boolean(fieldState.error)}
                                    validationText={fieldState.error?.message}
                                >
                                    {RELATIVE_YEAR_OPTIONS.map((o) => (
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
                    </div>
                </>
            ) : (
                <PullPeriodFields name={name} lockedMode={mode} />
            )}
        </>
    )
}
