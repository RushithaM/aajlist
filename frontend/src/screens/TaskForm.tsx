import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { ApiError, type List, type Priority, type Routine, type Task } from '../api';
import { useDesktop, useLists, useRoomy, useRoutines, useSaveRoutine, useSaveTask, useStopRoutine, useTask, useToday } from '../data';
import { addDays, dayLabel, earlier, format, timeLabel, toDate, type Day } from '../dates';
import { saved } from '../device';
import { repeatLabel, type Repeat } from '../parse';
import { addedMessage, Found, useParsed } from '../quick';
import { Confirm, Icon, Sheet, Status, Switch, toast, TopBar, useBack } from '../ui';
import { Tasks, TasksSplit } from './Tasks';

const PRIORITIES: { value: Priority; label: string }[] = [{ value: 'low', label: 'Low' }, { value: 'medium', label: 'Medium' }, { value: 'high', label: 'High' }];
const isDay = (d: string | null): d is Day => !!d && /^\d{4}-\d\d-\d\d$/.test(d);

/** What is typed in a new task is kept until it is saved, so closing the form by mistake loses nothing. */
const DRAFT = 'draft-task';
type Draft = { title: string; notes: string };
const draft = {
  get(): Draft | null { try { return JSON.parse(sessionStorage.getItem(DRAFT) ?? 'null'); } catch { return null; } },
  set(d: Draft | null) { try { if (d && (d.title || d.notes)) sessionStorage.setItem(DRAFT, JSON.stringify(d)); else sessionStorage.removeItem(DRAFT); } catch { /* keep going */ } },
};

export function NewTask() {
  const lists = useLists();
  const [params] = useSearchParams();
  const date = params.get('date');
  return <Page title="New task" fallback="/tasks">
    {() => (lists.data ? <Form lists={lists.data} date={isDay(date) ? date : undefined} listId={params.get('list') ?? undefined} /> : <Status error={lists.error} retry={() => lists.refetch()} />)}
  </Page>;
}
export function EditTask() {
  const id = useParams().id!;
  const lists = useLists();
  const routines = useRoutines();
  const { task, error } = useTask(id);
  const routine = task?.routineId ? routines.data?.find((r) => r.id === task.routineId) : undefined;
  const ready = lists.data && task && (!task.routineId || routines.data);
  return <Page title="Edit task" fallback={`/tasks/${id}`}>
    {(changed) => (ready ? <Form lists={lists.data!} task={task} routine={routine} onChanged={changed} /> : <Status error={lists.error ?? error ?? routines.error} />)}
  </Page>;
}
/** A page of its own on phones, and a window over the tasks on computers. */
function Page({ title, fallback, children }: { title: string; fallback: string; children: (changed: (on: boolean) => void) => ReactNode }) {
  const desktop = useDesktop();
  const roomy = useRoomy();
  const back = useBack(fallback);
  const changed = useRef(false);
  const [asking, ask] = useState(false);
  const leave = () => { if (changed.current) ask(true); return !changed.current; };
  const form = children((on) => { changed.current = on; });
  const confirm = <Confirm open={asking} title="Leave without saving?" action="Leave" onClose={() => ask(false)} onConfirm={() => { changed.current = false; ask(false); back(); }}><p>Your changes to this task will be lost.</p></Confirm>;
  if (!desktop) return <><TopBar title={title} fallback={fallback} icon="close" onLeave={leave} />{form}{confirm}</>;
  return <>{roomy ? <TasksSplit /> : <Tasks />}<Sheet title={title} onClose={back} onLeave={leave}>{form}</Sheet>{confirm}</>;
}

const REPEATS = [['none', 'Never'], ['daily', 'Every day'], ['work', 'Monday to Friday'], ['days', 'Chosen days'], ['month', 'Every month']] as const;
type RepeatKind = (typeof REPEATS)[number][0];
const kindOf = (r?: { freq: string; days: number[] } | null): RepeatKind => (!r ? 'none' : r.freq === 'month' ? 'month' : r.days.length === 7 ? 'daily' : [...r.days].sort().join() === '1,2,3,4,5' ? 'work' : 'days');
const weekdayOf = (d: Day) => toDate(d).getDay() || 7;
const firstNumber = (title: string) => title.match(/\d+/)?.[0];

