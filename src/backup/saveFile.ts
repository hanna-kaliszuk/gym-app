/**
 * Hands a file to the user. On iPhone the share sheet ("Zapisz w Plikach" / save to Files) is
 * the reliable way, also from a home-screen app; elsewhere a normal download.
 * The file goes only where the user sends it — nothing is uploaded by the app.
 */
export type SaveResult = 'shared' | 'downloaded' | 'cancelled';

export async function saveFile(bytes: Uint8Array, name: string, type = 'application/zip'): Promise<SaveResult> {
  const file = new File([bytes.slice().buffer], name, { type });
  if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return 'shared';
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled';
      // Share sheet unavailable after all (e.g. no user gesture) → fall back to download.
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
  return 'downloaded';
}
