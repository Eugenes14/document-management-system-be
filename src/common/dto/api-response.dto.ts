import { ApiProperty } from '@nestjs/swagger';

/** Swagger model for the success envelope (§8.1). Controllers return plain payloads; this documents the shape the interceptor wraps them in. */
export class ApiResponseDto<T> {
  @ApiProperty({ example: true })
  success: boolean;

  @ApiProperty({ required: false })
  message?: string;

  data: T;
}

/** Swagger model for a paginated `data` payload. */
export class PaginatedDto<T> {
  items: T[];

  @ApiProperty({ example: 1 })
  page: number;

  @ApiProperty({ example: 10 })
  pageSize: number;

  @ApiProperty({ example: 0 })
  total: number;
}

/** Swagger model for the error envelope (§8.2). */
export class ApiErrorDto {
  @ApiProperty({ example: false })
  success: boolean;

  @ApiProperty()
  message: string;

  @ApiProperty({ required: false })
  code?: string;

  @ApiProperty({ required: false })
  details?: Record<string, unknown>;
}
