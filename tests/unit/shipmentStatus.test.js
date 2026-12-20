const {
  shouldApplyStatusUpdate,
  SHIPMENT_STATUSES,
} = require('../../src/constants/shipmentStatus');

describe('shouldApplyStatusUpdate', () => {
  const t1 = '2026-03-16T10:00:00.000Z';
  const t2 = '2026-03-16T11:00:00.000Z';
  const t0 = '2026-03-16T09:00:00.000Z';

  test('applies the first event when shipment has no prior event time', () => {
    const result = shouldApplyStatusUpdate({
      currentStatus: SHIPMENT_STATUSES.BOOKED,
      currentEventTime: null,
      nextStatus: SHIPMENT_STATUSES.IN_TRANSIT,
      nextEventTime: t1,
    });
    expect(result).toEqual({ apply: true, reason: 'accepted' });
  });

  test('rejects an older event so it never overwrites a newer status', () => {
    const result = shouldApplyStatusUpdate({
      currentStatus: SHIPMENT_STATUSES.IN_TRANSIT,
      currentEventTime: t2,
      nextStatus: SHIPMENT_STATUSES.BOOKED,
      nextEventTime: t0,
    });
    expect(result.apply).toBe(false);
    expect(result.reason).toBe('stale_event');
  });

  test('applies a newer event even if status appears to go backwards in name only', () => {
    // Primary rule from the brief: eventTime ordering wins.
    const result = shouldApplyStatusUpdate({
      currentStatus: SHIPMENT_STATUSES.IN_TRANSIT,
      currentEventTime: t1,
      nextStatus: SHIPMENT_STATUSES.DELIVERED,
      nextEventTime: t2,
    });
    expect(result.apply).toBe(true);
  });

  test('treats same status + same eventTime as a duplicate', () => {
    const result = shouldApplyStatusUpdate({
      currentStatus: SHIPMENT_STATUSES.DELIVERED,
      currentEventTime: t2,
      nextStatus: SHIPMENT_STATUSES.DELIVERED,
      nextEventTime: t2,
    });
    expect(result).toEqual({ apply: false, reason: 'duplicate' });
  });

  test('rejects status regression when event times are equal', () => {
    const result = shouldApplyStatusUpdate({
      currentStatus: SHIPMENT_STATUSES.DELIVERED,
      currentEventTime: t2,
      nextStatus: SHIPMENT_STATUSES.IN_TRANSIT,
      nextEventTime: t2,
    });
    expect(result.apply).toBe(false);
    expect(result.reason).toBe('status_regression');
  });
});
