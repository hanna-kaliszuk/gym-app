import { useState } from 'react';
import { LANGUAGE, saveLanguage, type Language } from '../../../core';
import { CheckIcon, CrossIcon, Dialog } from '../../components';
import { RoundButton } from '../DayHistory';
import { LANGUAGES } from '../../texts/languages';
import { T } from '../../texts';

/** „Wersja językowa”: a tap on the other language opens the app again in it. */
export function LanguageWindow({ onClose }: { onClose: () => void }) {
  const [failed, setFailed] = useState(false);

  function choose(language: Language) {
    if (language === LANGUAGE) return onClose();
    if (saveLanguage(language)) window.location.reload();
    else setFailed(true);
  }

  const title = T.language.title;
  return (
    <Dialog label={title} className="window workouts" onClose={onClose}>
      <div className="workouts-title">
        <h2>{title}</h2>
        <RoundButton label={T.common.close} onClick={onClose}>
          <CrossIcon />
        </RoundButton>
      </div>
      <ul className="workout-rows" role="radiogroup" aria-label={title}>
        {(Object.keys(LANGUAGES) as Language[]).map((l) => (
          <li key={l} role="none">
            <button role="radio" aria-checked={l === LANGUAGE} lang={l} onClick={() => choose(l)}>
              <b className="metric-name">{LANGUAGES[l].name}</b>
              {l === LANGUAGE && (
                <span className="chosen-mark" aria-hidden="true">
                  <CheckIcon />
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
      <p className="muted small">{T.language.reopens}</p>
      {failed && (
        <p className="error small" role="alert">
          {T.language.notSaved}
        </p>
      )}
    </Dialog>
  );
}
