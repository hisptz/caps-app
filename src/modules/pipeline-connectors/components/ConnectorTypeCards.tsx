import i18n from '@dhis2/d2-i18n'
import React from 'react'
import classes from './ConnectorDesign.module.css'

/** Every kind of connector the app shows; only some can be chosen in a given form. */
export type ConnectorTypeCard =
    | 'sequence'
    | 'waitForSeveral'
    | 'parallel'
    | 'decision'

const ICON_PROPS = {
    width: 20,
    height: 20,
    viewBox: '0 0 20 20',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.5,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
    className: classes.typeIcon,
}

function TypeIcon({ type }: { type: ConnectorTypeCard }): React.ReactElement {
    switch (type) {
        case 'sequence':
            return (
                <svg {...ICON_PROPS}>
                    <rect x="2" y="5" width="16" height="10" rx="2" />
                    <path d="M6 10h8M11 7.5 13.5 10 11 12.5" />
                </svg>
            )
        case 'waitForSeveral':
            return (
                <svg {...ICON_PROPS}>
                    <path d="M3 5h4l3 5M3 15h4l3-5h7M14.5 7.5 17 10l-2.5 2.5" />
                </svg>
            )
        case 'parallel':
            return (
                <svg {...ICON_PROPS}>
                    <path d="M10 2.5 17.5 10 10 17.5 2.5 10Z" />
                    <path d="M10 7v6M7 10h6" />
                </svg>
            )
        case 'decision':
            return (
                <svg {...ICON_PROPS}>
                    <path d="M10 2.5 17.5 10 10 17.5 2.5 10Z" />
                    <path d="m8 8 4 4M12 8l-4 4" />
                </svg>
            )
    }
}

type CardText = { title: string; description: string }

function cardText(type: ConnectorTypeCard): CardText {
    switch (type) {
        case 'sequence':
            return {
                title: i18n.t('Sequence'),
                description: i18n.t(
                    'Start one pipeline after this one finishes.'
                ),
            }
        case 'waitForSeveral':
            return {
                title: i18n.t('Wait for several'),
                description: i18n.t(
                    'Start one pipeline once several pipelines have finished.'
                ),
            }
        case 'parallel':
            return {
                title: i18n.t('Parallel (AND)'),
                description: i18n.t(
                    'Start several pipelines at once and continue when all of them finish.'
                ),
            }
        case 'decision':
            return {
                title: i18n.t('Decision (XOR)'),
                description: i18n.t(
                    'Check a condition and follow one path only.'
                ),
            }
    }
}

const ORDER: ConnectorTypeCard[] = [
    'sequence',
    'waitForSeveral',
    'parallel',
    'decision',
]

type Props = {
    value: ConnectorTypeCard
    onChange: (type: ConnectorTypeCard) => void
    unavailable?: Partial<Record<ConnectorTypeCard, string>>
}

/** The kinds of connector, as cards; the chosen one is highlighted. */
export function ConnectorTypeCards({
    value,
    onChange,
    unavailable = {},
}: Props): React.ReactElement {
    return (
        <div
            className={classes.typeCards}
            role="radiogroup"
            aria-label={i18n.t('Connector type')}
        >
            {ORDER.map((type) => {
                const { title, description } = cardText(type)
                const reason = unavailable[type]
                const on = type === value
                return (
                    <button
                        key={type}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        disabled={Boolean(reason)}
                        title={reason}
                        className={[classes.typeCard, on && classes.typeCardOn]
                            .filter(Boolean)
                            .join(' ')}
                        onClick={() => {
                            if (!on) {
                                onChange(type)
                            }
                        }}
                    >
                        <span className={classes.typeTitle}>
                            <TypeIcon type={type} />
                            {title}
                        </span>
                        <span className={classes.typeDesc}>{description}</span>
                        {reason && (
                            <span className={classes.typeNote}>{reason}</span>
                        )}
                    </button>
                )
            })}
        </div>
    )
}
