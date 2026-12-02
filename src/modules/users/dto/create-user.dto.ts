import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MinLength,
} from 'class-validator';

export class CreateUserDto {
  @IsString()
  @MinLength(1)
  displayName: string;

  @IsString()
  @MinLength(3)
  username: string;

  @IsEmail()
  email: string;

  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  roles: string[];

  @IsIn(['active', 'inactive'])
  status: 'active' | 'inactive';

  /**
   * Not sent by the current frontend form (`UserFormValues` has no password
   * field) — an extension point for direct/API-driven user creation. When
   * omitted, a random temporary password is generated and returned once as
   * `temporaryPassword` in the create response (see `UsersService.create`) —
   * it is never stored in plaintext or retrievable afterward. Getting it to
   * the actual user (email, a displayed one-time screen, etc.) is outside
   * this boilerplate's scope.
   */
  @IsOptional()
  @IsString()
  @MinLength(8)
  password?: string;

  /**
   * Which unit the account belongs to. Required for the roles whose document
   * visibility is defined by it: `directore` needs a directorate, and
   * `division_head`/`department_head` need a division (R-30, R-31).
   *
   * Sending `divisionId` is enough — the directorate is derived from the
   * division and any value sent alongside it is ignored (R-32).
   */
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  directorateId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  divisionId?: string | null;

  /** May see BRANCH-category documents. */
  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  canViewBranchDocuments?: boolean;

  /** May see SHAREHOLDER-category documents. */
  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  canViewShareholderDocuments?: boolean;
}