function Form({ lists, task, routine, date, listId: wanted, onChanged }: { lists: List[]; task?: Task; routine?: Routine; date?: Day; listId?: string; onChanged?: (on: boolean) => void }) {
  const day = useToday();
  const back = useBack('/tasks');
  const save = useSaveTask(), saveRoutine = useSaveRoutine(), stop = useStopRoutine();
  const picker = useRef<HTMLInputElement>(null);
  const kept = useMemo(() => (task ? null : draft.get()), [task]);
  const [restored, setRestored] = useState(!!kept);
  const [title, setTitle] = useState(task?.title ?? kept?.title ?? '');
  const [notes, setNotes] = useState(task?.notes ?? kept?.notes ?? '');
  // For a new task these stay empty until they are chosen by hand, so the sentence in the title can fill them.
  const [pickedDate, setDate] = useState<Day | undefined>(task?.dueDate ?? date);
  const [pickedTime, setTime] = useState<string | null | undefined>(task ? task.dueTime : undefined);
  const [pickedPriority, setPriority] = useState<Priority | undefined>(task?.priority);
  const [pickedList, setList] = useState<string | undefined>(task?.listId ?? lists.find((l) => l.id === wanted)?.id);
  const [remind, setRemind] = useState(task?.remind ?? true);
  const [scope, setScope] = useState<'one' | 'later'>('one');
  const [kind, setKind] = useState<RepeatKind | undefined>(task ? kindOf(routine) : undefined);
  const [days, setDays] = useState<number[]>(routine?.days ?? []);
  const [ends, setEnds] = useState<Day | null | undefined>(routine ? routine.ends : undefined);
  const [counts, setCounts] = useState(routine?.countFrom != null);
  const [error, setError] = useState<{ message: string; field?: string } | null>(null);

  const { parsed, takeBack } = useParsed(task ? '' : title, lists, day);
  const dueDate = pickedDate ?? parsed.dueDate ?? day;
  const dueTime = pickedTime === undefined ? parsed.dueTime ?? null : pickedTime;
  const priority = pickedPriority ?? parsed.priority ?? 'medium';
  const listId = pickedList ?? parsed.listId ?? lists.find((l) => l.id === saved.get('last-list'))?.id ?? lists[0]?.id ?? '';
  const repeats = kind ?? kindOf(parsed.repeat);
  const chosenDays = days.length ? days : parsed.repeat?.days.length ? parsed.repeat.days : [weekdayOf(dueDate)];
  const until = ends === undefined ? parsed.repeat?.ends ?? null : ends;
  const repeat: Repeat | null = repeats === 'none' ? null : { freq: repeats === 'month' ? 'month' : 'week', ends: until,
    days: repeats === 'daily' ? [1, 2, 3, 4, 5, 6, 7] : repeats === 'work' ? [1, 2, 3, 4, 5] : repeats === 'days' ? chosenDays : [] };
  const name = (task ? title : parsed.title).trim();
  const number = firstNumber(name);
  const editsRepeat = !task || !task.routineId || scope === 'later';

  useEffect(() => { if (!task) draft.set({ title, notes }); }, [task, title, notes]);
  useEffect(() => { onChanged?.(!!task && (title !== task.title || notes !== task.notes || dueDate !== task.dueDate || dueTime !== task.dueTime || priority !== task.priority || listId !== task.listId || remind !== task.remind)); });

  const tomorrow = addDays(day, 1);
  const custom = dueDate !== day && dueDate !== tomorrow;
  const moment = new Date(`${dueDate}T${dueTime ?? '08:00'}`).getTime() - (dueTime ? 600_000 : 0);
  const tooLate = moment < Date.now();
  const passed = dueTime ? new Date(`${dueDate}T${dueTime}`).getTime() < Date.now() : dueDate < day;
  const addTime = () => {
    const h = new Date().getHours() + 1;
    if (h > 23 && dueDate === day) setDate(tomorrow);
    setTime(`${String(h > 23 ? 9 : h).padStart(2, '0')}:00`);
  };
  const close = () => { draft.set(null); back(); };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name) return setError({ message: title.trim() ? 'Add a few words to say what the task is.' : 'Give the task a name.', field: 'title' });
    setError(null);
    saved.set('last-list', listId);
    const fields = { title: name.slice(0, 200), notes, dueTime, priority, listId, remind };
    const done = (message: string) => () => { onChanged?.(false); draft.set(null); toast(message); back(); };
    const onError = (err: Error) => setError({ message: err.message, field: (err as ApiError).field });
    if (repeat && editsRepeat) {
      const counting = counts && number !== undefined;
      saveRoutine.mutate({ ...fields, title: counting ? fields.title.replace(number, '{n}') : fields.title, starts: task?.routineId ? task.occurrence! : dueDate,
        id: task?.routineId ?? undefined, replaces: task && !task.routineId ? task.id : undefined, repeat: { ...repeat, countFrom: counting ? Number(number) : null } },
      { onSuccess: done(task ? 'Saved for this day and later' : addedMessage(dueDate, day, repeatLabel(repeat, day))), onError });
      return;
    }
    // "Never" for later days ends the routine after this one.
    if (task?.routineId && scope === 'later' && !repeat) {
      stop.mutate({ id: task.routineId, from: addDays(task.occurrence!, 1) }, { onSuccess: () => save.mutate({ id: task.id, ...fields }, { onSuccess: done('This task no longer repeats'), onError }) });
      return;
    }
    // Only what was changed here is sent, so news from another device is not overwritten.
    const all = { ...fields, dueDate };
    const body = task ? Object.fromEntries(Object.entries(all).filter(([k, v]) => v !== task[k as keyof typeof all])) : all;
    if (task && !Object.keys(body).length) { onChanged?.(false); return back(); }
    save.mutate({ id: task?.id, ...body }, { onSuccess: done(task ? 'Changes saved' : addedMessage(dueDate, day)), onError });
  };
  const pending = save.isPending || saveRoutine.isPending;
  return (
    <form className="task-form" onSubmit={submit} noValidate>
      <div className="field"><label htmlFor="task-title">Task</label>
        <input id="task-title" className="input" placeholder={task ? 'What do you need to do?' : 'Call mom tomorrow 6pm'} value={title} maxLength={250} autoFocus={!task} data-first
          aria-invalid={error?.field === 'title' || undefined} aria-describedby={error ? 'form-error' : undefined}
          onChange={(e) => { setTitle(e.target.value); setError(null); setRestored(false); }} />
        {!task && <Found parsed={parsed} onTakeBack={takeBack} title />}
        {restored && <p className="hint">Picked up where you left off. <button type="button" onClick={() => { setTitle(''); setNotes(''); setRestored(false); }}>Start again</button></p>}</div>
      {task?.routineId && <section><h3>Change</h3><div className="choices" role="group" aria-label="Change">
        <button type="button" className="choice" aria-pressed={scope === 'one'} onClick={() => setScope('one')}>Only this day</button>
        <button type="button" className="choice" aria-pressed={scope === 'later'} onClick={() => { setScope('later'); setDate(task.occurrence!); }}>This and all later days</button></div></section>}
      {(!task?.routineId || scope === 'one') && <section>
        <h3>{repeat && !task ? 'Starts' : 'Date'}</h3>
        <div className="choices" role="group" aria-label="Date">
          <button type="button" className="choice" aria-pressed={dueDate === day} onClick={() => setDate(day)}>Today</button>
          <button type="button" className="choice" aria-pressed={dueDate === tomorrow} onClick={() => setDate(tomorrow)}>Tomorrow</button>
          <label className={custom ? 'choice picked' : 'choice'}>{custom ? dayLabel(dueDate, day) : 'Pick a date'}
            <input ref={picker} type="date" aria-label="Pick a date" value={dueDate} required
              onClick={() => { try { picker.current?.showPicker(); } catch { /* the browser opens it itself */ } }}
              onChange={(e) => e.target.value && setDate(e.target.value)} /></label>
        </div>
        {passed && <p className="hint warn">{dueDate < day ? 'That day has passed, so this will show as overdue.' : 'That time has already passed today.'}</p>}
      </section>}
      <div className="card time-card">
        <div><span className="tile sage"><Icon name="clock" size={20} /></span>
          {dueTime === null
            ? <><span className="grow"><strong>Any time</strong><small>Adding a time is optional</small></span><button type="button" className="button small tint" onClick={addTime}>Add time</button></>
            : <><span className="grow"><input type="time" aria-label="Time" value={dueTime} onChange={(e) => e.target.value && setTime(e.target.value)} /><small>{!remind ? 'No reminder' : tooLate ? 'Too late for a reminder' : `Reminder at ${timeLabel(earlier(dueTime))}`}</small></span>
              <button type="button" className="button small tint" aria-label="Remove time" onClick={() => setTime(null)}>Remove</button></>}</div>
        <div><span className="tile sand"><Icon name="bell" size={20} /></span><span className="grow"><strong>Remind me</strong><small>{tooLate && !repeat ? (dueTime || dueDate < day ? 'The reminder time has passed' : 'Add a time to get a reminder') : dueTime ? '10 minutes before' : 'At 8:00 AM that day'}</small></span>
          <Switch label="Reminder" on={remind && (!tooLate || !!repeat)} disabled={tooLate && !repeat} onChange={setRemind} /></div>
        {editsRepeat && <label><span className="tile sky"><Icon name="repeat" size={20} /></span><span className="grow"><strong>Repeat</strong></span>
          <select aria-label="Repeat" value={repeats} onChange={(e) => setKind(e.target.value as RepeatKind)}>{REPEATS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select><Icon name="down" size={18} /></label>}
        {editsRepeat && repeat && <div className="repeat-more">
          {repeats === 'days' && <div className="day-picks" role="group" aria-label="Days">{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((label, i) => { const on = chosenDays.includes(i + 1); return (
            <button key={label} type="button" aria-pressed={on} aria-label={label} onClick={() => { const next = on ? chosenDays.filter((d) => d !== i + 1) : [...chosenDays, i + 1]; if (next.length) setDays(next); }}>{label}</button>); })}</div>}
          <div><span className="grow">{until ? 'Until' : 'No end date'}</span>{until ? <><input type="date" aria-label="Repeat until" value={until} min={dueDate} onChange={(e) => e.target.value && setEnds(e.target.value)} /><button type="button" className="button small tint" onClick={() => setEnds(null)}>Remove</button></>
            : <button type="button" className="button small tint" onClick={() => setEnds(`${dueDate.slice(0, 4)}-12-31`)}>Add end date</button>}</div>
          {number !== undefined && <div><span className="grow">Count up each time<small>{counts ? [0, 1, 2].map((i) => name.replace(number, String(Number(number) + i))).join(', ') : `“${name}” every time`}</small></span><Switch label="Count up each time" on={counts} onChange={setCounts} /></div>}
          {repeats === 'month' && <p>On day {Number(dueDate.slice(8))} of every month, starting {format(dueDate, { day: 'numeric', month: 'long' })}.</p>}
        </div>}
      </div>
      <label className="field">Notes
        <textarea className="input" placeholder="Anything to remember?" rows={2} maxLength={5000} value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
      <section><h3>Priority</h3><div className="priorities" role="group" aria-label="Priority">{PRIORITIES.map((p) => (
        <button key={p.value} type="button" className={`tone-${p.value}`} aria-pressed={p.value === priority} onClick={() => setPriority(p.value)}>{p.label}</button>))}</div></section>
      <section><h3>List</h3><div className="choices list-choices" role="group" aria-label="List">{lists.map((l) => (
        <button key={l.id} type="button" className="choice" aria-pressed={l.id === listId} onClick={() => setList(l.id)}><i className={`dot list-${l.color}`} /><span>{l.name}</span></button>))}</div></section>
      <div className="foot">
        {error && <p className="form-error" id="form-error" role="alert">{error.message}</p>}
        <button type="button" className="button line-button cancel" onClick={close}>Cancel</button>
        <button className="button" disabled={pending}>{pending ? 'Saving…' : task ? 'Save changes' : 'Add task'}</button>
      </div>
    </form>
  );
}
