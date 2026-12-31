import { describe, expect, it } from 'vitest';
import { choosePhotoDay, photoBefore, photoPair } from '../src/core/domain/photoPair';

const photo = (id: string, date: string, pose: 'front' | 'side' = 'front') => ({ id, date, pose });
const photos = [photo('d', '2027-05-01'), photo('b', '2027-02-03'), photo('a', '2027-01-15'), photo('c', '2027-03-20'), photo('s', '2027-05-01', 'side')];
const ids = (p: { left: { id: string } | null; right: { id: string } | null }) => [p.left?.id, p.right?.id];

describe('two photos next to each other', () => {
  it('at first the latest and the one from about 3 months before', () => {
    expect(ids(photoPair(photos, 'front'))).toEqual(['b', 'd']);
  });

  it('one photo stands on the left, a pose without photos is empty', () => {
    expect(photoPair(photos, 'side')).toMatchObject({ left: { id: 's' }, right: null, steps: { left: { earlier: null, later: null } } });
    expect(ids(photoPair(photos, 'back'))).toEqual([undefined, undefined]);
  });

  it('the arrows go photo by photo and never past the other one', () => {
    const { steps } = photoPair(photos, 'front');
    expect(steps.left).toEqual({ earlier: { left: 'a', right: 'd' }, later: { left: 'c', right: 'd' } });
    expect(steps.right).toEqual({ earlier: { left: 'b', right: 'c' }, later: null });
    const next = photoPair(photos, 'front', { left: 'b', right: 'c' });
    expect([next.steps.left.later, next.steps.right.earlier]).toEqual([null, null]);
    expect(photoPair(photos, 'front', { left: 'a', right: 'b' }).steps.left.earlier).toBeNull();
  });

  it('the earlier one is always on the left, also after its date was changed', () => {
    expect(ids(photoPair(photos, 'front', { left: 'c', right: 'a' }))).toEqual(['a', 'c']);
  });

  it('a deleted photo, or one that has another pose now: the usual pair again', () => {
    expect(ids(photoPair(photos, 'front', { left: 'gone', right: 'c' }))).toEqual(['b', 'd']);
    expect(ids(photoPair(photos, 'front', { left: 's', right: 'c' }))).toEqual(['b', 'd']);
  });

  it('a day from the calendar', () => {
    const pair = photoPair(photos, 'front', { left: 'a', right: 'c' });
    expect(choosePhotoDay(pair, 'left', '2027-02-03')).toEqual({ left: 'b', right: 'c' });
    expect(choosePhotoDay(pair, 'left', '2027-05-01')).toEqual({ left: 'c', right: 'd' }); // later than the other: they swap
    expect(choosePhotoDay(pair, 'left', '2027-03-20')).toBeNull(); // already on the right
    expect(choosePhotoDay(pair, 'left', '2027-04-01')).toBeNull();
  });

  it('what a new photo is lined up with', () => {
    expect(photoBefore(photos, 'front', '2027-05-01')?.id).toBe('c');
    expect(photoBefore(photos, 'front', '2027-01-15')).toBeNull();
  });
});
