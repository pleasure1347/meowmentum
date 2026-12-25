// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MotionGlobalConfig } from 'motion/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { FOCUS_TIMER_KEY } from '../components/focus/FocusProvider';
import type { MeowmentumDB } from '../db/db';
import { loadWallet, walletTables } from '../db/economyRepo';
import { addClass, addIdea, addTask } from '../db/plannerRepo';
import { IDEA_MIME } from '../components/planner/IdeaList';
import { renderApp, testDb } from '../test/renderApp';

let db: MeowmentumDB | undefined;

const TODAY = '2026-12-21'; // a Monday
const TOMORROW = '2026-12-22';
/** Local time on the test day. */
const at = (h: number, m = 0, day = 21) => new Date(2026, 11, day, h, m);

beforeAll(() => {
  MotionGlobalConfig.skipAnimations = true;
});

beforeEach(() => {
  // Only the clock is fake: timers stay real so the screens keep updating.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(at(10));
});

afterEach(async () => {
  cleanup();
  vi.useRealTimers();
  await db?.delete();
  db = undefined;
});

const card = async () => within((await screen.findByRole('heading', { name: /今天的计划|今晚/ })).closest('section')!);
const fish = async () => (await db!.transaction('r', walletTables(db!), () => loadWallet(db!))).fish;

async function seeded() {
  db = testDb();
  await db.open();
  return db;
}

describe('Today plan card', () => {
  it('starts empty, adds a task with a time, shows it as the thing to do now, and pays +2 when done', async () => {
    const user = userEvent.setup();
    const app = renderApp('/');
    db = app.db;

    const c = await card();
    expect(c.getByText('今天还没有计划')).toBeTruthy();
    await user.click(c.getByRole('button', { name: '写下今天的事' }));

    const dialog = await screen.findByRole('dialog', { name: '添加一件事' });
    await user.type(within(dialog).getByLabelText('要做什么'), 'Write report');
    // Starts at the next free quarter hour: 10:00.
    expect((within(dialog).getByLabelText('开始') as HTMLInputElement).value).toBe('10:00');
    await user.click(within(dialog).getByRole('button', { name: '1 小时' }));
    await user.click(within(dialog).getByRole('button', { name: '添加' }));

    const hero = await screen.findByTestId('plan-hero');
    expect(hero.textContent).toContain('现在做这件');
    expect(hero.textContent).toContain('Write report');
    expect(hero.textContent).toContain('10:00–11:00');

    await user.click(within(hero).getByRole('button', { name: /^完成/ }));
    await waitFor(async () => expect(await fish()).toBe(2));
    expect((await card()).getByText('今天的计划都完成了')).toBeTruthy();
  });

  it('holds three unfinished tasks a day', async () => {
    const d = await seeded();
    for (const [title, start] of [['A', '11:00'], ['B', '12:00'], ['C', '13:00']] as const) await addTask(d, { date: TODAY, title, start, minutes: 30 }, TODAY);
    renderApp('/', d);

    const hero = await screen.findByTestId('plan-hero');
    expect(hero.textContent).toContain('下一件 · 1 小时 0 分后开始');
    expect(hero.textContent).toContain('之后还有 2 件');
    // No room: the card offers no "add".
    expect((await card()).queryByRole('button', { name: '添加' })).toBeNull();
  });

  it('a task whose time has passed can be replanned from now', async () => {
    const user = userEvent.setup();
    const d = await seeded();
    const task = await addTask(d, { date: TODAY, title: 'Reply messages', start: '08:00', minutes: 30 }, TODAY);
    vi.setSystemTime(at(10, 5));
    renderApp('/', d);

    const hero = await screen.findByTestId('plan-hero');
    expect(hero.textContent).toContain('时间过了，还没做');
    await user.click(within(hero).getByRole('button', { name: '从现在重排' }));
    await waitFor(async () => expect((await d.planTasks.get(task.id))?.start).toBe('10:15'));
    expect((await screen.findByTestId('plan-hero')).textContent).toContain('下一件');
  });

  it('in the evening, asks about today’s leftovers and plans tomorrow', async () => {
    const user = userEvent.setup();
    const d = await seeded();
    const task = await addTask(d, { date: TODAY, title: 'Read', start: '15:00', minutes: 30 }, TODAY);
    vi.setSystemTime(at(21));
    renderApp('/', d);

    const c = await card();
    expect(c.getByRole('heading', { name: '今晚 · 规划明天' })).toBeTruthy();
    expect(c.getByText('今天还没做的')).toBeTruthy();
    await user.click(c.getByRole('button', { name: '移到明天' }));
    await waitFor(async () => expect((await d.planTasks.get(task.id))?.date).toBe(TOMORROW));
    // It now shows under tomorrow, at its time.
    await waitFor(() => expect(c.getByText('15:00–15:30')).toBeTruthy());

    await user.click(c.getByRole('button', { name: '规划明天' }));
    const dialog = await screen.findByRole('dialog', { name: '添加一件事' });
    expect(within(dialog).getByRole('button', { name: /明天/ }).getAttribute('aria-pressed')).toBe('true');
  });

  it('the next morning, earlier leftovers wait for a choice: move to today, or drop', async () => {
    const user = userEvent.setup();
    const d = await seeded();
    const keep = await addTask(d, { date: TODAY, title: 'Keep', start: '15:00', minutes: 30 }, TODAY);
    const drop = await addTask(d, { date: TODAY, title: 'Drop', start: '16:00', minutes: 30 }, TODAY);
    vi.setSystemTime(at(9, 0, 22));
    renderApp('/', d);

    const c = await card();
    expect(c.getByText('之前有 2 件没做完')).toBeTruthy();
    const rowOf = (name: string) => c.getByText(name).closest('li')!;
    await user.click(within(rowOf('Keep')).getByRole('button', { name: '移到今天' }));
    await user.click(within(rowOf('Drop')).getByRole('button', { name: '不做了' }));
    await waitFor(async () => {
      expect((await d.planTasks.get(keep.id))?.date).toBe(TOMORROW);
      expect((await d.planTasks.get(drop.id))?.droppedAt).not.toBeNull();
    });
    expect((await screen.findByTestId('plan-hero')).textContent).toContain('Keep');
  });
});

