import { Inflate, strFromU8 } from 'fflate';

/*
 * Reads a .zip that may come from anywhere. Nothing is unpacked up front: the caller asks for
 * files by name and says how big each may be. Sizes are counted while unpacking — the sizes
 * written in the file are not trusted — so a tiny file cannot unpack into gigabytes.
 */

export class ZipTooBig extends Error {}

interface Entry {
  method: number;
  packed: Uint8Array;
}

/** Small enough that one step cannot unpack more than ~17 MB (deflate: at most 1032 ×). */
const STEP = 16 * 1024;

function inflate(packed: Uint8Array, max: number): Uint8Array {
  const parts: Uint8Array[] = [];
  let size = 0;
  let finished = false;
  const stream = new Inflate((part, final) => {
    size += part.length;
    if (size > max) throw new ZipTooBig();
    parts.push(part);
    finished ||= final;
  });
  for (let at = 0; at < packed.length; at += STEP) stream.push(packed.subarray(at, at + STEP), at + STEP >= packed.length);
  if (!finished) throw new Error('unfinished data');
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** Throws if this is not a readable .zip; ZipTooBig if it has more than `maxFiles` files. */
export function openZip(bytes: Uint8Array, { maxFiles, maxTotal }: { maxFiles: number; maxTotal: number }) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // The list of files is at the end, before an optional comment (up to 65535 bytes).
  let end = bytes.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) {
    if (bytes.length - end > 22 + 65535) end = 0;
    end--;
  }
  if (end < 0) throw new Error('not a zip');
  const count = view.getUint16(end + 10, true);
  if (count > maxFiles) throw new ZipTooBig();

  const entries = new Map<string, Entry>();
  let at = view.getUint32(end + 16, true);
  for (let i = 0; i < count; i++) {
    if (view.getUint32(at, true) !== 0x02014b50) throw new Error('bad list of files');
    const method = view.getUint16(at + 10, true);
    const size = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const header = view.getUint32(at + 42, true);
    const name = strFromU8(bytes.subarray(at + 46, at + 46 + nameLength));
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);

    if (view.getUint32(header, true) !== 0x04034b50) throw new Error('bad file header');
    const start = header + 30 + view.getUint16(header + 26, true) + view.getUint16(header + 28, true);
    if (start + size > bytes.length) throw new Error('truncated');
    if (entries.has(name)) throw new Error('two files with the same name');
    entries.set(name, { method, packed: bytes.subarray(start, start + size) });
  }

  let left = maxTotal;
  return {
    /** Contents of a file (a copy), or undefined if there is none. Throws ZipTooBig over `max` bytes. */
    read(name: string, max: number): Uint8Array<ArrayBuffer> | undefined {
      const entry = entries.get(name);
      if (!entry) return undefined;
      const limit = Math.min(max, left);
      if (entry.packed.length > limit) throw new ZipTooBig();
      if (entry.method !== 0 && entry.method !== 8) throw new Error('unknown compression');
      const data = entry.method === 0 ? entry.packed.slice() : inflate(entry.packed, limit);
      left -= data.length;
      return data as Uint8Array<ArrayBuffer>;
    },
  };
}
