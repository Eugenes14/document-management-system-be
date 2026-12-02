import { Injectable } from '@nestjs/common';
import { HttpStatus } from '../../common/constants/http-status.constants';
import { AppException } from '../../common/exceptions/app.exception';
import type { User } from '../users/entities/user.entity';
import { UsersService } from '../users/users.service';
import { ChangePasswordDto } from './dto/change-password.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';

export interface ProfileDetails {
  id: string;
  username: string;
  displayName: string;
  email: string;
  avatarUrl?: string;
  phone?: string;
  jobTitle?: string;
  roles: string[];
  role_names: string[];
  lastLoginAt?: string;
}

@Injectable()
export class ProfileService {
  constructor(private readonly usersService: UsersService) {}

  async findOwn(userId: string): Promise<ProfileDetails> {
    const user = await this.usersService.findByIdOrThrow(userId);
    return this.toResponse(user);
  }

  async update(userId: string, dto: UpdateProfileDto): Promise<ProfileDetails> {
    const user = await this.usersService.updateOwnProfile(userId, dto);
    return this.toResponse(user);
  }

  async changePassword(userId: string, dto: ChangePasswordDto): Promise<void> {
    if (dto.newPassword !== dto.confirmPassword) {
      throw new AppException(
        'The new password and confirmation do not match.',
        HttpStatus.UNPROCESSABLE_ENTITY,
        'PASSWORD_MISMATCH',
      );
    }

    await this.usersService.changePassword(
      userId,
      dto.currentPassword,
      dto.newPassword,
    );
  }

  private toResponse(user: User): ProfileDetails {
    return {
      id: user.id,
      username: user.username,
      displayName: user.displayName,
      email: user.email,
      avatarUrl: user.avatarUrl,
      phone: user.phone,
      jobTitle: user.jobTitle,
      roles: user.roles.map((role) => role.code),
      role_names: user.roles.map((role) => role.name),
      lastLoginAt: user.lastLoginAt?.toISOString(),
    };
  }
}
