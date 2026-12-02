/**
 * Every `action` string written to the activity log, in one place.
 *
 * The stored text stays English — the permanent record. Readers get it in
 * their language instead: each row is also served as a locale-neutral
 * `actionKey` + `actionParams`, which the frontend turns into dashboard
 * sentences and `activity-i18n.ts` into audit trail labels. Keys are resolved
 * at read time by matching the stored text, which translates rows written
 * before the keys existed too — no backfill. Write through these constants so
 * the text and its key cannot drift apart; an unmatched row still renders,
 * just untranslated.
 */
export const ACTIVITY_ACTION = {
  login: 'logged in',

  directorateCreated: 'Created directorate',
  directorateUpdated: 'Updated directorate',
  directorateDeleted: 'Deleted directorate',

  divisionCreated: 'Created division',
  divisionUpdated: 'Updated division',
  divisionDeleted: 'Deleted division',

  branchCreated: 'Created branch',
  branchUpdated: 'Updated branch',
  branchDeleted: 'Deleted branch',

  counterPartyCreated: 'Created counter party',
  counterPartyUpdated: 'Updated counter party',
  counterPartyDeleted: 'Deleted counter party',

  documentTypeCreated: 'Created document type',
  documentTypeUpdated: 'Updated document type',
  documentTypeDeleted: 'Deleted document type',

  priorityApproverCreated: 'Created priority approver',
  priorityApproverUpdated: 'Updated priority approver',
  priorityApproversReordered: 'Reordered priority approvers',
  priorityApproverDeleted: 'Deleted priority approver',

  userCreated: 'Created user',
  userUpdated: 'Updated user',
  userUpdatedApprovalRequested: 'Updated user (approval requested)',
  userActivated: (name: string) => `Activated user ${name}`,
  userDeactivated: (name: string) => `Deactivated user ${name}`,
  userDeleted: (name: string) => `Deleted user ${name}`,

  userApprovalOpened: 'Opened user approval',
  userApproved: (step: number, total: number) =>
    `Approved user (step ${step}/${total})`,
  userRejected: (step: number, total: number) =>
    `Rejected user (step ${step}/${total})`,

  documentAccessDenied: 'Access Denied',
  documentCreated: 'Created document',
  documentUpdated: 'Updated document',
  documentMoved: 'Moved document',
  documentDeleted: 'Deleted document',
  documentDetailViewed: 'Viewed detail document',
  documentViewed: 'Viewed document',
  documentDownloaded: 'Downloaded document',
  documentPrinted: 'Printed document',
  documentVersionUploaded: 'Uploaded new document',
  documentVersionReplaced: 'Replaced document version file',
  documentExtractionRetried: 'Retry extract document',
  documentExpired: 'Document expired',
  documentAttachmentAdded: 'Added document attachment',
  documentAttachmentDeleted: 'Deleted document attachment',
  documentAttachmentViewed: 'Viewed document attachment',
  documentAttachmentDownloaded: 'Downloaded document attachment',
  documentEmailQueued: 'Queued document email',
  documentEmailSent: 'Sent document by email',
  documentEmailFailed: 'Failed to send document by email',
  documentsExported: 'Exported document list',
} as const;

export type ActivityActionKey = keyof typeof ACTIVITY_ACTION;

export type ActivityActionParams = Record<string, string>;

export interface ResolvedActivityAction {
  key: ActivityActionKey;
  /** Named values for the translated sentence; `target` is the bolded label. */
  params: ActivityActionParams;
}

/**
 * The builder-made actions, matched by pattern; named groups become params.
 * `like` is the SQL form of the same match, for searching by action.
 */
const DYNAMIC_ACTIONS: {
  key: ActivityActionKey;
  pattern: RegExp;
  like: string;
}[] = [
  {
    key: 'userActivated',
    pattern: /^Activated user (?<name>.+)$/,
    like: 'Activated user %',
  },
  {
    key: 'userDeactivated',
    pattern: /^Deactivated user (?<name>.+)$/,
    like: 'Deactivated user %',
  },
  {
    key: 'userDeleted',
    pattern: /^Deleted user (?<name>.+)$/,
    like: 'Deleted user %',
  },
  {
    key: 'userApproved',
    pattern: /^Approved user \(step (?<step>\d+)\/(?<total>\d+)\)$/,
    like: 'Approved user (step %',
  },
  {
    key: 'userRejected',
    pattern: /^Rejected user \(step (?<step>\d+)\/(?<total>\d+)\)$/,
    like: 'Rejected user (step %',
  },
];

const STATIC_ACTIONS = new Map<string, ActivityActionKey>(
  Object.entries(ACTIVITY_ACTION)
    .filter(([, text]) => typeof text === 'string')
    .map(([key, text]) => [text as string, key as ActivityActionKey]),
);

const APPROVER_TARGET = /^(?<target>.+) \(seq (?<sequence>\d+)\)$/;

/**
 * Targets that carry English wording of their own, parsed into params so the
 * text around them can be translated. `false` drops the target: it is a bare
 * id nobody can read (access denied).
 */
const TARGET_PATTERNS: Partial<Record<ActivityActionKey, RegExp | false>> = {
  login: /^User: (?<username>.+)$/,
  documentAccessDenied: false,
  priorityApproverCreated: APPROVER_TARGET,
  priorityApproverUpdated: APPROVER_TARGET,
  priorityApproversReordered: /^(?<count>\d+) approvers$/,
  documentsExported: /^(?<count>\d+) documents$/,
};

/** Targets are written as `: <label>` so the raw feed reads as a sentence. */
export function cleanTarget(target: string): string {
  return target.startsWith(': ') ? target.slice(2) : target;
}

function resolveKey(
  action: string,
): { key: ActivityActionKey; params: ActivityActionParams } | null {
  const key = STATIC_ACTIONS.get(action);
  if (key) return { key, params: {} };

  for (const dynamic of DYNAMIC_ACTIONS) {
    const match = dynamic.pattern.exec(action);
    if (match) return { key: dynamic.key, params: { ...match.groups } };
  }

  return null;
}

/** Maps a stored row to its translation key, or null for an unknown action. */
export function resolveActivityAction(
  action: string,
  target: string,
): ResolvedActivityAction | null {
  const resolved = resolveKey(action);
  if (!resolved) return null;

  const label = cleanTarget(target);
  const targetPattern = TARGET_PATTERNS[resolved.key];

  if (targetPattern === false) return resolved;

  const match = targetPattern?.exec(label);
  const targetParams = match ? { ...match.groups } : { target: label };

  return {
    key: resolved.key,
    params: { ...resolved.params, ...targetParams },
  };
}

/**
 * SQL `LIKE` patterns matching the stored text of the given actions — how a
 * search typed in the user's language finds rows stored in English. None of
 * the static texts contain `%` or `_`, so they match themselves exactly.
 */
export function actionLikePatterns(keys: ActivityActionKey[]): string[] {
  return keys.map((key) => {
    const dynamic = DYNAMIC_ACTIONS.find((action) => action.key === key);
    return dynamic ? dynamic.like : (ACTIVITY_ACTION[key] as string);
  });
}
