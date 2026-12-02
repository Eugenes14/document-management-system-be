import {
  registerDecorator,
  type ValidationArguments,
  type ValidationOptions,
} from 'class-validator';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * A real calendar date in `YYYY-MM-DD` form.
 *
 * The shape check alone is not enough: `2026-02-30` and `2026-13-01` both
 * match the pattern, and PostgreSQL rejects them at INSERT time with a driver
 * error rather than a field-level message. Round-tripping through `Date`
 * catches those here instead (spec section 12.3).
 */
export function IsCalendarDate(options?: ValidationOptions) {
  return function (object: object, propertyName: string): void {
    registerDecorator({
      name: 'isCalendarDate',
      target: object.constructor,
      propertyName,
      options,
      validator: {
        validate(value: unknown): boolean {
          if (typeof value !== 'string' || !ISO_DATE.test(value)) return false;

          const parsed = new Date(`${value}T00:00:00Z`);
          if (Number.isNaN(parsed.getTime())) return false;

          return parsed.toISOString().slice(0, 10) === value;
        },
        defaultMessage(args: ValidationArguments): string {
          return `${args.property} must be a real date in YYYY-MM-DD format.`;
        },
      },
    });
  };
}
