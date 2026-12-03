export interface VisualValues {
  opacity: number;
  blur: number;
  brightness: number;
  saturation: number;
  contrast: number;
  hueShift: number;
}

export const VISUAL_VALUE_KEYS = [
  'opacity',
  'blur',
  'brightness',
  'saturation',
  'contrast',
  'hueShift',
] as const;

export interface VisualModComponent {
  type: 'VisualMod';
  enabled?: boolean;
  blockExternal?: boolean;
  modifiers?: Partial<VisualValues>;
}
