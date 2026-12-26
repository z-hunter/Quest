import { describe, expect, it, vi } from 'vitest';
import { startVideoPreview } from '../../src/utils/vetoolPlayback';

const range = { fps: 24, totalFrames: 96, loopStartFrame: 7, loopEndFrame: 22, stepSize: 3 };

function createPlayer() {
  let callback: VideoFrameRequestCallback;
  const video = Object.assign(new EventTarget(), {
    currentTime: 0,
    duration: 4,
    readyState: 2,
    seeking: false,
    ended: false,
    paused: true,
    play: vi.fn(async () => {
      video.paused = false;
    }),
    pause: vi.fn(),
    requestVideoFrameCallback: vi.fn((next: VideoFrameRequestCallback) => {
      callback = next;
      return 1;
    }),
    cancelVideoFrameCallback: vi.fn(),
  });
  const present = (frame: number, presentedFrames = frame + 1) => {
    video.currentTime = (frame + 1) / range.fps;
    callback(0, { mediaTime: frame / range.fps, presentedFrames } as VideoFrameCallbackMetadata);
  };
  const show = vi.fn();
  const fail = vi.fn();
  const start = (settings = range) =>
    startVideoPreview(video as unknown as HTMLVideoElement, settings, show, fail);
  return { video, present, show, fail, start };
}

describe('vetool preview playback', () => {
  it('uses the presented picture, holds skipped frames and loops after the inclusive end', () => {
    const { video, present, show, start } = createPlayer();
    const stop = start();
    expect(video.currentTime).toBeCloseTo(7 / 24);
    for (let frame = 7; frame <= 22; frame++) present(frame);
    expect(show.mock.calls.flat()).toEqual([7, 10, 13, 16, 19, 22]);
    expect(video.currentTime).toBeCloseTo(23 / 24);
    present(23);
    expect(video.currentTime).toBeCloseTo(7 / 24);
    present(7);
    expect(show).toHaveBeenLastCalledWith(7);
    expect(video.play).toHaveBeenCalledTimes(1);
    expect(video.pause).not.toHaveBeenCalled();
    stop();
  });

  it('skips seeks and releases the pending callback and end handler on pause', () => {
    const { video, present, show, start } = createPlayer();
    const stop = start();
    video.seeking = true;
    present(7);
    video.seeking = false;
    video.paused = true;
    video.dispatchEvent(new Event('ended'));
    expect(video.play).toHaveBeenCalledTimes(2);
    stop();
    expect(video.cancelVideoFrameCallback).toHaveBeenCalledWith(1);
    video.paused = true;
    video.dispatchEvent(new Event('ended'));
    present(10);
    expect(show).not.toHaveBeenCalled();
    expect(video.play).toHaveBeenCalledTimes(2);
  });

  it('displays the loop start on seek when the first presentation callback arrives late', () => {
    const { video, present, show, start } = createPlayer();
    const stop = start();
    video.dispatchEvent(new Event('seeked'));
    present(8);
    present(9);
    expect(show.mock.calls.flat()).toEqual([7]);
    stop();
  });

  it('respects the step when one decoded picture spans two timeline frames', () => {
    const { present, show, start } = createPlayer();
    const stop = start({ ...range, fps: 48, totalFrames: 192, stepSize: 2 });
    present(4);
    present(5);
    present(6);
    expect(show.mock.calls.flat()).toEqual([11, 13]);
    stop();
  });

  it('does not label the current picture with a future step after a dropped callback', () => {
    const { present, show, start } = createPlayer();
    const stop = start();
    present(7);
    present(9);
    expect(show.mock.calls.flat()).toEqual([7]);
    stop();
  });

  it('ignores a late play rejection after switching to a new playback session', async () => {
    const { video, fail, start } = createPlayer();
    video.play.mockRejectedValueOnce(new Error('interrupted by pause'));
    const stop = start();
    stop();
    await Promise.resolve();
    expect(fail).not.toHaveBeenCalled();
  });
});
