import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useAddStep, useDeleteStep, useDeleteTask, useLists, useTask, useToday, useToggleStep } from '../data';
import type { Task } from '../api';
import { dayLabel, timeLabel } from '../dates';
import { spark } from '../motion';
import { Check, Confirm, Icon, PriorityTag, Status, TopBar, useTick } from '../ui';

/** A page of its own on phones, and a panel beside the list on wide screens. */
export function TaskDetail({ taskId }: { taskId?: string }) {
  const routeId = useParams().id;
  const id = taskId ?? routeId!;
  const Title = taskId ? 'h2' : 'h1';
  const day = useToday();
  const navigate = useNavigate();
  const { task, error } = useTask(id);
  const list = useLists().data?.find((l) => l.id === task?.listId);
  const toggleStep = useToggleStep(), addStep = useAddStep(), deleteStep = useDeleteStep(), remove = useDeleteTask();
  const [confirming, setConfirming] = useState(false);
  const [step, setStep] = useState('');
  if (!task) return <>{!taskId && <TopBar fallback="/tasks" />}<Status error={error} /></>;

  const done = !!task.completedAt;
  const late = !done && task.dueDate < day;
  const submitStep = (e: FormEvent) => {
    e.preventDefault();
    if (step.trim()) addStep.mutate({ taskId: id, title: step.trim() }, { onSuccess: () => setStep('') });
  };
  return (
    <>
      <TopBar fallback="/tasks" bare={!!taskId}>
        <Link className="icon-button" to={`/tasks/${id}/edit`} viewTransition aria-label="Edit task"><Icon name="edit" /></Link>
        <button type="button" className="icon-button overdue" aria-label="Delete task" onClick={() => setConfirming(true)}><Icon name="trash" /></button>
      </TopBar>
      <div className="stack detail">
        <div className="detail-head">
          <span className={`tag ${done ? 'tone-low' : late ? 'tone-high' : 'tone-open'}`}>{done ? 'Done' : late ? 'Overdue' : 'To do'}</span>
          <Title className="task-title">{task.title}</Title>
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
                <Check done={s.done} label={s.title} onToggle={(el) => { if (!s.done) spark(el); toggleStep.mutate({ taskId: id, id: s.id, done: !s.done }); }} />
                <span className="grow"><span className="strike">{s.title}</span></span>
                <button type="button" className="icon-button muted" aria-label={`Remove step: ${s.title}`} onClick={() => deleteStep.mutate(s.id)}><Icon name="close" size={16} /></button>
              </li>))}</ul>}
            <form className="add-step" onSubmit={submitStep}>
              <input aria-label="New step" placeholder="Add a step" maxLength={200} value={step} onChange={(e) => setStep(e.target.value)} />
              <button className="icon-button" aria-label="Add step" disabled={!step.trim() || addStep.isPending}><Icon name="plus" weight={2.4} /></button>
            </form>
          </div>
        </section>
        <div className="form-foot">
          <DoneButton task={task} today={day} />
        </div>
      </div>
      <Confirm open={confirming} title="Delete this task?" action="Delete" onClose={() => setConfirming(false)}
        onConfirm={() => remove.mutate(id, { onSuccess: () => navigate('/tasks', { replace: true }), onError: () => setConfirming(false) })}>
        <p>“{task.title}” will be gone for good.</p>
      </Confirm>
    </>
  );
}

function DoneButton({ task, today }: { task: Task; today: string }) {
  const { done, tick } = useTick(task, today);
  return <button type="button" className={done ? 'button dark' : 'button'} onClick={(e) => tick(e.currentTarget)}>{done ? 'Mark as not done' : 'Mark as done'}</button>;
}
