import { ValidationError } from '../../../../common/index.js';

export class InvalidDecimalStringError extends ValidationError {
  constructor(text: string) {
    const message = `"${text}" is not a valid decimal string. A number-like value was expected.`;
    super([{ pointer: '', message }], message, {
      code: 'INVALID_DECIMAL_STRING',
    });
  }
}
