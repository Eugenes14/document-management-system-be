import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, IsNull, Repository } from 'typeorm';
import type { Paginated } from '../../common/utils/pagination.util';
import {
  Notification,
  type NotificationType,
} from './entities/notification.entity';

export interface NotificationDraft {
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  documentId?: string | null;
}

export interface NotificationResponse {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  documentId: string | null;
  read: boolean;
  createdAt: string;
}

export interface ListNotificationsOptions {
  page: number;
  pageSize: number;
  unreadOnly?: boolean;
}

@Injectable()
export class NotificationsService {
  constructor(
    @InjectRepository(Notification)
    private readonly repository: Repository<Notification>,
  ) {}

  /** Bulk insert; pass `manager` to write inside the caller's transaction. */
  async createMany(
    drafts: NotificationDraft[],
    manager?: EntityManager,
  ): Promise<void> {
    if (drafts.length === 0) return;

    const target = manager ?? this.repository.manager;
    await target.insert(
      Notification,
      drafts.map((draft) => ({
        userId: draft.userId,
        type: draft.type,
        title: draft.title,
        body: draft.body,
        documentId: draft.documentId ?? null,
      })),
    );
  }

  async list(
    userId: string,
    options: ListNotificationsOptions,
  ): Promise<Paginated<NotificationResponse>> {
    const [items, total] = await this.repository.findAndCount({
      where: {
        userId,
        ...(options.unreadOnly ? { readAt: IsNull() } : {}),
      },
      order: { createdAt: 'DESC' },
      skip: (options.page - 1) * options.pageSize,
      take: options.pageSize,
    });

    return {
      items: items.map((item) => this.toResponse(item)),
      page: options.page,
      pageSize: options.pageSize,
      total,
    };
  }

  async unreadCount(userId: string): Promise<{ count: number }> {
    const count = await this.repository.count({
      where: { userId, readAt: IsNull() },
    });
    return { count };
  }

  async markRead(id: string, userId: string): Promise<NotificationResponse> {
    const notification = await this.repository.findOne({
      where: { id, userId },
    });
    if (!notification) throw new NotFoundException('Notification not found.');

    if (!notification.readAt) {
      notification.readAt = new Date();
      await this.repository.save(notification);
    }

    return this.toResponse(notification);
  }

  async markAllRead(userId: string): Promise<{ updated: number }> {
    const result = await this.repository.update(
      { userId, readAt: IsNull() },
      { readAt: new Date() },
    );
    return { updated: result.affected ?? 0 };
  }

  private toResponse(notification: Notification): NotificationResponse {
    return {
      id: notification.id,
      type: notification.type,
      title: notification.title,
      body: notification.body,
      documentId: notification.documentId ?? null,
      read: Boolean(notification.readAt),
      createdAt: notification.createdAt.toISOString(),
    };
  }
}
