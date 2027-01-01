import type { PhotoPose } from '../../../core';
import { T } from '../../texts';

export const POSES: { value: PhotoPose; label: string }[] = [
  { value: 'front', label: T.photo.poses.front },
  { value: 'side', label: T.photo.poses.side },
  { value: 'back', label: T.photo.poses.back },
];

export const poseLabel = (pose: PhotoPose) => POSES.find((p) => p.value === pose)!.label;
