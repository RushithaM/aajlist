import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import type { Task } from '../api';
import { plural, useDesktop, useLists, useSummary, useTasks, useToday } from '../data';
import { addDays } from '../dates';
import { glide } from '../motion';
import { useKeys } from '../quick';
import { Empty, Head, Icon, Status, TaskRow } from '../ui';
import { TaskDetail } from './TaskDetail';

const FILTERS = [['all', 'All'], ['today', 'Today'], ['upcoming', 'Upcoming'], ['done', 'Done']] as const;
const RECENT = 10;
/** Long groups open a part at a time. */
const PART = 20;

/** On wide screens the open task sits beside the list. */
export function TasksSplit() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { search } = useLocation();
  const day = useToday();
  const tasks = useTasks().data;
  const open = tasks?.filter((t) => !t.completedAt);
  const selected = id ?? (open?.find((t) => t.dueDate === day) ?? open?.[0])?.id;
  const move = (by: number) => {
    const ids = [...document.querySelectorAll<HTMLElement>('.tasks [data-row]')].map((el) => el.dataset.row!);
    const next = ids[Math.max(0, Math.min(ids.length - 1, ids.indexOf(selected ?? '') + by))];
    if (!next) return;
    navigate(`/tasks/${next}${search}`, { replace: true });
    document.querySelector(`[data-row="${next}"]`)?.scrollIntoView({ block: 'nearest' });
  };
  useKeys({
    j: () => move(1), arrowdown: () => move(1), k: () => move(-1), arrowup: () => move(-1),
    x: () => document.querySelector<HTMLElement>(`[data-row="${selected}"] .check`)?.click(),
  });
  return <Tasks selected={selected} panel={<aside className="card panel" aria-label="Task details">{selected ? <TaskDetail key={selected} taskId={selected} /> : <Empty><p>Add a task and its details will show here.</p></Empty>}</aside>} />;
}

export function Tasks({ selected, panel }: { selected?: string; panel?: React.ReactNode }) {
  const day = useToday();
  const tasks = useTasks();
  const lists = useLists();
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState<string | null>(null);
  const filter = params.get('show') ?? 'all';
  const view = `${filter} ${params.get('list')} ${query}`;
  const [more, setMore] = useState({ view, extra: 0 });
  const limit = PART + (more.view === view ? more.extra : 0);
  const list = lists.data?.find((l) => l.id === params.get('list'));
  const desktop = useDesktop();
  const s = useSummary(day);
  const q = query?.trim().toLowerCase();

  let body;
  if (!tasks.data) body = <Status error={tasks.error} retry={() => tasks.refetch()} />;
  else {
    const found = tasks.data.filter((t) => (!list || t.listId === list.id) && (!q || `${t.title}\n${t.notes}`.toLowerCase().includes(q)));
    const open = found.filter((t) => !t.completedAt);
    const done = found.filter((t) => t.completedAt).sort((a, b) => b.completedAt!.localeCompare(a.completedAt!));
    const tomorrow = addDays(day, 1);
    const earlier = done.filter((t) => t.dueDate !== day);
    const groups: Record<string, [string, Task[]]> = {
      overdue: ['Overdue', open.filter((t) => t.dueDate < day)],
      today: ['Today', found.filter((t) => t.dueDate === day).sort((a, b) => Number(!!a.completedAt) - Number(!!b.completedAt))],
      tomorrow: ['Tomorrow', open.filter((t) => t.dueDate === tomorrow)],
      later: ['Later', open.filter((t) => t.dueDate > tomorrow)],
      earlier: ['Done', q ? earlier : earlier.slice(0, RECENT)],
      done: ['Done', done],
    };
    const shown = (filter === 'all' ? ['overdue', 'today', 'tomorrow', 'later', 'earlier'] : filter === 'upcoming' ? ['tomorrow', 'later'] : [filter]).filter((k) => groups[k]?.[1].length);
    body = shown.length ? shown.map((k) => (
      <section key={k}>
        <div className="group"><h2 className={k === 'overdue' ? 'overdue' : undefined}>{groups[k]![0]}</h2><span>{plural(groups[k]![1].length, 'task')}</span></div>
        <ul className="card rows">{groups[k]![1].slice(0, limit).map((t) =>
          <TaskRow key={t.id} task={t} today={day} tag={desktop} selected={t.id === selected} list={lists.data?.find((l) => l.id === t.listId)} />)}</ul>
        {groups[k]![1].length > limit && <button type="button" className="button small quiet show-more" onClick={() => setMore({ view, extra: limit - PART + 50 })}>Show more</button>}
      </section>
    )) : <Empty><p>{q ? `Nothing matches “${query!.trim()}”.` : filter === 'done' ? 'Finished tasks will show here.' : filter === 'overdue' ? 'Nothing is overdue.' : 'No tasks here yet.'}</p></Empty>;
  }
  const pick = (value: string) => glide(() => setParams((old) => { if (value === 'all') old.delete('show'); else old.set('show', value); return old; }, { replace: true }));
  return (
    <div className="page tasks-page">
      <Head title={list ? list.name : 'My tasks'} sub={list ? `${s.open.filter((t) => t.listId === list.id).length} to do` : `${s.open.length} to do, ${s.done} done today`}>
        <Link className="icon-button" to="/lists" aria-label="Lists"><Icon name="list" size={20} /></Link>
        <button type="button" className="icon-button" aria-label="Search tasks" aria-expanded={query !== null} onClick={() => setQuery(query === null ? '' : null)}><Icon name={query === null ? 'search' : 'close'} size={20} /></button>
      </Head>
      {query !== null && !desktop && <label className="search"><Icon name="search" size={19} />
        <input type="search" autoFocus aria-label="Search tasks" placeholder="Search tasks" value={query} onChange={(e) => setQuery(e.target.value)} /></label>}
      <div className="filter-bar">
        <div className="choices" role="group" aria-label="Filter tasks">
          {FILTERS.map(([value, label]) => <button key={value} type="button" className="choice" aria-pressed={filter === value} onClick={() => pick(value)}>{label}</button>)}
        </div>
        {desktop && <Link className="button small" to="/new"><Icon name="plus" size={19} weight={2} />New task</Link>}
      </div>
      {panel ? <div className="split"><div className="tasks">{body}</div>{panel}</div> : <div className="tasks">{body}</div>}
    </div>
  );
}
