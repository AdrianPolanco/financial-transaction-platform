import { z } from 'zod';
import { AppErrorException } from '../../../src/common/http/app-error.exception.js';
import {
  createValidationPipe,
  toJsonPointer,
} from '../../../src/common/http/validation.pipe.js';
import { ValidationError } from '../../../src/common/index.js';

const schema = z.object({
  amount: z.number().int().positive(),
  items: z.array(z.object({ sku: z.string().min(1) })),
});

async function validate(value: unknown): Promise<unknown> {
  return createValidationPipe().transform(value, {
    type: 'body',
    schema,
  });
}

describe('createValidationPipe', () => {
  it('transform_ValidValue_ReturnsParsedValue', async () => {
    const value = { amount: 5, items: [{ sku: 'a' }] };

    await expect(validate(value)).resolves.toEqual(value);
  });

  it('transform_InvalidValue_ThrowsValidationErrorWithPointers', async () => {
    const thrown = await validate({
      amount: -1,
      items: [{ sku: 'a' }, { sku: '' }],
    }).catch((error: unknown) => error);

    if (!(thrown instanceof AppErrorException)) {
      throw new Error('Expected an AppErrorException');
    }
    const { error } = thrown;
    if (!(error instanceof ValidationError)) {
      throw new Error('Expected a ValidationError');
    }
    expect(error.issues.map((issue) => issue.pointer).toSorted()).toEqual([
      '/amount',
      '/items/1/sku',
    ]);
  });
});

describe('toJsonPointer', () => {
  it.each([
    [undefined, ''],
    [[], ''],
    [['items', 0, 'sku'], '/items/0/sku'],
    [[{ key: 'amount' }], '/amount'],
    [['a/b', 'c~d'], '/a~1b/c~0d'],
  ])('toJsonPointer_%j_Returns%j', (path, expected) => {
    expect(toJsonPointer(path)).toBe(expected);
  });
});
