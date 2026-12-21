// Browser media clocks can report a frame boundary rounded to microseconds.
export const MEDIA_TIME_PRECISION = 0.000001;

function framePosition(time: number, fps: number): number {
  const position = time * fps;
  const boundary = Math.round(position);
  return Math.abs(time - boundary / fps) <= MEDIA_TIME_PRECISION ? boundary : position;
}

export function getVideoFrameCount(duration: number, fps: number): number {
  if (!Number.isFinite(duration) || duration <= 0 || !Number.isFinite(fps) || fps <= 0) return 0;
  return Math.max(1, Math.ceil(framePosition(duration, fps)));
}

export function getVideoFrameIndex(time: number, fps: number, frameCount: number): number {
  return Math.max(0, Math.min(frameCount - 1, Math.floor(framePosition(time, fps))));
}

export function getVideoFrameSampleTime(frame: number, fps: number, duration: number): number {
  const start = frame / fps;
  const end = Math.min((frame + 1) / fps, duration);
  // Seek inside the frame so timestamp rounding cannot select the preceding frame.
  return start + (end - start) / 2;
}
