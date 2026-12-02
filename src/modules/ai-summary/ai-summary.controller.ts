import {
  Controller,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { PERMISSIONS } from '../../common/constants/permission.constants';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.interface';
import type { RequestContext } from '../documents/document-access.service';
import { toUserContext } from '../documents/user-context';
import { AiSummaryService } from './ai-summary.service';

function requestContext(req: Request): RequestContext {
  return {
    ip: req.ip ?? null,
    userAgent: req.get('user-agent') ?? null,
  };
}

@ApiTags('ai-summary')
@ApiBearerAuth()
@Controller('ai-summary')
export class AiSummaryController {
  constructor(
    private readonly aiSummaryService: AiSummaryService,
  ) {}

  @Post(':documentId')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.DOCUMENT_READ)
  @ApiOperation({
    summary: 'Summarize a document using local AI',
  })
  async summarize(
    @Param('documentId', new ParseUUIDPipe()) documentId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.aiSummaryService.summarizeDocument(
      documentId,
      toUserContext(user),
      requestContext(req),
    );
  }
}
