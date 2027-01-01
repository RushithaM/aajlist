import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useAddStep, useDeleteStep, useDeleteTask, useLists, useTask, useToday, useToggleStep, useToggleTask } from '../data';
import { dayLabel, timeLabel } from '../dates';
import { Check, Confirm, Icon, PriorityTag, Status, TopBar } from '../ui';

export function TaskDetail() {
  const id = useParams().id!;
  const day = useToday();
  const navigate = useNavigate();
  const { task, error } = useTask(id);
  const list = useLists().data?.find((l) => l.id === task?.listId);
  const toggle = useToggleTask(), toggleStep = useToggleStep(), addStep = useAddStep(), deleteStep = useDeleteStep(), remove = useDeleteTask();
  const [confirming, setConfirming] = useState(false);
  const [step, setStep] = useState('');
  if (!task) return <><TopBar fallback="/tasks" /><Status error={error} /></>;

  const done = !!task.completedAt;
  const late = !done && task.dueDate < day;
  const submitStep = (e: FormEvent) => {
    e.preventDefault();
    if (step.trim()) addStep.mutate({ taskId: id, title: step.trim() }, { onSuccess: () => setStep('') });
  };
  return (
    <>
      <TopBar fallback="/tasks">
        <Link className="icon-button" to={`/tasks/${id}/edit`} aria-label="Edit task"><Icon name="edit" /></Link>
        <button type="button" className="icon-button overdue" aria-label="Delete task" onClick={() => setConfirming(true)}><Icon name="trash" /></button>
      </TopBar>
      <div className="stack detail">
        <div className="detail-head">
          <span className={`tag ${done ? 'tone-low' : late ? 'tone-high' : 'tone-open'}`}>{done ? 'Done' : late ? 'Overdue' : 'To do'}</span>
          <h1>{task.title}</h1>
          {task.notes && <p className="muted notes">{task.notes}</p>}
        </div>
        <dl className="card">
          <div><dt>When</dt><dd>{dayLabel(task.dueDate, day)}, {task.dueTime ? timeLabel(task.dueTime) : 'any time'}</dd></div>
          <div><dt>Priority</dt><dd><PriorityTag value={task.priority} /></dd></div>
          <div><dt>List</dt><dd>{list?.name}</dd></div>
          <div><dt>Reminder</dt><dd>{!task.remind ? 'Off' : task.dueTime ? '10 minutes before' : '8:00 AM that day'}</dd></div>
        </dl>
        <section className="detail-steps">
          <div className="section-head"><h2>Steps</h2>{task.steps.length > 0 && <span className="muted">{task.steps.filter((s) => s.done).length} of {task.steps.length}</span>}</div>
          <div className="card">
            {task.steps.length > 0 && <ul className="rows steps">{task.steps.map((s) => (
              <li key={s.id} className={s.done ? 'row done' : 'row'}>
                <Check done={s.done} label={s.title} onToggle={() => toggleStep.mutate({ taskId: id, id: s.id, done: !s.done })} />
                <span className="grow">{s.title}</span>
                <button type="button" className="icon-button muted" aria-label={`Remove step: ${s.title}`} onClick={() => deleteStep.mutate(s.id)}><Icon name="close" size={16} /></button>
              </li>))}</ul>}
            <form className="add-step" onSubmit={submitStep}>
              <input aria-label="New step" placeholder="Add a step" maxLength={200} value={step} onChange={(e) => setStep(e.target.value)} />
              <button className="icon-button" aria-label="Add step" disabled={!step.trim() || addStep.isPending}><Icon name="plus" weight={2.4} /></button>
            </form>
          </div>
        </section>
        <div className="form-foot">
          <button type="button" className={done ? 'button dark' : 'button'} onClick={() => toggle.mutate({ id, done: !done })}>{done ? 'Mark as not done' : 'Mark as done'}</button>
        </div>
      </div>
      <Confirm open={confirming} title="Delete this task?" action="Delete" onClose={() => setConfirming(false)}
        onConfirm={() => remove.mutate(id, { onSuccess: () => navigate('/tasks', { replace: true }), onError: () => setConfirming(false) })}>
        <p>“{task.title}” will be gone for good.</p>
      </Confirm>
    </>
  );
}
