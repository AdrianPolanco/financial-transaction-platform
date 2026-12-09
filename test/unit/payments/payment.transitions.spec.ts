import { Payment } from '../../../src/payments/domain/payment.entity.js';
import {
  DEFAULT_EXPONENT,
  moneyOf,
  valueOf,
} from '../shared-kernel/money.fixtures.js';
import { CREATED_AT, newId, PROVIDER } from './payment.entity.spec.js';
import {
  applyTransitions,
  createPayments,
  rebuildPaymentsFrom,
} from './payment.transitions.fixtures.js';

describe('Payment states', () => {
  it('Payment_Create_Returns_Payment_In_CreationPending_State', () => {
    const id = newId();
    const payment = valueOf(
      Payment.create(id, moneyOf(1050n, 'USD'), PROVIDER, CREATED_AT),
    );

    expect(payment.id).toBe(id);
    expect(payment.money.amount_minor).toBe(1050n);
    expect(payment.money.currency.code).toBe('USD');
    expect(payment.money.currency.exponent).toBe(DEFAULT_EXPONENT);
    expect(payment.provider).toBe(PROVIDER);
    expect(payment.status).toBe('CREATION_PENDING');
  });

  it('Payment_Transitions_From_CreationPending_Return_Correct_Results', () => {
    const payments = createPayments();

    const [transition1, transition2, transition3, transition4, transition5] =
      applyTransitions(payments, [
        'GATEWAY_AUTHORIZED',
        'GATEWAY_REJECTED',
        'GATEWAY_UNCERTAIN',
        'CAPTURE_SUCCEEDED',
        'CANCEL_SUCCEEDED',
      ]);

    expect(transition1).toMatchObject({
      previous: 'CREATION_PENDING',
      next: 'AUTHORIZED',
      result: 'APPLIED',
    });
    expect(payments[0]?.status).toBe('AUTHORIZED');

    expect(transition2).toMatchObject({
      previous: 'CREATION_PENDING',
      next: 'FAILED',
      result: 'APPLIED',
    });
    expect(payments[1]?.status).toBe('FAILED');

    expect(transition3).toMatchObject({
      previous: 'CREATION_PENDING',
      next: 'UNKNOWN',
      result: 'APPLIED',
    });
    expect(payments[2]?.status).toBe('UNKNOWN');

    expect(transition4).toMatchObject({
      previous: 'CREATION_PENDING',
      result: 'INVALID',
      reason: 'IMPOSSIBLE',
    });
    expect(payments[3]?.status).toBe('CREATION_PENDING');

    expect(transition5).toMatchObject({
      previous: 'CREATION_PENDING',
      result: 'INVALID',
      reason: 'IMPOSSIBLE',
    });
    expect(payments[4]?.status).toBe('CREATION_PENDING');
  });

  it('Payment_Transitions_From_Unknown_Return_Correct_Results', () => {
    const payments = rebuildPaymentsFrom('UNKNOWN');

    const [t1, t2, t3, t4, t5] = applyTransitions(payments, [
      'GATEWAY_AUTHORIZED',
      'GATEWAY_REJECTED',
      'GATEWAY_UNCERTAIN',
      'CAPTURE_SUCCEEDED',
      'CANCEL_SUCCEEDED',
    ]);

    expect(t1).toMatchObject({
      previous: 'UNKNOWN',
      next: 'AUTHORIZED',
      result: 'APPLIED',
    });
    expect(payments[0]?.status).toBe('AUTHORIZED');

    expect(t2).toMatchObject({
      previous: 'UNKNOWN',
      next: 'FAILED',
      result: 'APPLIED',
    });
    expect(payments[1]?.status).toBe('FAILED');

    expect(t3).toMatchObject({
      result: 'NO_OP',
    });
    expect(payments[2]?.status).toBe('UNKNOWN');

    expect(t4).toMatchObject({
      previous: 'UNKNOWN',
      result: 'INVALID',
      reason: 'IMPOSSIBLE',
    });
    expect(payments[3]?.status).toBe('UNKNOWN');

    expect(t5).toMatchObject({
      previous: 'UNKNOWN',
      result: 'INVALID',
      reason: 'IMPOSSIBLE',
    });
    expect(payments[4]?.status).toBe('UNKNOWN');
  });

  it('Payment_Transitions_From_Authorized_Return_Correct_Results', () => {
    const payments = rebuildPaymentsFrom('AUTHORIZED');

    const [t1, t2, t3, t4, t5] = applyTransitions(payments, [
      'GATEWAY_AUTHORIZED',
      'GATEWAY_REJECTED',
      'GATEWAY_UNCERTAIN',
      'CAPTURE_SUCCEEDED',
      'CANCEL_SUCCEEDED',
    ]);

    expect(t1).toMatchObject({
      result: 'NO_OP',
    });
    expect(payments[0]?.status).toBe('AUTHORIZED');

    expect(t2).toMatchObject({
      previous: 'AUTHORIZED',
      result: 'INVALID',
      reason: 'CONFLICT',
    });
    expect(payments[1]?.status).toBe('AUTHORIZED');

    expect(t3).toMatchObject({
      result: 'NO_OP',
    });
    expect(payments[2]?.status).toBe('AUTHORIZED');

    expect(t4).toMatchObject({
      previous: 'AUTHORIZED',
      next: 'CAPTURED',
      result: 'APPLIED',
    });
    expect(payments[3]?.status).toBe('CAPTURED');

    expect(t5).toMatchObject({
      previous: 'AUTHORIZED',
      next: 'CANCELLED',
      result: 'APPLIED',
    });
    expect(payments[4]?.status).toBe('CANCELLED');
  });

  it('Payment_Transitions_From_Cancelled_Return_Correct_Results', () => {
    const payments = rebuildPaymentsFrom('CANCELLED');

    const [t1, t2, t3, t4, t5] = applyTransitions(payments, [
      'GATEWAY_AUTHORIZED',
      'GATEWAY_REJECTED',
      'GATEWAY_UNCERTAIN',
      'CAPTURE_SUCCEEDED',
      'CANCEL_SUCCEEDED',
    ]);

    expect(t1).toMatchObject({
      result: 'NO_OP',
    });
    expect(payments[0]?.status).toBe('CANCELLED');

    expect(t2).toMatchObject({
      previous: 'CANCELLED',
      result: 'INVALID',
      reason: 'CONFLICT',
    });
    expect(payments[1]?.status).toBe('CANCELLED');

    expect(t3).toMatchObject({
      result: 'NO_OP',
    });
    expect(payments[2]?.status).toBe('CANCELLED');

    expect(t4).toMatchObject({
      previous: 'CANCELLED',
      result: 'INVALID',
      reason: 'IMPOSSIBLE',
    });
    expect(payments[3]?.status).toBe('CANCELLED');

    expect(t5).toMatchObject({
      result: 'NO_OP',
    });
    expect(payments[4]?.status).toBe('CANCELLED');
  });

  it('Payment_Transitions_From_Failed_Return_Correct_Results', () => {
    const payments = rebuildPaymentsFrom('FAILED');

    const [t1, t2, t3, t4, t5] = applyTransitions(payments, [
      'GATEWAY_AUTHORIZED',
      'GATEWAY_REJECTED',
      'GATEWAY_UNCERTAIN',
      'CAPTURE_SUCCEEDED',
      'CANCEL_SUCCEEDED',
    ]);

    expect(t1).toMatchObject({
      previous: 'FAILED',
      result: 'INVALID',
      reason: 'CONFLICT',
    });
    expect(payments[0]?.status).toBe('FAILED');

    expect(t2).toMatchObject({
      result: 'NO_OP',
    });
    expect(payments[1]?.status).toBe('FAILED');

    expect(t3).toMatchObject({
      result: 'NO_OP',
    });
    expect(payments[2]?.status).toBe('FAILED');

    expect(t4).toMatchObject({
      previous: 'FAILED',
      result: 'INVALID',
      reason: 'IMPOSSIBLE',
    });
    expect(payments[3]?.status).toBe('FAILED');

    expect(t5).toMatchObject({
      previous: 'FAILED',
      result: 'INVALID',
      reason: 'IMPOSSIBLE',
    });
    expect(payments[4]?.status).toBe('FAILED');
  });

  it('Payment_Transitions_From_Captured_Return_Correct_Results', () => {
    const payments = rebuildPaymentsFrom('CAPTURED');

    const [t1, t2, t3, t4, t5] = applyTransitions(payments, [
      'GATEWAY_AUTHORIZED',
      'GATEWAY_REJECTED',
      'GATEWAY_UNCERTAIN',
      'CAPTURE_SUCCEEDED',
      'CANCEL_SUCCEEDED',
    ]);

    expect(t1).toMatchObject({
      result: 'NO_OP',
    });
    expect(payments[0]?.status).toBe('CAPTURED');

    expect(t2).toMatchObject({
      previous: 'CAPTURED',
      result: 'INVALID',
      reason: 'CONFLICT',
    });
    expect(payments[1]?.status).toBe('CAPTURED');

    expect(t3).toMatchObject({
      result: 'NO_OP',
    });
    expect(payments[2]?.status).toBe('CAPTURED');

    expect(t4).toMatchObject({
      result: 'NO_OP',
    });
    expect(payments[3]?.status).toBe('CAPTURED');

    expect(t5).toMatchObject({
      previous: 'CAPTURED',
      result: 'INVALID',
      reason: 'IMPOSSIBLE',
    });
    expect(payments[4]?.status).toBe('CAPTURED');
  });
});
