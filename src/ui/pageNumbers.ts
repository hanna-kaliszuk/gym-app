/** The numbers under a list with pages: "1 2 … 9", "1 … 4 5 6 … 9"; null = left out ("…"). */
export function pageNumbers(page: number, count: number): (number | null)[] {
  const near = Array.from({ length: count }, (_, i) => i + 1).filter((n) => n === 1 || n === count || Math.abs(n - page) <= 1);
  return near.flatMap((n, i) => {
    const gap = n - (near[i - 1] ?? 0) - 1;
    return gap === 0 ? [n] : gap === 1 ? [n - 1, n] : [null, n];
  });
}
