import { Link, NavLink, useSearchParams, useLocation } from 'react-router';
import { useLists, useTasks } from './data';
import { switchTheme } from './device';
import { MOD } from './quick';
import { Avatar, Brand, Icon } from './ui';

const PAGES = [['/', 'home', 'Home'], ['/tasks', 'tasks', 'Tasks'], ['/calendar', 'calendar', 'Calendar'], ['/progress', 'chart', 'Progress']] as const;

/** Replaces the bottom tabs on wide screens. */
export function Sidebar({ name, onSearch }: { name: string; onSearch: () => void }) {
  const lists = useLists().data;
  const open = useTasks().data?.filter((t) => !t.completedAt);
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const list = pathname.startsWith('/tasks') ? params.get('list') : null;
  const pill = <i className="side-pill" />;
  return (
    <div className="sidebar">
      <div className="side-top"><Link to="/" viewTransition><Brand /></Link>
        <button type="button" className="icon-button theme-button" aria-label="Switch between light and dark" onClick={(e) => switchTheme(e.currentTarget)}><Icon name="moon" size={20} /><Icon name="sun" size={20} /></button></div>
      <button type="button" className="side-search" onClick={onSearch}><Icon name="search" size={18} weight={2.2} /><span className="grow">Search or add</span><kbd>{MOD}K</kbd></button>
      <nav aria-label="Main">{PAGES.map(([to, icon, label]) => (
        <NavLink key={to} to={to} end={to === '/'} viewTransition className={({ isActive }) => (isActive && !list ? 'active' : undefined)}>
          {({ isActive }) => <>{isActive && !list && pill}<Icon name={icon} /><span className="grow">{label}</span></>}</NavLink>))}</nav>
      <nav className="side-lists" aria-label="Lists">
        <p>Lists<Link to="/lists" viewTransition>Edit</Link></p>
        {lists?.map((l) => (
          <Link key={l.id} to={`/tasks?list=${l.id}`} viewTransition className={list === l.id ? 'active' : undefined} aria-current={list === l.id ? 'page' : undefined}>
            {list === l.id && pill}<span className={`swatch list-${l.color}`} /><span className="grow">{l.name}</span><small>{open?.filter((t) => t.listId === l.id).length || ''}</small></Link>))}
      </nav>
      <NavLink className="side-profile" to="/profile" viewTransition><Avatar name={name} /><span>{name}</span></NavLink>
    </div>
  );
}
