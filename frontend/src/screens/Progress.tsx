import { useLists, useStats, useToday } from '../data';
import { addDays, format, streak, weekOf } from '../dates';
import { Empty, Icon, Status, TopBar } from '../ui';

export function Progress() {
  const day = useToday();
  const stats = useStats();
  const lists = useLists();
  return <><TopBar title="Your progress" fallback="/" />{stats.data && lists.data ? body() : <Status error={stats.error ?? lists.error} retry={() => { stats.refetch(); lists.refetch(); }} />}</>;

  function body() {
    const perDay = new Map<string, number>();
    for (const s of stats.data!) perDay.set(s.day, (perDay.get(s.day) ?? 0) + s.count);
    const week = weekOf(day);
    const count = (days: string[]) => days.reduce((n, d) => n + (perDay.get(d) ?? 0), 0);
    const total = count(week);
    // Compared with the same number of days, so Monday is not measured against a whole week.
    const change = total - count(week.filter((d) => d <= day).map((d) => addDays(d, -7)));
    const top = Math.max(1, ...week.map((d) => perDay.get(d) ?? 0));
    const byList = lists.data!.map((l) => ({ ...l, count: stats.data!.filter((s) => s.listId === l.id && week.includes(s.day)).reduce((n, s) => n + s.count, 0) }));
    const topList = Math.max(1, ...byList.map((l) => l.count));
    const days = streak(new Set(perDay.keys()), day);
    return (
      <div className="stack progress">
        <section className="card pad">
          <h2 className="muted small-head">Tasks done this week</h2>
          <p className="big"><b>{total}</b><span>{change === 0 ? 'Same as this point last week' : `${Math.abs(change)} ${change > 0 ? 'more' : 'fewer'} than this point last week`}</span></p>
          <div className="bars" role="img" aria-label={`Tasks done each day: ${week.filter((d) => d <= day).map((d) => `${format(d, { weekday: 'long' })} ${perDay.get(d) ?? 0}`).join(', ')}`}>
            {week.map((d) => { const n = perDay.get(d) ?? 0; return (
              <div key={d} title={`${format(d, { weekday: 'long' })}: ${d > day ? 'not yet' : `${n} done`}`} className={d === day ? 'now' : undefined}>
                <span>{d > day ? '' : n}</span><i style={{ height: `${(n / top) * 138}px` }} /><small>{format(d, { weekday: 'short' })}</small></div>); })}
          </div>
        </section>
        <section className="card pad">
          <h2>By list</h2>
          {total === 0 ? <Empty><p>Finish a task and it will show here.</p></Empty>
            : byList.map((l) => <div key={l.id} className="meter"><p><span>{l.name}</span><b>{l.count} done</b></p><div><i style={{ width: `${(l.count / topList) * 100}%` }} /></div></div>)}
        </section>
        <section className="streak"><Icon name="flame" size={36} />
          <div><strong>{days ? `${days}-day streak` : 'Start a streak'}</strong><p>{days ? 'At least one task done every day.' : 'Finish one task today to begin.'}</p></div></section>
      </div>
    );
  }
}
