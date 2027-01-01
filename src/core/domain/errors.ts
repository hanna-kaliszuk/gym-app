/** An error with a Polish message for the user. Any other error is a fault of the app or of the phone, and its text is not for the screen. */
export class UserError extends Error {}

/** What to show when something failed: the message meant for the user, or `fallback`. The rest goes to the console. */
export function errorText(e: unknown, fallback: string): string {
  if (e instanceof UserError) return e.message;
  console.error(e);
  return fallback;
}
