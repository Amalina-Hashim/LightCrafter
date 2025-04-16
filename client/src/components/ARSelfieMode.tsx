import { useState, useRef, useEffect, useCallback } from 'react';
import { useContext } from 'react';
import { LightContext } from '@/context/LightContext';
import { createPortal } from 'react-dom';
import html2canvas from 'html2canvas';
import { useToast } from '@/hooks/use-toast';

interface ARSelfieModeProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function ARSelfieMode({ isOpen, onClose }: ARSelfieModeProps) {
  const { currentShape, currentColor, currentMode, colorValues } = useContext(LightContext);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [isCameraReady, setIsCameraReady] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [showEffects, setShowEffects] = useState(true);
  
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const { toast } = useToast();

  // Initialize camera 
  useEffect(() => {
    if (isOpen && !stream) {
      const initCamera = async () => {
        try {
          const cameraStream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'user' },
            audio: false,
          });
          
          setStream(cameraStream);
          
          if (videoRef.current) {
            videoRef.current.srcObject = cameraStream;
            videoRef.current.onloadedmetadata = () => {
              setIsCameraReady(true);
            };
          }
        } catch (error) {
          console.error('Error accessing camera:', error);
          toast({
            title: "Camera Access Error",
            description: "Could not access your camera. Please check permissions.",
            variant: "destructive"
          });
          onClose();
        }
      };
      
