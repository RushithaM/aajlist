import { useState } from 'react';
import { useSearchParams } from 'react-router';
import type { Task } from '../api';
import { useLists, useTasks, useToday } from '../data';
import { Empty, Icon, Status, TaskRow } from '../ui';

const FILTERS = [['all', 'All'], ['today', 'Today'], ['upcoming', 'Upcoming'], ['done', 'Done']] as const;
const RECENT = 10;

export function Tasks() {
  const day = useToday();
  const tasks = useTasks();
  const lists = useLists();
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState('');
  const filter = params.get('show') ?? 'all';
  const q = query.trim().toLowerCase();

  let body;
  if (!tasks.data) body = <Status error={tasks.error} retry={() => tasks.refetch()} />;
  else {
    const found = tasks.data.filter((t) => !q || `${t.title}\n${t.notes}`.toLowerCase().includes(q));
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
          <TaskRow key={t.id} task={t} today={day} list={lists.data?.find((l) => l.id === t.listId)} />)}</ul>
      </section>
    )) : <Empty><p>{q ? `Nothing matches “${query.trim()}”.` : filter === 'done' ? 'Finished tasks will show here.' : 'No tasks here. Tap the plus button to add one.'}</p></Empty>;
  }
  return (
    <div className="stack tasks">
      <h1 className="page-title">My tasks</h1>
      <label className="search"><Icon name="search" size={20} weight={2.2} />
        <input type="search" aria-label="Search tasks" placeholder="Search tasks" value={query} onChange={(e) => setQuery(e.target.value)} /></label>
      <div className="filters" role="group" aria-label="Filter tasks">
        {FILTERS.map(([value, label]) => (
          <button key={value} type="button" className="choice" aria-pressed={filter === value}
            onClick={() => setParams(value === 'all' ? {} : { show: value }, { replace: true })}>{label}</button>))}
      </div>
      {body}
    </div>
  );
}
