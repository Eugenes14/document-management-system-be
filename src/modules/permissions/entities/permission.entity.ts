import { Column, Entity, Index, ManyToMany } from 'typeorm';
import { BaseEntity } from '../../../database/base.entity';
import { Role } from '../../roles/entities/role.entity';

export type EntityStatus = 'active' | 'inactive';

@Entity()
export class Permission extends BaseEntity {
  @Index({ unique: true })
  @Column()
  key: string;

  @Column()
  name: string;

  @Index()
  @Column()
  module: string;

  @Column()
  resource: string;

  @Column()
  action: string;

  @Column({ default: '' })
  description: string;

  @Index()
  @Column({ type: 'varchar', default: 'active' })
  status: EntityStatus;

  @ManyToMany(() => Role, (role) => role.permissions)
  roles: Role[];
}
