import { Link, NavLink, useLocation, useSearchParams } from 'react-router';
import { plural, useLists, useSummary, useToday } from './data';
import { Brand, Icon, Sprout } from './ui';

const PAGES = [['/', 'home', 'Home'], ['/tasks', 'tasks', 'Tasks'], ['/calendar', 'calendar', 'Calendar'], ['/progress', 'chart', 'Progress']] as const;

/** Replaces the bottom tabs on wide screens. */
export function Sidebar() {
  const lists = useLists().data;
  const { open, streak } = useSummary(useToday());
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const list = pathname.startsWith('/tasks') ? params.get('list') : null;
  const pill = <i className="side-pill" />;
  return (
    <div className="sidebar">
      <Link className="side-brand" to="/" viewTransition><Brand note="Aaj means today" /></Link>
      <nav aria-label="Main">{PAGES.map(([to, icon, label]) => {
        const active = (to === '/' ? pathname === '/' : pathname.startsWith(to) || (to === '/tasks' && pathname === '/new')) && !list;
        return <NavLink key={to} to={to} end={to === '/'} viewTransition className={active ? 'active' : undefined} aria-current={active ? 'page' : undefined}>
          {active && pill}<Icon name={icon} size={21} /><span className="grow">{label}</span>{to === '/tasks' && <small>{open.length || ''}</small>}</NavLink>;
      })}</nav>
      <nav className="side-lists" aria-label="Lists">
        <p>Lists</p>
        {lists?.map((l) => (
          <Link key={l.id} to={`/tasks?list=${l.id}`} viewTransition className={list === l.id ? 'active' : undefined} aria-current={list === l.id ? 'page' : undefined}>
            {list === l.id && pill}<i className={`dot list-${l.color}`} /><span className="grow">{l.name}</span><small>{open.filter((t) => t.listId === l.id).length || ''}</small></Link>))}
        <NavLink to="/lists" viewTransition>{({ isActive }) => <>{isActive && pill}<Icon name="list" size={21} /><span className="grow">All lists</span></>}</NavLink>
      </nav>
      <div className="side-streak">
        <Sprout />
        <strong>{streak ? `${plural(streak, 'day')} in a row` : 'Start a streak'}</strong>
        <p>Finish one task a day to keep your streak growing.</p>
        <Link className="button small" to="/progress" viewTransition>See progress <Icon name="arrow" size={18} weight={2} /></Link>
      </div>
    </div>
  );
}
