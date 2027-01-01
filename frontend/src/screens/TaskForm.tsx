import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { ApiError, type List, type Priority, type Task } from '../api';
import { useDesktop, useLists, useRoomy, useSaveTask, useTask, useToday } from '../data';
import { addDays, dayLabel, earlier, timeLabel } from '../dates';
import { saved } from '../device';
import { Icon, Sheet, Status, Switch, TopBar, useBack } from '../ui';
import { Tasks, TasksSplit } from './Tasks';

const PRIORITIES: { value: Priority; label: string }[] = [{ value: 'low', label: 'Low' }, { value: 'medium', label: 'Medium' }, { value: 'high', label: 'High' }];
const nextHour = () => `${String(Math.min(new Date().getHours() + 1, 23)).padStart(2, '0')}:00`;

export function NewTask() {
  const lists = useLists();
  const [params] = useSearchParams();
  const date = params.get('date');
  return <Page title="New task" fallback="/tasks">
    {lists.data ? <Form lists={lists.data} date={date && /^\d{4}-\d\d-\d\d$/.test(date) ? date : undefined} /> : <Status error={lists.error} retry={() => lists.refetch()} />}
  </Page>;
}
export function EditTask() {
  const id = useParams().id!;
  const lists = useLists();
  const { task, error } = useTask(id);
  return <Page title="Edit task" fallback={`/tasks/${id}`}>
    {lists.data && task ? <Form lists={lists.data} task={task} /> : <Status error={lists.error ?? error} />}
  </Page>;
}
/** A page of its own on phones, and a window over the tasks on computers. */
function Page({ title, fallback, children }: { title: string; fallback: string; children: ReactNode }) {
  const desktop = useDesktop();
  const roomy = useRoomy();
  const back = useBack(fallback);
  if (!desktop) return <><TopBar title={title} fallback={fallback} icon="close" />{children}</>;
  return <>{roomy ? <TasksSplit /> : <Tasks />}<Sheet title={title} onClose={back}>{children}</Sheet></>;
}

function Form({ lists, task, date }: { lists: List[]; task?: Task; date?: string }) {
  const day = useToday();
  const navigate = useNavigate();
  const back = useBack('/tasks');
  const save = useSaveTask();
  const picker = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState(task?.title ?? '');
  const [notes, setNotes] = useState(task?.notes ?? '');
  const [dueDate, setDueDate] = useState(task?.dueDate ?? date ?? day);
  const [dueTime, setDueTime] = useState<string | null>(task?.dueTime ?? null);
  const [priority, setPriority] = useState<Priority>(task?.priority ?? 'medium');
  const [listId, setListId] = useState(task?.listId ?? lists.find((l) => l.id === saved.get('last-list'))?.id ?? lists[0]?.id ?? '');
  const [remind, setRemind] = useState(task?.remind ?? true);
  const [error, setError] = useState<{ message: string; field?: string } | null>(null);

  const tomorrow = addDays(day, 1);
  const custom = dueDate !== day && dueDate !== tomorrow;
  // Without a time the reminder comes at 8:00, which may already have passed.
  const tooLate = !dueTime && (dueDate < day || (dueDate === day && new Date().getHours() >= 8));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return setError({ message: 'Give the task a name.', field: 'title' });
    setError(null);
    saved.set('last-list', listId);
    save.mutate({ id: task?.id, title: title.trim(), notes, dueDate, dueTime, priority, listId, remind }, {
      onSuccess: () => (task ? back() : navigate('/tasks', { replace: true })),
      onError: (err) => setError({ message: err.message, field: (err as ApiError).field }),
    });
  };
  return (
    <form className="task-form" onSubmit={submit} noValidate>
      <label className="field">Task
        <input className="input" placeholder="What do you need to do?" value={title} maxLength={200} autoFocus={!task} data-first
          aria-invalid={error?.field === 'title' || undefined} aria-describedby={error ? 'form-error' : undefined}
          onChange={(e) => { setTitle(e.target.value); setError(null); }} /></label>
      <label className="field">Notes
        <textarea className="input" placeholder="Anything to remember?" rows={2} maxLength={5000} value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
      <section>
        <h3>Date</h3>
        <div className="choices" role="group" aria-label="Date">
          <button type="button" className="choice" aria-pressed={dueDate === day} onClick={() => setDueDate(day)}>Today</button>
          <button type="button" className="choice" aria-pressed={dueDate === tomorrow} onClick={() => setDueDate(tomorrow)}>Tomorrow</button>
          <label className={custom ? 'choice picked' : 'choice'}>{custom ? dayLabel(dueDate, day) : 'Pick a date'}
            <input ref={picker} type="date" aria-label="Pick a date" value={dueDate} required
              onClick={() => { try { picker.current?.showPicker(); } catch { /* the browser opens it itself */ } }}
              onChange={(e) => e.target.value && setDueDate(e.target.value)} /></label>
        </div>
      </section>
      <div className="card time-card">
        <div><span className="tile sage"><Icon name="clock" size={20} /></span>
          {dueTime === null
            ? <><span className="grow"><strong>Any time</strong><small>Adding a time is optional</small></span><button type="button" className="button small tint" onClick={() => setDueTime(nextHour())}>Add time</button></>
            : <><span className="grow"><input type="time" aria-label="Time" value={dueTime} onChange={(e) => e.target.value && setDueTime(e.target.value)} /><small>{remind ? `Reminder at ${timeLabel(earlier(dueTime))}` : 'No reminder'}</small></span>
              <button type="button" className="button small tint" aria-label="Remove time" onClick={() => setDueTime(null)}>Remove</button></>}</div>
        <div><span className="tile sand"><Icon name="bell" size={20} /></span><span className="grow"><strong>Remind me</strong><small>{tooLate ? 'Add a time to get a reminder' : dueTime ? '10 minutes before' : 'At 8:00 AM that day'}</small></span>
          <Switch label="Reminder" on={remind && !tooLate} disabled={tooLate} onChange={setRemind} /></div>
      </div>
      <section><h3>Priority</h3><div className="priorities" role="group" aria-label="Priority">{PRIORITIES.map((p) => (
        <button key={p.value} type="button" className={`tone-${p.value}`} aria-pressed={p.value === priority} onClick={() => setPriority(p.value)}>{p.label}</button>))}</div></section>
      <section><h3>List</h3><div className="choices list-choices" role="group" aria-label="List">{lists.map((l) => (
        <button key={l.id} type="button" className="choice" aria-pressed={l.id === listId} onClick={() => setListId(l.id)}><i className={`dot list-${l.color}`} />{l.name}</button>))}</div></section>
      <div className="foot">
        {error && <p className="form-error" id="form-error" role="alert">{error.message}</p>}
        <button type="button" className="button line-button cancel" onClick={back}>Cancel</button>
        <button className="button" disabled={save.isPending}>{save.isPending ? 'Saving…' : task ? 'Save changes' : 'Add task'}</button>
      </div>
    </form>
  );
}
