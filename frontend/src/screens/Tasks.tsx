import { useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import type { Task } from '../api';
import { useDesktop, useLists, useTasks, useToday } from '../data';
import { glide } from '../motion';
import { QuickAdd, useKeys } from '../quick';
import { Empty, Icon, Status, TaskRow } from '../ui';
import { TaskDetail } from './TaskDetail';

const FILTERS = [['all', 'All'], ['today', 'Today'], ['upcoming', 'Upcoming'], ['done', 'Done']] as const;
const RECENT = 10;

/** On wide screens the open task sits beside the list. */
export function TasksSplit() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { search } = useLocation();
  const tasks = useTasks().data;
  const selected = id ?? tasks?.find((t) => !t.completedAt)?.id;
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
  return (
    <div className="split">
      <Tasks selected={selected} />
      <aside className="panel" aria-label="Task details">{selected ? <TaskDetail key={selected} taskId={selected} /> : <Empty><p>Add a task and its details will show here.</p></Empty>}</aside>
    </div>
  );
}

export function Tasks({ selected }: { selected?: string }) {
  const day = useToday();
  const tasks = useTasks();
  const lists = useLists();
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState('');
  const filter = params.get('show') ?? 'all';
  const list = lists.data?.find((l) => l.id === params.get('list'));
  const desktop = useDesktop();
  const q = query.trim().toLowerCase();

  let body;
  if (!tasks.data) body = <Status error={tasks.error} retry={() => tasks.refetch()} />;
  else {
    const found = tasks.data.filter((t) => (!list || t.listId === list.id) && (!q || `${t.title}\n${t.notes}`.toLowerCase().includes(q)));
    const open = found.filter((t) => !t.completedAt);
    const done = found.filter((t) => t.completedAt).sort((a, b) => b.completedAt!.localeCompare(a.completedAt!));
    const groups: Record<string, [string, Task[]]> = {
      overdue: ['Overdue', open.filter((t) => t.dueDate < day)],
      today: ['Today', open.filter((t) => t.dueDate === day)],
      upcoming: ['Upcoming', open.filter((t) => t.dueDate > day)],
      done: ['Done', filter === 'all' && !q ? done.slice(0, RECENT) : done],
    };
    const shown = (filter === 'all' ? ['overdue', 'today', 'upcoming', 'done'] : [filter]).filter((k) => groups[k]?.[1].length);
    body = shown.length ? shown.map((k) => (
      <section key={k}>
        <h2 className={k === 'overdue' ? 'group overdue' : 'group'}>{groups[k]![0]}</h2>
        <ul className="card rows">{groups[k]![1].map((t) =>
          <TaskRow key={t.id} task={t} today={day} selected={t.id === selected} list={lists.data?.find((l) => l.id === t.listId)} />)}</ul>
      </section>
    )) : <Empty><p>{q ? `Nothing matches “${query.trim()}”.` : filter === 'done' ? 'Finished tasks will show here.' : 'No tasks here. Tap the plus button to add one.'}</p></Empty>;
  }
  return (
    <div className="stack tasks">
      <h1 className="page-title">{list ? list.name : 'My tasks'}</h1>
      {desktop && <QuickAdd />}
      <label className="search"><Icon name="search" size={20} weight={2.2} />
        <input type="search" aria-label="Search tasks" placeholder="Search tasks" value={query} onChange={(e) => setQuery(e.target.value)} /></label>
      <div className="filters" role="group" aria-label="Filter tasks">
        {FILTERS.map(([value, label]) => (
          <button key={value} type="button" className="choice" aria-pressed={filter === value}
            onClick={() => glide(() => setParams((old) => { if (value === 'all') old.delete('show'); else old.set('show', value); return old; }, { replace: true }))}>{label}</button>))}
      </div>
      {body}
    </div>
  );
}
