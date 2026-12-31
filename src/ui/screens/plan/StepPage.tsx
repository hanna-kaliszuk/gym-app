import { useLayoutEffect, type ReactNode } from 'react';
import { BackLink } from '../../components';
import { useTitle } from '../../title';

/** A page that takes the whole screen (see useWholeScreen), with its button in a .summary-end always in view. */
export function StepPage({ title, back, onBack, action, children }: { title: string; back: string; onBack: () => void; action?: ReactNode; children: ReactNode }) {
  useTitle(title);
  useLayoutEffect(() => window.scrollTo(0, 0), []);
  return (
    <div className="plan-page step-page">
      <div className="back-row">
        <BackLink onClick={onBack} label={back} />
        {action}
      </div>
      {children}
    </div>
  );
}
