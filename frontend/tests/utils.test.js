import assert from 'node:assert/strict'
import test from 'node:test'

import { applyFilters, DEFAULT_FILTERS, toQueryParams, uniqueValues } from '../src/utils/filters.js'
import { buildBreakdown, formatScore, scoreColor, SCORE_BANDS, UNSCORED_COLOR } from '../src/utils/score.js'
import { MAX_COMPARE, toggleSelection } from '../src/utils/selection.js'
import { isValidPercentages, normalize, toFractions, toPercent, totalPercent } from '../src/utils/weights.js'

const site = (id, name, score, extra = {}) => ({
  site_id: id, site_name: name, total_score: score, region: 'TN', land_type: 'Open Land', ...extra,
})
const SITES = [site(1, 'Alpha', 70), site(2, 'Beta', 95, { land_type: 'Hilly' }), site(3, 'Gamma', null)]
const ids = (filters) => applyFilters(SITES, { ...DEFAULT_FILTERS, ...filters }).map((s) => s.site_id)

test('sorts by score descending with unscored sites last', () => {
  assert.deepEqual(ids({}), [2, 1, 3])
})

test('applies score bounds, land type and search', () => {
  assert.deepEqual(ids({ min_score: 80 }), [2])
  assert.deepEqual(ids({ max_score: 80 }), [1])
  assert.deepEqual(ids({ land_type: 'Hilly' }), [2])
  assert.deepEqual(ids({ search: '  ALP ' }), [1])
})

test('sorts text ascending without mutating the input', () => {
  assert.deepEqual(ids({ sort_by: 'site_name', order: 'asc' }), [1, 2, 3])
  assert.deepEqual(SITES.map((s) => s.site_id), [1, 2, 3])
})

test('query parameters omit inactive filters', () => {
  assert.deepEqual(toQueryParams(DEFAULT_FILTERS), { sort_by: 'total_score', order: 'desc' })
  assert.equal(toQueryParams({ ...DEFAULT_FILTERS, min_score: 60 }).min_score, 60)
})

test('unique values are sorted', () => {
  assert.deepEqual(uniqueValues(SITES, 'land_type'), ['Hilly', 'Open Land'])
})

test('colour bands cover boundaries', () => {
  assert.equal(scoreColor(100), SCORE_BANDS[0].color)
  assert.equal(scoreColor(80), SCORE_BANDS[2].color)
  assert.equal(scoreColor(0), SCORE_BANDS.at(-1).color)
  assert.equal(scoreColor(null), UNSCORED_COLOR)
  assert.equal(formatScore(null), '—')
  assert.equal(formatScore(0), '0.0')
})

test('breakdown multiplies score by weight', () => {
  const scores = { solar: 80, area: 0, grid: 0, slope: 0, infrastructure: 0 }
  const weights = { solar: 0.35, area: 0.25, grid: 0.2, slope: 0.15, infrastructure: 0.05 }
  assert.equal(buildBreakdown({ scores }, weights)[0].contribution, 28)
  assert.deepEqual(buildBreakdown({ scores: null }, weights), [])
})

test('weights round-trip between percentages and fractions', () => {
  const percent = toPercent({ a: 0.35, b: 0.65 })
  assert.deepEqual(percent, { a: 35, b: 65 })
  assert.deepEqual(toFractions(percent), { a: 0.35, b: 0.65 })
  assert.ok(isValidPercentages(percent))
  assert.ok(!isValidPercentages({ a: 50, b: 60 }))
})

test('normalising always totals exactly 100', () => {
  for (const input of [{ a: 1, b: 1, c: 1 }, { a: 90, b: 90, c: 7, d: 3, e: 1 }]) {
    assert.equal(totalPercent(normalize(input)), 100)
  }
  assert.deepEqual(normalize({ a: 0, b: 0 }), { a: 0, b: 0 })
})

test('comparison selection toggles and respects the limit', () => {
  assert.deepEqual(toggleSelection([1], 2), [1, 2])
  assert.deepEqual(toggleSelection([1, 2], 1), [2])
  const full = Array.from({ length: MAX_COMPARE }, (_, i) => i)
  assert.equal(toggleSelection(full, 99), full)
})
