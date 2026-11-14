import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  applySales,
  findCouponError,
  normalizeCouponCode,
  quoteCoupon,
  resolveCoupon,
} from '../src/server/sales.js';

// Fixed clock: 11/11/2026 10:00 in store time (UTC+7), so every date check is deterministic.
const now = Date.parse('2026-11-11T10:00:00+07:00');
const today = '2026-11-11';
const todayWeekday = new Date(today + 'T00:00:00Z').getUTCDay();
const otherWeekday = (todayWeekday + 1) % 7;

function coupon(overrides = {}) {
  return {
    id: 'S-0001',
    type: 'coupon',
    name: 'Test coupon',
    couponCode: 'TET50',
    couponKind: 'fixed',
    discountAmount: 50000,
    discountPercent: null,
    maxDiscount: null,
    minOrderAmount: 200000,
    weekdays: [],
    specialDates: [],
    stackable: true,
    enabled: true,
    scheduled: false,
    ...overrides,
  };
}

const percentCoupon = (overrides = {}) => coupon({
  id: 'S-0002',
  couponCode: 'OFF10',
  couponKind: 'percent',
  discountAmount: null,
  discountPercent: 10,
  maxDiscount: 30000,
  minOrderAmount: 0,
  ...overrides,
});

test('normalizeCouponCode trims and upper-cases, and rejects non-strings', () => {
  assert.equal(normalizeCouponCode('  tet50 '), 'TET50');
  assert.equal(normalizeCouponCode(null), '');
  assert.equal(normalizeCouponCode(42), '');
});

test('resolveCoupon finds a code regardless of case and spaces', () => {
  const result = resolveCoupon([coupon()], ' tet50 ', now);
  assert.equal(result.coupon.couponCode, 'TET50');
});

test('resolveCoupon explains an empty, unknown or disabled code', () => {
  assert.equal(resolveCoupon([coupon()], '', now).error, 'Nhập mã giảm giá.');
  assert.equal(resolveCoupon([coupon()], 'NOPE', now).error, 'Mã giảm giá không tồn tại.');
  assert.equal(resolveCoupon([coupon({ enabled: false })], 'TET50', now).error, 'Mã giảm giá không dùng được vào lúc này.');
});

test('resolveCoupon respects the time window', () => {
  const inWindow = coupon({ scheduled: true, startsAt: '2026-11-11T09:00', endsAt: '2026-11-11T12:00' });
  const beforeWindow = coupon({ scheduled: true, startsAt: '2026-11-11T11:00', endsAt: '2026-11-11T12:00' });
  assert.ok(resolveCoupon([inWindow], 'TET50', now).coupon);
  assert.ok(resolveCoupon([beforeWindow], 'TET50', now).error);
});

test('resolveCoupon respects weekday and special-date filters', () => {
  assert.ok(resolveCoupon([coupon({ weekdays: [todayWeekday] })], 'TET50', now).coupon);
  assert.ok(resolveCoupon([coupon({ weekdays: [otherWeekday] })], 'TET50', now).error);
  assert.ok(resolveCoupon([coupon({ specialDates: [today] })], 'TET50', now).coupon);
  assert.ok(resolveCoupon([coupon({ specialDates: ['2026-12-01'] })], 'TET50', now).error);
});

test('quoteCoupon takes a fixed amount off a subtotal above the minimum', () => {
  assert.deepEqual(quoteCoupon(coupon(), 439000, false), { discount: 50000 });
});

test('quoteCoupon refuses a subtotal below the minimum order', () => {
  assert.equal(quoteCoupon(coupon(), 150000, false).error, 'Đơn hàng cần tối thiểu 200.000đ để dùng mã này.');
});

test('quoteCoupon refuses a discount that would cover the whole subtotal', () => {
  assert.equal(quoteCoupon(coupon({ minOrderAmount: 0, discountAmount: 50000 }), 40000, false).error,
    'Đơn hàng chưa đủ giá trị để dùng mã này.');
});

test('quoteCoupon caps a percentage discount at maxDiscount and rounds down', () => {
  assert.deepEqual(quoteCoupon(percentCoupon(), 439000, false), { discount: 30000 });
  assert.deepEqual(quoteCoupon(percentCoupon(), 105, false), { discount: 10 });
});

test('quoteCoupon refuses a non-stackable coupon when the cart has a product on sale', () => {
  assert.equal(quoteCoupon(coupon({ stackable: false }), 439000, true).error,
    'Mã này không dùng chung với sản phẩm đang sale.');
  assert.deepEqual(quoteCoupon(coupon({ stackable: false }), 439000, false), { discount: 50000 });
  assert.deepEqual(quoteCoupon(coupon({ stackable: true }), 439000, true), { discount: 50000 });
});

test('findCouponError accepts a well-formed fixed coupon', () => {
  assert.equal(findCouponError(coupon(), [], { isNew: true, now }), null);
});

