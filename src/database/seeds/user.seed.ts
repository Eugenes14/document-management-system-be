import type { DataSource } from 'typeorm';
import { hashPassword } from '../../common/utils/password.util';
import { ROLES } from '../../common/constants/role.constants';
import { Role } from '../../modules/roles/entities/role.entity';
import { User } from '../../modules/users/entities/user.entity';

interface UserDefinition {
  username: string;
  displayName: string;
  email: string;
  password: string;
  roleCode: string;
}

function buildDefinitions(): UserDefinition[] {
  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? 'admin123';

  return [
    {
      username: 'manusiacoding',
      displayName: 'Fawwaz Hudzalfah Saputra',
      email: 'fawwaz.h.saputra@bankindex.co.id',
      password: adminPassword,
      roleCode: ROLES.SUPER_ADMIN,
    },
  ];
}

/**
 * Idempotent (upsert by `username`). Refuses to create demo accounts in
 * production unless `SEED_FORCE=true` — these are publicly known credentials.
 */
export async function seedUsers(
  dataSource: DataSource,
  roles: Role[],
): Promise<void> {
  if (
    process.env.NODE_ENV === 'production' &&
    process.env.SEED_FORCE !== 'true'
  ) {
    console.warn(
      '[seed] Skipping demo users: NODE_ENV=production and SEED_FORCE is not set.',
    );
    return;
  }

  const repository = dataSource.getRepository(User);
  const roleByCode = new Map(roles.map((role) => [role.code, role]));

  for (const definition of buildDefinitions()) {
    const role = roleByCode.get(definition.roleCode);
    if (!role) continue;

    const existing = await repository.findOne({
      where: { username: definition.username },
    });
    const passwordHash = await hashPassword(definition.password);

    const user =
      existing ?? repository.create({ username: definition.username });
    user.displayName = definition.displayName;
    user.email = definition.email;
    user.passwordHash = passwordHash;
    user.status = 'active';
    user.roles = [role];

    await repository.save(user);
  }
}
