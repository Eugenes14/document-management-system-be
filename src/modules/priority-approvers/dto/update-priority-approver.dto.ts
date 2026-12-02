import { PartialType } from '@nestjs/swagger';
import { CreatePriorityApproverDto } from './create-priority-approver.dto';

export class UpdatePriorityApproverDto extends PartialType(
  CreatePriorityApproverDto,
) {}
