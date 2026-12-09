import { UuidV7PaymentIdGenerator } from '../../../src/payments/infrastructure/uuid-v7-payment-id.generator.js';

const UUID_V7_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const GENERATED_IDS = 1000;
const TIMESTAMP_HEX_LENGTH = 12;

describe('UuidV7PaymentIdGenerator', () => {
  const generator = new UuidV7PaymentIdGenerator();

  it('next_Called_ReturnsAUuidV7', () => {
    expect(generator.next()).toMatch(UUID_V7_PATTERN);
  });

  it('next_CalledManyTimes_NeverRepeatsAnId', () => {
    const ids = Array.from({ length: GENERATED_IDS }, () => generator.next());

    expect(new Set(ids).size).toBe(GENERATED_IDS);
  });

  it('next_CalledManyTimes_ReturnsIdsInIncreasingOrder', () => {
    const ids = Array.from({ length: GENERATED_IDS }, () => generator.next());

    expect(ids).toStrictEqual(ids.toSorted());
  });

  it('next_Called_EmbedsTheCurrentTimeInMilliseconds', () => {
    const before = Date.now();
    const id = generator.next();
    const after = Date.now();

    const embedded = parseInt(
      id.replace('-', '').slice(0, TIMESTAMP_HEX_LENGTH),
      16,
    );

    expect(embedded).toBeGreaterThanOrEqual(before);
    expect(embedded).toBeLessThanOrEqual(after);
  });
});
