import type { ClimateCollection, StacCollection } from '@/capsApi/types'

// Inverse of geoservice's period_type → ISO step table (shared/time.py).
const ISO_STEP_PERIOD_TYPE: Record<string, string> = {
    PT1H: 'hourly',
    P1D: 'daily',
    P7D: 'weekly',
    P1W: 'weekly',
    P1M: 'monthly',
    P3M: 'quarterly',
    P1Y: 'yearly',
}

const DATACUBE_EXTENSION = 'stac-extensions.github.io/datacube/'

const toDate = (value: unknown): string | null =>
    typeof value === 'string' && value ? value.slice(0, 10) : null

function temporalDimension(collection: StacCollection) {
    return Object.values(collection['cube:dimensions'] ?? {}).find(
        (dimension) => dimension.type === 'temporal'
    )
}

function periodTypeOf(collection: StacCollection): string | undefined {
    const dimension = temporalDimension(collection)
    if (!dimension) {
        return undefined
    }
    if (typeof dimension.step === 'string') {
        return ISO_STEP_PERIOD_TYPE[dimension.step.toUpperCase()]
    }
    // Geoservice publishes no step for a variable-length cadence such as dekads; it lists
    // the timestamps instead, and dekads all start on the 1st, 11th or 21st.
    return isDekadal(dimension.values) ? 'dekadal' : 'irregular'
}

const DEKAD_START_DAYS = new Set(['01', '11', '21'])

function isDekadal(values: unknown[] | undefined): boolean {
    const days = (values ?? [])
        .filter((value): value is string => typeof value === 'string')
        .map((value) => value.slice(8, 10))
    return (
        days.length > 0 &&
        days.every((day) => DEKAD_START_DAYS.has(day)) &&
        // A monthly axis also starts on the 1st; dekads visit the 11th or 21st too.
        days.some((day) => day !== '01')
    )
}

/**
 * True for a raster (Zarr datacube). Geoservice publishes vector feature collections
 * (GeoParquet, `table` extension) in the same catalogue and never marks them
 * as datacubes; those are boundaries, not climate data.
 */
export function isRasterCollection(collection: StacCollection): boolean {
    return (collection.stac_extensions ?? []).some((extension) =>
        extension.includes(DATACUBE_EXTENSION)
    )
}

export function toClimateCollection(
    collection: StacCollection
): ClimateCollection {
    const variables = Object.entries(collection['cube:variables'] ?? {})
        .filter(([, variable]) => (variable.type ?? 'data') === 'data')
        .map(([name, variable]) => ({
            name,
            unit: variable.unit,
            standardName: variable['cf:standard_name'],
        }))
    const rendered =
        collection.renders?.default?.['open_climate_service:variable']
    const primary =
        variables.find((variable) => variable.name === rendered) ?? variables[0]

    const [start, end] = collection.extent?.temporal?.interval?.[0] ?? []
    const timeExtent = temporalDimension(collection)?.extent ?? []

    return {
        id: collection.id,
        title: collection.title ?? collection.id,
        description: collection.description,
        variable: primary?.name,
        units: primary?.unit,
        variables,
        periodType: periodTypeOf(collection),
        extent: {
            temporal: {
                start: toDate(start) ?? toDate(timeExtent[0]),
                end: toDate(end) ?? toDate(timeExtent[1]),
            },
            bbox: collection.extent?.spatial?.bbox?.[0],
        },
        providers: collection.providers ?? [],
        license: collection.license,
    }
}
