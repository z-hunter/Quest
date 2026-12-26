/** Builds the filter chain shared by normal and reflected rendering. */
export function createCanvasFilter(
  blur: number,
  brightness: number,
  saturation: number,
  contrast: number,
  hueShift: number,
  pixelScale = 1
): string {
  let filter = '';
  if (blur > 0) filter += `blur(${blur * pixelScale}px) `;
  if (brightness !== 1) filter += `brightness(${brightness}) `;
  if (saturation !== 1) filter += `saturate(${saturation}) `;
  if (contrast !== 1) filter += `contrast(${contrast}) `;
  if (hueShift !== 0) filter += `hue-rotate(${hueShift}deg) `;
  return filter.trim();
}
