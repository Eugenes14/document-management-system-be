import { ValidationPipe } from '@nestjs/common';
import type { ErrorHttpStatusCode } from '@nestjs/common/utils/http-error-by-code.util';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { HttpStatus } from './common/constants/http-status.constants';
import type { AppConfig } from './config/app.config';
import { QueryFailedFilter } from './common/exceptions/query.exception';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  const configService = app.get(ConfigService);
  const { port, apiPrefix, corsOrigins, nodeEnv } = configService.getOrThrow<AppConfig>('app');

  // Without this every audited IP would be the reverse proxy's (DMS section 13).
  // `TRUST_PROXY` takes any value Express accepts: "loopback", a hop count, a
  // CIDR list, or "false" to disable.
  app.getHttpAdapter().getInstance().set('trust proxy', parseTrustProxy());

  app.use(helmet());
  app.use(cookieParser());
  // Content-Disposition is exposed so the browser can read download and
  // export file names across origins.
  app.enableCors({
    origin: corsOrigins,
    credentials: true,
    exposedHeaders: ['Content-Disposition'],
  });
  app.setGlobalPrefix(apiPrefix);
  app.useGlobalFilters(new QueryFailedFilter());

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      // http-status-codes' StatusCodes is a distinct enum type from Nest's own
      // HttpStatus; same runtime value (422), so the cast is safe.
      errorHttpStatusCode: HttpStatus.UNPROCESSABLE_ENTITY as unknown as ErrorHttpStatusCode,
    }),
  );

  if (nodeEnv !== 'production') {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder()
        .setTitle('Backend API Document Management System')
        .setVersion('1.0.0')
        .addBearerAuth()
        .build(),
    );
    SwaggerModule.setup(`${apiPrefix}/docs`, app, document);
  }

  await app.listen(port, "0.0.0.0");
}

/** Express accepts a boolean, a hop count, or a comma-separated address list. */
function parseTrustProxy(): boolean | number | string {
  const value = process.env.TRUST_PROXY ?? 'loopback';

  if (value === 'true') return true;
  if (value === 'false') return false;

  const hops = Number(value);
  return Number.isInteger(hops) ? hops : value;
}

void bootstrap();
