/**
 * Jest 27 cannot resolve package "exports" subpaths such as `@chap-blocks/ui/datasets`,
 * and the block's source pulls in Highcharts and CSS modules. Tests that render pages
 * only need it to exist.
 */
const DatasetBuilder = () => null

const emptyDatasetDraft = (periodType = '') => ({
    name: '',
    periodType,
    startPeriod: '',
    endPeriod: '',
    locationIds: [],
    columns: [],
    targetColumn: '',
})

module.exports = { DatasetBuilder, emptyDatasetDraft }
