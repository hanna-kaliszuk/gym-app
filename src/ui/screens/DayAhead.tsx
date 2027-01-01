import { useDayAhead } from '../../core';
import { planFacts, weekDayName } from '../format';
import { ActivityText, Section } from './DayHistory';
import { FROM_DAY } from './RemoveFromDay';
import { T } from '../texts';

/** What is planned for a day of this week still to come ('YYYY-MM-DD'). Only to look at: nothing can be ticked off ahead. */
export function DayAhead({ date }: { date: string }) {
  const data = useDayAhead(date);
  if (!data) return null;
  const { plans, activities } = data;
  return (
    <div className="day-history">
      <div className="day-title">
        <h2>{weekDayName(date)}</h2>
      </div>
      {plans.length > 0 && (
        <Section title={plans.length > 1 ? T.day.workouts : T.day.workout}>
          {plans.map(({ plan, time, movedFrom }, i) => (
            // A plan can have two turns on one day.
            <li key={i} className="day-row planned">
              <span className="what">
                <b>
                  {plan.name}
                  {movedFrom !== null && <span className="moved-from"> {T.day.moved(FROM_DAY[movedFrom])}</span>}
                </b>
                <span>{planFacts(plan, time.minutes)}</span>
              </span>
            </li>
          ))}
        </Section>
      )}
      {activities.length > 0 && (
        <Section title={activities.length > 1 ? T.day.activities : T.day.activity}>
          {activities.map((a) => (
            <li key={a.id} className="day-row">
              <ActivityText activity={a} />
            </li>
          ))}
        </Section>
      )}
      {plans.length + activities.length === 0 && <p className="muted nothing">{T.day.nothing}</p>}
    </div>
  );
}