describe('Plan page', () => {
  it('shows the day as a timeline with the week’s classes, and adds a class', async () => {
    const user = userEvent.setup();
    const d = await seeded();
    await addTask(d, { date: TODAY, title: 'Write report', start: '09:30', minutes: 60 }, TODAY);
    await addClass(d, { title: 'Statistics', weekdays: [0], start: '09:00', minutes: 90 });
    renderApp('/plan', d);

    const timeline = await screen.findByTestId('timeline');
    await waitFor(() => expect(within(timeline).getAllByTestId(/^block-/)).toHaveLength(2));
    // They overlap: the task says so (the class is fixed).
    expect(within(timeline).getAllByLabelText('和别的时段重叠')).toHaveLength(1);
    expect(screen.getByText('本周完成 0/1')).toBeTruthy();

    // Tuesday has no class.
    await user.click(screen.getByRole('button', { name: '后一天' }));
    await waitFor(() => expect(within(timeline).queryAllByTestId('block-class')).toHaveLength(0));

    await user.click(screen.getByRole('button', { name: '添加固定时段' }));
    const dialog = await screen.findByRole('dialog', { name: '添加固定时段' });
    await user.type(within(dialog).getByLabelText('名字'), 'Lab');
    await user.click(within(dialog).getByRole('button', { name: '添加' }));
    expect((await within(dialog).findByRole('alert')).textContent).toBe('至少选一天');
    await user.click(within(dialog).getByRole('button', { name: '周二' }));
    await user.click(within(dialog).getByRole('button', { name: '添加' }));
    await waitFor(() => expect(within(timeline).getAllByTestId('block-class')).toHaveLength(1));
    expect(screen.getByText(/周二 · 09:00–10:30/)).toBeTruthy();
  });

  it('marks a task done from its block', async () => {
    const user = userEvent.setup();
    const d = await seeded();
    await addTask(d, { date: TODAY, title: 'Write report', start: '10:00', minutes: 60 }, TODAY);
    renderApp('/plan', d);

    await user.click(await screen.findByRole('checkbox', { name: '完成「Write report」' }));
    await waitFor(async () => expect(await fish()).toBe(2));
  });
});

