import { createHash } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const url = process.env.SUPABASE_URL?.trim();
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
if (!url || !serviceKey || serviceKey.startsWith('replace_')) {
  throw new Error('Cần cấu hình SUPABASE_URL và SUPABASE_SERVICE_ROLE_KEY trong .env.');
}

const supabase = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
});
let accountEmail = '';
if (process.env.DEMO_ACCOUNT_EMAIL?.trim()) {
  const { data, error } = await supabase.from('accounts').select('email')
    .eq('email', process.env.DEMO_ACCOUNT_EMAIL.trim().toLowerCase()).maybeSingle();
  if (error) throw error;
  accountEmail = data?.email || '';
} else {
  const { data: users, error: userError } = await supabase.from('accounts').select('email')
    .eq('role', 'user').order('created_at').limit(1);
  if (userError) throw userError;
  accountEmail = users?.[0]?.email || '';
  if (!accountEmail) {
    const { data: admins, error: adminError } = await supabase.from('accounts').select('email')
      .eq('role', 'admin').order('created_at').limit(1);
    if (adminError) throw adminError;
    accountEmail = admins?.[0]?.email || '';
  }
}
if (!accountEmail) throw new Error('Chưa có tài khoản để gắn đơn mô phỏng.');

const sampleAddress = {
  recipientName: 'Nguyễn Minh Anh',
  recipientPhone: '0900000000',
  addressLine: '12 Đường Demo',
  provinceId: 1000001,
  provinceName: 'Hồ Chí Minh',
  wardId: 1003646,
  wardName: 'Phường Vũng Tàu',
};
const samples = [
  { key: 'pending', paymentStatus: 'pending', daysAgo: 0, shipping: [] },
  { key: 'paid-stock-issue', paymentStatus: 'paid_stock_issue', daysAgo: 1, shipping: [] },
  { key: 'ready-to-pick', paymentStatus: 'paid', daysAgo: 2, shipping: ['ready_to_pick'] },
  { key: 'transporting', paymentStatus: 'paid', daysAgo: 3, shipping: ['ready_to_pick', 'picked', 'storing', 'transporting'] },
  { key: 'delivering', paymentStatus: 'paid', daysAgo: 4, shipping: ['ready_to_pick', 'picked', 'transporting', 'delivering'] },
  { key: 'delivered', paymentStatus: 'paid', daysAgo: 6, shipping: ['ready_to_pick', 'picked', 'transporting', 'delivering', 'delivered'] },
  { key: 'delivery-failed', paymentStatus: 'paid', daysAgo: 7, shipping: ['ready_to_pick', 'picked', 'transporting', 'delivering', 'delivery_fail'] },
  { key: 'returned', paymentStatus: 'paid', daysAgo: 10, shipping: ['ready_to_pick', 'picked', 'transporting', 'delivery_fail', 'returning', 'returned'] },
];

function hash(value) {
  return createHash('sha256').update(value).digest('hex').toUpperCase();
}

function at(daysAgo, extraHours = 0) {
  return new Date(Date.now() - daysAgo * 86_400_000 + extraHours * 3_600_000).toISOString();
}

const rows = samples.map((sample, sampleIndex) => {
  const fingerprint = hash('goc-setup-demo-ghn-v1:' + sample.key);
  const invoice = 'GS' + fingerprint.slice(0, 24);
  const events = sample.shipping.map((status, eventIndex) => ({
    event_key: 'demo|' + invoice + '|' + eventIndex,
    invoice,
    order_code: 'D' + fingerprint.slice(24, 35),
    event_type: 'demo',
    status,
    occurred_at: at(sample.daysAgo, eventIndex + 1),
  }));
  return {
    order: {
      invoice,
      account_email: accountEmail,
      status: sample.paymentStatus,
      created_at: at(sample.daysAgo, 0),
      paid_at: sample.paymentStatus === 'pending' ? null : at(sample.daysAgo, 0.5),
      amount: 389_000 + sampleIndex * 47_000,
      currency: 'VND',
      transaction_id: sample.paymentStatus === 'pending' ? null : 'DEMO-' + invoice,
      items: [
        { productId: 'demo-mechanical-keyboard', name: 'Bàn phím cơ mô phỏng', quantity: 1, unitAmount: 389_000 + sampleIndex * 47_000 },
      ],
      is_demo: true,
      shipping_address_snapshot: sampleAddress,
      ghn_order_code: sample.shipping.length ? events[0].order_code : null,
      ghn_status: sample.shipping.at(-1) || null,
      ghn_status_updated_at: events.at(-1)?.occurred_at || null,
      ghn_shipping_fee: sample.shipping.length ? 0 : null,
      ghn_expected_delivery_at: sample.shipping.length ? at(sample.daysAgo - 2) : null,
      ghn_parcel: null,
    },
    events,
  };
});

const orders = rows.map(({ order }) => order);
const { error: insertOrdersError } = await supabase.from('payment_orders')
  .upsert(orders, { onConflict: 'invoice', ignoreDuplicates: true });
if (insertOrdersError) throw insertOrdersError;

const events = rows.flatMap(({ events: orderEvents }) => orderEvents);
if (events.length) {
  const { error: insertEventsError } = await supabase.from('ghn_tracking_events')
    .upsert(events, { onConflict: 'event_key', ignoreDuplicates: true });
  if (insertEventsError) throw insertEventsError;
}

const { count, error: countError } = await supabase.from('payment_orders')
  .select('invoice', { count: 'exact', head: true })
  .eq('account_email', accountEmail)
  .eq('is_demo', true)
  .in('invoice', orders.map((order) => order.invoice));
if (countError) throw countError;
process.stdout.write('Đã sẵn sàng ' + (count || 0) + ' đơn mô phỏng (' + events.length + ' mốc vận chuyển), không gọi GHN.\n');
