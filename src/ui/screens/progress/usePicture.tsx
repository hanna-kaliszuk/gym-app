import { useRef, useState } from 'react';
import { errorText, preparePicture, type Picture } from '../../../core';
import { T } from '../../texts';

/** Choosing a picture from the phone: put `input` anywhere, call `choose`, and the ready picture goes to `onPicture`. */
export function usePicture(onError: (text: string) => void) {
  const [loading, setLoading] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const then = useRef<(picture: Picture) => void>(() => {});
  const read = async (file: File) => {
    setLoading(true);
    onError('');
    try {
      then.current(await preparePicture(file));
    } catch (e) {
      onError(errorText(e, T.photo.notAdded));
    } finally {
      setLoading(false);
    }
  };
  return {
    loading,
    choose: (onPicture: (picture: Picture) => void) => {
      then.current = onPicture;
      input.current?.click();
    },
    input: (
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void read(file);
        }}
      />
    ),
  };
}
