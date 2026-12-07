import {
  type Result,
  ConflictError,
  NotFoundError,
  combine,
  err,
  fromPromise,
  fromThrowable,
  isResult,
  ok,
} from '../../../src/common/index.js';

const NOT_FOUND_MESSAGE = 'Payment not found';

const toConflict = (cause: unknown) => new ConflictError('failed', { cause });

function findPayment(found: boolean): Result<number, NotFoundError> {
  return found ? ok(42) : err(new NotFoundError(NOT_FOUND_MESSAGE));
}

describe('Result', () => {
  describe('ok / err', () => {
    it('ok_Value_IsOkWithValue', () => {
      const result = ok(1);

      expect(result.isOk()).toBe(true);
      expect(result.isErr()).toBe(false);
      expect(result.isOk() && result.value).toBe(1);
    });

    it('err_Error_IsErrWithError', () => {
      const error = new NotFoundError(NOT_FOUND_MESSAGE);

      const result = err(error);

      expect(result.isErr()).toBe(true);
      expect(result.isOk()).toBe(false);
      expect(result.isErr() && result.error).toBe(error);
    });
  });

  describe('map', () => {
    it('map_Ok_TransformsValue', () => {
      const result = findPayment(true).map((value) => value * 2);

      expect(result.unwrapOr(0)).toBe(84);
    });

    it('map_Err_SkipsFunction', () => {
      const fn = vi.fn<(value: number) => number>((value) => value * 2);

      const result = findPayment(false).map(fn);

      expect(fn).not.toHaveBeenCalled();
      expect(result.isErr()).toBe(true);
    });
  });

  describe('mapErr', () => {
    it('mapErr_Err_TransformsError', () => {
      const result = findPayment(false).mapErr(
        (error) => new ConflictError(error.message),
      );

      expect(
        result.match({ ok: () => '', err: (e) => e.constructor.name }),
      ).toBe(ConflictError.name);
    });

    it('mapErr_Ok_KeepsValue', () => {
      const result = findPayment(true).mapErr(
        (error) => new ConflictError(error.message),
      );

      expect(result.unwrapOr(0)).toBe(42);
    });
  });

  describe('andThen', () => {
    it('andThen_Ok_ChainsNextResult', () => {
      const result = findPayment(true).andThen((value) => ok(value + 1));

      expect(result.unwrapOr(0)).toBe(43);
    });

    it('andThen_Err_ShortCircuits', () => {
      const next = vi.fn<(value: number) => Result<number, NotFoundError>>(
        (value) => ok(value + 1),
      );

      const result = findPayment(false).andThen(next);

      expect(next).not.toHaveBeenCalled();
      expect(result.isErr()).toBe(true);
    });

    it('andThen_NextFails_ReturnsNextError', () => {
      const result = findPayment(true).andThen(() =>
        err(new ConflictError('already refunded')),
      );

      expect(result.match({ ok: () => '', err: (e) => e.message })).toBe(
        'already refunded',
      );
    });
  });

  describe('match / unwrapOr', () => {
    it('match_Ok_CallsOkHandler', () => {
      const text = findPayment(true).match({
        ok: (value) => `value ${value}`,
        err: (error) => error.message,
      });

      expect(text).toBe('value 42');
    });

    it('match_Err_CallsErrHandler', () => {
      const text = findPayment(false).match({
        ok: (value) => `value ${value}`,
        err: (error) => error.message,
      });

      expect(text).toBe(NOT_FOUND_MESSAGE);
    });

    it('unwrapOr_Err_ReturnsFallback', () => {
      expect(findPayment(false).unwrapOr(-1)).toBe(-1);
    });
  });

  describe('combine', () => {
    it('combine_AllOk_ReturnsValues', () => {
      const result = combine([findPayment(true), findPayment(true)]);

      expect(result.unwrapOr([])).toEqual([42, 42]);
    });

    it('combine_SomeErr_ReturnsFirstError', () => {
      const first = err<number>(new NotFoundError('first'));
      const second = err<number>(new NotFoundError('second'));

      const result = combine([findPayment(true), first, second]);

      expect(result.match({ ok: () => '', err: (e) => e.message })).toBe(
        'first',
      );
    });
  });

  describe('fromThrowable / fromPromise', () => {
    it('fromThrowable_FnReturns_IsOk', () => {
      expect(fromThrowable(() => 7, toConflict).unwrapOr(0)).toBe(7);
    });

    it('fromThrowable_FnThrows_KeepsCause', () => {
      const boom = new Error('boom');

      const result = fromThrowable(() => {
        throw boom;
      }, toConflict);

      expect(result.match({ ok: () => undefined, err: (e) => e.cause })).toBe(
        boom,
      );
    });

    it('fromPromise_Resolves_IsOk', async () => {
      const result = await fromPromise(Promise.resolve(7), toConflict);

      expect(result.unwrapOr(0)).toBe(7);
    });

    it('fromPromise_Rejects_KeepsCause', async () => {
      const boom = new Error('boom');

      const result = await fromPromise(Promise.reject(boom), toConflict);

      expect(result.match({ ok: () => undefined, err: (e) => e.cause })).toBe(
        boom,
      );
    });
  });

  describe('isResult', () => {
    it.each([
      ['ok', ok(1), true],
      ['err', err(new NotFoundError('x')), true],
      ['plain object', { ok: true, value: 1 }, false],
      ['null', null, false],
    ])('isResult_%s_Returns%s', (_name, value, expected) => {
      expect(isResult(value)).toBe(expected);
    });
  });
});
