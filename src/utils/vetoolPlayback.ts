import { getVideoFrameIndex, MEDIA_TIME_PRECISION } from './vetoolFrames';

interface PreviewRange {
  fps: number;
  totalFrames: number;
  loopStartFrame: number;
  loopEndFrame: number;
  stepSize: number;
}

export function startVideoPreview(
  video: HTMLVideoElement,
  range: PreviewRange,
  showFrame: (frame: number) => void,
  onError: () => void
): () => void {
  const { fps, totalFrames, loopStartFrame, loopEndFrame, stepSize } = range;
  const useVideoFrames = typeof video.requestVideoFrameCallback === 'function';
  const sampler = useVideoFrames ? null : document.createElement('canvas').getContext('2d');
  let callbackId: number;
  let stopped = false;
  let previousFrame: VideoFrameCallbackMetadata | undefined;
  let previousTick = video.currentTime;

  function play() {
    video.play().catch(() => {
      if (!stopped) onError();
    });
  }

  function restart() {
    // Seek just inside the first interval so it gets its full display time on each pass.
    video.currentTime = Math.min(loopStartFrame / fps + MEDIA_TIME_PRECISION, video.duration);
    previousFrame = undefined;
    if (video.paused) play();
  }

  function showLoopStart() {
    // Some browsers deliver the first video callback only after the seek target.
    if (
      !video.seeking &&
      getVideoFrameIndex(video.currentTime, fps, totalFrames) === loopStartFrame
    ) {
      showFrame(loopStartFrame);
    }
  }

  function present(time: number, pictureDuration = 0) {
    if (video.seeking || video.ended || video.readyState < 2) return;
    const frame = getVideoFrameIndex(time, fps, totalFrames);
    if (frame > loopEndFrame) {
      restart();
      return;
    }
    if (frame < loopStartFrame) return;

    const offset = (frame - loopStartFrame) % stepSize;
    if (offset === 0) {
      showFrame(frame);
      return;
    }

    // When the selected FPS is higher, a picture can span the next step's sample time.
    const nextStep = frame + stepSize - offset;
    if (
      nextStep <= loopEndFrame &&
      (nextStep + 0.5) / fps < time + pictureDuration - MEDIA_TIME_PRECISION
    ) {
      showFrame(nextStep);
    }
  }

  function onVideoFrame(_: number, metadata: VideoFrameCallbackMetadata) {
    if (stopped) return;
    const duration = previousFrame
      ? (metadata.mediaTime - previousFrame.mediaTime) /
        Math.max(1, metadata.presentedFrames - previousFrame.presentedFrames)
      : 0;
    previousFrame = metadata;
    present(metadata.mediaTime, duration);
    callbackId = video.requestVideoFrameCallback(onVideoFrame);
  }

  function onAnimationFrame() {
    if (stopped) return;
    // Hidden videos can keep returning the last drawn picture until a draw requests a refresh.
    if (!video.seeking && video.readyState >= 2) {
      sampler?.drawImage(video, 0, 0, 1, 1, 0, 0, 1, 1);
    }
    // Let the decoder advance past the frame boundary when multiple ticks are available.
    const time = video.currentTime;
    const frame = getVideoFrameIndex(time, fps, totalFrames);
    if (time * fps - frame >= 0.2 || time - previousTick >= 0.8 / fps) {
      present(time);
    }
    previousTick = time;
    callbackId = requestAnimationFrame(onAnimationFrame);
  }

  const initialFrame = getVideoFrameIndex(video.currentTime, fps, totalFrames);
  if (video.ended || initialFrame < loopStartFrame || initialFrame > loopEndFrame) {
    restart();
  } else if (video.paused) {
    play();
  }
  video.addEventListener('ended', restart);
  video.addEventListener('seeked', showLoopStart);
  callbackId = useVideoFrames
    ? video.requestVideoFrameCallback(onVideoFrame)
    : requestAnimationFrame(onAnimationFrame);

  return () => {
    stopped = true;
    video.removeEventListener('ended', restart);
    video.removeEventListener('seeked', showLoopStart);
    if (useVideoFrames) video.cancelVideoFrameCallback(callbackId);
    else cancelAnimationFrame(callbackId);
  };
}
