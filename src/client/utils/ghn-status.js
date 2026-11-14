const labels = {
  ready_to_pick: 'Chờ lấy hàng', picking: 'Đang lấy hàng', money_collect_picking: 'Thu tiền khi lấy hàng',
  picked: 'Đã lấy hàng', storing: 'Đang lưu kho', sorting: 'Đang phân loại', transporting: 'Đang vận chuyển',
  delivering: 'Đang giao', money_collect_delivering: 'Thu tiền khi giao', delivered: 'Đã giao',
  delivery_fail: 'Giao thất bại', waiting_to_return: 'Chờ hoàn hàng', return: 'Yêu cầu hoàn hàng',
  return_transporting: 'Đang vận chuyển hoàn', return_sorting: 'Đang phân loại hàng hoàn',
  returning: 'Đang hoàn về cửa hàng', return_fail: 'Hoàn hàng thất bại', returned: 'Đã hoàn về cửa hàng',
  cancel: 'Đã hủy vận đơn', exception: 'Cần xử lý ngoại lệ', lost: 'Thất lạc', damage: 'Hư hỏng', scrap: 'Đã tiêu hủy',
};

export function ghnStatusLabel(status, fallback = 'Chưa tạo vận đơn') {
  return labels[status] || status || fallback;
}
