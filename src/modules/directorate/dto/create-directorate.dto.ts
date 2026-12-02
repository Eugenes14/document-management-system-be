import { IsString, MinLength } from 'class-validator';

export class CreateDirectorateDto {
  @IsString()
  @MinLength(1)
  code: string;

  @IsString()
  @MinLength(3)
  name: string;

  @IsString()
  description: string;
}
