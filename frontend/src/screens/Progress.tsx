import { plural, useDesktop, useLists, useStats, useSummary, useToday } from '../data';
import { addDays, format, toDate, weekOf, type Day } from '../dates';
import { Count, Empty, Head, Meter, Sprout, Stat, Status, WeekBars } from '../ui';

export function Progress() {
  const day = useToday();
  const stats = useStats();
  const lists = useLists();
  return (
    <div className="page progress-page">
      <Head title="Your progress" sub="A look at the week so far." back="/" />
      {stats.data && lists.data ? <Body day={day} /> : <Status error={stats.error ?? lists.error} retry={() => { stats.refetch(); lists.refetch(); }} />}
    </div>
  );
}

function Body({ day }: { day: Day }) {
  const stats = useStats(), lists = useLists();
  const wide = useDesktop();
  const s = useSummary(day);
  const byList = lists.data!.map((l) => ({ ...l, count: stats.data!.filter((x) => x.listId === l.id && s.week.includes(x.day)).reduce((n, x) => n + x.count, 0) }))
    .filter((l) => l.count).sort((a, b) => b.count - a.count);
  const top = byList[0];
  const weeks = Array.from({ length: wide ? 30 : 16 }, (_, i) => weekOf(addDays(day, (i - (wide ? 29 : 15)) * 7)));
  const compared = `${s.change === 0 ? 'Same as' : `${Math.abs(s.change)} ${s.change > 0 ? 'more' : 'fewer'} than`} this point last week`;
  const days = <><Count value={s.streak} /> {s.streak === 1 ? 'day' : 'days'}</>;
  return (
    <>
      {wide ? <div className="stats">
        <Stat icon="check" tone="sage" label="This week" value={<Count value={s.weekTotal} />} note={compared.replace('this point ', '')} />
        <Stat icon="flame" tone="sand" label="Streak" value={days} note={s.best ? `Best is ${plural(s.best, 'day')}` : 'Starts with one task'} />
        <Stat icon="chart" tone="sky" label="Done in total" value={<Count value={s.total} />} note={s.first ? `Since ${format(s.first, { month: 'long' })}` : 'Nothing yet'} />
        <Stat icon="calendar" tone="rose" label="Busiest day" value={s.busiest ? format(s.busiest, { weekday: 'long' }) : 'None yet'} note="Most tasks done" />
      </div> : <div className="stats">
        <Stat small icon="check" tone="sage" label="This week" value={<Count value={s.weekTotal} />} />
        <Stat small icon="flame" tone="sand" label="Streak" value={days} />
        <Stat small icon="chart" tone="sky" label="In total" value={<Count value={s.total} />} />
      </div>}
      <div className="progress-main">
        <section className="card"><h2>Tasks done this week</h2><p className="muted">{compared}</p><WeekBars summary={s} day={day} /></section>
        <section className="card by-list"><h2>By list</h2>
          {top ? byList.map((l) => <div key={l.id} className={`list-${l.color}`}><p><span><i className="dot" />{l.name}</span><small>{l.count} done</small></p><Meter value={l.count / top.count} /></div>)
            : <Empty><p>Finish a task and it will show here.</p></Empty>}
          {wide && top && <p className="aside">{top.name} took up {Math.round((top.count / s.weekTotal) * 100)}% of your week.</p>}</section>
      </div>
      {!wide && <section className="streak"><Sprout /><div><strong>{s.streak ? `${s.streak}-day streak` : 'Start a streak'}</strong><p>{s.streak ? 'At least one task done every day.' : 'Finish one task today to begin.'}</p></div></section>}
      <section className="card heat">
        <div className="section-head"><h2>Your last {weeks.length} weeks</h2><span className="heat-key" aria-hidden="true">Less{[0, 1, 2, 3].map((n) => <i key={n} data-level={n} />)}More</span></div>
        <div className="heat-grid" role="img" aria-label={`${s.sum(weeks.flat())} tasks done in the last ${weeks.length} weeks`}>
          {weeks.map((week, w) => week.map((d) => { const n = s.perDay.get(d) ?? 0; return (
            <i key={d} title={d > day ? undefined : `${toDate(d).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}: ${n} done`} data-level={d > day ? 'later' : Math.min(3, n)} style={{ animationDelay: `${w * 14}ms` }} />); }))}
        </div>
      </section>
    </>
  );
}
