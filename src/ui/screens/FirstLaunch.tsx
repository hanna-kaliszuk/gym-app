import { useEffect, useState, type ReactNode } from 'react';
import { asksForLanguage, LANGUAGE, saveLanguage, type Language } from '../../core';
import { LANGUAGES } from '../texts/languages';

/** Before anything else on the first launch: the question about the language, then the app. */
export function FirstLaunch({ children }: { children: ReactNode }) {
  const [asks, setAsks] = useState<boolean | null>(null);
  useEffect(() => {
    document.documentElement.lang = LANGUAGE;
    asksForLanguage().then(setAsks, () => setAsks(false));
  }, []);
  if (asks === null) return null;
  return asks ? <LanguageQuestion onDone={() => setAsks(false)} /> : children;
}

function LanguageQuestion({ onDone }: { onDone: () => void }) {
  // The language of the phone is the first one.
  const order: Language[] = navigator.language.toLowerCase().startsWith('pl') ? ['pl', 'en'] : ['en', 'pl'];

  function choose(language: Language) {
    // A browser that keeps nothing would ask again and again.
    if (saveLanguage(language) && language !== LANGUAGE) window.location.reload();
    else onDone();
  }

  return (
    <main className="first-launch">
      <img src="./icon-192.png" alt="" width="88" height="88" />
      <h1>
        {order.map((l) => (
          <span key={l} lang={l}>
            {LANGUAGES[l].ask}
          </span>
        ))}
      </h1>
      <div className="first-languages">
        {order.map((l) => (
          <button key={l} className="btn raised" lang={l} onClick={() => choose(l)}>
            {LANGUAGES[l].name}
          </button>
        ))}
      </div>
      <p className="muted">
        {order.map((l) => (
          <span key={l} lang={l}>
            {LANGUAGES[l].later}
          </span>
        ))}
      </p>
    </main>
  );
}
