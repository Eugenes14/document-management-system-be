import {
  ArrayUnique,
  IsArray,
  IsIn,
  IsString,
  MinLength,
} from 'class-validator';

export class CreateRoleDto {
  @IsString()
  @MinLength(1)
  name: string;

  @IsString()
  @MinLength(1)
  code: string;

  @IsString()
  description: string;

  @IsIn(['active', 'inactive'])
  status: 'active' | 'inactive';

  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  permissions: string[];
}
