import React, { act, useEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { FormProvider, useForm } from 'react-hook-form'
import { ConnectorFormBody } from './ConnectorFormBody'
import type { HandlerDescriptor } from '@/capsApi/types'
import {
    defaultConnectorFormValues,
    type ConnectorFormValues,
} from '@/modules/pipeline-connectors/schemas/connectorFormSchema'
import type { PipelineStep } from '@/shared/types/caps'

type Form = ReturnType<typeof useForm<ConnectorFormValues>>

function step(id: string, name: string, handlerKey: string): PipelineStep {
    return {
        id,
        pipelineId: 'p',
        name,
        description: null,
        handlerKey,
        stepOrder: 0,
        maxRetries: 0,
        retryDelayMs: 0,
        inputSchema: null,
        handlerConfig: null,
    }
}

const STEPS = [
    step('s0', 'Upload values', 'dhis2-data-upload'),
    step('s1', 'Tell the team', 'dhis2-notify'),
    // A handler this engine does not describe the results of
    step('s2', 'Legacy step', 'not-described'),
]

const HANDLERS: HandlerDescriptor[] = [
    {
        key: 'dhis2-data-upload',
        displayName: 'DHIS2 Data Upload',
        description: '',
        tags: [],
        queueName: 'step.dhis2-data-upload',
        outputs: {
            fields: [
                { key: 'imported', label: 'Values imported', type: 'number' },
                { key: 'ignored', label: 'Values ignored', type: 'number' },
            ],
        },
    },
    {
        key: 'dhis2-notify',
        displayName: 'Notify',
        description: '',
        tags: [],
        queueName: 'step.dhis2-notify',
        outputs: { passThrough: true },
    },
]

function Harness({
    defaults,
    onReady,
    steps = STEPS,
    onChooseWaitForSeveral,
}: {
    defaults: ConnectorFormValues
    onReady: (form: Form) => void
    steps?: PipelineStep[]
    onChooseWaitForSeveral?: () => void
}): React.ReactElement {
    const form = useForm<ConnectorFormValues>({ defaultValues: defaults })
    useEffect(() => {
        onReady(form)
    }, [form, onReady])
    return (
        <FormProvider {...form}>
            <ConnectorFormBody
                sourceName="Upload data"
                onChooseWaitForSeveral={onChooseWaitForSeveral}
                targetOptions={[{ id: 'target', name: 'Release alerts' }]}
                targetOptionsLoading={false}
                sourceSteps={steps}
                handlers={HANDLERS}
            />
        </FormProvider>
    )
}

function clickButton(container: HTMLElement, label: string) {
    const button = Array.from(container.querySelectorAll('button')).find(
        (b) => b.textContent?.trim() === label
    )
    if (!button) {
        throw new Error(`No button "${label}"`)
    }
    act(() => {
        button.click()
    })
}

/** A connector type card, found by its title */
function clickCard(container: HTMLElement, title: string) {
    const card = Array.from(
        container.querySelectorAll<HTMLButtonElement>('button[role="radio"]')
    ).find((b) => b.textContent?.startsWith(title))
    if (!card) {
        throw new Error(`No card "${title}"`)
    }
    act(() => {
        card.click()
    })
}

const DECISION: ConnectorFormValues = {
    ...defaultConnectorFormValues,
    kind: 'decision',
    ruleMode: 'conditions',
}

describe('ConnectorFormBody', () => {
    let container: HTMLDivElement
    let root: Root
    let form: Form

    async function render(
        defaults: ConnectorFormValues,
        steps: PipelineStep[] = STEPS,
        onChooseWaitForSeveral?: () => void
    ) {
        ;(
            globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }
        ).IS_REACT_ACT_ENVIRONMENT = true
        container = document.createElement('div')
        document.body.appendChild(container)
        root = createRoot(container)
        await act(async () => {
            root.render(
                <Harness
                    defaults={defaults}
                    steps={steps}
                    onChooseWaitForSeveral={onChooseWaitForSeveral}
                    onReady={(f) => {
                        form = f
                    }}
                />
            )
        })
    }

    afterEach(async () => {
        await act(async () => {
            root.unmount()
        })
        container.remove()
    })

    it('a decision starts with one editable condition', async () => {
        await render(defaultConnectorFormValues)

        clickCard(container, 'Decision (XOR)')

        expect(form.getValues('kind')).toBe('decision')
        expect(form.getValues('ruleMode')).toBe('conditions')
        expect(form.getValues('ruleConditions')).toHaveLength(1)
    })

    it('shows a stored path as the step and its labelled result', async () => {
        await render({
            ...DECISION,
            ruleConditions: [
                {
                    path: 'stepOutputs.s0.imported',
                    operator: 'gt',
                    value: '0',
                },
            ],
        })

        expect(container.textContent).toContain('Step 1: Upload values')
        expect(container.textContent).toContain('Values imported')
        expect(container.textContent).toContain('is more than')
        // Only the number is typed
        expect(
            Array.from(container.querySelectorAll('input'))
                .filter((input) => input.type !== 'number')
                .map((input) => input.placeholder)
        ).not.toContain('Path, e.g. scheduledAt')
    })

    it('reads a pass-through step’s results from the step before it', async () => {
        await render({
            ...DECISION,
            ruleConditions: [
                { path: 'stepOutputs.s1.ignored', operator: 'eq', value: '0' },
            ],
        })

        expect(container.textContent).toContain('Step 2: Tell the team')
        expect(container.textContent).toContain('Values ignored')
    })

    it('saves an older position path by step id', async () => {
        await render({
            ...DECISION,
            ruleConditions: [
                { path: 'step_0_output.imported', operator: 'gt', value: '0' },
            ],
        })

        expect(form.getValues('ruleConditions.0.path')).toBe(
            'stepOutputs.s0.imported'
        )
        expect(container.textContent).toContain('Values imported')
    })

    it('shows what needs an engine update without letting it be chosen', async () => {
        await render(DECISION)

        const parallel = Array.from(
            container.querySelectorAll<HTMLButtonElement>(
                'button[role="radio"]'
            )
        ).find((b) => b.textContent?.startsWith('Parallel (AND)'))
        expect(parallel?.disabled).toBe(true)
        expect(parallel?.textContent).toContain('Needs an engine update')

        const dhis2 = Array.from(
            container.querySelectorAll<HTMLButtonElement>(
                'button[role="radio"]'
            )
        ).find((b) => b.textContent === 'Data available in DHIS2')
        expect(dhis2?.disabled).toBe(true)
    })

    it('keeps a rule written outside the app and says so', async () => {
        await render({
            ...DECISION,
            ruleMode: 'json',
            ruleJson: '{"==": [{"var": "status"}, "FAILED"]}',
        })

        expect(container.textContent).toContain(
            'This rule was written outside the app'
        )
        expect(container.textContent).toContain('"status"')
        expect(form.getValues('ruleMode')).toBe('json')

        clickButton(container, 'Replace with step checks')
        expect(form.getValues('ruleMode')).toBe('conditions')
        expect(form.getValues('ruleConditions')).toHaveLength(1)
    })

    it('explains when no step has a count to check', async () => {
        await render(DECISION, [step('s2', 'Legacy step', 'not-described')])

        expect(container.textContent).toContain('Nothing to check')
        expect(container.textContent).not.toContain('Add condition')
    })

    it('has a "no" path only as a decision, and drops it as a sequence', async () => {
        await render(defaultConnectorFormValues)
        expect(container.textContent).toContain('Then start')
        expect(container.textContent).not.toContain('If no, start')

        clickCard(container, 'Decision (XOR)')
        expect(container.textContent).toContain('If yes, start')
        expect(container.textContent).toContain('If no, start')

        act(() => {
            form.setValue('otherwisePipelineId', 'target')
        })
        clickCard(container, 'Sequence')
        expect(form.getValues('ruleMode')).toBe('always')
        expect(form.getValues('ruleConditions')).toEqual([])
        expect(form.getValues('otherwisePipelineId')).toBe('')
    })

    it('hands over to the wait-for-several form', async () => {
        const choose = jest.fn()
        await render(defaultConnectorFormValues, STEPS, choose)

        clickCard(container, 'Wait for several')

        expect(choose).toHaveBeenCalledTimes(1)
        expect(form.getValues('kind')).toBe('sequence')
    })
})
