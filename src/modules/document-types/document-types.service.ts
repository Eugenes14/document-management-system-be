import { HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AppException } from '../../common/exceptions/app.exception';
import { ActivityLogService } from '../../common/activity/activity-log.service';
import { applySearchAndSort } from '../../database/base.repository.util';
import { SORTABLE_COLUMNS } from '../../common/constants/app.constants';
import {
  Paginated,
  paginateQueryBuilder,
} from '../../common/utils/pagination.util';
import { DocumentType } from './entities/document-type.entity';
import { CreateDocumentTypeDto } from './dto/create-document-type.dto';
import { ListDocumentTypesQueryDto } from './dto/list-document-type-query.dto';
import { UpdateDocumentTypeDto } from './dto/update-document-type.dto';
import { UserContext } from '../documents/user-context';
import { RequestContext } from '../documents/document-access.service';
import { ACTIVITY_ACTION } from '../../common/activity/activity-actions';

export interface DocumentTypeResponse {
  id: string;
  code: string;
  name: string;
  createdAt: string;
}

@Injectable()
export class DocumentTypeService {
  constructor(
    @InjectRepository(DocumentType)
    private readonly repository: Repository<DocumentType>,
    private readonly activityLogService: ActivityLogService,
  ) {}

  async create(
    dto: CreateDocumentTypeDto,
    actor: UserContext,
    request: RequestContext,
  ): Promise<DocumentTypeResponse> {
    const exist = await this.repository.findOne({
      where: { name: dto.name },
    });

    if (exist) {
      throw new AppException(
        'That document type name is already in use.',
        HttpStatus.CONFLICT,
        'DOCUMENT_TYPE_NAME_TAKEN',
      );
    }

    const documentType = await this.repository.save(
      this.repository.create(dto),
    );

    await this.activityLogService.logSafely({
      actor: actor.username,
      actorId: actor.id,
      type: 'create',
      action: ACTIVITY_ACTION.documentTypeCreated,
      target: `: ${documentType.name}`,
      targetId: documentType.id,
      ipAddress: request.ip,
      userAgent: request.userAgent,
      metadata: {
        documentTypeId: documentType.id,
        code: documentType.code,
        name: documentType.name,
      },
    });

    return this.toResponse(documentType);
  }

  async findAll(
    query: ListDocumentTypesQueryDto,
  ): Promise<Paginated<DocumentTypeResponse>> {
    let qb = this.repository.createQueryBuilder('documentType');

    qb = applySearchAndSort(qb, {
      alias: 'documentType',
      search: query.search,
      searchColumns: ['name', 'code'],
      sortBy: query.sortBy,
      sortOrder: query.sortOrder,
      sortableColumns: SORTABLE_COLUMNS.documentTypes,
      defaultSortColumn: 'name',
    });

    const result = await paginateQueryBuilder(qb, {
      page: query.page,
      pageSize: query.pageSize,
    });

    return {
      ...result,
      items: result.items.map((documentType) => this.toResponse(documentType)),
    };
  }

  async findByIdOrThrow(id: string): Promise<DocumentType> {
    const documentType = await this.repository.findOneBy({ id });

    if (!documentType) {
      throw new NotFoundException('Document type not found.');
    }

    return documentType;
  }

  async update(
    id: string,
    dto: UpdateDocumentTypeDto,
    actor: UserContext,
    request: RequestContext,
  ): Promise<DocumentTypeResponse> {
    const documentType = await this.findByIdOrThrow(id);

    if (dto.code !== undefined) documentType.code = dto.code;
    if (dto.name !== undefined) documentType.name = dto.name;

    const saved = await this.repository.save(documentType);

    await this.activityLogService.logSafely({
      actor: actor.username,
      actorId: actor.id,
      type: 'update',
      action: ACTIVITY_ACTION.documentTypeUpdated,
      target: `: ${saved.name}`,
      targetId: saved.id,
      ipAddress: request.ip,
      userAgent: request.userAgent,
      metadata: {
        documentTypeId: saved.id,
        code: saved.code,
        name: saved.name,
      },
    });

    return this.toResponse(saved);
  }

  async remove(
    id: string,
    actor: UserContext,
    request: RequestContext,
  ): Promise<void> {
    const documentType = await this.findByIdOrThrow(id);

    await this.repository.softRemove(documentType);

    await this.activityLogService.logSafely({
      actor: actor.username,
      actorId: actor.id,
      type: 'delete',
      action: ACTIVITY_ACTION.documentTypeDeleted,
      target: `: ${documentType.name}`,
      targetId: documentType.id,
      ipAddress: request.ip,
      userAgent: request.userAgent,
    });
  }

  toResponse(documentType: DocumentType): DocumentTypeResponse {
    return {
      id: documentType.id,
      code: documentType.code,
      name: documentType.name,
      createdAt: documentType.createdAt.toISOString(),
    };
  }
}
