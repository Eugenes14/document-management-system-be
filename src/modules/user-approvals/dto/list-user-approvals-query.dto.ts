import { IsIn, IsOptional } from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto';

export class ListUserApprovalsQueryDto extends PaginationQueryDto {
  /** `pending`: waiting on the caller now. `history`: the caller already decided. */
  @IsOptional()
  @IsIn(['pending', 'history'])
  scope: 'pending' | 'history' = 'pending';
}
