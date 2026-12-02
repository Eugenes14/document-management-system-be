import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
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
import { AiSearchService } from './ai-search.service';
import { AiSearchDto } from './dto/ai-search.dto';

function requestContext(req: Request): RequestContext {
  return {
    ip: req.ip ?? null,
    userAgent: req.get('user-agent') ?? null,
  };
}

@ApiTags('ai-search')
@ApiBearerAuth()
@Controller('ai-search')
export class AiSearchController {
  constructor(
    private readonly aiSearchService: AiSearchService,
  ) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.DOCUMENT_READ)
  @ApiOperation({
    summary: 'Search documents using AI semantic search',
  })
  async search(
    @Body() dto: AiSearchDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.aiSearchService.searchDocuments(
      dto.query,
      dto.limit ?? 10,
      toUserContext(user),
      requestContext(req),
    );
  }
}