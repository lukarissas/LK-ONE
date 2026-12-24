// Aggregate metrics only. No customer identifiers or financial details.
const fields = ['active', 'trial', 'trials_ending', 'requests'];
const count = value => Number.isSafeInteger(value) && value >= 0;

export function summarizeOverview(data, productIds, periodDays) {
  if (!data || !Array.isArray(productIds) || ![7, 30, 90].includes(periodDays) ||
      !['businesses', 'new_businesses', 'businesses_with_access'].every(key => count(data[key])) ||
      !Array.isArray(data.daily) || data.daily.length !== periodDays ||
      data.new_businesses > data.businesses || data.businesses_with_access > data.businesses) return null;
  if (!data.daily.every(item => item && typeof item.day === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(item.day) &&
      Number.isFinite(Date.parse(item.day)) && new Date(item.day).toISOString().slice(0, 10) === item.day && count(item.total))) return null;
  if (new Set(data.daily.map(item => item.day)).size !== periodDays) return null;
  const summary = { active: 0, trial: 0, trials_ending: 0, requests: 0 };
  for (const id of productIds) {
    const product = data.products?.[id];
    if (!product || !fields.every(key => count(product[key])) || product.trials_ending > product.trial) return null;
    for (const key of fields) summary[key] += product[key];
  }
  if (!fields.every(key => count(summary[key])) || !count(summary.active + summary.trial)) return null;
  return { ...summary, totalAccesses: summary.active + summary.trial };
}
