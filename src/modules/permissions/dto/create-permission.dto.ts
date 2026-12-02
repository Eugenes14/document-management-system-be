import { IsIn, IsString, MinLength } from 'class-validator';

export class CreatePermissionDto {
  @IsString()
  @MinLength(3)
  key: string;

  @IsString()
  @MinLength(1)
  name: string;

  @IsString()
  module: string;

  @IsString()
  resource: string;

  @IsString()
  action: string;

  @IsString()
  description: string;

  @IsIn(['active', 'inactive'])
  status: 'active' | 'inactive';
}
