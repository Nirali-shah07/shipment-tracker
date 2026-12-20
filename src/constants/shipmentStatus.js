/**
 * Canonical shipment statuses and a monotonic rank used to reject
 * out-of-order / regressive status updates when event times are equal.
 *
 * Lifecycle (happy path): BOOKED -> IN_TRANSIT -> DELIVERED
 * Exception path:         BOOKED | IN_TRANSIT -> RTO
 *
 * DELIVERED and RTO are terminal.
 */
const SHIPMENT_STATUSES = Object.freeze({
  BOOKED: 'BOOKED',
  IN_TRANSIT: 'IN_TRANSIT',
  DELIVERED: 'DELIVERED',
  RTO: 'RTO',
});

const STATUS_RANK = Object.freeze({
  BOOKED: 0,
  IN_TRANSIT: 1,
  DELIVERED: 2,
  RTO: 2,
});

const TERMINAL_STATUSES = new Set([
  SHIPMENT_STATUSES.DELIVERED,
  SHIPMENT_STATUSES.RTO,
]);

const PAYMENT_MODES = Object.freeze({
  COD: 'COD',
  PREPAID: 'PREPAID',
});

/**
 * Decide whether an incoming webhook should update the shipment row.
 * Primary rule: newer eventTime always wins.
 * Tie-break: higher / equal terminal-aware rank may apply; never regress.
 */
function shouldApplyStatusUpdate({ currentStatus, currentEventTime, nextStatus, nextEventTime }) {
  const nextTime = new Date(nextEventTime).getTime();
  const currentTime = currentEventTime ? new Date(currentEventTime).getTime() : null;

  if (currentTime !== null && nextTime < currentTime) {
    return { apply: false, reason: 'stale_event' };
  }

  if (currentTime !== null && nextTime === currentTime) {
    if (STATUS_RANK[nextStatus] < STATUS_RANK[currentStatus]) {
      return { apply: false, reason: 'status_regression' };
    }
    if (nextStatus === currentStatus) {
      return { apply: false, reason: 'duplicate' };
    }
  }

  if (TERMINAL_STATUSES.has(currentStatus) && nextStatus !== currentStatus) {
    // Allow only if the incoming event is strictly newer (already checked above).
    // Still block switching between terminal states unless newer — industry note:
    // once delivered/RTO, refuse flipping to the other terminal on equal time.
    if (currentTime !== null && nextTime === currentTime) {
      return { apply: false, reason: 'terminal_locked' };
    }
  }

  return { apply: true, reason: 'accepted' };
}

module.exports = {
  SHIPMENT_STATUSES,
  STATUS_RANK,
  TERMINAL_STATUSES,
  PAYMENT_MODES,
  shouldApplyStatusUpdate,
};
