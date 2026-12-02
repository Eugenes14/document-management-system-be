import { PartialType } from '@nestjs/swagger';
import { CreateCounterPartyDto } from './create-counter-party.dto';

export class UpdateCounterPartyDto extends PartialType(CreateCounterPartyDto) {}