describe('Blocks, first steps and the morning question', () => {
  it('a block (lunch) takes time on the timeline but no task slot; a first step shows with "do this now"', async () => {
    const user = userEvent.setup();
    const d = await seeded();
    for (const [title, start] of [['A', '11:00'], ['B', '12:00'], ['C', '13:00']] as const) await addTask(d, { date: TODAY, title, start, minutes: 30, firstStep: title === 'A' ? 'Open Word' : '' }, TODAY);
    renderApp('/plan', d);

    // Three tasks already: "add" opens on blocked time.
    await user.click(await screen.findByRole('button', { name: '添加' }));
    const dialog = await screen.findByRole('dialog', { name: '占用一段时间' });
    await user.type(within(dialog).getByLabelText('名字'), 'Lunch');
    await user.click(within(dialog).getByRole('button', { name: '添加' }));
    await waitFor(async () => expect((await d.planTasks.toArray()).find((x) => x.title === 'Lunch')?.kind).toBe('block'));
    expect(within(screen.getByTestId('timeline')).getAllByTestId('block-block')).toHaveLength(1);
  });

  it('shows the first step on the Today card', async () => {
    const d = await seeded();
    await addTask(d, { date: TODAY, title: 'Write report', start: '10:00', minutes: 60, firstStep: 'Open Word' }, TODAY);
    renderApp('/', d);
    const hero = await screen.findByTestId('plan-hero');
    expect(hero.textContent).toContain('第一步');
    expect(hero.textContent).toContain('Open Word');
    expect(screen.getByTestId('day-strip')).toBeTruthy();
  });

  it('on the first open of a day with nothing planned, asks for one thing (skippable, once a day)', async () => {
    const user = userEvent.setup();
    localStorage.setItem('purrsist.tourSeen', '1');
    localStorage.removeItem('purrsist.planPrompted');
    const app = renderApp('/', testDb(), { planPrompt: true });
    db = app.db;

    const dialog = await screen.findByRole('dialog', { name: '今天先做哪一件？' });
    await user.click(within(dialog).getByRole('button', { name: '先跳过' }));
    expect(localStorage.getItem('purrsist.planPrompted')).toBe(TODAY);
    cleanup();

    renderApp('/', app.db, { planPrompt: true });
    await screen.findByTestId('timeline').catch(() => null);
    await card();
    expect(screen.queryByRole('dialog', { name: '今天先做哪一件？' })).toBeNull();
    localStorage.removeItem('purrsist.planPrompted');
  });
});

describe('Plan stats', () => {
  it('shows the plan section on the Stats page; days without a plan are not misses', async () => {
    const d = await seeded();
    const a = await addTask(d, { date: TODAY, title: 'A', start: '10:00', minutes: 60 }, TODAY);
    await addTask(d, { date: TODAY, title: 'B', start: '14:00', minutes: 30 }, TODAY);
    await d.planTasks.update(a.id, { doneAt: 1, doneOn: TODAY });
    renderApp('/stats', d);

    const section = within((await screen.findByRole('heading', { name: '计划' })).closest('section')!);
    expect(section.getAllByText('50%').length).toBeGreaterThan(0);
    expect(section.getByText('计划的 2 件里完成 1 件')).toBeTruthy();
    expect(section.getByText('有计划的日子 1 天；没计划的不算')).toBeTruthy();
    expect(section.getByText('每天：计划和完成')).toBeTruthy();
    expect(section.getByText('最近四个月')).toBeTruthy();
  });
});

