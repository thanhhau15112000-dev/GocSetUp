const lowStockLimit = 5;

export function isLowStock(stockQuantity) {
  return Number.isSafeInteger(stockQuantity) && stockQuantity > 0 && stockQuantity <= lowStockLimit;
}

export function formatStock(stockQuantity) {
  if (!Number.isSafeInteger(stockQuantity) || stockQuantity < 0) return 'Tồn kho chưa cập nhật';
  if (stockQuantity === 0) return 'Tạm hết hàng';
  return (isLowStock(stockQuantity) ? 'Chỉ còn ' : 'Còn ') + stockQuantity;
}
