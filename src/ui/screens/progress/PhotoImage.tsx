import { useEffect, useState } from 'react';
import { shownPart, type Photo, type PhotoCrop, type Picture } from '../../../core';

/** Saved photos keep it between reads of the database, though their bytes come in new buffers; it changes with the picture. */
const pictureKey = (picture: Picture | Photo) => ('id' in picture ? `${picture.id} ${picture.rev ?? 0}` : picture);

/** The whole picture. Its address is given back when it is no longer shown. */
export function PhotoImage({ picture, alt = '', className, style }: { picture: Picture | Photo; alt?: string; className?: string; style?: React.CSSProperties }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    const u = URL.createObjectURL(new Blob([picture.image], { type: picture.mime }));
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [pictureKey(picture)]); // eslint-disable-line react-hooks/exhaustive-deps
  return url ? <img src={url} alt={alt} className={className} style={style} draggable={false} /> : null;
}

/** Where the whole picture lies when its shown part fills a frame. */
export function pictureStyle(picture: Picture, crop?: PhotoCrop): React.CSSProperties {
  const part = shownPart(picture, crop);
  const percent = (n: number) => `${n * 100}%`;
  return { left: percent(-part.left / part.width), top: percent(-part.top / part.height), width: percent(1 / part.width), height: percent(1 / part.height) };
}

/** The part of a photo chosen by cropping. */
export function FramedPhoto({ picture, crop }: { picture: Picture | Photo; crop?: PhotoCrop }) {
  return (
    <span className="photo-frame">
      <PhotoImage picture={picture} style={pictureStyle(picture, crop)} />
    </span>
  );
}
