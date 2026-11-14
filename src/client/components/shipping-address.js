import { escapeHtml } from '../utils/html.js';

const inputClass = 'min-h-10 min-w-0 w-full rounded-lg border border-line bg-transparent px-3 text-sm outline-none focus:border-ink';

export function renderShippingAddressFields(address = null) {
  const value = (key) => escapeHtml(address?.[key] ?? '');
  return '<div class="grid gap-3 sm:grid-cols-2" data-shipping-address-fields>' +
    '<label class="grid gap-1.5 text-sm">Tên người nhận<input class="' + inputClass + '" name="recipientName" value="' + value('recipientName') + '" autocomplete="name" minlength="2" maxlength="120" required /></label>' +
    '<label class="grid gap-1.5 text-sm">Số điện thoại<input class="' + inputClass + '" name="recipientPhone" value="' + value('recipientPhone') + '" type="tel" autocomplete="tel" inputmode="tel" maxlength="20" required /></label>' +
    '<label class="grid gap-1.5 text-sm sm:col-span-2">Số nhà, tên đường<input class="' + inputClass + '" name="addressLine" value="' + value('addressLine') + '" autocomplete="street-address" minlength="5" maxlength="300" required /></label>' +
    '<label class="grid gap-1.5 text-sm">Tỉnh/thành<select class="' + inputClass + '" name="provinceId" required><option value="">Chọn tỉnh/thành</option></select></label>' +
    '<label class="grid gap-1.5 text-sm">Phường/xã<select class="' + inputClass + '" name="wardId" required disabled><option value="">Chọn tỉnh/thành trước</option></select></label>' +
    '<p class="min-h-5 text-xs text-muted sm:col-span-2" data-shipping-address-feedback role="status" aria-live="polite"></p>' +
    '</div>';
}

export async function loadShippingAddressChoices(container, token, address = null) {
  const province = container.querySelector('[name="provinceId"]');
  const ward = container.querySelector('[name="wardId"]');
  const feedback = container.querySelector('[data-shipping-address-feedback]');
  if (!province || !ward) throw new Error('Không tìm thấy trường địa chỉ nhận hàng.');
  const headers = { Accept: 'application/json', Authorization: 'Bearer ' + token };
  const provinceResponse = await fetch('/api/ghn/provinces', { headers });
  const provincePayload = await provinceResponse.json().catch(() => ({}));
  if (!provinceResponse.ok) throw new Error(provincePayload.error || 'Không tải được tỉnh/thành từ GHN.');
  const provinces = Array.isArray(provincePayload.provinces) ? provincePayload.provinces : [];
  if (!provinces.length) throw new Error('GHN chưa trả về danh sách tỉnh/thành.');
  province.replaceChildren(new Option('Chọn tỉnh/thành', ''));
  for (const row of provinces) province.add(new Option(row.name, String(row.id)));

  let wardRequest = 0;
  const loadWards = async (selectedWardId = '') => {
    const requestId = ++wardRequest;
    const provinceId = province.value;
    ward.disabled = true;
    ward.replaceChildren(new Option(provinceId ? 'Đang tải phường/xã…' : 'Chọn tỉnh/thành trước', ''));
    if (feedback) feedback.textContent = '';
    if (!provinceId) return;
    try {
      const response = await fetch('/api/ghn/wards?provinceId=' + encodeURIComponent(provinceId), { headers });
      const payload = await response.json().catch(() => ({}));
      if (requestId !== wardRequest) return;
      if (!response.ok) throw new Error(payload.error || 'Không tải được phường/xã từ GHN.');
      const wards = Array.isArray(payload.wards) ? payload.wards : [];
      if (!wards.length) throw new Error('Tỉnh/thành này chưa có danh sách phường/xã. Hãy thử chọn lại tỉnh/thành.');
      ward.replaceChildren(new Option('Chọn phường/xã', ''));
      for (const row of wards) ward.add(new Option(row.name, String(row.id)));
      if (selectedWardId && [...ward.options].some((option) => option.value === String(selectedWardId))) {
        ward.value = String(selectedWardId);
      }
      ward.disabled = false;
      if (selectedWardId && ward.value !== String(selectedWardId) && feedback) {
        feedback.textContent = 'Danh mục phường/xã đã được cập nhật. Chọn lại phường/xã cho địa chỉ này.';
      }
    } catch (error) {
      if (requestId !== wardRequest) return;
      ward.replaceChildren(new Option('Không tải được phường/xã', ''));
      if (feedback) feedback.textContent = error.message || 'Không tải được phường/xã. Hãy thử lại.';
    }
  };
  if (province.dataset.ghnBound !== 'true') {
    province.dataset.ghnBound = 'true';
    province.addEventListener('change', () => {
      void loadWards();
    });
  }

  if (address?.provinceId) {
    if ([...province.options].some((option) => option.value === String(address.provinceId))) {
      province.value = String(address.provinceId);
      await loadWards(address.wardId);
    } else if (feedback) {
      feedback.textContent = 'Danh mục địa chỉ đã được cập nhật. Chọn lại tỉnh/thành và phường/xã.';
    }
  }
}

export async function saveShippingAddress(container, token) {
  const field = (name) => container.querySelector('[name="' + name + '"]')?.value ?? '';
  const address = {
    recipientName: field('recipientName'),
    recipientPhone: field('recipientPhone'),
    addressLine: field('addressLine'),
    provinceId: field('provinceId'),
    wardId: field('wardId'),
  };
  const response = await fetch('/api/account/address', {
    method: 'PUT',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(address),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || 'Không lưu được địa chỉ nhận hàng.');
  return payload.address;
}