describe('Plan stats: estimates and where the time went', () => {
  it('compares planned and real time, counts untimed tasks as no data, and splits the time by kind', async () => {
    const d = await seeded();
    const ms = (h: number, m = 0) => at(h, m).getTime();
    // Three timed tasks that ran long, one never started.
    for (const [title, start, planned, real] of [['A', '07:00', 30, 45], ['B', '08:00', 30, 60], ['C', '09:00', 30, 40]] as const) {
      const x = await addTask(d, { date: TODAY, title, start, minutes: planned }, TODAY);
      await d.planTasks.update(x.id, { startedAt: ms(7), doneAt: ms(7) + real * 60_000, doneOn: TODAY });
    }
    const untimed = await addTask(d, { date: TODAY, title: 'D', start: '12:00', minutes: 30 }, TODAY);
    await d.planTasks.update(untimed.id, { doneAt: ms(9), doneOn: TODAY });
    await addTask(d, { date: TODAY, title: 'Lunch', start: '12:30', minutes: 45, kind: 'block' }, TODAY);
    renderApp('/stats', d);

    const verdict = await screen.findByTestId('estimate-verdict');
    expect(verdict.textContent).toContain('计划通常排短了');
    expect(verdict.textContent).toContain('1.5 倍');
    expect(screen.getByText('3 件有实际用时；1 件没按「开始专注」，没有数据（不估算）')).toBeTruthy();
    const spent = screen.getByText('时间去了哪里').closest('figure')!;
    expect(within(spent).getByText('完成的事')).toBeTruthy();
    expect(within(spent).getByText('占用时段')).toBeTruthy();
    expect(screen.getByText('最花时间的事')).toBeTruthy();
  });

  it('"start focus" on the Today card starts the task’s clock', async () => {
    const user = userEvent.setup();
    const d = await seeded();
    const x = await addTask(d, { date: TODAY, title: 'Write', start: '10:00', minutes: 60 }, TODAY);
    renderApp('/', d);
    await user.click(within(await screen.findByTestId('plan-hero')).getByRole('button', { name: '开始专注' }));
    await waitFor(async () => expect((await d.planTasks.get(x.id))?.startedAt).not.toBeNull());
    // The pomodoro it started belongs to the task.
    await waitFor(() => expect(JSON.parse(localStorage.getItem(FOCUS_TIMER_KEY) ?? 'null')?.run?.taskId).toBe(x.id));
    localStorage.removeItem(FOCUS_TIMER_KEY);
  });
});

