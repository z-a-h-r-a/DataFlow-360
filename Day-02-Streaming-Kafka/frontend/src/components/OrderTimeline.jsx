import { ORDER_STEPS, STEP_LABELS, stepIndex } from "../orderStatus.js";

export default function OrderTimeline({ status }) {
  if (status === "CANCELLED") {
    return (
      <div className="order-cancelled">
        <strong>Order cancelled</strong>
        <span>This order will not be shipped. Any reserved stock has been released.</span>
      </div>
    );
  }

  const current = stepIndex(status);

  return (
    <div className="order-timeline" aria-label="Order progress">
      {ORDER_STEPS.map((step, index) => {
        const done = current >= index;
        const currentStep = current === index;
        return (
          <div
            className={`timeline-step ${done ? "done" : ""} ${currentStep ? "current" : ""}`}
            key={step}
          >
            <span className="timeline-dot" />
            <span className="timeline-label">{STEP_LABELS[step]}</span>
          </div>
        );
      })}
    </div>
  );
}
