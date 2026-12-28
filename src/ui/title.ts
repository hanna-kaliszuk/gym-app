import { createContext, useContext, useLayoutEffect } from 'react';

/** The title at the top of the screen; with `onRename` there is a pencil next to it. */
export interface PageTitle {
  title: string;
  onRename?: () => void;
}

/** Sets the title; null = the tab's own name. Provided by App. */
export const TitleContext = createContext<(title: PageTitle | null) => void>(() => {});

/** For a page opened inside a tab: its name is the screen's title for as long as it is shown. `onRename` must not change with each render. */
export function useTitle(title: string | null, onRename?: () => void): void {
  const setTitle = useContext(TitleContext);
  // Before painting, so the tab's name does not flash.
  useLayoutEffect(() => {
    setTitle(title === null ? null : { title, onRename });
    return () => setTitle(null);
  }, [title, onRename, setTitle]);
}
