import { describe, expect, it } from 'vitest';
import type { CalEvent } from '../db/types';
import { dueTriggers, eventsOnDay, logTriggers, monthGrid, reminderKey, shiftMonth, timeRange, toIcs, untilText } from './calendar';
import { combine, HOUR, MINUTE } from './time';

const ev = (p: Partial<CalEvent> & { id: string }): CalEvent => ({
  title: p.id,
  date: '2026-12-03',
  endDate: p.date ?? '2026-12-03',
  tags: [],
  reminders: [],
  createdAt: 0,
  ...p,
});

describe('monthGrid', () => {
  it('starts on the Monday on/before the 1st and spans 6 weeks', () => {
    const g = monthGrid(2026, 11); // December 2026: 1st is a Tuesday
    expect(g).toHaveLength(42);
    expect(g[0]).toBe('2026-11-30');
    expect(g[1]).toBe('2026-12-01');
    expect(g[41]).toBe('2027-01-10');
  });
  it('month starting on Monday has no leading days', () => {
    expect(monthGrid(2026, 5)[0]).toBe('2026-06-01');
  });
  it('shiftMonth wraps years', () => {
    expect(shiftMonth({ year: 2026, month: 11 }, 1)).toEqual({ year: 2027, month: 0 });
    expect(shiftMonth({ year: 2026, month: 0 }, -1)).toEqual({ year: 2025, month: 11 });
  });
});

describe('eventsOnDay', () => {
  it('includes multi-day events on every covered day; all-day first, then by time', () => {
    const list = [
      ev({ id: 'late', time: '18:00' }),
      ev({ id: 'trip', date: '2026-12-01', endDate: '2026-12-05' }),
      ev({ id: 'early', time: '08:30' }),
      ev({ id: 'other', date: '2026-12-04', endDate: '2026-12-04' }),
    ];
    expect(eventsOnDay(list, '2026-12-03').map((e) => e.id)).toEqual(['trip', 'early', 'late']);
    expect(eventsOnDay(list, '2026-12-05').map((e) => e.id)).toEqual(['trip']);
    expect(eventsOnDay(list, '2026-12-06')).toEqual([]);
  });
  it('timeRange labels', () => {
    expect(timeRange(ev({ id: 'a' }))).toBe('全天');
    expect(timeRange(ev({ id: 'a', time: '14:00', endTime: '15:30' }))).toBe('14:00–15:30');
    expect(timeRange(ev({ id: 'a', time: '14:00', endTime: '14:00' }))).toBe('14:00');
  });
});

describe('timed reminders', () => {
  const dentist = ev({ id: 'd', time: '14:00', endTime: '15:00', reminders: ['h5', 'h3', 'h1', 'at', 'wake_day'] });
  const start = combine('2026-12-03', '14:00');

  it('fire once their moment has passed, before the event starts', () => {
    expect(dueTriggers([dentist], start - 5 * HOUR - MINUTE, new Set())).toEqual([]);
    expect(dueTriggers([dentist], start - 5 * HOUR, new Set()).map((t) => t.reminder)).toEqual(['h5']);
    expect(dueTriggers([dentist], start - 59 * MINUTE, new Set()).map((t) => t.reminder)).toEqual(['h5', 'h3', 'h1']);
  });
  it('skip ones already fired', () => {
    const fired = new Set([reminderKey(dentist, 'h5'), reminderKey(dentist, 'h3')]);
    expect(dueTriggers([dentist], start - 30 * MINUTE, fired).map((t) => t.reminder)).toEqual(['h1']);
  });
  it('after the start only 準時 remains (for 30 min)', () => {
    expect(dueTriggers([dentist], start + 10 * MINUTE, new Set()).map((t) => t.reminder)).toEqual(['at']);
    expect(dueTriggers([dentist], start + 31 * MINUTE, new Set())).toEqual([]);
  });
  it('all-day events have no hour reminders', () => {
    expect(dueTriggers([ev({ id: 'x', reminders: ['h1', 'at'] })], combine('2026-12-03', '12:00'), new Set())).toEqual([]);
  });
  it('editing the time re-arms the reminder', () => {
    expect(reminderKey(dentist, 'h1')).not.toBe(reminderKey({ ...dentist, time: '16:00' }, 'h1'));
  });
  it('untilText', () => {
    expect(untilText(dentist, start - 80 * MINUTE)).toBe('還有 1 小時 20 分');
    expect(untilText(dentist, start - 3 * HOUR)).toBe('還有 3 小時');
    expect(untilText(dentist, start + 1)).toBe('已開始');
  });
});

