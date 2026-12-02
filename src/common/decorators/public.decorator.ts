import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

/** Opts a handler out of `JwtAuthGuard`. Use for `/auth/login` and health checks. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
