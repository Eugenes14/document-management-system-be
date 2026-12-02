import { ArrayMinSize, ArrayUnique, IsArray, IsUUID } from 'class-validator';

/** Every active approver's id, in the new order — position 0 becomes sequence 1. */
export class ReorderPriorityApproversDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  ids: string[];
}
