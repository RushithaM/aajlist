import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { ApiError, type List, type Priority, type Task } from '../api';
import { useLists, useSaveTask, useTask, useToday } from '../data';
import { addDays, dayLabel } from '../dates';
import { saved } from '../device';
import { Choice, Icon, Status, Switch, TopBar, useBack } from '../ui';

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
const Page = ({ title, fallback, children }: { title: string; fallback: string; children: React.ReactNode }) =>
  <><TopBar title={title} fallback={fallback} icon="close" />{children}</>;

function Form({ lists, task, date }: { lists: List[]; task?: Task; date?: string }) {
  const day = useToday();
  const navigate = useNavigate();
  const back = useBack('/tasks');
  const save = useSaveTask();
  const picker = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState(task?.title ?? saved.get('first-task') ?? '');
  const [notes, setNotes] = useState(task?.notes ?? '');
  const [dueDate, setDueDate] = useState(task?.dueDate ?? date ?? day);
  const [dueTime, setDueTime] = useState<string | null>(task?.dueTime ?? null);
  const [priority, setPriority] = useState<Priority>(task?.priority ?? 'medium');
  const [listId, setListId] = useState(task?.listId ?? lists.find((l) => l.id === saved.get('last-list'))?.id ?? lists[0]?.id ?? '');
  const [remind, setRemind] = useState(task?.remind ?? true);
  const [error, setError] = useState<{ message: string; field?: string } | null>(null);

  // Written on the landing page before signing up; used once.
  useEffect(() => saved.remove('first-task'), []);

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
      <div className="card name-card">
        <input aria-label="Task name" placeholder="What do you need to do?" value={title} maxLength={200} autoFocus={!task}
          aria-invalid={error?.field === 'title' || undefined} aria-describedby={error ? 'form-error' : undefined}
          onChange={(e) => { setTitle(e.target.value); setError(null); }} />
        <textarea aria-label="Notes" placeholder="Add a note (optional)" rows={2} maxLength={5000} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>
      <section>
        <h2>Date</h2>
        <div className="choices" role="group" aria-label="Date">
          <button type="button" className="choice" aria-pressed={dueDate === day} onClick={() => setDueDate(day)}>Today</button>
          <button type="button" className="choice" aria-pressed={dueDate === tomorrow} onClick={() => setDueDate(tomorrow)}>Tomorrow</button>
          <label className={custom ? 'choice picked' : 'choice'}>{custom ? dayLabel(dueDate, day) : 'Pick a date'}
            <input ref={picker} type="date" aria-label="Pick a date" value={dueDate} required
              onClick={() => { try { picker.current?.showPicker(); } catch { /* the browser opens it itself */ } }}
              onChange={(e) => e.target.value && setDueDate(e.target.value)} /></label>
        </div>
        <div className="card line">
          <Icon name="clock" />
          {dueTime === null
            ? <button type="button" className="add-time" onClick={() => setDueTime(nextHour())}>Add time<span>Optional</span></button>
            : <><label className="grow" htmlFor="time">Time</label>
              <input id="time" type="time" value={dueTime} onChange={(e) => e.target.value && setDueTime(e.target.value)} />
              <button type="button" className="icon-button" aria-label="Remove time" onClick={() => setDueTime(null)}><Icon name="close" size={18} weight={2.4} /></button></>}
        </div>
      </section>
      <section><h2>Priority</h2><Choice label="Priority" options={PRIORITIES} value={priority} onChange={setPriority} tone /></section>
      <section><h2>List</h2><Choice label="List" options={lists.map((l) => ({ value: l.id, label: l.name }))} value={listId} onChange={setListId} /></section>
      <div className="card line">
        <span className="grow">{tooLate ? 'Add a time to get a reminder' : dueTime ? 'Remind me 10 minutes before' : 'Remind me that morning at 8:00'}</span>
        <Switch label="Reminder" on={remind && !tooLate} disabled={tooLate} onChange={setRemind} />
      </div>
      <div className="form-foot">
        {error && <p className="form-error" id="form-error" role="alert">{error.message}</p>}
        <button className="button" disabled={save.isPending}>{save.isPending ? 'Saving…' : task ? 'Save changes' : 'Save task'}</button>
      </div>
    </form>
  );
}
