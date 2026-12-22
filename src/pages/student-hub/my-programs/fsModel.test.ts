import { describe, expect, it } from 'vitest';
import type { SessionLogDto } from 'src/app/services/fullSupportApi';
import type { ProgramTask, StudentProgram } from 'src/app/services/studentProgramsApi';
import {
  dateTile,
  daysUntil,
  dueIn,
  dueSoon,
  hours,
  initials,
  lessonStats,
  mentorSlots,
  mentorStats,
  orderLessons,
  orderTasks,
  primaryMentor,
  roleAccent,
  startsIn,
  taskCounts,
  timeRange,
} from './fsModel';

// 2026-12-14 10:00 Tashkent
const NOW = Date.parse('2026-12-14T05:00:00Z');

const session = (o: Partial<SessionLogDto>): SessionLogDto => ({
  id: Math.random().toString(36).slice(2),
  dateTime: '2026-12-17T11:00:00Z',
  duration: '60 min',
  description: 'Lesson',
  done: false,
  outcome: 'scheduled',
  attendance: 'unknown',
  actualDurationMinutes: null,
  sharedNotes: '',
  homework: [],
  ...o,
});
const task = (o: Partial<ProgramTask>): ProgramTask => ({
  id: Math.random().toString(36).slice(2),
  task: 'Task',
  deadline: '2026-12-18T00:00:00Z',
  status: 'assigned',
  mentorName: 'Dilnoza Karimova',
  mentorUserId: 'm1',
  ...o,
});
const program = (o: Partial<StudentProgram>): StudentProgram => ({
  id: 'e1',
  program: 'full_support',
  state: 'active',
  startsAt: '2026-11-10T00:00:00Z',
  accessEndsAt: null,
  teachingEndsAt: null,
  roles: ['essays', 'application', 'research'],
  mentors: [
    { id: 'm1', name: 'Dilnoza Karimova', role: 'essays' },
    { id: 'm2', name: 'Timur Aliev', role: 'application' },
  ],
  allocatedMinutes: 2400,
  usedMinutes: 0,
  remainingMinutes: 2400,
  roadmapUrl: null,
  sessions: [],
  tasks: [],
  milestones: [],
  ...o,
});

describe('dates in Tashkent', () => {
  it('counts calendar days, not 24h blocks', () => {
    // 23:30 Tashkent the same day is still today.
    expect(daysUntil('2026-12-14T18:30:00Z', NOW)).toBe(0);
    // 00:30 Tashkent next day is tomorrow even though it is under 24h away.
    expect(daysUntil('2026-12-14T19:30:00Z', NOW)).toBe(1);
  });
  it('labels upcoming lessons and deadlines', () => {
    expect(startsIn(session({ dateTime: '2026-12-17T11:00:00Z' }), NOW)).toBe('In 3 days');
    expect(startsIn(session({ dateTime: '2026-12-15T11:00:00Z' }), NOW)).toBe('Tomorrow');
    expect(startsIn(session({ dateTime: '2026-12-14T04:30:00Z' }), NOW)).toBe('In progress');
    expect(dueIn('2026-12-12T00:00:00Z', NOW)).toBe('2 days overdue');
    expect(dueIn('2026-12-13T12:00:00Z', NOW)).toBe('1 day overdue');
    expect(dueIn('2026-12-18T00:00:00Z', NOW)).toBe('in 4 days');
  });
  it('formats tiles and ranges', () => {
    expect(dateTile('2026-12-17T11:00:00Z')).toEqual({ month: 'DEC', day: '17' });
    expect(timeRange(session({ dateTime: '2026-12-17T11:00:00Z', duration: '60 min' }))).toBe('16:00–17:00');
    expect(dateTile('nope')).toEqual({ month: '—', day: '' });
  });
});

describe('formatting', () => {
  it('hours', () => {
    expect(hours(870)).toBe('14.5 h');
    expect(hours(2400)).toBe('40 h');
    expect(hours(45)).toBe('45 min');
    expect(hours(0)).toBe('0 h');
    expect(hours(NaN)).toBe('0 h');
  });
  it('initials', () => {
    expect(initials('Dilnoza Karimova')).toBe('DK');
    expect(initials('  ')).toBe('?');
  });
});

