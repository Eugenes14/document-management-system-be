import { PERMISSIONS } from '../../common/constants/permission.constants';
import { ROLES } from '../../common/constants/role.constants';
import type { DataSource, Repository } from 'typeorm';
import type { ActivityLogService } from '../../common/activity/activity-log.service';
import type { DocumentAccessService } from './document-access.service';
import type { DocumentAttachmentsService } from './document-attachments.service';
import type { DocumentFileService } from './document-file.service';
import { DocumentVersionsService } from './document-versions.service';
import { DocumentPolicy } from './document.policy';
import type { DocumentVersion } from './entities/document-version.entity';
import type { UserContext } from './user-context';

const DOC = '11111111-1111-1111-1111-111111111111';
const VERSION = '22222222-2222-2222-2222-222222222222';
const request = { ip: null, userAgent: null };

const secretary: UserContext = {
  id: 'sec',
  email: 'sec@bis.co.id',
  username: 'sec',
  displayName: 'Secretary',
  roleCodes: [ROLES.SEKRETARIS],
  permissionKeys: Object.values(PERMISSIONS),
  directorateId: null,
  divisionId: null,
};

const upload = {
  path: '/tmp/x',
  originalname: 'new.pdf',
} as Express.Multer.File;

function build(options: { failTransaction?: boolean } = {}) {
  const previous = {
    id: VERSION,
    versionNo: 1,
    storageKey: 'documents/2026/01/old',
    originalName: 'old.pdf',
    size: '10',
    mimeType: 'application/pdf',
    checksumSha256: 'a'.repeat(64),
  };

  const calls: string[] = [];

  const manager = {
    createQueryBuilder: () => ({
      setLock: function () {
        return this;
      },
      where: function () {
        return this;
      },
      getOne: () => Promise.resolve(previous),
    }),
    update: jest.fn(() => {
      calls.push('update');
      return Promise.resolve();
    }),
  };

  const dataSource = {
    transaction: jest.fn(async (work: (m: typeof manager) => unknown) => {
      if (options.failTransaction) throw new Error('db down');
      const result = await work(manager);
      calls.push('commit');
      return result;
    }),
  } as unknown as DataSource;

  const versions = {
    exists: jest.fn().mockResolvedValue(true),
    findOne: jest.fn().mockResolvedValue({
      ...previous,
      storageKey: 'documents/2026/09/new',
      originalName: 'new.pdf',
      extractionStatus: 'PENDING',
      createdAt: new Date(),
      replacedAt: new Date(),
    }),
  } as unknown as Repository<DocumentVersion>;

  const access = {
    requireRow: jest.fn().mockResolvedValue({
      id: DOC,
      nama: 'Doc',
      nomor: '1',
      version_id: VERSION,
    }),
    denyAction: jest.fn(),
  } as unknown as DocumentAccessService;

  const removeTemp = jest.fn().mockResolvedValue(undefined);

  const files = {
    requireFile: (file?: Express.Multer.File) => file,
    accept: jest.fn().mockResolvedValue({
      storageKey: 'documents/2026/09/new',
      originalName: 'new.pdf',
      extension: 'pdf',
      mimeType: 'application/pdf',
      size: 20,
      checksumSha256: 'b'.repeat(64),
    }),
    discard: jest.fn((key: string) => {
      calls.push(`discard:${key}`);
      return Promise.resolve();
    }),
    removeTemp,
  } as unknown as DocumentFileService;

  const attachments = {
    listByVersion: jest.fn().mockResolvedValue(new Map()),
  } as unknown as DocumentAttachmentsService;

  const activityLog = {
    log: jest.fn().mockResolvedValue(undefined),
  } as unknown as ActivityLogService;

  const service = new DocumentVersionsService(
    versions,
    dataSource,
    access,
    new DocumentPolicy(),
    files,
    attachments,
    activityLog,
  );

  return { service, calls, removeTemp, manager };
}

describe('DocumentVersionsService.replaceFile', () => {
  it('removes the old file only after the transaction commits', async () => {
    const { service, calls, manager } = build();

    const result = await service.replaceFile(
      DOC,
      VERSION,
      upload,
      secretary,
      request,
    );

    expect(calls).toEqual([
      'update',
      'update',
      'commit',
      'discard:documents/2026/01/old',
    ]);
    expect(manager.update).toHaveBeenCalledWith(
      expect.anything(),
      VERSION,
      expect.objectContaining({
        storageKey: 'documents/2026/09/new',
        extractionStatus: 'PENDING',
        extractedText: null,
        replacedBy: secretary.id,
      }),
    );
    expect(result.originalName).toBe('new.pdf');
  });

  it('keeps the old file and discards the new one when the transaction fails', async () => {
    const { service, calls, removeTemp } = build({ failTransaction: true });

    await expect(
      service.replaceFile(DOC, VERSION, upload, secretary, request),
    ).rejects.toThrow('db down');

    expect(calls).toEqual(['discard:documents/2026/09/new']);
    expect(removeTemp).toHaveBeenCalledWith(upload);
  });
});
