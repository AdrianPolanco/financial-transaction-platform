import {
  isAfterDate,
  isFutureDate,
} from '../../../src/common/helpers/date.helper.js';

const BASE = new Date('2026-01-01T00:00:00.000Z');
const LATER = new Date('2026-01-02T00:00:00.000Z');
const ONE_DAY_MS = 86_400_000;

describe('isAfterDate', () => {
  it('isAfterDate_ComparandIsLater_ReturnsTrue', () => {
    expect(isAfterDate(LATER, BASE)).toBe(true);
  });

  it('isAfterDate_ComparandIsEarlier_ReturnsFalse', () => {
    expect(isAfterDate(BASE, LATER)).toBe(false);
  });

  it('isAfterDate_SameInstant_ReturnsFalse', () => {
    expect(isAfterDate(BASE, new Date(BASE.getTime()))).toBe(false);
  });

  it('isAfterDate_InvalidDate_ReturnsFalse', () => {
    expect(isAfterDate(new Date('nope'), BASE)).toBe(false);
    expect(isAfterDate(BASE, new Date('nope'))).toBe(false);
  });
});

describe('isFutureDate', () => {
  it('isFutureDate_DateInTheFuture_ReturnsTrue', () => {
    expect(isFutureDate(new Date(Date.now() + ONE_DAY_MS))).toBe(true);
  });

  it('isFutureDate_DateInThePast_ReturnsFalse', () => {
    expect(isFutureDate(BASE)).toBe(false);
  });

  it('isFutureDate_InvalidDate_ReturnsFalse', () => {
    expect(isFutureDate(new Date('nope'))).toBe(false);
  });
});