describe('The not-yet-timed list', () => {
  it('jots a thing down on the planner, then a tap gives it a time and it leaves the list', async () => {
    const user = userEvent.setup();
    const d = await seeded();
    renderApp('/plan', d);
    const list = within((await screen.findByRole('heading', { name: /还没定时间/ })).closest('section')!);
    await user.type(list.getByLabelText('想到要做的事…'), 'Tidy the desk{Enter}');
    await user.click(await list.findByRole('button', { name: '给「Tidy the desk」排时间' }));

    const dialog = await screen.findByRole('dialog', { name: '添加一件事' });
    expect((within(dialog).getByLabelText('要做什么') as HTMLInputElement).value).toBe('Tidy the desk');
    expect((within(dialog).getByLabelText('开始') as HTMLInputElement).value).toBe('10:00');
    await user.click(within(dialog).getByRole('button', { name: '添加' }));

    await waitFor(async () => expect((await d.planTasks.toArray()).map((x) => [x.title, x.start])).toEqual([['Tidy the desk', '10:00']]));
    await waitFor(() => expect(list.queryByRole('button', { name: '给「Tidy the desk」排时间' })).toBeNull());
    expect(await d.planIdeas.filter((x) => x.deletedAt === null).count()).toBe(0);
  });

  it('an item dropped on the timeline becomes a half-hour task at that time', async () => {
    const d = await seeded();
    const idea = await addIdea(d, 'Answer emails');
    renderApp('/plan', d);
    const timeline = await screen.findByTestId('timeline');
    await screen.findByRole('button', { name: '给「Answer emails」排时间' });
    // The timeline starts at 07:00 and an hour is 56 px: 3 h 20 min down is 10:20, which lands on 10:15.
    const dataTransfer = { types: [IDEA_MIME], getData: (k: string) => (k === IDEA_MIME ? idea.id : ''), dropEffect: 'none' };
    // Built by hand: the test DOM drops clientY from drag events.
    const drag = (type: string) => {
      const e = new Event(type, { bubbles: true, cancelable: true });
      Object.defineProperties(e, { dataTransfer: { value: dataTransfer }, clientY: { value: 56 * (3 + 20 / 60) } });
      fireEvent(timeline, e);
    };
    drag('dragover');
    expect(await screen.findByText('放在 10:15')).toBeTruthy();
    drag('drop');
    await waitFor(async () => expect((await d.planTasks.toArray()).map((x) => [x.title, x.start, x.minutes])).toEqual([['Answer emails', '10:15', 30]]));
    expect((await d.planIdeas.get(idea.id))?.deletedAt).not.toBeNull();
  });

  it('in the evening, tomorrow can be planned straight from the list', async () => {
    const user = userEvent.setup();
    vi.setSystemTime(at(21));
    const d = await seeded();
    await addIdea(d, 'Change the sheets');
    renderApp('/', d);
    const c = await card();
    await user.click(await c.findByRole('button', { name: 'Change the sheets' }));
    const dialog = await screen.findByRole('dialog', { name: '添加一件事' });
    expect((within(dialog).getByLabelText('要做什么') as HTMLInputElement).value).toBe('Change the sheets');
    await user.click(within(dialog).getByRole('button', { name: '添加' }));
    await waitFor(async () => expect((await d.planTasks.toArray()).map((x) => [x.title, x.date])).toEqual([['Change the sheets', TOMORROW]]));
  });
});

describe('The Sunday review', () => {
  const SUN = 27;
  it('shows the week’s done tasks and overruns, puts the first thing on Monday, and goes away when done', async () => {
    const user = userEvent.setup();
    vi.setSystemTime(at(10, 0, SUN));
    const d = await seeded();
    const ms = (day: number, h: number) => at(h, 0, day).getTime();
    const a = await addTask(d, { date: '2026-12-27', title: 'Report', start: '11:00', minutes: 30 }, '2026-12-27');
    await d.planTasks.update(a.id, { date: '2026-12-22', startedAt: ms(22, 9), doneAt: ms(22, 9) + 60 * 60_000, doneOn: '2026-12-22' });
    const b = await addTask(d, { date: '2026-12-27', title: 'Gym', start: '12:00', minutes: 45 }, '2026-12-27');
    await d.planTasks.update(b.id, { date: '2026-12-23', doneAt: ms(23, 18), doneOn: '2026-12-23' });
    await addIdea(d, 'Tidy the desk');
    renderApp('/', d);

    const review = within(await screen.findByTestId('week-review'));
    expect(review.getByText('这周排了 2 件，做完 2 件')).toBeTruthy();
    expect(review.getByText('Gym')).toBeTruthy();
    expect(within(review.getByTestId('review-overran')).getByText('Report')).toBeTruthy();
    expect(review.getByText('计划 30 分钟，实际 1 小时')).toBeTruthy();

    await user.click(review.getByRole('button', { name: 'Tidy the desk' }));
    expect((await review.findByTestId('review-next')).textContent).toContain('周一 09:00 先做：Tidy the desk');
    const monday = (await d.planTasks.toArray()).find((x) => x.date === '2026-12-28');
    expect(monday).toMatchObject({ title: 'Tidy the desk', start: '09:00', minutes: 30 });

    await user.click(review.getByRole('button', { name: '看完了' }));
    await waitFor(() => expect(screen.queryByTestId('week-review')).toBeNull());
    localStorage.clear();
  });

  it('is not shown on other days', async () => {
    const d = await seeded();
    renderApp('/', d);
    await card();
    expect(screen.queryByTestId('week-review')).toBeNull();
  });
});
