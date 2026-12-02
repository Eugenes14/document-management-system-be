import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Res,
  UploadedFile,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { ApiFile } from '../../common/decorators/api-file.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { HttpStatus } from '../../common/constants/http-status.constants';
import type { AuthenticatedUser } from '../auth/strategies/jwt.strategy';
import { UploadsService } from './uploads.service';

@ApiTags('uploads')
@Controller('uploads')
export class UploadsController {
  constructor(private readonly uploadsService: UploadsService) {}

  @Post()
  @ApiBearerAuth()
  @ApiFile('file')
  uploadFile(
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.uploadsService.uploadFile(file, user.sub);
  }

  @Post('avatar')
  @ApiBearerAuth()
  @ApiFile('file')
  uploadAvatar(
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.uploadsService.uploadAvatar(file, user.sub);
  }

  // Served without auth (random, non-enumerable stored names) so a plain
  // <img src="..."> keeps working - browsers do not attach the bearer
  // token to passive image/asset requests.
  @Public()
  @Get(':filename')
  async serve(@Param('filename') filename: string, @Res() res: Response) {
    const upload = await this.uploadsService.findByStoredNameOrThrow(filename);
    res.sendFile(upload.path, { headers: { 'Content-Type': upload.mimeType } });
  }

  @Delete(':id')
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  async remove(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    await this.uploadsService.remove(id, user.sub);
    return null;
  }
}
