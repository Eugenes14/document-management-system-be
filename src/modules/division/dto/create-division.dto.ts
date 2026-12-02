import { IsString, MinLength } from 'class-validator';

export class CreateDivisionDto {
  @IsString()
  @MinLength(1)
  code: string;

  @IsString()
  @MinLength(3)
  name: string;

  @IsString()
  directorate_id: string;

  @IsString()
  description: string;
}
