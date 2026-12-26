import { createContext, useContext, useLayoutEffect } from 'react';

/** Sets the title at the top of the screen; null = the tab's own name. Provided by App. */
export const TitleContext = createContext<(title: string | null) => void>(() => {});

/** For a page opened inside a tab: its name is the screen's title for as long as it is shown. */
export function useTitle(title: string | null): void {
  const setTitle = useContext(TitleContext);
  // Before painting, so the tab's name does not flash.
  useLayoutEffect(() => {
    setTitle(title);
    return () => setTitle(null);
  }, [title, setTitle]);
}
