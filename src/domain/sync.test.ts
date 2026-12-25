import { describe, expect, it } from 'vitest';
import { asIncomingRow, firstSync, pushFloor, PUSH_MARGIN_MS, resolveIncoming, type SyncRow } from './sync';

const habit = (updatedAt: number, name = 'Water'): SyncRow => ({ id: 'h1', name, updatedAt });

describe('resolveIncoming', () => {
  it('takes a row that is new here', () => {
    const remote = habit(5);
    expect(resolveIncoming('habits', undefined, remote, 100)).toBe(remote);
  });

  it('newest updatedAt wins, a tie keeps the local row', () => {
    expect(resolveIncoming('habits', habit(5), habit(6, 'Read'), 100)).toEqual(habit(6, 'Read'));
    expect(resolveIncoming('habits', habit(6), habit(5, 'Read'), 100)).toBeNull();
    expect(resolveIncoming('habits', habit(6), habit(6, 'Read'), 100)).toBeNull();
  });

  it('a newer tombstone deletes; an older one does not', () => {
    const alive = { ...habit(5), deletedAt: null };
    const dead = { ...habit(7), deletedAt: 7 };
    expect(resolveIncoming('habits', alive, dead, 100)).toBe(dead);
    expect(resolveIncoming('habits', { ...alive, updatedAt: 9 }, dead, 100)).toBeNull();
  });

  it('merges seen milestones as a union, whichever is newer', () => {
    const kv = (value: string[], updatedAt: number): SyncRow => ({ key: 'milestonesSeen', value, updatedAt });
    // The remote adds nothing new: keep local, even though it is newer.
    expect(resolveIncoming('kv', kv(['a', 'b'], 1), kv(['a'], 9), 100)).toBeNull();
    // The remote is a superset: take it, even though it is older.
    expect(resolveIncoming('kv', kv(['a'], 9), kv(['a', 'b'], 1), 100)).toEqual(kv(['a', 'b'], 1));
    // Each has something: the union, stamped newer than both so it is pushed back.
    expect(resolveIncoming('kv', kv(['a'], 5), kv(['b'], 200), 100)).toEqual(kv(['a', 'b'], 201));
  });

  it('other kv keys are plain last-write-wins', () => {
    const local: SyncRow = { key: 'sleepGoal', value: { bedtime: '23:00' }, updatedAt: 5 };
    const remote: SyncRow = { key: 'sleepGoal', value: { bedtime: '22:30' }, updatedAt: 6 };
    expect(resolveIncoming('kv', local, remote, 100)).toBe(remote);
  });
});

describe('asIncomingRow', () => {
  it('accepts an object whose key matches and has updatedAt', () => {
    expect(asIncomingRow('habits', 'h1', habit(1))).toEqual(habit(1));
    expect(asIncomingRow('kv', 'sleepGoal', { key: 'sleepGoal', value: 1, updatedAt: 1 })).not.toBeNull();
  });

  it('rejects anything else', () => {
    expect(asIncomingRow('habits', 'h2', habit(1))).toBeNull();
    expect(asIncomingRow('habits', 'h1', { id: 'h1' })).toBeNull();
    expect(asIncomingRow('habits', 'h1', null)).toBeNull();
    expect(asIncomingRow('habits', 'h1', [habit(1)])).toBeNull();
    expect(asIncomingRow('kv', 'h1', habit(1))).toBeNull();
  });
});

describe('pushFloor', () => {
  it('pushes everything before the first push, then what changed since (with a margin)', () => {
    expect(pushFloor(null)).toBe(-Infinity);
    expect(pushFloor(50_000)).toBe(50_000 - PUSH_MARGIN_MS);
  });
});

describe('firstSync', () => {
  it('pulls into an empty device, uploads from the first device, asks when both have data', () => {
    expect(firstSync(false, false)).toBe('pull');
    expect(firstSync(false, true)).toBe('pull');
    expect(firstSync(true, false)).toBe('upload');
    expect(firstSync(true, true)).toBe('ask');
  });
});
