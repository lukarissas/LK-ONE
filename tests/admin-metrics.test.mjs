import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeOverview } from '../src/admin-metrics.mjs';

const ids = ['one', 'loyalty'];
const fixture = () => ({
  businesses: 8, new_businesses: 2, businesses_with_access: 4,
  daily: Array.from({ length: 7 }, (_, i) => ({ day: '2026-12-0' + (i + 1), total: i < 2 ? 1 : 0 })),
  products: {
    one: { active: 3, trial: 1, trials_ending: 1, requests: 2 },
    loyalty: { active: 2, trial: 1, trials_ending: 0, requests: 1 }
  }
});

test('summarizes product access without mistaking licenses for unique businesses or revenue', () => {
  const data = fixture();
  const snapshot = JSON.stringify(data);
  assert.deepEqual(summarizeOverview(data, ids, 7), { active: 5, trial: 2, trials_ending: 1, requests: 3, totalAccesses: 7 });
  assert.equal(data.businesses_with_access, 4);
  assert.equal(JSON.stringify(data), snapshot);
});

test('empty platform is a valid zero-valued overview', () => {
  const data = fixture();
  data.businesses = data.new_businesses = data.businesses_with_access = 0;
  data.daily.forEach(day => { day.total = 0; });
  for (const product of Object.values(data.products)) for (const key of Object.keys(product)) product[key] = 0;
  assert.deepEqual(summarizeOverview(data, ids, 7), { active: 0, trial: 0, trials_ending: 0, requests: 0, totalAccesses: 0 });
});

test('missing, mismatched or invalid metrics fail closed', () => {
  assert.equal(summarizeOverview(null, ids, 7), null);
  assert.equal(summarizeOverview(fixture(), ids, 30), null);
  const data = fixture(); data.products.one.trials_ending = 2;
  assert.equal(summarizeOverview(data, ids, 7), null);
  const invalidDate = fixture(); invalidDate.daily[0].day = "2026-02-30";
  assert.equal(summarizeOverview(invalidDate, ids, 7), null);
  const duplicate = fixture(); duplicate.daily[0].day = duplicate.daily[1].day;
  assert.equal(summarizeOverview(duplicate, ids, 7), null);
  const missing = fixture(); delete missing.products.loyalty;
  assert.equal(summarizeOverview(missing, ids, 7), null);
  const negative = fixture(); negative.products.one.active = -1;
  assert.equal(summarizeOverview(negative, ids, 7), null);
});
