import type { PhotoPose } from '../../../core';

export const POSES: { value: PhotoPose; label: string }[] = [
  { value: 'front', label: 'Przód' },
  { value: 'side', label: 'Bok' },
  { value: 'back', label: 'Tył' },
];

export const poseLabel = (pose: PhotoPose) => POSES.find((p) => p.value === pose)!.label;

/** "Brak zdjęć z przodu" */
export const FROM_POSE: Record<PhotoPose, string> = { front: 'z\u00a0przodu', side: 'z\u00a0boku', back: 'z\u00a0tyłu' };
