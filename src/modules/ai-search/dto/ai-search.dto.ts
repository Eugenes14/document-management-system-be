import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsString, Max, MaxLength, Min, MinLength, IsOptional } from 'class-validator';
import { Type } from 'class-transformer';

export class AiSearchDto {
  @ApiProperty({
    description: 'Keywords or question to search for in document content',
    example: 'kebijakan pengadaan barang',
  })
  @IsString()
  @MinLength(2)
  @MaxLength(500)
  query!: string;

  @ApiPropertyOptional({
    description: 'Maximum number of search results',
    minimum: 1,
    maximum: 20,
    default: 10,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  limit?: number = 10;
}
