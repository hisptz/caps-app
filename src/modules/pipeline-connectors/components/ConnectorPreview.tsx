import i18n from '@dhis2/d2-i18n'
import React from 'react'
import classes from './ConnectorDesign.module.css'
import { NO_ESCAPE } from '@/modules/pipeline-connectors/utils/connectorLabels'

export type ConnectorPreviewShape =
    | { kind: 'sequence'; source: string; target?: string }
    | { kind: 'decision'; source: string; yes?: string; no?: string }
    | {
          kind: 'waitForSeveral'
          sources: string[]
          target?: string
          rule: 'ALL_SUCCEEDED' | 'ALL_DONE'
      }

function Box({
    name,
    target,
    empty,
}: {
    name?: string
    target?: boolean
    empty?: string
}): React.ReactElement {
    return (
        <span
            className={[
                classes.previewBox,
                target && name && classes.previewTarget,
                !name && classes.previewEmpty,
            ]
                .filter(Boolean)
                .join(' ')}
            title={name}
        >
            {name ?? empty ?? i18n.t('Not chosen yet')}
        </span>
    )
}

const Arrow = () => (
    <span className={classes.previewArrow} aria-hidden>
        ⟶
    </span>
)

/** Diamond with an X (one path) or a bracket gate (wait for all). */
function Gate({ kind }: { kind: 'decision' | 'join' }): React.ReactElement {
    return (
        <svg
            className={classes.previewGate}
            viewBox="0 0 22 22"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            aria-hidden
        >
            {kind === 'decision' ? (
                <>
                    <path d="M11 1.5 20.5 11 11 20.5 1.5 11Z" />
                    <path d="m8.5 8.5 5 5M13.5 8.5l-5 5" />
                </>
            ) : (
                <path d="M2 4h6v14H2M8 11h12" strokeDasharray="3 2" />
            )}
        </svg>
    )
}

function summary(shape: ConnectorPreviewShape): string {
    switch (shape.kind) {
        case 'sequence':
            return shape.target
                ? i18n.t(
                      '“{{target}}” starts each time “{{source}}” finishes as chosen above.',
                      {
                          source: shape.source,
                          target: shape.target,
                          interpolation: NO_ESCAPE,
                      }
                  )
                : i18n.t('Choose the pipeline to start.')
        case 'decision':
            if (!shape.yes) {
                return i18n.t('Choose the pipeline for the “yes” path.')
            }
            return shape.no
                ? i18n.t(
                      'Only one path runs: “{{yes}}” when the condition is met, “{{no}}” when it is not.',
                      { yes: shape.yes, no: shape.no, interpolation: NO_ESCAPE }
                  )
                : i18n.t(
                      '“{{yes}}” starts only when the condition is met; otherwise nothing starts.',
                      { yes: shape.yes, interpolation: NO_ESCAPE }
                  )
        case 'waitForSeveral': {
            const target = shape.target ?? i18n.t('the pipeline')
            const count = shape.sources.length
            if (count < 2) {
                return i18n.t('Choose at least two pipelines to wait for.')
            }
            return shape.rule === 'ALL_SUCCEEDED'
                ? i18n.t(
                      'All {{count}} pipelines must succeed before “{{target}}” starts. Add more sources above and they join the same gate.',
                      { count, target, interpolation: NO_ESCAPE }
                  )
                : i18n.t(
                      '“{{target}}” starts once all {{count}} pipelines have finished, whatever the result.',
                      { count, target, interpolation: NO_ESCAPE }
                  )
        }
    }
}

/** A small drawing of what the connector will do, with one line saying it in words. */
export function ConnectorPreview({
    shape,
}: {
    shape: ConnectorPreviewShape
}): React.ReactElement {
    return (
        <div className={classes.preview}>
            <p className={classes.previewTitle}>{i18n.t('Preview')}</p>
            <div className={classes.previewFlow}>
                {shape.kind === 'sequence' && (
                    <>
                        <Box name={shape.source} />
                        <Arrow />
                        <Box name={shape.target} target />
                    </>
                )}
                {shape.kind === 'decision' && (
                    <>
                        <Box name={shape.source} />
                        <Gate kind="decision" />
                        <div className={classes.previewBranch}>
                            <span className={classes.previewYes}>
                                {i18n.t('Yes')}
                            </span>
                            <Box name={shape.yes} target />
                            <span className={classes.previewNo}>
                                {i18n.t('No')}
                            </span>
                            <Box name={shape.no} empty={i18n.t('Nothing')} />
                        </div>
                    </>
                )}
                {shape.kind === 'waitForSeveral' && (
                    <>
                        <div className={classes.previewColumn}>
                            {(shape.sources.length > 0
                                ? shape.sources
                                : [undefined]
                            ).map((name, index) => (
                                <Box key={index} name={name} />
                            ))}
                        </div>
                        <Gate kind="join" />
                        <Box name={shape.target} target />
                    </>
                )}
            </div>
            <p className={classes.previewText}>{summary(shape)}</p>
        </div>
    )
}
