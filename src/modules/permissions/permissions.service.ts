import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { HttpStatus } from '../../common/constants/http-status.constants';
import { SORTABLE_COLUMNS } from '../../common/constants/app.constants';
import { AppException } from '../../common/exceptions/app.exception';
import { paginate } from '../../database/base.repository.util';
import type { Paginated } from '../../common/utils/pagination.util';
import { CreatePermissionDto } from './dto/create-permission.dto';
import { ListPermissionsQueryDto } from './dto/list-permissions-query.dto';
import { UpdatePermissionDto } from './dto/update-permission.dto';
import { Permission } from './entities/permission.entity';

export interface PermissionResponse {
  id: string;
  key: string;
  name: string;
  module: string;
  resource: string;
  action: string;
  description: string;
  status: 'active' | 'inactive';
  createdAt: string;
}

@Injectable()
export class PermissionsService {
  constructor(
    @InjectRepository(Permission)
    private readonly repository: Repository<Permission>,
  ) {}

  async findAll(
    query: ListPermissionsQueryDto,
  ): Promise<Paginated<PermissionResponse>> {
    const result = await paginate(
      this.repository,
      {
        page: query.page,
        pageSize: query.pageSize,
        search: query.search,
        searchColumns: ['key', 'name', 'description'],
        sortBy: query.sortBy,
        sortOrder: query.sortOrder,
        sortableColumns: SORTABLE_COLUMNS.permissions,
        defaultSortColumn: 'module',
        alias: 'permission',
      },
      (qb) => {
        if (query.module)
          qb.andWhere('permission.module = :module', { module: query.module });
        if (query.status)
          qb.andWhere('permission.status = :status', { status: query.status });
        return qb;
      },
    );

    return {
      ...result,
      items: result.items.map((permission) => this.toResponse(permission)),
    };
  }

  async findModules(): Promise<string[]> {
    const rows = await this.repository
      .createQueryBuilder('permission')
      .select('DISTINCT permission.module', 'module')
      .orderBy('permission.module', 'ASC')
      .getRawMany<{ module: string }>();

    return rows.map((row) => row.module);
  }

  async findByIdOrThrow(id: string): Promise<Permission> {
    const permission = await this.repository.findOne({ where: { id } });
    if (!permission) throw new NotFoundException('Permission not found.');
    return permission;
  }

  /** Used by `RolesService` to attach permissions by key when creating/updating a role. */
  async findEntitiesByKeys(keys: string[]): Promise<Permission[]> {
    if (keys.length === 0) return [];
    return this.repository.find({ where: { key: In(keys) } });
  }

  async create(dto: CreatePermissionDto): Promise<PermissionResponse> {
    const existing = await this.repository.findOne({ where: { key: dto.key } });
    if (existing) {
      throw new AppException(
        'That permission key is already in use.',
        HttpStatus.CONFLICT,
        'PERMISSION_KEY_TAKEN',
      );
    }

    const permission = await this.repository.save(this.repository.create(dto));
    return this.toResponse(permission);
  }

  async update(
    id: string,
    dto: UpdatePermissionDto,
  ): Promise<PermissionResponse> {
    const permission = await this.findByIdOrThrow(id);

    if (dto.key && dto.key !== permission.key) {
      const existing = await this.repository.findOne({
        where: { key: dto.key },
      });
      if (existing) {
        throw new AppException(
          'That permission key is already in use.',
          HttpStatus.CONFLICT,
          'PERMISSION_KEY_TAKEN',
        );
      }
    }

    Object.assign(permission, dto);
    const saved = await this.repository.save(permission);
    return this.toResponse(saved);
  }

  async remove(id: string): Promise<void> {
    const permission = await this.repository.findOne({
      where: { id },
      relations: { roles: true },
    });
    if (!permission) throw new NotFoundException('Permission not found.');

    if (permission.roles.length > 0) {
      throw new AppException(
        'This permission is still granted by at least one role.',
        HttpStatus.CONFLICT,
        'PERMISSION_IN_USE',
      );
    }

    await this.repository.remove(permission);
  }

  toResponse(permission: Permission): PermissionResponse {
    return {
      id: permission.id,
      key: permission.key,
      name: permission.name,
      module: permission.module,
      resource: permission.resource,
      action: permission.action,
      description: permission.description,
      status: permission.status,
      createdAt: permission.createdAt.toISOString(),
    };
  }
}
