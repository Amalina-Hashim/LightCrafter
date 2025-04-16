import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import html2canvas from 'html2canvas';
import { useToast } from '@/hooks/use-toast';
import { LightMode, ShapeType, ColorTheme, ColorValues } from '@/types';

interface ARSelfieModeProps {
  isOpen: boolean;
  onClose: () => void;
  currentMode: LightMode;
  currentShape: ShapeType;
  currentColor: ColorTheme;
  colorValues: ColorValues;
}

type CameraMode = 'photo' | 'video';
type CameraFacing = 'user' | 'environment';

export default function ARSelfieMode({ 
  isOpen, 
  onClose, 
  currentMode, 
  currentShape, 
  currentColor, 
  colorValues 
}: ARSelfieModeProps) {
  const { toast } = useToast();
  const [cameraMode, setCameraMode] = useState<CameraMode>('photo');
  const [cameraFacing, setCameraFacing] = useState<CameraFacing>('user');
  const [showEffects, setShowEffects] = useState(true);
  
  // Camera state
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [isCameraReady, setIsCameraReady] = useState(false);
  const [cameraPermissionDenied, setCameraPermissionDenied] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  
  // Photo/Video capture state
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [recordedVideoURL, setRecordedVideoURL] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [countdown, setCountdown] = useState<number | null>(null);
  
  // Refs for recording
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<number | null>(null);
  
  // Shape positioning state
  const [shapePosition, setShapePosition] = useState({ x: 50, y: 50 });
  const [isDraggingShape, setIsDraggingShape] = useState(false);
  
  // Detect iOS for special handling
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
  
  // Initialize camera when modal opens
  useEffect(() => {
    if (isOpen && !stream) {
      // Delay camera initialization to avoid issues with animation
      const timer = setTimeout(() => {
        initCamera();
      }, 500);
      
      return () => clearTimeout(timer);
    }
    
    // Clean up on close
    return () => {
      if (stream) {
        stream.getTracks().forEach(track => track.stop());
        setStream(null);
        setIsCameraReady(false);
      }
      
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      
      if (recordingTimerRef.current) {
        window.clearInterval(recordingTimerRef.current);
        recordingTimerRef.current = null;
      }
      
      if (recordedVideoURL) {
        URL.revokeObjectURL(recordedVideoURL);
        setRecordedVideoURL(null);
      }
    };
  }, [isOpen]);
  
  const initCamera = async () => {
    try {
      // Clean up any existing streams
      if (stream) {
        stream.getTracks().forEach(track => track.stop());
      }
      
      // Reset camera state
      setIsCameraReady(false);
      setCameraPermissionDenied(false); // Reset permission denied state

      console.log(`Attempting to access camera with facing mode: ${cameraFacing}`);
      
      // Simplified approach for iOS
      let constraints;
      if (isIOS) {
        console.log("Using iOS-specific camera constraints");
        // For iOS: Use the most basic constraints first to get any camera
        constraints = { 
          video: true,
          audio: cameraMode === 'video' 
        };
      } else {
        // For other browsers: Use standard constraints
        constraints = {
          video: {
            facingMode: cameraFacing,
          },
          audio: cameraMode === 'video'
        };
      }
      
      try {
        // Request camera access
        console.log("Requesting getUserMedia with constraints:", JSON.stringify(constraints));
        const mediaStream = await navigator.mediaDevices.getUserMedia(constraints);
        console.log("Camera access granted successfully!");
        
        // Set the stream and attach to video element
        setStream(mediaStream);
        if (videoRef.current) {
          videoRef.current.srcObject = mediaStream;
          console.log("Stream attached to video element");
        }
        
        // On iOS, if we need the back camera, try to select it specifically
        if (isIOS && cameraFacing === 'environment') {
          try {
            // For iOS, enumerate devices after we have initial permission
            console.log("iOS: Attempting to identify back camera");
            const devices = await navigator.mediaDevices.enumerateDevices();
            const videoDevices = devices.filter(device => device.kind === 'videoinput');
            console.log("Available cameras:", videoDevices.length);
            
            if (videoDevices.length > 1) {
              // On most iOS devices, the back camera is the last in the list
              const backCamera = videoDevices[videoDevices.length - 1];
              console.log("Selected back camera:", backCamera.label || "unnamed camera");
              
              // Stop the current stream
              mediaStream.getTracks().forEach(track => track.stop());
              
              // Request specific camera
              const backCameraStream = await navigator.mediaDevices.getUserMedia({
                video: { deviceId: { exact: backCamera.deviceId } },
                audio: cameraMode === 'video'
              });
              
              // Update stream
              setStream(backCameraStream);
              if (videoRef.current) {
                videoRef.current.srcObject = backCameraStream;
              }
              console.log("Successfully switched to back camera");
            }
          } catch (err) {
            console.log("Could not switch to back camera, using default:", err);
            // We already have a working stream, so this is just a nice-to-have
          }
        }
        
        // Set up video element events
        if (videoRef.current) {
          videoRef.current.onloadedmetadata = () => {
            console.log("Video metadata loaded");
            
            // For iOS: Play must be called in response to user interaction
            if (videoRef.current) {
              const playPromise = videoRef.current.play();
              if (playPromise) {
                playPromise
                  .then(() => {
                    console.log("Video playback started successfully");
                    setIsCameraReady(true);
                  })
                  .catch(err => {
                    console.error("Video playback was prevented:", err);
                    // For iOS: We might need user interaction
                    if (isIOS) {
                      console.log("iOS requires user interaction for autoplay");
                      setIsCameraReady(true); // Still mark as ready so UI shows up
                    }
                  });
              } else {
                setIsCameraReady(true);
              }
            }
          };
        }
        
        // Fallback timer in case the events don't fire
        setTimeout(() => {
          if (!isCameraReady) {
            console.log("Setting camera ready via fallback timeout");
            setIsCameraReady(true);
          }
        }, 2000);
        
      } catch (err) {
        // Handle permission denial or device unavailability
        console.error("getUserMedia error:", err);
        setCameraPermissionDenied(true);
        throw err; // Re-throw for the outer catch
      }
      
    } catch (error: any) {
      console.error("Camera access failed:", error);
      
      // Provide a helpful error message based on the error
      let errorMessage = "Could not access camera. ";
      
      if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
        errorMessage += "Camera permission was denied. Please allow camera access in your browser settings.";
        setCameraPermissionDenied(true);
      } else if (error.name === 'NotFoundError' || error.name === 'DevicesNotFoundError') {
        errorMessage += "No camera was found on your device.";
      } else if (error.name === 'NotReadableError' || error.name === 'TrackStartError') {
        errorMessage += "Camera is already in use by another application.";
      } else {
        errorMessage += "Please check permissions and try again.";
      }
      
      toast({
        title: "Camera Error",
        description: errorMessage,
        variant: "destructive"
      });
    }
  };
  
  // Effect to handle camera mode or facing direction changes
  useEffect(() => {
    if (isOpen && isCameraReady) {
      initCamera();
    }
  }, [cameraMode, cameraFacing]);
  
  // Handle countdown timer
  useEffect(() => {
    if (countdown !== null && countdown > 0) {
      const timer = setTimeout(() => {
        setCountdown(countdown - 1);
      }, 1000);
      
      return () => clearTimeout(timer);
    } else if (countdown === 0) {
      capturePhoto();
      // Reset countdown to null after taking photo
      setCountdown(null);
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
  
  const toggleRecording = useCallback(() => {
    if (isRecording) {
      // Stop recording
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      
      if (recordingTimerRef.current) {
        window.clearInterval(recordingTimerRef.current);
        recordingTimerRef.current = null;
      }
    } else {
      // Start recording
      startRecording();
    }
  }, [isRecording]);
  
  const startRecording = useCallback(() => {
    if (!stream) {
      toast({
        title: "Camera Error",
        description: "No camera stream available. Please restart the camera.",
        variant: "destructive"
      });
      return;
    }
    
    recordedChunksRef.current = [];
    setRecordingTime(0);
    
    try {
      // Try to work with more specific MIME types for better compatibility
      // Especially on mobile devices
      let options;
      if (MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')) {
        options = { mimeType: 'video/webm;codecs=vp9,opus' };
        console.log("Using vp9 codec");
      } else if (MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')) {
        options = { mimeType: 'video/webm;codecs=vp8,opus' };
        console.log("Using vp8 codec");
      } else if (MediaRecorder.isTypeSupported('video/webm')) {
        options = { mimeType: 'video/webm' };
        console.log("Using webm container");
      } else if (MediaRecorder.isTypeSupported('video/mp4')) {
        // Try mp4 for iOS support
        options = { mimeType: 'video/mp4' };
        console.log("Using mp4 container");
      } else {
        // Fall back to default options
        options = {};
        console.log("Using default recorder options");
      }
      
      const mediaRecorder = new MediaRecorder(stream, options);
      
      // Ensure frequent data capture for mobile
      mediaRecorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          recordedChunksRef.current.push(event.data);
          console.log("Recorded chunk of size:", event.data.size);
        }
      };
      
      mediaRecorder.onerror = (event) => {
        console.error("MediaRecorder error:", event);
        toast({
          title: "Recording Error",
          description: "Could not record video. Please try again.",
          variant: "destructive"
        });
      };
      
      mediaRecorder.onstop = () => {
        if (recordedChunksRef.current.length === 0) {
          toast({
            title: "Recording Error",
            description: "No video data was captured. Please try again.",
            variant: "destructive"
          });
          return;
        }
        
        try {
          // Determine the best MIME type for the blob
          const mimeType = mediaRecorder.mimeType || 'video/webm';
          console.log("Creating blob with type:", mimeType);
          
          const videoBlob = new Blob(recordedChunksRef.current, { type: mimeType });
          const videoUrl = URL.createObjectURL(videoBlob);
          setRecordedVideoURL(videoUrl);
          setIsRecording(false);
          
          toast({
            title: "Recording complete",
            description: "Your video is ready to save"
          });
        } catch (error) {
          console.error("Error creating video blob:", error);
          toast({
            title: "Processing Error",
            description: "Could not process the recorded video.",
            variant: "destructive"
          });
        }
      };
      
      // Update recording time every second
      recordingTimerRef.current = window.setInterval(() => {
        setRecordingTime(prevTime => prevTime + 1);
      }, 1000);
      
      // Use smaller time slices for mobile
      mediaRecorder.start(250); // Collect chunks more frequently for mobile
      mediaRecorderRef.current = mediaRecorder;
      setIsRecording(true);
      
      console.log("Recording started with MediaRecorder state:", mediaRecorder.state);
      
      toast({
        title: "Recording started",
        description: "Press the button again to stop recording"
      });
    } catch (error) {
      console.error('Error starting recording:', error);
      toast({
        title: "Recording Error",
        description: "Could not start recording. Please try again.",
        variant: "destructive"
      });
    }
  }, [stream, toast]);
  
  const retakePhoto = () => {
    setCapturedImage(null);
  };
  
  const discardVideo = () => {
    if (recordedVideoURL) {
      URL.revokeObjectURL(recordedVideoURL);
      setRecordedVideoURL(null);
    }
  };
  
  const savePhoto = () => {
    if (!capturedImage) return;
    
    // Create temporary link to download the image
    const link = document.createElement('a');
    link.href = capturedImage;
    link.download = `lighttup-photo-${Date.now()}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    toast({
      title: "Saved!",
      description: "Photo saved to your device"
    });
  };
  
  const saveVideo = () => {
    if (!recordedVideoURL) return;
    
    const link = document.createElement('a');
    link.href = recordedVideoURL;
    // Use .mp4 extension which is more widely supported
    link.download = `lighttup-video-${Date.now()}.mp4`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    toast({
      title: "Saved!",
      description: "Video saved to your device"
    });
  };
  
  const toggleCameraFacing = () => {
    setCameraFacing(prev => prev === 'user' ? 'environment' : 'user');
  };
  
  const toggleCameraMode = () => {
    // Discard any existing media before switching modes
    if (capturedImage) {
      setCapturedImage(null);
    }
    
    if (recordedVideoURL) {
      URL.revokeObjectURL(recordedVideoURL);
      setRecordedVideoURL(null);
    }
    
    setCameraMode(prev => prev === 'photo' ? 'video' : 'photo');
  };
  
  const toggleEffects = () => {
    setShowEffects(!showEffects);
  };
  
  const formatTime = (seconds: number) => {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes.toString().padStart(2, '0')}:${remainingSeconds.toString().padStart(2, '0')}`;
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
        
        <h2 className="text-white text-xl font-bold">Light AR {cameraMode === 'photo' ? 'Camera' : 'Video'}</h2>
        
        <div className="flex items-center space-x-3">
          <button 
            onClick={toggleCameraMode}
            className="text-white"
            disabled={isRecording}
          >
            {cameraMode === 'photo' ? (
              <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="m22 8-6 4 6 4V8Z"></path>
                <rect width="14" height="12" x="2" y="6" rx="2" ry="2"></rect>
              </svg>
            ) : (
              <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"></path>
                <circle cx="12" cy="13" r="3"></circle>
              </svg>
            )}
          </button>
          
          <button 
            onClick={toggleEffects}
            className="text-white"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              {showEffects ? (
                <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
              ) : (
                <path d="M16.466 7.5C15.643 6.57 14.407 6 13 6c-2.21 0-4 1.79-4 4 0 .73.21 1.41.56 2" />
              )}
              <path d="M19.84 15.87c-.1.41-.36.76-.71 1.02m-11.1-4.76A3.015 3.015 0 0 0 9 15c0 1.66 1.34 3 3 3l5.25-.02c.71 0 1.37-.28 1.85-.74" />
              {!showEffects && <path d="m2 2 20 20" />}
            </svg>
          </button>
        </div>
      </div>
      
      {/* Camera permission denied screen */}
      {cameraPermissionDenied && (
        <div className="flex-1 flex flex-col items-center justify-center p-6 bg-gray-900">
          <svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="text-red-500 mb-4">
            <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"></path>
            <circle cx="12" cy="13" r="3"></circle>
            <line x1="4" y1="20" x2="20" y2="4" className="text-red-500 stroke-2"></line>
          </svg>
          <h3 className="text-white text-xl font-bold mb-2">Camera Access Required</h3>
          <p className="text-gray-300 text-center mb-6">
            Please allow camera access in your browser settings to use AR camera features.
          </p>
          <button 
            onClick={() => {
              setCameraPermissionDenied(false);
              initCamera();
            }}
            className="bg-primary text-white px-6 py-3 rounded-lg font-medium"
          >
            Try Again
          </button>
        </div>
      )}
      
      {/* Camera/Captured Image/Video display */}
      {!cameraPermissionDenied && (
        <div className="flex-1 relative overflow-hidden" ref={containerRef}>
          {/* Captured photo */}
          {capturedImage && (
            <img 
              src={capturedImage} 
              alt="Captured photo" 
              className="w-full h-full object-contain"
            />
          )}
          
          {/* Recorded video */}
          {recordedVideoURL && !capturedImage && (
            <video 
              src={recordedVideoURL}
              className="w-full h-full object-contain"
              controls
              autoPlay
            />
          )}
          
          {/* Live camera feed */}
          {!capturedImage && !recordedVideoURL && (
            <>
              <video 
                ref={videoRef}
                autoPlay 
                playsInline
                muted
                className={`w-full h-full object-cover ${cameraFacing === 'user' ? 'mirror' : ''}`}
              />
              
              {/* Recording indicator */}
              {isRecording && (
                <div className="absolute top-4 left-0 right-0 flex justify-center">
                  <div className="bg-black bg-opacity-50 backdrop-blur-sm px-4 py-2 rounded-full flex items-center">
                    <div className="w-3 h-3 rounded-full bg-red-500 mr-2 animate-pulse"></div>
                    <span className="text-white font-medium">
                      REC {formatTime(recordingTime)}
                    </span>
                  </div>
                </div>
              )}
              
              {showEffects && (
                <div className="absolute inset-0 pointer-events-none overflow-hidden">
                  {/* Light Overlay */}
                  <div 
                    className={`absolute inset-0 opacity-50 ${currentMode === 'color-cycle' ? 'animate-color-cycle' : 
                               currentMode === 'memory-pulse' ? 'animate-fade-in-out' : ''}`}
                    style={{ 
                      backgroundColor: currentMode === 'color-cycle' ? undefined : colorValues[currentColor].rgb,
                      mixBlendMode: 'screen' 
                    }}
                  ></div>
                  
                  {/* Simple Shape Control */}
                  <div className="absolute inset-0">
                    {/* Enhanced touch and drag overlay for iOS and mobile */}
                    <div 
                      className="absolute inset-0 z-10"
                      style={{ touchAction: 'none' }}
                      onClick={(e) => {
                        // Move shape to clicked position (for desktop)
                        const container = containerRef.current;
                        if (container && !isRecording && !countdown) {
                          console.log("Shape position updated via click");
                          const rect = container.getBoundingClientRect();
                          const x = ((e.clientX - rect.left) / rect.width) * 100;
                          const y = ((e.clientY - rect.top) / rect.height) * 100;
                          setShapePosition({ x, y });
                        }
                      }}
                      onTouchStart={(e) => {
                        // For mobile - use touch events
                        const container = containerRef.current;
                        if (container && !isRecording && !countdown) {
                          // For iOS we prevent default to avoid zoom/pan
                          e.preventDefault();
                          e.stopPropagation();
                          
                          console.log("Shape touch started at:", e.touches[0].clientX, e.touches[0].clientY);
                          setIsDraggingShape(true);
                          
                          const touch = e.touches[0];
                          const rect = container.getBoundingClientRect();
                          const x = ((touch.clientX - rect.left) / rect.width) * 100;
                          const y = ((touch.clientY - rect.top) / rect.height) * 100;
                          
                          // Immediately update shape position and give visual feedback
                          setShapePosition({ x, y });
                          
                          // For iOS: provide visual feedback in a simpler way
                          if (isIOS) {
                            // Flash the screen slightly with an overlay div
                            const flashContainer = containerRef.current;
                            if (flashContainer) {
                              const flash = document.createElement('div');
                              flash.style.position = 'absolute';
                              flash.style.top = '0';
                              flash.style.left = '0';
                              flash.style.right = '0';
                              flash.style.bottom = '0';
                              flash.style.backgroundColor = 'rgba(255,255,255,0.2)';
                              flash.style.pointerEvents = 'none';
                              flash.style.transition = 'opacity 0.3s ease-out';
                              flash.style.zIndex = '999';
                              
                              flashContainer.appendChild(flash);
                              
                              // Fade out
                              setTimeout(() => {
                                flash.style.opacity = '0';
                                setTimeout(() => {
                                  if (flashContainer.contains(flash)) {
                                    flashContainer.removeChild(flash);
                                  }
                                }, 300);
                              }, 50);
                            }
                          }
                        }
                      }}
                      onTouchMove={(e) => {
                        // Update position during drag for iOS
                        const container = containerRef.current;
                        if (container && isDraggingShape && !isRecording && !countdown) {
                          // Critical for iOS to prevent scrolling
                          e.preventDefault();
                          e.stopPropagation();
                          
                          const touch = e.touches[0];
                          const rect = container.getBoundingClientRect();
                          const x = ((touch.clientX - rect.left) / rect.width) * 100;
                          const y = ((touch.clientY - rect.top) / rect.height) * 100;
                          
                          console.log("Shape dragging to:", x, y);
                          
                          // For iOS: add a little animation to make movement more fluid
                          requestAnimationFrame(() => {
                            setShapePosition({ x, y });
                          });
                        }
                      }}
                      onTouchEnd={(e) => {
                        // End drag - critical for mobile UX to clean up properly
                        e.preventDefault();
                        e.stopPropagation();
                        console.log("Shape touch ended");
                        setIsDraggingShape(false);
                      }}
                    ></div>
                    {/* Instructions hint */}
                    {!isRecording && !capturedImage && !recordedVideoURL && !countdown && (
                      <div className="absolute top-16 left-0 right-0 text-center animate-fade-in-out">
                        <span className="bg-black bg-opacity-50 text-white px-3 py-1 rounded-full text-sm">
                          Tap to move shape
                        </span>
                      </div>
                    )}
                    
                    {/* Star Shape */}
                    {currentShape === 'star' && (
                      <div 
                        className="absolute pointer-events-none shape-draggable"
                        style={{ 
                          left: `${shapePosition.x}%`, 
                          top: `${shapePosition.y}%`, 
                          transform: 'translate(-50%, -50%)',
                          cursor: isDraggingShape ? 'grabbing' : 'grab'
                        }}
                      >
                        <svg 
                          className={`${getShapeClassName()} w-32 h-32 sm:w-40 sm:h-40 md:w-48 md:h-48 opacity-70`}
                          style={{ filter: `drop-shadow(0 0 20px ${shadowColor})` }}
                          viewBox="0 0 24 24" 
                          fill={shadowColor}
                        >
                          <path d="M12 2L15.09 8.26L22 9.27L17 14.14L18.18 21.02L12 17.77L5.82 21.02L7 14.14L2 9.27L8.91 8.26L12 2Z" />
                        </svg>
                      </div>
                    )}
                    
                    {/* Moon Shape */}
                    {currentShape === 'moon' && (
                      <div 
                        className="absolute pointer-events-none"
                        style={{ 
                          left: `${shapePosition.x}%`, 
                          top: `${shapePosition.y}%`, 
                          transform: 'translate(-50%, -50%)',
                          cursor: isDraggingShape ? 'grabbing' : 'grab'
                        }}
                      >
                        <svg 
                          className={`${getShapeClassName()} w-32 h-32 sm:w-40 sm:h-40 md:w-48 md:h-48 opacity-70`}
                          style={{ filter: `drop-shadow(0 0 20px ${shadowColor})` }}
                          viewBox="0 0 24 24" 
                          fill={shadowColor}
                        >
                          <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10 10-4.5 10-10S17.5 2 12 2zm0 18c-4.4 0-8-3.6-8-8s3.6-8 8-8 8 3.6 8 8-3.6 8-8 8z" />
                          <path d="M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12z" />
                        </svg>
                      </div>
                    )}
                    
                    {/* Orb Shape */}
                    {currentShape === 'orb' && (
                      <div 
                        className="absolute pointer-events-none"
                        style={{ 
                          left: `${shapePosition.x}%`, 
                          top: `${shapePosition.y}%`, 
                          transform: 'translate(-50%, -50%)',
                          cursor: isDraggingShape ? 'grabbing' : 'grab'
                        }}
                      >
                        <svg 
                          className={`${getShapeClassName()} w-32 h-32 sm:w-40 sm:h-40 md:w-48 md:h-48 opacity-70`}
                          style={{ filter: `drop-shadow(0 0 20px ${shadowColor})` }}
                          viewBox="0 0 24 24" 
                          fill={shadowColor}
                        >
                          <circle cx="12" cy="12" r="10" />
                        </svg>
                      </div>
                    )}
                    
                    {/* Lotus Shape */}
                    {currentShape === 'lotus' && (
                      <div 
                        className="absolute pointer-events-none"
                        style={{ 
                          left: `${shapePosition.x}%`, 
                          top: `${shapePosition.y}%`, 
                          transform: 'translate(-50%, -50%)',
                          cursor: isDraggingShape ? 'grabbing' : 'grab'
                        }}
                      >
                        <svg 
                          className={`${getShapeClassName()} w-32 h-32 sm:w-40 sm:h-40 md:w-48 md:h-48 opacity-70`}
                          style={{ filter: `drop-shadow(0 0 20px ${shadowColor})` }}
                          viewBox="0 0 24 24" 
                          fill={shadowColor}
                        >
                          <path d="M12 2C14.5 4 17 4.5 20 4C19.5 7 20 9.5 22 12C20 14.5 19.5 17 20 20C17 19.5 14.5 20 12 22C9.5 20 7 19.5 4 20C4.5 17 4 14.5 2 12C4 9.5 4.5 7 4 4C7 4.5 9.5 4 12 2Z" />
                          <circle cx="12" cy="12" r="3" />
                        </svg>
                      </div>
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
          )}
        </div>
      )}
      
      {/* Bottom bar with controls */}
      <div className="p-4 flex justify-between items-center">
        {/* Left side - Camera flip button */}
        <button 
          onClick={toggleCameraFacing}
          disabled={capturedImage !== null || recordedVideoURL !== null || isRecording}
          className={`p-3 rounded-full text-white ${capturedImage || recordedVideoURL || isRecording ? 'opacity-50' : ''}`}
        >
          <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6z"></path>
            <path d="M17 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"></path>
            <path d="M14 19c0-3-2.4-5-5.5-5S3 16 3 19"></path>
            <path d="M21 19c0-3-2.4-5-5.5-5-1.5 0-2.8.5-3.5 1.4"></path>
          </svg>
        </button>
        
        {/* Center - Capture/Record button */}
        {!capturedImage && !recordedVideoURL ? (
          <button 
            onClick={cameraMode === 'photo' ? startCountdown : toggleRecording}
            disabled={!isCameraReady || (cameraMode === 'photo' && countdown !== null)}
            className={`w-16 h-16 rounded-full ${isRecording ? 'bg-red-500' : 'bg-white'} flex items-center justify-center disabled:opacity-50 ${isRecording ? 'border-4 border-white' : ''}`}
          >
            {cameraMode === 'photo' || !isRecording ? (
              <div className={`${isRecording ? 'w-8 h-8 rounded-sm' : 'w-14 h-14 rounded-full border-2 border-gray-300'}`}></div>
            ) : (
              <div className="w-8 h-8 rounded-sm bg-red-500"></div>
            )}
          </button>
        ) : (
          <div className="flex space-x-4">
            <button 
              onClick={capturedImage ? retakePhoto : discardVideo}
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
              onClick={capturedImage ? savePhoto : saveVideo}
              className="p-3 rounded-full bg-primary text-white"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                <polyline points="7 10 12 15 17 10"></polyline>
                <line x1="12" y1="15" x2="12" y2="3"></line>
              </svg>
            </button>
          </div>
        )}
        
        {/* Right side - Empty space to balance layout when no media is captured */}
        <div className="w-12"></div>
      </div>
    </div>,
    document.body
  );
}