import { ACTIVITY_ACTION, actionLikePatterns } from './activity-actions';
import { findActionKeysByLabel, localizeActivity } from './activity-i18n';

describe('localizeActivity', () => {
  it('labels a catalogued row in the requested language', () => {
    expect(
      localizeActivity(
        ACTIVITY_ACTION.counterPartyUpdated,
        ': Bank Indonesia',
        'id',
      ),
    ).toMatchObject({
      actionKey: 'counterPartyUpdated',
      actionLabel: 'Memperbarui pihak mitra',
      targetLabel: 'Bank Indonesia',
    });
  });

  it('translates the wording inside targets and action params', () => {
    expect(
      localizeActivity(
        ACTIVITY_ACTION.priorityApproverCreated,
        ': Panggih Wijoyono (seq 1)',
        'id',
      ),
    ).toMatchObject({
      actionLabel: 'Menambahkan approver prioritas',
      targetLabel: 'Panggih Wijoyono (urutan 1)',
    });
    expect(
      localizeActivity(ACTIVITY_ACTION.userApproved(2, 3), ': wahyu', 'id'),
    ).toMatchObject({
      actionLabel: 'Menyetujui pengguna (tahap 2/3)',
      targetLabel: 'wahyu',
    });
    expect(
      localizeActivity(ACTIVITY_ACTION.login, 'User: fawwaz', 'id'),
    ).toMatchObject({
      actionLabel: 'Masuk ke sistem',
      targetLabel: 'Pengguna: fawwaz',
    });
  });

  it('keeps an unknown action as stored', () => {
    expect(localizeActivity('Did something new', ': x', 'id')).toEqual({
      actionKey: null,
      actionParams: {},
      actionLabel: 'Did something new',
      targetLabel: 'x',
    });
  });
});

describe('searching by translated label', () => {
  it('maps an Indonesian term to the stored English actions', () => {
    const keys = findActionKeysByLabel('pihak mitra', 'id');

    expect(keys).toEqual([
      'counterPartyCreated',
      'counterPartyUpdated',
      'counterPartyDeleted',
    ]);
    expect(actionLikePatterns(keys)).toEqual([
      'Created counter party',
      'Updated counter party',
      'Deleted counter party',
    ]);
  });

  it('uses a prefix pattern for actions built with a value', () => {
    expect(
      actionLikePatterns(findActionKeysByLabel('menyetujui', 'id')),
    ).toEqual(['Approved user (step %']);
  });
});
