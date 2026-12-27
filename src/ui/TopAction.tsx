import { createContext, useContext, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** The place beside the theme icon, at the top of the screen. Provided by App. */
export const TopActionContext = createContext<HTMLElement | null>(null);

/** Puts a page's own button (`.icon-btn.add`) in the title row for as long as the page is shown. */
export function TopAction({ children }: { children: ReactNode }) {
  const place = useContext(TopActionContext);
  return place && createPortal(children, place);
}
