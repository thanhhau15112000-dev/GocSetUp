const dayInMs = 86400000;
const datePattern = /^(\d{4})-(\d{2})-(\d{2})$/;
const dateTimePattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const couponCodePattern = /^[A-Z0-9][A-Z0-9-]{2,29}$/;
const couponKinds = new Set(['fixed', 'percent']);
const maxCouponDays = 400;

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

export function isValidDay(value) {
  return parseDay(value) !== null;
}

export function todayInStoreTimezone(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(now);
}

// Campaigns with a time window run only between startsAt and endsAt (store time, UTC+7). An invalid window never runs.
function isWithinSchedule(rule, now = Date.now()) {
  if (rule?.scheduled !== true) return true;
  const start = Date.parse(rule.startsAt + ':00+07:00');
  const end = Date.parse(rule.endsAt + ':00+07:00');
  return Number.isFinite(start) && Number.isFinite(end) && now >= start && now < end;
}

function isUsableDiscountRule(rule) {
  return rule?.enabled === true && rule.type !== 'coupon' && isWithinSchedule(rule)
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

// ---- Coupons: codes typed at checkout. They never change product prices; checkout takes them off the subtotal.

export function normalizeCouponCode(value) {
  return typeof value === 'string' ? value.trim().toUpperCase() : '';
}

// 0 = Sunday ... 6 = Saturday. Computed from the date string alone, so no timezone can shift it.
function weekdayOf(day) {
  const time = parseDay(day);
  return time === null ? null : new Date(time).getUTCDay();
}

// Empty filters mean no restriction. When both are set, a day must pass both.
function passesDayFilters(coupon, day) {
  const weekdays = Array.isArray(coupon.weekdays) ? coupon.weekdays : [];
  const specialDates = Array.isArray(coupon.specialDates) ? coupon.specialDates : [];
  if (weekdays.length > 0 && !weekdays.includes(weekdayOf(day))) return false;
  if (specialDates.length > 0 && !specialDates.includes(day)) return false;
  return true;
}

export function isCouponOpenNow(coupon, now = Date.now(), today = todayInStoreTimezone(new Date(now))) {
  return coupon?.type === 'coupon' && coupon.enabled === true
    && isWithinSchedule(coupon, now) && passesDayFilters(coupon, today);
}

// Finds the coupon the customer typed, or says why it cannot be used right now.
export function resolveCoupon(rules, code, now = Date.now()) {
  const wanted = normalizeCouponCode(code);
  if (!wanted) return { error: 'Nhập mã giảm giá.' };
  const coupon = (Array.isArray(rules) ? rules : [])
    .find((rule) => rule?.type === 'coupon' && normalizeCouponCode(rule.couponCode) === wanted);
  if (!coupon) return { error: 'Mã giảm giá không tồn tại.' };
  if (coupon.enabled !== true) return { error: 'Mã giảm giá không dùng được vào lúc này.' };
  if (coupon.scheduled === true) {
    const start = Date.parse(coupon.startsAt + ':00+07:00');
    const end = Date.parse(coupon.endsAt + ':00+07:00');
    if (Number.isFinite(end) && now >= end) return { error: 'Mã giảm giá đã hết hạn.' };
    if (Number.isFinite(start) && now < start) return { error: 'Mã giảm giá chưa đến thời gian áp dụng.' };
  }
  if (!passesDayFilters(coupon, todayInStoreTimezone(new Date(now)))) {
    return { error: 'Mã giảm giá không áp dụng vào ngày hôm nay.' };
  }
  if (Number.isInteger(coupon.usageLimit) && coupon.usageLimit > 0) {
    const used = Number.isInteger(coupon.usedCount) ? coupon.usedCount : 0;
    if (used >= coupon.usageLimit) return { error: 'Mã giảm giá đã hết lượt sử dụng.' };
  }
  return { coupon };
}

function formatVnd(amount) {
  return amount.toLocaleString('vi-VN') + 'đ';
}

// Discount in VND for a subtotal, or a message the customer can read.
export function quoteCoupon(coupon, subtotal, hasSaleItem) {
  const minimum = Number.isSafeInteger(coupon.minOrderAmount) ? coupon.minOrderAmount : 0;
  if (subtotal < minimum) return { error: 'Đơn hàng cần tối thiểu ' + formatVnd(minimum) + ' để dùng mã này.' };
  if (coupon.stackable === false && hasSaleItem) return { error: 'Mã này không dùng chung với sản phẩm đang sale.' };

  const discount = coupon.couponKind === 'fixed'
    ? coupon.discountAmount
    : Math.min(Math.floor(subtotal * coupon.discountPercent / 100), coupon.maxDiscount);
  if (!Number.isSafeInteger(discount) || discount <= 0 || discount >= subtotal) {
    return { error: 'Đơn hàng chưa đủ giá trị để dùng mã này.' };
  }
  return { discount };
}

function isPositiveInteger(value) {
  return Number.isSafeInteger(value) && value > 0;
}

function daysBetween(first, last, limit) {
  const start = parseDay(first);
  const end = parseDay(last);
  if (start === null || end === null) return [];
  const days = [];
  for (let time = start; time <= end && days.length < limit; time += dayInMs) days.push(formatDay(time));
  return days;
}

// Can any store day still pass the filters inside the window? Checked only when a coupon is first created.
function hasUsableDay(coupon, now) {
  const today = todayInStoreTimezone(new Date(now));
  const windowStart = coupon.scheduled === true ? coupon.startsAt.slice(0, 10) : null;
  const windowEnd = coupon.scheduled === true ? coupon.endsAt.slice(0, 10) : null;

  let candidates;
  if (Array.isArray(coupon.specialDates) && coupon.specialDates.length > 0) candidates = coupon.specialDates;
  else if (windowStart) candidates = daysBetween(windowStart, windowEnd, maxCouponDays);
  else return true; // Only weekday filters, or none: a non-empty weekday list always has a future match.

  return candidates.some((day) => day >= today
    && (!windowStart || (day >= windowStart && day <= windowEnd))
    && passesDayFilters(coupon, day));
}

// Validation for saving a coupon in the admin. Returns the first problem, or null.
// `isNew` turns on checks that only make sense when the code is created (window already over, no usable day).
export function findCouponError(coupon, others = [], { isNew = false, now = Date.now() } = {}) {
  const code = normalizeCouponCode(coupon.couponCode);
  if (!coupon.name && code) coupon.name = 'Mã ' + code;
  if (typeof coupon.name !== 'string' || !coupon.name.trim()) return 'Nhập tên chương trình.';
  if (!couponCodePattern.test(code)) return 'Mã nhập cần 3–30 ký tự gồm chữ không dấu, số và dấu gạch ngang.';
  if (others.some((item) => item?.type === 'coupon' && item.id !== coupon.id && normalizeCouponCode(item.couponCode) === code)) {
    return 'Mã "' + code + '" đã tồn tại.';
  }

  if (typeof coupon.enabled !== 'boolean') return 'Trạng thái áp dụng ngay phải là đúng hoặc sai.';
  if (typeof coupon.stackable !== 'boolean') return 'Chọn mã có dùng chung với sale sản phẩm hay không.';
  if (coupon.usageLimit !== undefined && coupon.usageLimit !== null && coupon.usageLimit !== '') {
    if (!Number.isInteger(coupon.usageLimit) || coupon.usageLimit <= 0) return 'Số lượng phiếu phát hành phải là số nguyên dương.';
  }

  const minimum = coupon.minOrderAmount ?? 0;
  if (!Number.isSafeInteger(minimum) || minimum < 0) return 'Đơn tối thiểu phải là số tiền không âm.';

  if (!couponKinds.has(coupon.couponKind)) return 'Chọn kiểu giảm: số tiền hoặc phần trăm.';
  if (coupon.couponKind === 'fixed') {
    if (!isPositiveInteger(coupon.discountAmount)) return 'Số tiền giảm phải là số nguyên dương.';
    if (minimum > 0 && coupon.discountAmount >= minimum) return 'Số tiền giảm phải nhỏ hơn đơn tối thiểu.';
  } else {
    if (!Number.isInteger(coupon.discountPercent) || coupon.discountPercent < 1 || coupon.discountPercent > 99) {
      return '% giảm phải là số nguyên từ 1 đến 99.';
    }
    if (!isPositiveInteger(coupon.maxDiscount)) return 'Mã giảm theo % cần trần giảm tối đa là số nguyên dương.';
  }

  const weekdays = coupon.weekdays ?? [];
  if (!Array.isArray(weekdays) || weekdays.some((day) => !Number.isInteger(day) || day < 0 || day > 6)
    || new Set(weekdays).size !== weekdays.length) {
    return 'Ngày trong tuần không hợp lệ.';
  }

  const specialDates = coupon.specialDates ?? [];
  if (!Array.isArray(specialDates) || specialDates.some((day) => !isValidDay(day))
    || new Set(specialDates).size !== specialDates.length) {
    return 'Ngày đặc biệt phải có dạng YYYY-MM-DD và không trùng nhau.';
  }
  if (specialDates.length > 366) return 'Tối đa 366 ngày đặc biệt.';

  if (coupon.scheduled === true) {
    if (!dateTimePattern.test(coupon.startsAt ?? '') || !dateTimePattern.test(coupon.endsAt ?? '')) {
      return 'Khung thời gian cần giờ bắt đầu và giờ kết thúc.';
    }
    if (coupon.startsAt >= coupon.endsAt) return 'Giờ kết thúc phải sau giờ bắt đầu.';
    if (isNew && Date.parse(coupon.endsAt + ':00+07:00') <= now) return 'Khung thời gian đã kết thúc, không thể tạo mới.';
  }

  if (isNew && !hasUsableDay(coupon, now)) return 'Không có ngày nào thỏa các điều kiện này, mã sẽ không dùng được.';
  return null;
}
