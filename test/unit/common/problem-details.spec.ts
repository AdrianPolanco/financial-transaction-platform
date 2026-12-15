import {
  BadRequestException,
  HttpException,
  HttpStatus,
  NotFoundException,
} from '@nestjs/common';
import {
  BusinessRuleError,
  ConflictError,
  ErrorCode,
  ErrorKind,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  UnexpectedError,
  ValidationError,
} from '../../../src/common/index.js';
import { ERROR_STATUS } from '../../../src/common/http/error-status.map.js';
import {
  fromAppError,
  fromHttpException,
} from '../../../src/common/http/problem-details.js';

const INSTANCE = '/api/v1/payments/1';
const REQUEST_ID = '0199aaaa-bbbb-7ccc-8ddd-eeeeeeeeeeee';

describe('fromAppError', () => {
  it.each([
    [new ValidationError([]), HttpStatus.BAD_REQUEST, ErrorCode.Validation],
    [
      new UnauthorizedError('x'),
      HttpStatus.UNAUTHORIZED,
      ErrorCode.Unauthorized,
    ],
    [new ForbiddenError('x'), HttpStatus.FORBIDDEN, ErrorCode.Forbidden],
    [new NotFoundError('x'), HttpStatus.NOT_FOUND, ErrorCode.NotFound],
    [new ConflictError('x'), HttpStatus.CONFLICT, ErrorCode.Conflict],
    [
      new BusinessRuleError('x'),
      HttpStatus.UNPROCESSABLE_ENTITY,
      ErrorCode.BusinessRule,
    ],
    [
      new UnexpectedError(),
      HttpStatus.INTERNAL_SERVER_ERROR,
      ErrorCode.Unexpected,
    ],
  ])('fromAppError_%o_MapsStatusAndCode', (error, status, code) => {
    const problem = fromAppError(error, INSTANCE, REQUEST_ID);

    expect(problem).toMatchObject({
      status,
      code,
      instance: INSTANCE,
      requestId: REQUEST_ID,
      type: `urn:problem-type:${error.kind}`,
    });
  });

  it('fromAppError_EveryErrorKind_HasHttpStatus', () => {
    for (const kind of Object.values(ErrorKind)) {
      expect(ERROR_STATUS[kind]).toBeGreaterThanOrEqual(400);
    }
  });

  it('fromAppError_CustomCode_OverridesDefault', () => {
    const error = new ConflictError('in progress', {
      code: 'IDEMPOTENCY_IN_PROGRESS',
    });

    expect(fromAppError(error, INSTANCE, REQUEST_ID).code).toBe(
      'IDEMPOTENCY_IN_PROGRESS',
    );
  });

  it('fromAppError_ValidationError_IncludesFieldErrors', () => {
    const error = new ValidationError([
      { pointer: '/amount', message: 'Too small' },
    ]);

    expect(fromAppError(error, INSTANCE, REQUEST_ID).errors).toEqual([
      { pointer: '/amount', message: 'Too small' },
    ]);
  });

  it('fromAppError_OtherKinds_OmitErrors', () => {
    expect(
      fromAppError(new ConflictError('x'), INSTANCE, REQUEST_ID),
    ).not.toHaveProperty('errors');
  });

  it('fromAppError_Unexpected_HidesMessageAndCause', () => {
    const error = new UnexpectedError('password=secret', {
      cause: new Error('stack with internals'),
    });

    const body = JSON.stringify(fromAppError(error, INSTANCE, REQUEST_ID));

    expect(body).not.toContain('secret');
    expect(body).not.toContain('internals');
  });
});

describe('fromHttpException', () => {
  it('fromHttpException_NotFound_UsesStatusTitleAndMessage', () => {
    const problem = fromHttpException(
      new NotFoundException('Cannot GET /x'),
      INSTANCE,
      REQUEST_ID,
    );

    expect(problem).toEqual({
      type: 'about:blank',
      title: 'Not Found',
      status: 404,
      detail: 'Cannot GET /x',
      message: 'Cannot GET /x',
      instance: INSTANCE,
      code: 'HTTP_404',
      requestId: REQUEST_ID,
    });
  });

  it('fromHttpException_MessageArray_JoinsMessages', () => {
    const problem = fromHttpException(
      new BadRequestException(['a is required', 'b is invalid']),
      INSTANCE,
      REQUEST_ID,
    );

    expect(problem.detail).toBe('a is required; b is invalid');
  });

  it('fromHttpException_ServerError_HidesDetail', () => {
    const problem = fromHttpException(
      new HttpException('db down at 10.0.0.5', HttpStatus.BAD_GATEWAY),
      INSTANCE,
      REQUEST_ID,
    );

    expect(problem.detail).toBe('An unexpected error occurred.');
  });
});
