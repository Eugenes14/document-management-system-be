import { IsIn, IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto';
import { USER_STATUSES, type UserStatus } from '../entities/user.entity';

export class ListUsersQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(USER_STATUSES)
  status?: UserStatus;

  @IsOptional()
  @IsString()
  role?: string;
}
