import { registerAs } from '@nestjs/config';
import type { StringValue } from 'ms';

export default registerAs('jwt', () => ({
  secret: process.env.JWT_SECRET as string,
  // Validated by Joi as a required string; cast here so callers get the
  // `jsonwebtoken`-compatible duration type instead of a plain `string`.
  expiresIn: (process.env.JWT_EXPIRES_IN ?? '1d') as StringValue,
  refreshSecret: process.env.JWT_REFRESH_SECRET as string,
  refreshExpiresIn: (process.env.JWT_REFRESH_EXPIRES_IN ?? '7d') as StringValue,
  multiRole: process.env.AUTH_MULTI_ROLE === 'true',
}));

export interface JwtConfig {
  secret: string;
  expiresIn: StringValue;
  refreshSecret: string;
  refreshExpiresIn: StringValue;
  multiRole: boolean;
}
