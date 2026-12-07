import { StandardSchemaValidationPipe } from '@nestjs/common';
import { type FieldIssue, ValidationError } from '../errors/app-error.js';
import { AppErrorException } from './app-error.exception.js';

type PathSegment = PropertyKey | { readonly key: PropertyKey };

/** `['items', 0, 'amount']` -> `/items/0/amount` (RFC 6901). */
export function toJsonPointer(
  path: readonly PathSegment[] | undefined,
): string {
  if (path === undefined) {
    return '';
  }
  return path
    .map((segment) =>
      String(typeof segment === 'object' ? segment.key : segment),
    )
    .map((key) => `/${key.replaceAll('~', '~0').replaceAll('/', '~1')}`)
    .join('');
}

/** Pipe global: los fallos de schema salen como `ValidationError`. */
export function createValidationPipe(): StandardSchemaValidationPipe {
  return new StandardSchemaValidationPipe({
    exceptionFactory: (issues) =>
      new AppErrorException(
        new ValidationError(
          issues.map((issue): FieldIssue => ({
            pointer: toJsonPointer(issue.path),
            message: issue.message,
          })),
        ),
      ),
  });
}
