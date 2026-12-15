import { parseMoney } from '../../../src/common/helpers/money.helper.js';
import { valueOf } from '../shared-kernel/money.fixtures.js';

// Bitácora: docs/bitacora/2026-12-15-node-fundamentals-lab.md
describe('Node lab: BigInt y JSON', () => {
  it('stringify_BigInt_ThrowsTypeError', () => {
    expect(() => JSON.stringify({ a: 10n })).toThrow(TypeError);
    expect(() => JSON.stringify({ a: 10n })).toThrow(
      'Do not know how to serialize a BigInt',
    );
  });

  it('stringify_MoneyAsDecimalString_KeepsPrecisionWithoutPatchingBigInt', () => {
    const money = valueOf(parseMoney('USD', '90071992547409.93'));

    const json = JSON.stringify({ amount: money.toDecimalString() });

    expect(json).toBe('{"amount":"90071992547409.93"}');
  });
});
