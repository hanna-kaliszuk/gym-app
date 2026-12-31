/** The order of names on every list: Polish letters in their places, „Plan 2” before „Plan 10”. */
export const compareNames = (a: string, b: string): number => a.localeCompare(b, 'pl', { numeric: true });

export const byName = (a: { name: string }, b: { name: string }): number => compareNames(a.name, b.name);
