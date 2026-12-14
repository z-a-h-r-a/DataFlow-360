export const ORDER_STEPS = ["PENDING", "CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED"];

export const STEP_LABELS = {
  PENDING: "Order placed",
  CONFIRMED: "Confirmed",
  PROCESSING: "Preparing",
  SHIPPED: "Shipped",
  DELIVERED: "Delivered",
};

export const STATUS_LABELS = {
  PENDING: "Pending",
  CONFIRMED: "Confirmed",
  PROCESSING: "Processing",
  SHIPPED: "Shipped",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};

export function statusLabel(status) {
  return STATUS_LABELS[status] || status;
}

export function stepIndex(status) {
  return ORDER_STEPS.indexOf(status);
}

export function canCancel(status) {
  return status === "PENDING" || status === "CONFIRMED";
}
