import { Transform } from 'class-transformer';

/**
 * Every multipart field arrives as a string, so an untouched optional input
 * reaches the DTO as `''` rather than `undefined`. Left alone it fails
 * `@IsUUID`/`@IsCalendarDate`, or worse, lands in the database as an empty
 * string (spec section 12.3). `@IsOptional()` skips null, so normalising to null is
 * what makes "field not filled in" behave the same in multipart and JSON.
 */
export const EmptyStringToNull = (): PropertyDecorator =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' && value.trim() === '' ? null : value,
  );

export const TrimString = (): PropertyDecorator =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );

/** `TrimString` for a list of values, e.g. the email recipient fields. */
export const TrimStringArray = (): PropertyDecorator =>
  Transform(({ value }: { value: unknown }) =>
    Array.isArray(value)
      ? (value as unknown[]).map((item) =>
          typeof item === 'string' ? item.trim() : item,
        )
      : value,
  );
