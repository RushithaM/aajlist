import { useDesktop, useLists, useStats, useToday } from '../data';
import { addDays, format, streak, toDate, weekOf } from '../dates';
import { Count, Empty, Icon, Status, TopBar } from '../ui';

export function Progress() {
  const day = useToday();
  const stats = useStats();
  const wide = useDesktop();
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
    const weeks = Array.from({ length: wide ? 30 : 16 }, (_, i) => weekOf(addDays(day, (i - (wide ? 29 : 15)) * 7)));
    const all = [...perDay.values()].reduce((a, b) => a + b, 0);
    const best = [...perDay.keys()].reduce((top, d) => Math.max(top, perDay.has(addDays(d, 1)) ? 0 : streak(new Set(perDay.keys()), d)), 0);
    const names = Array<number>(7).fill(0);
    for (const [d, n] of perDay) names[toDate(d).getDay()]! += n;
    const busiest = format(addDays('2027-01-03', names.indexOf(Math.max(...names))), { weekday: 'long' });
    const days = streak(new Set(perDay.keys()), day);
    return (
      <div className="stack progress">
        <section className="card pad">
          <h2 className="muted small-head">Tasks done this week</h2>
          <p className="big"><b><Count value={total} /></b><span>{change === 0 ? 'Same as this point last week' : `${Math.abs(change)} ${change > 0 ? 'more' : 'fewer'} than this point last week`}</span></p>
          <div className="bars" role="img" aria-label={`Tasks done each day: ${week.filter((d) => d <= day).map((d) => `${format(d, { weekday: 'long' })} ${perDay.get(d) ?? 0}`).join(', ')}`}>
            {week.map((d) => { const n = perDay.get(d) ?? 0; return (
              <div key={d} title={`${format(d, { weekday: 'long' })}: ${d > day ? 'not yet' : `${n} done`}`} className={d === day ? 'now' : undefined}>
                <span>{d > day ? '' : n}</span><i style={{ height: `${(n / top) * 138}px`, animationDelay: `${weekOf(day).indexOf(d) * 50}ms` }} /><small>{format(d, { weekday: 'short' })}</small></div>); })}
          </div>
        </section>
        <section className="card pad">
          <h2>By list</h2>
          {total === 0 ? <Empty><p>Finish a task and it will show here.</p></Empty>
            : byList.map((l) => <div key={l.id} className="meter"><p><span>{l.name}</span><b>{l.count} done</b></p><div><i style={{ width: `${(l.count / topList) * 100}%` }} /></div></div>)}
        </section>
        <section className="card pad heat">
          <div className="section-head"><h2>Your last {weeks.length} weeks</h2><span className="heat-key" aria-hidden="true">Less{[0, 1, 2, 3, 4].map((n) => <i key={n} data-level={n} />)}More</span></div>
          <div className="heat-grid" role="img" aria-label={`${count(weeks.flat())} tasks done in the last ${weeks.length} weeks`}>
            {weeks.map((days, w) => days.map((d) => { const n = perDay.get(d) ?? 0; return (
              <i key={d} title={d > day ? undefined : `${format(d, { weekday: 'long', day: 'numeric', month: 'long' })}: ${n} done`} data-level={d > day ? 'later' : n > 4 ? 4 : n > 2 ? 3 : n} style={{ animationDelay: `${w * 14}ms` }} />); }))}
          </div>
          <dl><div><dt>Done in total</dt><dd><Count value={all} /></dd></div><div><dt>Longest streak</dt><dd><Count value={best} /> {best === 1 ? 'day' : 'days'}</dd></div>
            <div><dt>Busiest day</dt><dd>{all ? busiest : '–'}</dd></div></dl>
        </section>
        <section className="streak"><Icon name="flame" size={36} />
          <div><strong>{days ? `${days}-day streak` : 'Start a streak'}</strong><p>{days ? 'At least one task done every day.' : 'Finish one task today to begin.'}</p></div></section>
      </div>
    );
  }
}
