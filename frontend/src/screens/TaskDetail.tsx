import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { useAddStep, useDeleteStep, useDeleteTask, useLists, useMoveTask, useRoutines, useStopRoutine, useTask, useToday, useToggleStep } from '../data';
import type { Task } from '../api';
import { addDays, dayLabel, earlier, timeLabel } from '../dates';
import { repeatLabel } from '../parse';
import { spark } from '../motion';
import { Check, Confirm, Icon, Meter, PriorityTag, Status, TopBar, useTick } from '../ui';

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
  const stop = useStopRoutine(), move = useMoveTask();
  const routines = useRoutines().data;
  const { search } = useLocation();
  const [confirming, setConfirming] = useState(false);
  const [step, setStep] = useState('');
  const [adding, setAdding] = useState(false);
  if (!task) return <>{!taskId && <TopBar fallback="/tasks" />}<Status error={error} /></>;

  const done = !!task.completedAt;
  const late = !done && task.dueDate < day;
  const routine = task.routineId ? routines?.find((r) => r.id === task.routineId) : undefined;
  const reminder = task.dueTime ? earlier(task.dueTime) : '08:00';
  const reminded = new Date(`${task.dueDate}T${reminder}`).getTime() < Date.now();
  const leave = { onSuccess: () => navigate(`/tasks${search}`, { replace: true }), onError: () => setConfirming(false) };
  const submitStep = (e: FormEvent) => {
    e.preventDefault();
    if (step.trim()) addStep.mutate({ taskId: id, title: step.trim() }, { onSuccess: () => setStep('') });
  };
  const finished = task.steps.filter((s) => s.done).length;
  const actions = <>
    <Link className="icon-button" to={`/tasks/${id}/edit${search}`} aria-label="Edit task"><Icon name="edit" size={20} /></Link>
    <button type="button" className="icon-button overdue" aria-label="Delete task" onClick={() => setConfirming(true)}><Icon name="trash" size={20} /></button></>;
  const tags = <><span className="list-name"><i className={`dot list-${list?.color}`} />{list?.name}</span><PriorityTag value={task.priority} />{(done || late) && <span className={`tag tone-${done ? 'low' : 'high'}`}>{done ? 'Done' : 'Overdue'}</span>}</>;
  return (
    <>
      {!taskId && <TopBar title="Task details" fallback="/tasks">{actions}</TopBar>}
      <div className="stack detail">
        {taskId && <div className="panel-head"><div className="tags">{tags}</div>{actions}</div>}
        <div className="detail-head">
          {!taskId && <div className="tags">{tags}</div>}
          <Title className="task-title">{task.title}</Title>
          {task.notes && <p className="muted notes">{task.notes}</p>}
        </div>
        <dl className="facts">
          <div className="sage"><span className="tile"><Icon name="calendar" /></span><div><dt>Date</dt><dd><Link to={`/tasks/${id}/edit${search}`} title="Change the date">{dayLabel(task.dueDate, day)}, {task.dueTime ? timeLabel(task.dueTime) : 'any time'}</Link></dd></div></div>
          <div className="sand"><span className="tile"><Icon name="bell" /></span><div><dt>Reminder</dt><dd><Link to={`/tasks/${id}/edit${search}`} title="Change the reminder">{!task.remind ? 'Off' : reminded && !done ? `${timeLabel(reminder)}, passed` : timeLabel(reminder)}</Link></dd></div></div>
        </dl>
        {task.routineId && <p className="repeat-note"><Icon name="repeat" size={17} />{routine ? repeatLabel(routine, day) : 'Repeats'}</p>}
        {late && <div className="late-actions"><button type="button" className="button small tint" onClick={() => move.mutate({ id, dueDate: day })}>Move to today</button><button type="button" className="button small tint" onClick={() => move.mutate({ id, dueDate: addDays(day, 1) })}>Tomorrow</button></div>}
        <section className="card detail-steps">
          <div className="section-head"><h2>Steps</h2>{task.steps.length > 0 && <span>{finished} of {task.steps.length}</span>}</div>
          {task.steps.length > 0 && <><Meter value={finished / task.steps.length} /><ul className="rows steps">{task.steps.map((s) => (
            <li key={s.id} className={s.done ? 'row done' : 'row'}>
              <Check done={s.done} label={s.title} onToggle={(el) => { if (!s.done) spark(el); toggleStep.mutate({ taskId: id, id: s.id, done: !s.done }); }} />
              <span className="grow"><span className="strike">{s.title}</span></span>
              <button type="button" className="step-remove" aria-label={`Remove step: ${s.title}`} onClick={() => deleteStep.mutate(s.id)}><Icon name="close" size={15} /></button>
            </li>))}</ul></>}
          {adding ? <form className="add-step" onSubmit={submitStep}>
            <input aria-label="New step" placeholder="What’s the next step?" autoFocus maxLength={200} value={step} onChange={(e) => setStep(e.target.value)} onBlur={() => { if (!step.trim()) setAdding(false); }} />
            <button className="button small" disabled={!step.trim() || addStep.isPending}>Add</button>
          </form> : <button type="button" className="button small tint add-step-button" onClick={() => setAdding(true)}><Icon name="plus" size={19} weight={2} />Add a step</button>}
        </section>
        <div className="foot"><DoneButton task={task} today={day} /></div>
      </div>
      <Confirm open={confirming} title={task.routineId ? 'Delete a repeating task' : 'Delete this task?'} action={task.routineId ? 'Delete only this day' : 'Delete'} onClose={() => setConfirming(false)}
        onConfirm={() => remove.mutate(id, leave)}
        more={task.routineId ? { action: 'Delete this and all later days', run: () => stop.mutate({ id: task.routineId!, from: task.occurrence! }, leave) } : undefined}>
        <p>{task.routineId ? `“${task.title}” on ${dayLabel(task.dueDate, day).replace(/^(Today|Tomorrow|Yesterday)/, (c) => c.toLowerCase())}. Days you have finished are kept.` : `“${task.title}” will be gone for good.${done ? ' It still counts in your streak and totals.' : ''}`}</p>
      </Confirm>
    </>
  );
}

function DoneButton({ task, today }: { task: Task; today: string }) {
  const { done, tick } = useTick(task, today);
  return <button type="button" className={done ? 'button line-button' : 'button'} onClick={(e) => tick(e.currentTarget)}>{!done && <Icon name="check" size={19} weight={2} />}{done ? 'Mark as not done' : 'Mark as done'}</button>;
}