test('findCouponError rejects a duplicate code, ignoring case and the coupon itself', () => {
  const other = coupon({ id: 'S-0009', couponCode: 'tet50' });
  assert.match(findCouponError(coupon(), [other], { isNew: true, now }), /đã tồn tại/);
  assert.equal(findCouponError(coupon(), [coupon()], { isNew: false, now }), null);
});

test('findCouponError rejects malformed codes', () => {
  assert.match(findCouponError(coupon({ couponCode: 'a b' }), [], { isNew: true, now }), /Mã nhập cần/);
  assert.match(findCouponError(coupon({ couponCode: 'AB' }), [], { isNew: true, now }), /Mã nhập cần/);
});

test('findCouponError rejects a fixed amount that is not below the minimum order', () => {
  assert.match(findCouponError(coupon({ discountAmount: 300000 }), [], { isNew: true, now }),
    /nhỏ hơn đơn tối thiểu/);
  assert.match(findCouponError(coupon({ discountAmount: 0 }), [], { isNew: true, now }), /nguyên dương/);
});

test('findCouponError needs a cap and a sensible percent for percentage coupons', () => {
  assert.equal(findCouponError(percentCoupon(), [], { isNew: true, now }), null);
  assert.match(findCouponError(percentCoupon({ maxDiscount: null }), [], { isNew: true, now }), /trần giảm tối đa/);
  assert.match(findCouponError(percentCoupon({ discountPercent: 100 }), [], { isNew: true, now }), /từ 1 đến 99/);
  assert.match(findCouponError(percentCoupon({ discountPercent: 10.5 }), [], { isNew: true, now }), /từ 1 đến 99/);
});

test('findCouponError rejects invalid weekdays and special dates', () => {
  assert.match(findCouponError(coupon({ weekdays: [7] }), [], { isNew: true, now }), /Ngày trong tuần/);
  assert.match(findCouponError(coupon({ weekdays: [1, 1] }), [], { isNew: true, now }), /Ngày trong tuần/);
  assert.match(findCouponError(coupon({ specialDates: ['2026-02-30'] }), [], { isNew: true, now }), /YYYY-MM-DD/);
  assert.match(findCouponError(coupon({ specialDates: ['2026-11-11', '2026-11-11'] }), [], { isNew: true, now }), /YYYY-MM-DD/);
});

test('findCouponError refuses a window that has already ended, but only when creating', () => {
  const ended = coupon({ scheduled: true, startsAt: '2026-11-01T09:00', endsAt: '2026-11-02T09:00' });
  assert.match(findCouponError(ended, [], { isNew: true, now }), /đã kết thúc/);
  assert.equal(findCouponError(ended, [], { isNew: false, now }), null);
});

test('findCouponError refuses a code that no day can ever satisfy, but only when creating', () => {
  const pastOnly = coupon({ specialDates: ['2020-01-01'] });
  assert.match(findCouponError(pastOnly, [], { isNew: true, now }), /Không có ngày nào/);
  assert.equal(findCouponError(pastOnly, [], { isNew: false, now }), null);

  const windowWithoutWeekday = coupon({
    scheduled: true,
    startsAt: today + 'T00:00',
    endsAt: today + 'T23:00',
    weekdays: [otherWeekday],
  });
  assert.match(findCouponError(windowWithoutWeekday, [], { isNew: true, now }), /Không có ngày nào/);
});

test('applySales never turns a coupon into a product sale, even with a percentage and a matching saleId', () => {
  const products = [{ id: 'p1', price: { amount: 100000, currency: 'VND' }, saleId: 'S-0002', receivedAt: today }];
  const result = applySales(products, [percentCoupon()], today);
  assert.equal(result[0].sale, null);
});

test('applySales still applies a normal product campaign', () => {
  const campaign = { id: 'specSale', type: 'manual', name: 'Sale', enabled: true, discountPercent: 20, scheduled: false };
  const products = [{ id: 'p1', price: { amount: 100000, currency: 'VND' }, saleId: 'specSale', receivedAt: today }];
  const result = applySales(products, [campaign], today);
  assert.equal(result[0].sale.amount, 80000);
});

test('resolveCoupon rejects a coupon that has exhausted its usage limit', () => {
  const exhausted = coupon({ usageLimit: 5, usedCount: 5 });
  assert.equal(resolveCoupon([exhausted], 'TET50', now).error, 'Mã giảm giá đã hết lượt sử dụng.');

  const available = coupon({ usageLimit: 5, usedCount: 4 });
  assert.equal(resolveCoupon([available], 'TET50', now).coupon.couponCode, 'TET50');
});

test('findCouponError validates usageLimit as a positive integer', () => {
  assert.match(findCouponError(coupon({ usageLimit: 0 }), [], { isNew: true, now }), /Số lượng phiếu/);
  assert.match(findCouponError(coupon({ usageLimit: -5 }), [], { isNew: true, now }), /Số lượng phiếu/);
  assert.equal(findCouponError(coupon({ usageLimit: 100 }), [], { isNew: true, now }), null);
});
