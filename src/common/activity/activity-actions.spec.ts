import { ACTIVITY_ACTION, resolveActivityAction } from './activity-actions';

describe('resolveActivityAction', () => {
  it('resolves a static action and strips the ": " target prefix', () => {
    expect(
      resolveActivityAction(
        ACTIVITY_ACTION.counterPartyUpdated,
        ': Bank Indonesia',
      ),
    ).toEqual({
      key: 'counterPartyUpdated',
      params: { target: 'Bank Indonesia' },
    });
  });

  it('resolves builder-made actions into params', () => {
    expect(
      resolveActivityAction(ACTIVITY_ACTION.userApproved(1, 3), ': wahyu'),
    ).toEqual({
      key: 'userApproved',
      params: { step: '1', total: '3', target: 'wahyu' },
    });
    expect(
      resolveActivityAction(ACTIVITY_ACTION.userDeleted('Wahyu W'), ': wahyu'),
    ).toEqual({
      key: 'userDeleted',
      params: { name: 'Wahyu W', target: 'wahyu' },
    });
  });

  it('parses the English wording out of targets', () => {
    expect(
      resolveActivityAction(
        ACTIVITY_ACTION.priorityApproverCreated,
        ': Panggih Wijoyono (seq 1)',
      ),
    ).toEqual({
      key: 'priorityApproverCreated',
      params: { target: 'Panggih Wijoyono', sequence: '1' },
    });
    expect(
      resolveActivityAction(
        ACTIVITY_ACTION.documentsExported,
        ': 12 documents',
      ),
    ).toEqual({ key: 'documentsExported', params: { count: '12' } });
  });

  it('parses the username out of a login target', () => {
    expect(
      resolveActivityAction(ACTIVITY_ACTION.login, 'User: fawwaz'),
    ).toEqual({ key: 'login', params: { username: 'fawwaz' } });
  });

  it('drops targets that are only an id', () => {
    expect(
      resolveActivityAction(ACTIVITY_ACTION.documentAccessDenied, 'abc-123'),
    ).toEqual({ key: 'documentAccessDenied', params: {} });
  });

  it('returns null for an action outside the catalogue', () => {
    expect(resolveActivityAction('Did something new', ': x')).toBeNull();
  });
});
