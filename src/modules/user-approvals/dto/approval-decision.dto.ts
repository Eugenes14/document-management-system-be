import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class ApproveUserDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}

/** A rejection always carries its reason — the admin has to know what to fix. */
export class RejectUserDto {
  @IsString()
  @MinLength(3)
  @MaxLength(1000)
  note: string;
}