describe('lessons', () => {
  it('orders upcoming soonest first and past newest first', () => {
    const a = session({ id: 'a', dateTime: '2026-12-21T13:00:00Z' });
    const b = session({ id: 'b', dateTime: '2026-12-17T11:00:00Z' });
    const c = session({ id: 'c', dateTime: '2026-12-03T11:00:00Z', outcome: 'held' });
    const d = session({ id: 'd', dateTime: '2026-12-11T11:00:00Z', outcome: 'held' });
    // Scheduled but already over: it is past, not upcoming.
    const e = session({ id: 'e', dateTime: '2026-12-10T11:00:00Z' });
    const o = orderLessons([a, b, c, d, e], NOW);
    expect(o.upcoming.map((s) => s.id)).toEqual(['b', 'a']);
    expect(o.past.map((s) => s.id)).toEqual(['d', 'e', 'c']);
  });
  it('stats ignore unrecorded attendance and cancelled lessons', () => {
    const s = lessonStats(
      [
        session({ outcome: 'held', attendance: 'present', actualDurationMinutes: 62 }),
        session({ outcome: 'held', attendance: 'absent', actualDurationMinutes: 0 }),
        session({ outcome: 'held', attendance: 'unknown', actualDurationMinutes: 54 }),
        session({ outcome: 'cancelled' }),
        session({}),
      ],
      NOW,
    );
    expect(s.held).toBe(3);
    expect(s.booked).toBe(4);
    expect(s.upcoming).toBe(1);
    expect(s.taughtMinutes).toBe(116);
    expect(s.attendancePct).toBe(50);
    expect(s.averageMinutes).toBe(58);
  });
  it('has no attendance or average before anything is recorded', () => {
    const s = lessonStats([session({})], NOW);
    expect(s.attendancePct).toBeNull();
    expect(s.averageMinutes).toBeNull();
  });
});

describe('tasks', () => {
  it('counts and orders by what needs action', () => {
    const list = [
      task({ id: 'ok', status: 'approved' }),
      task({ id: 'late', deadline: '2026-12-22T00:00:00Z' }),
      task({ id: 'rev', status: 'revision_requested', deadline: '2026-12-30T00:00:00Z' }),
      task({ id: 'sub', status: 'submitted' }),
      task({ id: 'soon', deadline: '2026-12-16T00:00:00Z' }),
    ];
    expect(taskCounts(list)).toEqual({ todo: 3, review: 1, approved: 1, total: 5 });
    expect(orderTasks(list).map((t) => t.id)).toEqual(['rev', 'soon', 'late', 'sub', 'ok']);
    expect(dueSoon(list).map((t) => t.id)).toEqual(['soon', 'late', 'rev']);
  });
});

describe('mentors', () => {
  it('attributes lessons and reviews by mentor id', () => {
    const p = program({
      sessions: [
        session({ mentorUserId: 'm1', outcome: 'held', actualDurationMinutes: 60, sharedNotes: 'old', dateTime: '2026-12-01T11:00:00Z' }),
        session({ mentorUserId: 'm1', outcome: 'held', actualDurationMinutes: 30, sharedNotes: 'Latest note', dateTime: '2026-12-11T11:00:00Z' }),
        session({ mentorUserId: 'm2', outcome: 'held', actualDurationMinutes: 45 }),
        session({ mentorUserId: 'm1', dateTime: '2026-12-17T11:00:00Z' }),
      ],
      tasks: [task({ status: 'approved' }), task({ status: 'revision_requested' }), task({}), task({ mentorUserId: 'm2', status: 'approved' })],
    });
    const s = mentorStats(p, p.mentors[0]!, NOW);
    expect(s.lessonsHeld).toBe(2);
    expect(s.taughtMinutes).toBe(90);
    expect(s.tasksReviewed).toBe(2);
    expect(s.openTasks).toBe(2);
    expect(s.next?.dateTime).toBe('2026-12-17T11:00:00Z');
    expect(s.lastNote).toEqual({ text: 'Latest note', at: '2026-12-11T11:00:00Z' });
    expect(s.firstLessonAt).toBe('2026-12-01T11:00:00Z');
  });
  it('lists every role, assigned or not, and picks the next lesson mentor', () => {
    const p = program({ sessions: [session({ mentorUserId: 'm2' })] });
    expect(mentorSlots(p).map((s) => [s.role, s.mentor?.name])).toEqual([
      ['essays', 'Dilnoza Karimova'],
      ['application', 'Timur Aliev'],
      ['research', undefined],
    ]);
    expect(primaryMentor(p, NOW)?.id).toBe('m2');
    expect(primaryMentor(program({}), NOW)?.id).toBe('m1');
  });
  it('maps roles to accents', () => {
    expect(['essays', 'application', 'ec', 'research', 'legacy'].map(roleAccent)).toEqual(['brand', 'info', 'amber', 'ok', 'brand']);
  });
});
