import { useState } from 'react';
import { finishGoal, putOffGoalQuestion, useBodyGoal } from '../../core';
import { CheckIcon, CrossIcon, Dialog } from '../components';
import { dateOf, SHORT_DATE } from '../format';
import { GoalDateWindow, withUnit } from './settings/GoalWindows';

/** What the app asks about the goal, each once: it is reached, or its date has passed. */
export function GoalQuestions() {
  const data = useBodyGoal();
  const [extending, setExtending] = useState(false);
  const [failed, setFailed] = useState(false);
  const { goal, question, months } = data ?? {};
  if (!goal?.view || !question || !months) return null;
  const { metric, view, settings } = goal;
  const { now, target, percent, endDate } = view;

  if (extending) return <GoalDateWindow what="endDate" date={settings.endDate} months={months} onStart={() => {}} onClose={() => setExtending(false)} />;

  // The window goes away by itself, once the answer is saved.
  const run = (action: Promise<void>) => void action.catch(() => setFailed(true));
  const later = () => run(putOffGoalQuestion(question));
  const reached = question === 'reached';
  const title = reached ? 'Cel osiągnięty' : 'Termin celu minął';
  const finish = (
    <button className={reached ? 'btn' : 'btn secondary cancel'} onClick={() => run(finishGoal())}>
      Zakończ
    </button>
  );

  return (
    <Dialog key={question} label={title} className="window" role="alertdialog" onClose={later}>
      {reached ? (
        <div className="goal-reached">
          <span className="wiped-tick">
            <CheckIcon />
          </span>
          <h2>{title}</h2>
        </div>
      ) : (
        <div className="today-head win-head">
          <h2>{title}</h2>
          <button className="icon-btn" aria-label="Zdecyduję później" onClick={later}>
            <span>
              <CrossIcon />
            </span>
          </button>
        </div>
      )}
      <p className="muted goal-said">
        <span className="main-text">
          {metric.name}: {now === null ? 'jeszcze bez pomiarów' : withUnit(now, metric)}, cel {withUnit(target, metric)}
          {!reached && endDate && ` do ${SHORT_DATE.format(dateOf(endDate)).replaceAll(' ', '\u00a0')}. To\u00a0${percent}%\u00a0drogi`}.
        </span>
        {reached ? 'Po zakończeniu wykres zostanie w\u00a0„Postępy” › „Cel” do następnego celu.' : 'Możesz zakończyć cel albo wybrać nową datę.'}
      </p>
      {failed && (
        <p className="error" role="alert">
          Nie udało się zapisać. Spróbuj jeszcze raz.
        </p>
      )}
      <div className="row even">
        {reached ? (
          <button className="btn secondary cancel" onClick={later}>
            Jeszcze nie
          </button>
        ) : (
          finish
        )}
        {reached ? (
          finish
        ) : (
          <button className="btn" onClick={() => setExtending(true)}>
            Przedłuż
          </button>
        )}
      </div>
    </Dialog>
  );
}
