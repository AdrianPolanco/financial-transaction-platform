import { parseMoney } from '../../../src/common/helpers/money.helper.js';
import { valueOf } from '../shared-kernel/money.fixtures.js';

// Bitácora: docs/bitacora/2026-12-15-float-0-1-mas-0-2.md
describe('Node lab: float y dinero', () => {
  it('add_ZeroPointOnePlusZeroPointTwo_IsNotZeroPointThree', () => {
    expect(0.1 + 0.2).not.toBe(0.3);
    expect(0.1 + 0.2).toBe(0.30000000000000004);
  });

  it('multiply_PriceTimesQuantity_DriftsInFloat', () => {
    // 1.005 * 100 debería ser 100.5, pero 1.005 no existe exacto en binario.
    expect(1.005 * 100).toBe(100.49999999999999);
  });

  it('add_MinorUnitsAsBigInt_IsExact', () => {
    // 0.10 + 0.20 USD en centavos: 10n + 20n.
    const sum =
      valueOf(parseMoney('USD', '0.10')).amount_minor +
      valueOf(parseMoney('USD', '0.20')).amount_minor;

    expect(sum).toBe(30n);
    expect(sum).toBe(valueOf(parseMoney('USD', '0.30')).amount_minor);
  });
});
