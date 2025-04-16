export type LightMode = 'warm-glow' | 'memory-pulse' | 'color-cycle' | 'shine-to-share';
export type ShapeType = 'star' | 'moon' | 'orb' | 'lotus';
export type ColorTheme = 'gold' | 'pink' | 'teal';

export interface ColorValue {
  color: string;
  rgb: string;
  rgbBright: string; // Added brighter version for projection
}

export interface ColorValues {
  [key: string]: ColorValue;
}

export interface LightContextType {
  isLightOn: boolean;
  currentMode: LightMode;
  currentShape: ShapeType;
  currentColor: ColorTheme;
  colorValues: ColorValues;
  showPermissionDialog: boolean;
  isPulsing: boolean;
  toggleLight: () => void;
  turnOnLight: () => Promise<void>;
  turnOffLight: () => void;
  setActiveMode: (mode: LightMode) => void;
  setActiveShape: (shape: ShapeType) => void;
  setActiveColor: (color: ColorTheme) => void;
  activateScreenLight: () => void;
  closePermissionDialog: () => void;
}
