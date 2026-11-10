const dayInMs = 86400000;
const datePattern = /^(\d{4})-(\d{2})-(\d{2})$/;

// Returns a UTC timestamp for a valid YYYY-MM-DD string, otherwise null.
function parseDay(value) {
  const match = typeof value === 'string' ? datePattern.exec(value) : null;
  if (!match) return null;

  const [year, month, day] = match.slice(1).map(Number);
  const time = Date.UTC(year, month - 1, day);
  const date = new Date(time);
  const isRealDate = date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return isRealDate ? time : null;
}

function formatDay(time) {
  return new Date(time).toISOString().slice(0, 10);
}

export function todayInStoreTimezone(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(now);
}

function isUsableDiscountRule(rule) {
  return rule?.enabled === true
    && Number.isFinite(rule.discountPercent) && rule.discountPercent > 0 && rule.discountPercent < 100;
}

function isUsableNewArrivalRule(rule) {
  return isUsableDiscountRule(rule)
    && rule.type === 'new-arrival'
    && Number.isInteger(rule.maxAgeDays) && rule.maxAgeDays > 0;
}

function roundForCurrency(amount, currency) {
  const digits = currency === 'VND' ? 0 : 2;
  return Number(amount.toFixed(digits));
}

function buildSale(product, rule, dates = {}) {
  const { amount, currency } = product.price;
  return {
    ruleId: rule.id,
    type: rule.type,
    label: typeof rule.name === 'string' && rule.name ? rule.name : rule.id,
    percent: rule.discountPercent,
    originalAmount: amount,
    amount: roundForCurrency(amount * (1 - rule.discountPercent / 100), currency),
    currency,
    ...dates,
  };
}

// A product is on "new arrival" sale while 0 <= daysSinceReceived < maxAgeDays.
// Day 7 itself is not on sale; future or invalid dates and unpriced products never are.
export function getNewArrivalSale(product, rules, today) {
  if (!product.price) return null;

  const todayTime = parseDay(today);
  const receivedTime = parseDay(product.receivedAt);
  if (todayTime === null || receivedTime === null) return null;

  const ageDays = Math.round((todayTime - receivedTime) / dayInMs);
  const matches = rules.filter((rule) => isUsableNewArrivalRule(rule) && ageDays >= 0 && ageDays < rule.maxAgeDays);
  if (matches.length === 0) return null;

  const rule = matches.reduce((best, current) => (current.discountPercent > best.discountPercent ? current : best));
  return buildSale(product, rule, {
    endsOn: formatDay(receivedTime + (rule.maxAgeDays - 1) * dayInMs),
    // The sale runs through the end of its last day, store time (Vietnam has no DST).
    endsAt: formatDay(receivedTime + (rule.maxAgeDays - 1) * dayInMs) + 'T23:59:59+07:00',
  });
}

function getAssignedSale(product, rules, today) {
  if (!product.price || !product.saleId) return null;
  const rule = rules.find((item) => item?.id === product.saleId);
  if (!isUsableDiscountRule(rule)) return null;
  if (rule.type === 'new-arrival') return getNewArrivalSale(product, [rule], today);
  return buildSale(product, rule);
}

export function applySales(products, rules, today) {
  const ruleList = Array.isArray(rules) ? rules : [];
  return products.map((product) => ({
    ...product,
    sale: getAssignedSale(product, ruleList, today) ?? getNewArrivalSale(product, ruleList, today),
  }));
}
