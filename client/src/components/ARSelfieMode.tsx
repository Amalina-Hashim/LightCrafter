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

type CameraMode = 'photo' | 'video';
type CameraFacing = 'user' | 'environment';

export default function ARSelfieMode({ isOpen, onClose }: ARSelfieModeProps) {
  const { currentShape, currentColor, currentMode, colorValues } = useContext(LightContext);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [isCameraReady, setIsCameraReady] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [showEffects, setShowEffects] = useState(true);
  const [cameraMode, setCameraMode] = useState<CameraMode>('photo');
  const [cameraFacing, setCameraFacing] = useState<CameraFacing>('user');
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [recordedVideoURL, setRecordedVideoURL] = useState<string | null>(null);
  const [shapePosition, setShapePosition] = useState({ x: 50, y: 50 }); // Percentage values
  const [isDraggingShape, setIsDraggingShape] = useState(false);
  
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<number | null>(null);
  const { toast } = useToast();

  // Initialize camera 
  useEffect(() => {
    if (isOpen) {
      initCamera();
    }
    
    // Clean up on component unmount or close
    return () => {
      if (stream) {
        stream.getTracks().forEach(track => track.stop());
        setStream(null);
        setIsCameraReady(false);
      }
      
      if (recordingTimerRef.current) {
        window.clearInterval(recordingTimerRef.current);
        recordingTimerRef.current = null;
      }
      
      if (mediaRecorderRef.current && isRecording) {
        mediaRecorderRef.current.stop();
      }
      
      if (recordedVideoURL) {
        URL.revokeObjectURL(recordedVideoURL);
      }
    };
  }, [isOpen]);
  
  const initCamera = async () => {
    try {
      // Stop any existing stream
      if (stream) {
        stream.getTracks().forEach(track => track.stop());
      }
      
      console.log("Requesting camera with options:", { 
        video: { facingMode: cameraFacing },
        audio: cameraMode === 'video'
      });
      
      // Request camera and microphone permissions separately for better compatibility
      let videoStream;
      try {
        videoStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: cameraFacing },
          audio: false
        });
        console.log("Video stream obtained:", videoStream);
      } catch (err) {
        console.error("Failed to get video stream:", err);
        throw new Error("Could not access camera");
      }
      
      let combinedStream = videoStream;
      
      // If in video mode, request audio separately and combine streams
      if (cameraMode === 'video') {
        try {
          const audioStream = await navigator.mediaDevices.getUserMedia({
            video: false,
            audio: true
          });
          console.log("Audio stream obtained:", audioStream);
          
          // Combine video and audio tracks
          const videoTracks = videoStream.getVideoTracks();
          const audioTracks = audioStream.getAudioTracks();
          
          // Create a new MediaStream with both audio and video tracks
          combinedStream = new MediaStream([...videoTracks, ...audioTracks]);
          console.log("Combined stream created:", combinedStream);
        } catch (audioErr) {
          console.warn("Could not get audio, proceeding with video only:", audioErr);
          // Continue with video only
        }
      }
      
      setStream(combinedStream);
      
      if (videoRef.current) {
        videoRef.current.srcObject = combinedStream;
        videoRef.current.onloadedmetadata = () => {
          setIsCameraReady(true);
          console.log("Camera ready");
        };
      }
      
      // If previous video was recorded, discard it when switching cameras
      if (recordedVideoURL) {
        URL.revokeObjectURL(recordedVideoURL);
        setRecordedVideoURL(null);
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
      // Simplify to basic MediaRecorder for wider compatibility
      const mediaRecorder = new MediaRecorder(stream);
      
      mediaRecorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          recordedChunksRef.current.push(event.data);
          console.log("Chunk recorded:", event.data.size);
        }
      };
      
      mediaRecorder.onerror = (event) => {
        console.error("MediaRecorder error:", event);
        toast({
          title: "Recording Error",
          description: "An error occurred during recording.",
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
          const videoBlob = new Blob(recordedChunksRef.current, { type: 'video/webm' });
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
      
      // Request very frequent data availability events
      mediaRecorder.start(100); // Collect 100ms chunks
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
      
      {/* Camera/Captured Image/Video display */}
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
                
                {/* Draggable Shapes */}
                <div 
                  className="absolute inset-0 touch-manipulation"
                  onClick={(e) => {
                    // Update position directly on click
                    const container = containerRef.current;
                    if (container && !isRecording && !countdown) {
                      const rect = container.getBoundingClientRect();
                      const x = ((e.clientX - rect.left) / rect.width) * 100;
                      const y = ((e.clientY - rect.top) / rect.height) * 100;
                      setShapePosition({ x, y });
                    }
                  }}
                  onTouchStart={(e) => {
                    if (!isRecording && !countdown) {
                      e.preventDefault(); // Prevent scrolling
                      setIsDraggingShape(true);
                      // Update position based on touch
                      const touch = e.touches[0];
                      const container = containerRef.current;
                      if (container) {
                        const rect = container.getBoundingClientRect();
                        const x = ((touch.clientX - rect.left) / rect.width) * 100;
                        const y = ((touch.clientY - rect.top) / rect.height) * 100;
                        setShapePosition({ x, y });
                      }
                    }
                  }}
                  onTouchMove={(e) => {
                    if (isDraggingShape) {
                      e.preventDefault(); // Prevent scrolling
                      // Update position based on touch
                      const touch = e.touches[0];
                      const container = containerRef.current;
                      if (container) {
                        const rect = container.getBoundingClientRect();
                        const x = ((touch.clientX - rect.left) / rect.width) * 100;
                        const y = ((touch.clientY - rect.top) / rect.height) * 100;
                        setShapePosition({ x, y });
                      }
                    }
                  }}
                  onTouchEnd={(e) => {
                    e.preventDefault();
                    setIsDraggingShape(false);
                  }}
                  // Mouse events work better on desktop and some mobile browsers
                  onMouseDown={(e) => {
                    if (!isRecording && !countdown) {
                      setIsDraggingShape(true);
                      // Update position based on mouse
                      const container = containerRef.current;
                      if (container) {
                        const rect = container.getBoundingClientRect();
                        const x = ((e.clientX - rect.left) / rect.width) * 100;
                        const y = ((e.clientY - rect.top) / rect.height) * 100;
                        setShapePosition({ x, y });
                      }
                    }
                  }}
                  onMouseMove={(e) => {
                    if (isDraggingShape) {
                      // Update position based on mouse
                      const container = containerRef.current;
                      if (container) {
                        const rect = container.getBoundingClientRect();
                        const x = ((e.clientX - rect.left) / rect.width) * 100;
                        const y = ((e.clientY - rect.top) / rect.height) * 100;
                        setShapePosition({ x, y });
                      }
                    }
                  }}
                  onMouseUp={() => {
                    setIsDraggingShape(false);
                  }}
                  onMouseLeave={() => {
                    setIsDraggingShape(false);
                  }}
                >
                  {/* Instructions hint */}
                  {!isRecording && !capturedImage && !recordedVideoURL && !countdown && (
                    <div className="absolute top-16 left-0 right-0 text-center animate-fade-in-out">
                      <span className="bg-black bg-opacity-50 text-white px-3 py-1 rounded-full text-sm">
                        Drag to move shape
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