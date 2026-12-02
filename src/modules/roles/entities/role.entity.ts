import { Column, Entity, Index, JoinTable, ManyToMany } from 'typeorm';
import { BaseEntity } from '../../../database/base.entity';
import { Permission } from '../../permissions/entities/permission.entity';
import { User } from '../../users/entities/user.entity';
import type { EntityStatus } from '../../permissions/entities/permission.entity';

@Entity()
export class Role extends BaseEntity {
  @Column()
  name: string;

  @Index({ unique: true })
  @Column()
  code: string;

  @Column({ default: '' })
  description: string;

  @Index()
  @Column({ type: 'varchar', default: 'active' })
  status: EntityStatus;

  /** System roles (e.g. `super_admin`) cannot be deleted — enforced in `RolesService`, see §9.4 `ROLE_PROTECTED`. */
  @Column({ default: false })
  isSystem: boolean;

  @ManyToMany(() => Permission, (permission) => permission.roles, {
    cascade: false,
  })
  @JoinTable({ name: 'role_permissions' })
  permissions: Permission[];

  @ManyToMany(() => User, (user) => user.roles)
  users: User[];
}