      initCamera();
    }
    
    // Clean up on component unmount or close
    return () => {
      if (stream) {
        stream.getTracks().forEach(track => track.stop());
        setStream(null);
        setIsCameraReady(false);
      }
    };
  }, [isOpen, stream, onClose, toast]);
  
  // Handle countdown timer
  useEffect(() => {
    if (countdown !== null && countdown > 0) {
      const timer = setTimeout(() => {
        setCountdown(countdown - 1);
      }, 1000);
      
      return () => clearTimeout(timer);
    } else if (countdown === 0) {
      capturePhoto();
    }
  }, [countdown]);
  
  const startCountdown = () => {
    setCountdown(3); // 3 second countdown
  };
  
  const capturePhoto = useCallback(async () => {
    if (!containerRef.current) return;
    
    try {
      const canvas = await html2canvas(containerRef.current, {
        useCORS: true,
        allowTaint: true,
        backgroundColor: null,
      });
      
      const image = canvas.toDataURL('image/png');
      setCapturedImage(image);
      
      toast({
        title: "Photo captured!",
        description: "Tap to save or retake your photo"
      });
    } catch (error) {
      console.error('Error capturing photo:', error);
      toast({
        title: "Capture failed",
        description: "Could not capture photo. Please try again.",
        variant: "destructive"
      });
    }
  }, [toast]);
  
  const retakePhoto = () => {
    setCapturedImage(null);
  };
  
  const savePhoto = () => {
    if (!capturedImage) return;
    
    // Create temporary link to download the image
    const link = document.createElement('a');
    link.href = capturedImage;
    link.download = `lighttup-selfie-${Date.now()}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    toast({
      title: "Saved!",
      description: "Photo saved to your device"
    });
  };
  
  const toggleEffects = () => {
    setShowEffects(!showEffects);
  };
  
  if (!isOpen) return null;
  
  // Get appropriate colors and styles based on current theme/mode
  const shadowColor = colorValues[currentColor].color;
  const getShapeClassName = () => {
    let baseClass = "absolute transform transition-all";
    
    if (currentMode === 'memory-pulse') {
      baseClass += " animate-fade-in-out";
    } else if (currentMode === 'color-cycle') {
      baseClass += " animate-pulse";
    }
    
    return baseClass;
  };

  return createPortal(
    <div className="fixed inset-0 bg-black z-50 flex flex-col">
      {/* Top bar */}
      <div className="flex justify-between items-center p-4">
        <button 
          onClick={onClose}
          className="text-white"
        >
          <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        </button>
        
        <h2 className="text-white text-xl font-bold">AR Light Selfie</h2>
        
        <button 
          onClick={toggleEffects}
          className="text-white"
        >
          <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M16.466 7.5C15.643 6.57 14.407 6 13 6c-2.21 0-4 1.79-4 4 0 .73.21 1.41.56 2"></path>
            <path d="M19.84 15.87c-.1.41-.36.76-.71 1.02m-11.1-4.76A3.015 3.015 0 0 0 9 15c0 1.66 1.34 3 3 3l5.25-.02c.71 0 1.37-.28 1.85-.74"></path>
            <path d="m2 2 20 20"></path>
          </svg>
        </button>
      </div>
      
      {/* Camera/Captured Image display */}
      <div className="flex-1 relative overflow-hidden" ref={containerRef}>
        {!capturedImage ? (
          <>
            <video 
              ref={videoRef}
              autoPlay 
              playsInline
              muted
              className="w-full h-full object-cover mirror"
            />
            
            {showEffects && (
              <div className="absolute inset-0 pointer-events-none overflow-hidden">
                {/* Light Overlay */}
                <div 
                  className={`absolute inset-0 opacity-50 ${currentMode === 'color-cycle' ? 'animate-color-cycle' : ''}`}
                  style={{ 
                    backgroundColor: currentMode === 'color-cycle' ? undefined : colorValues[currentColor].rgb,
                    mixBlendMode: 'screen' 
                  }}
                ></div>
                
                {/* Shapes */}
                <div className="absolute inset-0 flex items-center justify-center">
                  {/* Star Shape */}
                  {currentShape === 'star' && (
                    <svg 
                      className={`${getShapeClassName()} w-1/2 h-1/2 opacity-70`}
                      style={{ filter: `drop-shadow(0 0 20px ${shadowColor})` }}
                      viewBox="0 0 24 24" 
                      fill={shadowColor}
                    >
                      <path d="M12 2L15.09 8.26L22 9.27L17 14.14L18.18 21.02L12 17.77L5.82 21.02L7 14.14L2 9.27L8.91 8.26L12 2Z" />
                    </svg>
                  )}
                  
                  {/* Moon Shape */}
                  {currentShape === 'moon' && (
                    <svg 
                      className={`${getShapeClassName()} w-1/2 h-1/2 opacity-70`}
                      style={{ filter: `drop-shadow(0 0 20px ${shadowColor})` }}
                      viewBox="0 0 24 24" 
                      fill={shadowColor}
                    >
                      <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10 10-4.5 10-10S17.5 2 12 2zm0 18c-4.4 0-8-3.6-8-8s3.6-8 8-8 8 3.6 8 8-3.6 8-8 8z" />
                      <path d="M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12z" />
                    </svg>
                  )}
                  
                  {/* Orb Shape */}
                  {currentShape === 'orb' && (
                    <svg 
                      className={`${getShapeClassName()} w-1/2 h-1/2 opacity-70`}
                      style={{ filter: `drop-shadow(0 0 20px ${shadowColor})` }}
                      viewBox="0 0 24 24" 
                      fill={shadowColor}
                    >
                      <circle cx="12" cy="12" r="10" />
                    </svg>
                  )}
                  
                  {/* Lotus Shape */}
                  {currentShape === 'lotus' && (
                    <svg 
                      className={`${getShapeClassName()} w-1/2 h-1/2 opacity-70`}
                      style={{ filter: `drop-shadow(0 0 20px ${shadowColor})` }}
                      viewBox="0 0 24 24" 
                      fill={shadowColor}
                    >
                      <path d="M12 2C14.5 4 17 4.5 20 4C19.5 7 20 9.5 22 12C20 14.5 19.5 17 20 20C17 19.5 14.5 20 12 22C9.5 20 7 19.5 4 20C4.5 17 4 14.5 2 12C4 9.5 4.5 7 4 4C7 4.5 9.5 4 12 2Z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  )}
                </div>
                
                {/* Mode/Theme name display */}
                <div className="absolute bottom-8 left-0 right-0 flex justify-center">
                  <div className="bg-black bg-opacity-50 backdrop-blur-sm px-4 py-2 rounded-full">
                    <span className="text-white font-medium capitalize">
                      {currentMode.replace('-', ' ')} • {currentColor}
                    </span>
                  </div>
                </div>
              </div>
            )}
            
            {/* Countdown overlay */}
            {countdown !== null && (
              <div className="absolute inset-0 flex items-center justify-center bg-black bg-opacity-40">
                <span className="text-white text-8xl font-bold animate-pulse">
                  {countdown}
                </span>
              </div>
            )}
          </>
        ) : (
          <img 
            src={capturedImage} 
            alt="Captured selfie" 
            className="w-full h-full object-contain"
          />
        )}
      </div>
      
      {/* Bottom bar with controls */}
      <div className="p-4 flex justify-center items-center space-x-6">
        {!capturedImage ? (
          <>
            <button 
              onClick={startCountdown}
              disabled={!isCameraReady || countdown !== null}
              className="w-16 h-16 rounded-full bg-white flex items-center justify-center disabled:opacity-50"
            >
              <div className="w-14 h-14 rounded-full border-2 border-gray-300"></div>
            </button>
          </>
        ) : (
          <>
            <button 
              onClick={retakePhoto}
              className="p-3 rounded-full bg-gray-800 text-white"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"></path>
                <path d="M3 3v5h5"></path>
                <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"></path>
                <path d="M16 21h5v-5"></path>
              </svg>
            </button>
            
            <button 
              onClick={savePhoto}
              className="p-3 rounded-full bg-primary text-white"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                <polyline points="7 10 12 15 17 10"></polyline>
                <line x1="12" y1="15" x2="12" y2="3"></line>
              </svg>
            </button>
          </>
        )}
      </div>
    </div>,
    document.body
  );
}