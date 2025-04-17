import { createContext, ReactNode, useState, useCallback, useEffect } from 'react';
import { LightMode, ShapeType, ColorTheme, LightContextType } from '@/types';
import { COLOR_VALUES } from '@/utils/constants';
import useFlashlight from '@/hooks/useFlashlight';
import { useToast } from '@/hooks/use-toast';

// Fix for Fast Refresh compatibility - use a variable name that matches the file
// Create the context with default values
const LightContext = createContext<LightContextType>({
  isLightOn: false,
  currentMode: 'warm-glow',
  currentShape: 'star',
  currentColor: 'gold',
  colorValues: COLOR_VALUES,
  showPermissionDialog: false,
  isPulsing: false,
  toggleLight: () => {},
  turnOnLight: async () => {},
  turnOffLight: () => {},
  setActiveMode: () => {},
  setActiveShape: () => {},
  setActiveColor: () => {},
  activateScreenLight: () => {},
  closePermissionDialog: () => {},
});

interface Props {
  children: ReactNode;
}

function LightProvider({ children }: Props) {
  const [isLightOn, setIsLightOn] = useState(false);
  const [currentMode, setCurrentMode] = useState<LightMode>('warm-glow');
  const [currentShape, setCurrentShape] = useState<ShapeType>('star');
  const [currentColor, setCurrentColor] = useState<ColorTheme>('gold');
  const [showPermissionDialog, setShowPermissionDialog] = useState(false);
  const { 
    hasFlashlight, 
    permissionDenied, 
    isPulsing,
    requestCameraPermission, 
    turnOffFlashlight,
    startPulsingLight,
    stopPulsingLight
  } = useFlashlight();
  const { toast } = useToast();

  // When mode changes, update flashlight pulsing pattern if light is on
  useEffect(() => {
    if (isLightOn && hasFlashlight && !permissionDenied) {
      startPulsingLight(currentMode);
    }
  }, [currentMode, isLightOn, hasFlashlight, permissionDenied, startPulsingLight]);

  const activateScreenLight = useCallback(() => {
    setIsLightOn(true);
  }, []);

  const turnOffLight = useCallback(() => {
    turnOffFlashlight();
    setIsLightOn(false);
  }, [turnOffFlashlight]);

  const turnOnLight = useCallback(async () => {
    if (hasFlashlight && !permissionDenied) {
      const flashlightSuccess = await requestCameraPermission();
      if (flashlightSuccess) {
        setIsLightOn(true);
        // Start pulsing with current mode
        startPulsingLight(currentMode);
        toast({
          title: "Flashlight activated!",
          duration: 2000
        });
      } else {
        activateScreenLight();
      }
    } else {
      activateScreenLight();
    }
  }, [hasFlashlight, permissionDenied, requestCameraPermission, activateScreenLight, toast, startPulsingLight, currentMode]);

  const toggleLight = useCallback(() => {
    if (isLightOn) {
      turnOffLight();
    } else {
      if (hasFlashlight && !permissionDenied) {
        setShowPermissionDialog(true);
      } else {
        activateScreenLight();
      }
    }
  }, [isLightOn, turnOffLight, hasFlashlight, permissionDenied, activateScreenLight]);

  const setActiveMode = useCallback((mode: LightMode) => {
    setCurrentMode(mode);
    // If flashlight is already on, update the pulsing pattern
    if (isLightOn && hasFlashlight && !permissionDenied) {
      stopPulsingLight();
      setTimeout(() => startPulsingLight(mode), 100);
    }
  }, [isLightOn, hasFlashlight, permissionDenied, stopPulsingLight, startPulsingLight]);

  const setActiveShape = useCallback((shape: ShapeType) => {
    setCurrentShape(shape);
  }, []);

  const setActiveColor = useCallback((color: ColorTheme) => {
    setCurrentColor(color);
  }, []);

  const closePermissionDialog = useCallback(() => {
    setShowPermissionDialog(false);
  }, []);

  const value = {
    isLightOn,
    currentMode,
    currentShape,
    currentColor,
    colorValues: COLOR_VALUES,
    showPermissionDialog,
    isPulsing,
    toggleLight,
    turnOnLight,
    turnOffLight,
    setActiveMode,
    setActiveShape,
    setActiveColor,
    activateScreenLight,
    closePermissionDialog,
  };

  return (
    <LightContext.Provider value={value}>
      {children}
    </LightContext.Provider>
  );
}

// Export both context and provider for use throughout the app
export { LightContext, LightProvider };