describe('sleep / wake reminders', () => {
  const morning = ev({ id: 'm', time: '10:00', reminders: ['sleep_before', 'wake_day'] });
  const allDay = ev({ id: 'a', reminders: ['sleep_before'] });
  const noReminder = ev({ id: 'n', time: '09:00' });
  const list = [morning, allDay, noReminder];
  const ids = (k: 'sleep' | 'wake', when: string, day = '2026-12-02', fired = new Set<string>()) =>
    logTriggers(list, k, combine(day, when), fired).map((t) => t.event.id);

  it('sleeping the night before reminds about the next day', () => {
    expect(ids('sleep', '23:30')).toEqual(['a', 'm']);
    expect(ids('sleep', '19:00')).toEqual(['a', 'm']);
  });
  it('sleeping after midnight still counts as the night before', () => {
    expect(ids('sleep', '03:00', '2026-12-03')).toEqual(['a', 'm']);
  });
  it('an afternoon nap the day before does not', () => {
    expect(ids('sleep', '14:00')).toEqual([]);
  });
  it('waking up reminds about today, only events asking for it and not over', () => {
    expect(ids('wake', '07:00', '2026-12-03')).toEqual(['m']);
    expect(ids('wake', '12:00', '2026-12-03')).toEqual([]);
  });
  it('each fires once', () => {
    const fired = new Set([reminderKey(morning, 'wake_day')]);
    expect(ids('wake', '07:00', '2026-12-03', fired)).toEqual([]);
  });
  it('multi-day events remind only for their first day', () => {
    const trip = ev({ id: 't', date: '2026-12-01', endDate: '2026-12-05', reminders: ['wake_day'] });
    expect(logTriggers([trip], 'wake', combine('2026-12-01', '08:00'), new Set())).toHaveLength(1);
    expect(logTriggers([trip], 'wake', combine('2026-12-03', '08:00'), new Set())).toHaveLength(0);
  });
});

describe('toIcs', () => {
  it('timed event with alarms and escaped text', () => {
    const s = toIcs(
      ev({ id: 'd', title: '牙醫, 洗牙', time: '14:00', endTime: '15:00', reminders: ['h1', 'at', 'wake_day'], location: '台北', tags: ['健康'] }),
      { id: 'c', name: '私人', color: '#000', order: 0 },
      Date.UTC(2026, 10, 29, 1, 2, 3),
    );
    expect(s).toContain('DTSTART:20261203T140000\r\n');
    expect(s).toContain('DTEND:20261203T150000\r\n');
    expect(s).toContain('SUMMARY:牙醫\\, 洗牙\r\n');
    expect(s).toContain('DTSTAMP:20261129T010203Z');
    expect(s).toContain('CATEGORIES:私人');
    expect(s).toContain('DESCRIPTION:#健康');
    expect(s.match(/BEGIN:VALARM/g)).toHaveLength(2);
    expect(s).toContain('TRIGGER:-PT1H');
    expect(s).toContain('TRIGGER:PT0S');
  });
  it('all-day multi-day event ends the day after', () => {
    const s = toIcs(ev({ id: 't', date: '2026-12-30', endDate: '2027-01-01', reminders: ['h1'] }), undefined, 0);
    expect(s).toContain('DTSTART;VALUE=DATE:20261230');
    expect(s).toContain('DTEND;VALUE=DATE:20270102');
    expect(s).not.toContain('VALARM');
  });
});
