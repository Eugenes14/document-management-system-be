import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { HttpStatus } from '../../common/constants/http-status.constants';
import { SORTABLE_COLUMNS } from '../../common/constants/app.constants';
import { AppException } from '../../common/exceptions/app.exception';
import type { Paginated } from '../../common/utils/pagination.util';
import { applySearchAndSort } from '../../database/base.repository.util';
import { paginateQueryBuilder } from '../../common/utils/pagination.util';
import { PermissionsService } from '../permissions/permissions.service';
import { CreateRoleDto } from './dto/create-role.dto';
import { ListRolesQueryDto } from './dto/list-roles-query.dto';
import { UpdateRoleDto } from './dto/update-role.dto';
import { Role } from './entities/role.entity';

export interface RoleResponse {
  id: string;
  name: string;
  code: string;
  description: string;
  status: 'active' | 'inactive';
  permissions: string[];
  userCount: number;
  createdAt: string;
  isSystem: boolean;
}

/** `loadRelationIdAndMap` populates this at query time; TypeORM 1.x removed `loadRelationCountAndMap`. */
type RoleWithUserIds = Role & { userIds?: string[] };

@Injectable()
export class RolesService {
  constructor(
    @InjectRepository(Role)
    private readonly repository: Repository<Role>,
    private readonly permissionsService: PermissionsService,
  ) {}

  async findAll(query: ListRolesQueryDto): Promise<Paginated<RoleResponse>> {
    let qb = this.repository
      .createQueryBuilder('role')
      .leftJoinAndSelect('role.permissions', 'permission')
      .loadRelationIdAndMap('userIds', 'role.users');

    qb = applySearchAndSort(qb, {
      alias: 'role',
      search: query.search,
      searchColumns: ['name', 'code', 'description'],
      sortBy: query.sortBy,
      sortOrder: query.sortOrder,
      sortableColumns: SORTABLE_COLUMNS.roles,
      defaultSortColumn: 'createdAt',
    });

    const result = await paginateQueryBuilder(qb, {
      page: query.page,
      pageSize: query.pageSize,
    });

    return {
      ...result,
      items: result.items.map((role) =>
        this.toResponse(role as RoleWithUserIds),
      ),
    };
  }

  /** `GET /roles/all` — bare array, active only, no pagination. */
  async findAllActive(): Promise<RoleResponse[]> {
    const roles = await this.repository
      .createQueryBuilder('role')
      .leftJoinAndSelect('role.permissions', 'permission')
      .loadRelationIdAndMap('userIds', 'role.users')
      .where('role.status = :status', { status: 'active' })
      .orderBy('role.name', 'ASC')
      .getMany();

    return (roles as RoleWithUserIds[]).map((role) => this.toResponse(role));
  }

  async findByIdOrThrow(id: string): Promise<RoleWithUserIds> {
    const role = await this.repository
      .createQueryBuilder('role')
      .leftJoinAndSelect('role.permissions', 'permission')
      .loadRelationIdAndMap('userIds', 'role.users')
      .where('role.id = :id', { id })
      .getOne();

    if (!role) throw new NotFoundException('Role not found.');
    return role;
  }

  /** Used by `UsersService` to attach roles by code when creating/updating a user. */
  async findEntitiesByCodes(codes: string[]): Promise<Role[]> {
    if (codes.length === 0) return [];
    return this.repository.find({
      where: { code: In(codes) },
      relations: { permissions: true },
    });
  }

  async create(dto: CreateRoleDto): Promise<RoleResponse> {
    const existing = await this.repository.findOne({
      where: { code: dto.code },
    });
    if (existing) {
      throw new AppException(
        'That role code is already in use.',
        HttpStatus.CONFLICT,
        'ROLE_CODE_TAKEN',
      );
    }

    const permissions = await this.permissionsService.findEntitiesByKeys(
      dto.permissions,
    );
    const role = this.repository.create({
      name: dto.name,
      code: dto.code,
      description: dto.description,
      status: dto.status,
      permissions,
      isSystem: false,
    });

    const saved = await this.repository.save(role);
    return this.toResponse({ ...saved, userIds: [] });
  }

  async update(id: string, dto: UpdateRoleDto): Promise<RoleResponse> {
    const role = await this.findByIdOrThrow(id);

    if (dto.code && dto.code !== role.code) {
      const existing = await this.repository.findOne({
        where: { code: dto.code },
      });
      if (existing) {
        throw new AppException(
          'That role code is already in use.',
          HttpStatus.CONFLICT,
          'ROLE_CODE_TAKEN',
        );
      }
      role.code = dto.code;
    }

    if (dto.name !== undefined) role.name = dto.name;
    if (dto.description !== undefined) role.description = dto.description;
    if (dto.status !== undefined) role.status = dto.status;
    if (dto.permissions !== undefined) {
      role.permissions = await this.permissionsService.findEntitiesByKeys(
        dto.permissions,
      );
    }

    const saved = await this.repository.save(role);
    return this.toResponse({ ...saved, userIds: role.userIds });
  }

  async remove(id: string): Promise<void> {
    const role = await this.findByIdOrThrow(id);

    if (role.isSystem) {
      throw new AppException(
        'System roles cannot be deleted.',
        HttpStatus.FORBIDDEN,
        'ROLE_PROTECTED',
      );
    }

    if ((role.userIds?.length ?? 0) > 0) {
      throw new AppException(
        'This role is still assigned to at least one user.',
        HttpStatus.CONFLICT,
        'ROLE_IN_USE',
      );
    }

    await this.repository.remove(role);
  }

  toResponse(role: RoleWithUserIds): RoleResponse {
    return {
      id: role.id,
      name: role.name,
      code: role.code,
      description: role.description,
      status: role.status,
      permissions: (role.permissions ?? []).map((permission) => permission.key),
      userCount: role.userIds?.length ?? 0,
      createdAt: role.createdAt.toISOString(),
      isSystem: role.isSystem,
    };
  }
}
