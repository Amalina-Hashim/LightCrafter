import { useContext, useState, useEffect } from "react";
import { LightContext } from "@/context/LightContext";
import ShapeOverlay from "./ShapeOverlay";
import { createPortal } from "react-dom";
import { useToast } from "@/hooks/use-toast";
import useWakeLock from "@/hooks/useWakeLock";

export default function LightDisplay() {
  const { toast } = useToast();
  const { 
    isLightOn, 
    currentMode, 
    currentColor, 
    colorValues,
    turnOnLight,
    showPermissionDialog,
    closePermissionDialog,
    activateScreenLight,
    isPulsing
  } = useContext(LightContext);
  
  // Keep screen awake when light is on
  useWakeLock(isLightOn);
  
  const [showStatusMessage, setShowStatusMessage] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [flashEffect, setFlashEffect] = useState(false);
  
  // Display pulsing status when flashlight is pulsing
  useEffect(() => {
    if (isPulsing && isLightOn) {
      setShowStatusMessage(true);
      setStatusMessage(`${currentMode.replace('-', ' ')} mode active`);
      
      // Hide the message after 3 seconds
      const timer = setTimeout(() => {
        setShowStatusMessage(false);
      }, 3000);
      
      return () => clearTimeout(timer);
    }
  }, [isPulsing, isLightOn, currentMode]);

  const handleGrantPermission = () => {
    closePermissionDialog();
    turnOnLight();
  };

  const handleCancelPermission = () => {
    closePermissionDialog();
    activateScreenLight();
    toast({
      title: "Using screen light",
      description: "Flashlight access was denied. Using screen light instead."
    });
  };

  const simulateCapture = () => {
    if (currentMode === 'shine-to-share') {
      setFlashEffect(true);
      setTimeout(() => {
        setFlashEffect(false);
        toast({
          title: "Image saved!",
          description: "Your photo has been captured."
        });
      }, 500);
    }
  };

  const getLightOverlayStyle = () => {
    let baseClasses = "absolute inset-0 transition-opacity duration-300 z-0";
    
    if (currentMode === 'color-cycle') {
      return `${baseClasses} animate-color-cycle beam-light`;
    }
    
    if (currentMode === 'memory-pulse') {
      return `${baseClasses} animate-fade-in-out beam-light`;
    }
    
    return `${baseClasses} beam-light`;
  };

  const getLightOverlayBgColor = () => {
    if (currentMode === 'color-cycle') {
      return undefined;
    }
    
    if (currentMode === 'shine-to-share') {
      return 'rgba(255, 255, 255, 1)'; // Full brightness for better projection
    }
    
    return colorValues[currentColor].rgbBright; // Using brighter RGB values
  };

  return (
    <main className="flex-1 flex flex-col items-center justify-center relative">
      {/* Light Overlay */}
      <div 
        className={`${getLightOverlayStyle()} ${isLightOn ? 'opacity-100' : 'opacity-0 hidden'}`}
        style={{ backgroundColor: getLightOverlayBgColor() }}
      ></div>
      
      {/* Shape Overlay */}
      <ShapeOverlay />
      
      {/* Camera Icon for Share Mode */}
      {isLightOn && currentMode === 'shine-to-share' && (
        <div 
          className="absolute z-20 top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2"
          onClick={simulateCapture}
        >
          <svg 
            xmlns="http://www.w3.org/2000/svg" 
            width="72" 
            height="72" 
            viewBox="0 0 24 24" 
            fill="none" 
            stroke="white" 
            strokeWidth="1.5" 
            strokeLinecap="round" 
            strokeLinejoin="round" 
            className="opacity-75"
          >
            <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" />
            <circle cx="12" cy="13" r="3" />
          </svg>
          <p className="text-center mt-2 text-white font-semibold">Tap to Capture</p>
        </div>
      )}
      
      {/* Status Message */}
      {showStatusMessage && (
        <div className="absolute top-1/4 left-0 right-0 text-center px-6 py-3 rounded-lg mx-auto max-w-xs bg-dark bg-opacity-80 transform transition-all scale-100">
          <p className="text-light">{statusMessage}</p>
        </div>
      )}
      
      {/* Permission Dialog */}
      {createPortal(
        <div className="absolute inset-0 bg-dark bg-opacity-90 flex items-center justify-center z-50 px-6" style={{ display: showPermissionDialog ? 'flex' : 'none' }}>
          <div className="bg-gray-800 rounded-xl p-6 w-full max-w-sm">
            <h3 className="text-xl font-bold mb-4">Camera Permission</h3>
            <p className="mb-6">We need access to your camera to activate the flashlight. No photos or videos will be stored.</p>
            <div className="flex justify-end space-x-3">
              <button 
                onClick={handleCancelPermission}
                className="px-4 py-2 rounded-lg bg-gray-700 hover:bg-gray-600"
              >
                Cancel
              </button>
              <button 
                onClick={handleGrantPermission}
                className="px-4 py-2 rounded-lg bg-primary hover:bg-purple-600"
              >
                Allow
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
      
      {/* Flash effect */}
      {flashEffect && createPortal(
        <div 
          className="absolute inset-0 bg-white z-50 transition-opacity duration-500"
          style={{ opacity: flashEffect ? 1 : 0 }}
        ></div>,
        document.body
      )}
    </main>
  );
}
