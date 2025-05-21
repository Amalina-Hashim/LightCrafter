import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import html2canvas from 'html2canvas';
import { useToast } from '@/hooks/use-toast';
import { LightMode, ShapeType, ColorTheme, ColorValues } from '@/types';

// Constants for video recording
const VIDEO_RECORDING_QUALITY = {
  width: { ideal: 1280 },
  height: { ideal: 720 },
  frameRate: { ideal: 30 }
};

// MIME types for recording
const PREFERRED_MIME_TYPES = [
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
  'video/mp4'
];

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
  
  // Canvas-based recording
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const canvasStreamRef = useRef<MediaStream | null>(null);
  const canvasContextRef = useRef<CanvasRenderingContext2D | null>(null);
  
  // Direct reference for recording state to avoid React state closure issues
  const isRecordingRef = useRef<boolean>(false);
  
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
      
      // Clean up any stored thumbnails
      if (localStorage.getItem('ar_recording_thumbnail')) {
        localStorage.removeItem('ar_recording_thumbnail');
        console.log("🧹 Cleaned up thumbnail on component unmount");
      }
      
      // Clean up canvas-based recording resources
      if (canvasStreamRef.current) {
        console.log("🎬 [CANVAS-RECORD] Cleaning up canvas stream tracks on unmount");
        canvasStreamRef.current.getTracks().forEach(track => track.stop());
        canvasStreamRef.current = null;
      }
      
      // Clear canvas reference
      canvasRef.current = null;
      canvasContextRef.current = null;
    };
  }, [isOpen]);
  
  const initCamera = async () => {
    console.log("📷 [CAMERA] initCamera called, browser info:", 
      navigator.userAgent, 
      "OS:", isIOS ? "iOS" : "Other", 
      "Mode:", cameraMode,
      "Facing:", cameraFacing);
    
    try {
      // Clean up any existing streams
      if (stream) {
        console.log("📷 [CAMERA] Stopping existing tracks");
        stream.getTracks().forEach(track => {
          console.log(`📷 [CAMERA] Stopping track: ${track.kind}, readyState: ${track.readyState}`);
          track.stop();
        });
      }
      
      // Reset camera state
      setIsCameraReady(false);
      setCameraPermissionDenied(false); // Reset permission denied state

      console.log(`📷 [CAMERA] Attempting to access camera with facing mode: ${cameraFacing}`);
      
      // Check what capabilities are available
      console.log("📷 [CAMERA] MediaDevices capabilities:", 
        navigator.mediaDevices ? "Available" : "Not available",
        "getUserMedia:", typeof navigator.mediaDevices?.getUserMedia === 'function' ? "Function" : "Not a function",
        "enumerateDevices:", typeof navigator.mediaDevices?.enumerateDevices === 'function' ? "Function" : "Not a function");
      
      // Log available devices first
      try {
        if (navigator.mediaDevices && navigator.mediaDevices.enumerateDevices) {
          const devices = await navigator.mediaDevices.enumerateDevices();
          console.log("📷 [CAMERA] Available devices before permission request:", 
            devices.map(d => ({ kind: d.kind, label: d.label || "unlabeled", deviceId: d.deviceId.substring(0, 5) + "..." })));
        }
      } catch (err: any) {
        console.log("📷 [CAMERA] Could not enumerate devices before permission:", err?.message || "Unknown error");
      }
      
      // Improved approach for all mobile browsers
      let constraints;
      const isAndroid = /Android/.test(navigator.userAgent);
      const isMobile = isIOS || isAndroid;
      
      if (isMobile) {
        console.log(`📷 [CAMERA] Using mobile-optimized constraints for ${isIOS ? "iOS" : "Android"}`);
        
        // For mobile browsers, we need to use the simplest constraints initially
        constraints = { 
          video: true, // Simple boolean for initial access
          audio: cameraMode === 'video' 
        };
        
        console.log("📷 [CAMERA] Mobile constraints:", JSON.stringify(constraints));
      } else {
        // For desktop browsers: Use standard constraints
        constraints = {
          video: {
            facingMode: cameraFacing,
          },
          audio: cameraMode === 'video'
        };
        console.log("📷 [CAMERA] Desktop constraints:", JSON.stringify(constraints));
      }
      
      try {
        // Request camera access
        console.log("📷 [CAMERA] Calling getUserMedia with constraints:", JSON.stringify(constraints));
        const mediaStream = await navigator.mediaDevices.getUserMedia(constraints);
        
        console.log("📷 [CAMERA] Camera access granted successfully!");
        console.log("📷 [CAMERA] Stream tracks:", mediaStream.getTracks().map(t => ({
          kind: t.kind,
          label: t.label,
          readyState: t.readyState,
          enabled: t.enabled,
          muted: t.muted
        })));
        
        // Set the stream and attach to video element
        console.log("📷 [CAMERA] Setting stream and attaching to video element");
        setStream(mediaStream);
        
        if (videoRef.current) {
          console.log("📷 [CAMERA] Video ref exists, attaching stream");
          videoRef.current.srcObject = mediaStream;
          console.log("📷 [CAMERA] Video element properties:", {
            readyState: videoRef.current.readyState,
            muted: videoRef.current.muted,
            poster: videoRef.current.poster ? "exists" : "none",
            autoplay: videoRef.current.autoplay,
            controls: videoRef.current.controls,
            paused: videoRef.current.paused,
            currentTime: videoRef.current.currentTime,
            videoWidth: videoRef.current.videoWidth,
            videoHeight: videoRef.current.videoHeight
          });
        } else {
          console.error("📷 [CAMERA] Video ref is null, cannot attach stream");
        }
        
        // Now that we have permission, enumerate devices again to get complete info
        try {
          console.log("📷 [CAMERA] Enumerating devices after permission granted");
          const devices = await navigator.mediaDevices.enumerateDevices();
          const videoDevices = devices.filter(device => device.kind === 'videoinput');
          console.log("📷 [CAMERA] Available cameras after permission:", videoDevices.map(d => ({
            label: d.label || "unlabeled",
            deviceId: d.deviceId.substring(0, 5) + "..."
          })));
          
          // On iOS, if we need the back camera, try to select it specifically
          if (isIOS && cameraFacing === 'environment' && videoDevices.length > 1) {
            console.log("📷 [CAMERA] iOS: Attempting to select back camera specifically");
            
            // Some iOS devices have labels, some don't. If we have labels, try to find "back" camera
            const backCameraByLabel = videoDevices.find(device => 
              device.label.toLowerCase().includes('back') || 
              device.label.toLowerCase().includes('rear'));
              
            // Otherwise use the last device (typically rear camera)
            const backCamera = backCameraByLabel || videoDevices[videoDevices.length - 1];
            
            console.log("📷 [CAMERA] Selected back camera:", 
              backCamera ? (backCamera.label || "unlabeled") : "none found");
              
            if (backCamera) {
              try {
                console.log("📷 [CAMERA] Stopping current stream to switch to back camera");
                // Stop the current stream
                mediaStream.getTracks().forEach(track => track.stop());
                
                // Specific request for back camera
                const backCameraConstraints = {
                  video: { deviceId: { exact: backCamera.deviceId } },
                  audio: cameraMode === 'video'
                };
                
                console.log("📷 [CAMERA] Requesting back camera with constraints:", JSON.stringify(backCameraConstraints));
                const backCameraStream = await navigator.mediaDevices.getUserMedia(backCameraConstraints);
                
                console.log("📷 [CAMERA] Got back camera stream:", backCameraStream.getTracks().map(t => ({
                  kind: t.kind,
                  label: t.label
                })));
                
                // Update stream
                setStream(backCameraStream);
                if (videoRef.current) {
                  videoRef.current.srcObject = backCameraStream;
                  console.log("📷 [CAMERA] Attached back camera stream to video element");
                }
              } catch (err: any) {
                console.error("📷 [CAMERA] Back camera switch failed:", err?.message || "Unknown error");
                // Keep using the stream we already have
                console.log("📷 [CAMERA] Continuing with initial stream");
              }
            }
          }
        } catch (err: any) {
          console.error("📷 [CAMERA] Error enumerating devices after permission:", err?.message || "Unknown error");
        }
        
        // Set up video element events with detailed logging
        if (videoRef.current) {
          console.log("📷 [CAMERA] Setting up video element event handlers");
          
          videoRef.current.onloadedmetadata = () => {
            console.log("📷 [CAMERA] Video onloadedmetadata fired", {
              readyState: videoRef.current?.readyState,
              videoWidth: videoRef.current?.videoWidth,
              videoHeight: videoRef.current?.videoHeight
            });
            
            // For iOS: Play must be called in response to user interaction
            if (videoRef.current) {
              console.log("📷 [CAMERA] Attempting to play video");
              const playPromise = videoRef.current.play();
              
              if (playPromise) {
                playPromise
                  .then(() => {
                    console.log("📷 [CAMERA] Video playback started successfully");
                    setIsCameraReady(true);
                  })
                  .catch(err => {
                    console.error("📷 [CAMERA] Video playback was prevented:", err);
                    
                    // For iOS: We might need user interaction
                    if (isIOS) {
                      console.log("📷 [CAMERA] iOS requires user interaction for autoplay");
                      setIsCameraReady(true); // Still mark as ready so UI shows up
                    }
                  });
              } else {
                console.log("📷 [CAMERA] Play() didn't return a promise, assuming playback started");
                setIsCameraReady(true);
              }
            }
          };
          
          // Additional event handlers for debugging
          videoRef.current.oncanplay = () => console.log("📷 [CAMERA] Video oncanplay fired");
          videoRef.current.onplay = () => console.log("📷 [CAMERA] Video onplay fired");
          videoRef.current.onplaying = () => console.log("📷 [CAMERA] Video onplaying fired");
          videoRef.current.onerror = (e) => console.error("📷 [CAMERA] Video onerror fired:", e);
        }
        
        // Fallback timer in case the events don't fire
        setTimeout(() => {
          if (!isCameraReady) {
            console.log("📷 [CAMERA] Setting camera ready via fallback timeout");
            setIsCameraReady(true);
          }
        }, 2000);
        
      } catch (err: any) {
        // Handle permission denial or device unavailability
        console.error("📷 [CAMERA] getUserMedia error:", 
          err, 
          "Name:", err?.name || "Unknown", 
          "Message:", err?.message || "Unknown error");
        setCameraPermissionDenied(true);
        throw err; // Re-throw for the outer catch
      }
      
    } catch (error: any) {
      console.error("📷 [CAMERA] Camera access failed:", error);
      console.error("📷 [CAMERA] Error details - Name:", error.name, "Message:", error.message);
      
      // Provide a helpful error message based on the error
      let errorMessage = "Could not access camera. ";
      
      if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
        errorMessage += "Camera permission was denied. Please allow camera access in your browser settings.";
        setCameraPermissionDenied(true);
        console.log("📷 [CAMERA] Permission denied, showing permission UI");
      } else if (error.name === 'NotFoundError' || error.name === 'DevicesNotFoundError') {
        errorMessage += "No camera was found on your device.";
        console.log("📷 [CAMERA] No camera found");
      } else if (error.name === 'NotReadableError' || error.name === 'TrackStartError') {
        errorMessage += "Camera is already in use by another application.";
        console.log("📷 [CAMERA] Camera in use by another app");
      } else {
        errorMessage += "Please check permissions and try again.";
        console.log("📷 [CAMERA] Unknown camera error");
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
    // Ensure effects are visible when taking photos
    if (!showEffects) {
      console.log("📸 [PHOTO] Automatically enabling effects for photo capture");
      setShowEffects(true);
    }
    setCountdown(3); // 3 second countdown
  };
  
  const capturePhoto = useCallback(async () => {
    if (!containerRef.current) return;
    
    try {
      // CRITICAL FIX: Detect and handle duplicate shapes before capture
      const shapeElements = document.querySelectorAll('.shape-overlay');
      console.log(`📸 [PHOTO] Found ${shapeElements.length} shape overlays before capture`);
      
      // If we have more than one shape, ensure only the one in our container is visible
      if (shapeElements.length > 1) {
        console.log(`📸 [PHOTO] Fixing duplicate shapes - only keeping the one in our container`);
        
        shapeElements.forEach((element, index) => {
          if (element instanceof HTMLElement) {
            // Check if this element is a child of our container
            const isInContainer = containerRef.current?.contains(element);
            
            if (isInContainer) {
              console.log(`📸 [PHOTO] Keeping shape #${index} visible (in our container)`);
              element.style.opacity = '1';
              element.style.visibility = 'visible';
              element.style.display = 'block';
              element.style.zIndex = '9999';
              
              // Add shadow/glow effect
              const color = colorValues[currentColor];
              element.style.filter = `drop-shadow(0 0 10px ${color.rgbBright})`;
              // @ts-ignore - WebKit browsers need this
              element.style.webkitFilter = `drop-shadow(0 0 10px ${color.rgbBright})`;
              
              // Find and force SVG color
              const svg = element.querySelector('svg');
              if (svg) {
                svg.style.fill = color.rgb;
              }
            } else {
              // Hide any shapes not in our container during capture
              console.log(`📸 [PHOTO] Hiding shape #${index} (outside our container)`);
              element.style.opacity = '0';
              element.style.visibility = 'hidden';
              element.style.display = 'none';
            }
          }
        });
      } else {
        // Normal case - just one shape, make it visible
        shapeElements.forEach(element => {
          if (element instanceof HTMLElement) {
            element.style.opacity = '1';
            element.style.visibility = 'visible';
            element.style.display = 'block';
            element.style.zIndex = '9999';
            
            // Add shadow/glow effect
            const color = colorValues[currentColor];
            element.style.filter = `drop-shadow(0 0 10px ${color.rgbBright})`;
            // @ts-ignore - WebKit browsers need this
            element.style.webkitFilter = `drop-shadow(0 0 10px ${color.rgbBright})`;
            
            // Find and force SVG color
            const svg = element.querySelector('svg');
            if (svg) {
              svg.style.fill = color.rgb;
            }
          }
        });
      }
      
      // Use a delay to ensure all style changes are applied
      await new Promise(resolve => setTimeout(resolve, 50));
      
      // CRITICAL CHANGE: Remove the shape from the main app temporarily
      // This ensures we won't have duplicate shapes in the capture
      const mainAppShape = document.querySelector('.shape-projection');
      if (mainAppShape instanceof HTMLElement) {
        console.log("📸 [PHOTO] Temporarily hiding main app shape during capture");
        mainAppShape.style.display = 'none';
      }
      
      // Temporarily save the video element's original transform style
      const videoElement = document.querySelector('video');
      let originalTransform = '';
      let tempCanvas = null;
      
      // Prepare camera-specific transformations for front-facing camera
      if (videoElement && cameraFacing === 'user') {
        console.log("📸 [PHOTO] Preparing front camera photo capture");
        originalTransform = videoElement.style.transform || '';
        
        // Handle shape mirroring for front camera
        const dynamicShape = containerRef.current.querySelector('.dynamic-shape');
        if (dynamicShape instanceof HTMLElement) {
          console.log("📸 [PHOTO] Processing dynamic shape for front camera");
          
          if (dynamicShape.style.transform && dynamicShape.style.transform.includes('scaleX(-1)')) {
            // If shape is already mirrored, temporarily un-mirror it for capture
            console.log("📸 [PHOTO] Removing mirroring from shape for capture");
            dynamicShape.setAttribute('data-original-transform', dynamicShape.style.transform);
            dynamicShape.style.transform = dynamicShape.style.transform.replace('scaleX(-1)', '');
          }
          
          // Make shape extremely visible for capture
          dynamicShape.style.opacity = '1';
          dynamicShape.style.zIndex = '9999';
          
          // Add enhanced glow effect for better visibility in capture
          const color = colorValues[currentColor];
          dynamicShape.style.filter = `drop-shadow(0 0 15px ${color.rgbBright}) drop-shadow(0 0 10px white)`;
        }
      }
      
      // Attempt to render entire container including video and shapes
      const canvas = await html2canvas(containerRef.current, {
        useCORS: true,
        allowTaint: true,
        backgroundColor: null,
        logging: true,
        scale: 2, // Higher resolution
        ignoreElements: (element) => {
          // Don't ignore any elements to make sure shapes are captured
          return false;
        },
        onclone: (documentClone) => {
          console.log("📸 [PHOTO] HTML2Canvas clone created, processing elements");
          
          // CRITICAL FIX: For front-facing camera, handle mirroring precisely
          // in both the video and shape elements
          if (cameraFacing === 'user') {
            // Get all elements in the cloned document that need adjustment
            const clonedVideo = documentClone.querySelector('video');
            const clonedShapes = documentClone.querySelectorAll('.shape-overlay');
            
            console.log(`📸 [PHOTO] Processing ${clonedShapes.length} shapes in cloned document`);
            
            // 1. First handle the video element
            if (clonedVideo) {
              console.log("📸 [PHOTO] Handling video element in clone");
              
              // We need to REMOVE the mirror effect from the video
              // since the final image should show what the camera actually sees
              if (clonedVideo.style.transform && clonedVideo.style.transform.includes('scaleX(-1)')) {
                console.log("📸 [PHOTO] Removing mirroring from video element");
                clonedVideo.style.transform = '';
              }
              
              // Also remove any CSS classes that might cause mirroring
              clonedVideo.classList.remove('transform', '-scale-x-100', 'scale-x-[-1]');
            }
            
            // 2. Now handle all shape elements in the cloned document
            clonedShapes.forEach((shape, index) => {
              if (shape instanceof HTMLElement) {
                // We have two possible scenarios:
                // A. A shape that's already mirrored (from the camera view) needs to be un-mirrored
                // B. A shape that's not mirrored might need to flip its horizontal position
                
                console.log(`📸 [PHOTO] Processing shape #${index} in cloned document`);
                
                // First check if this shape has a transform with mirroring
                const hasScaleTransform = shape.style.transform && shape.style.transform.includes('scaleX(-1)');
                
                if (hasScaleTransform) {
                  // A. Remove the mirroring effect
                  console.log(`📸 [PHOTO] Removing scaleX(-1) from shape #${index}`);
                  shape.style.transform = shape.style.transform.replace('scaleX(-1)', '');
                } else {
                  // B. If no mirroring applied, we need to adjust its position manually
                  console.log(`📸 [PHOTO] No transform on shape #${index}, adjusting position instead`);
                  
                  // Only outside the container shapes need to be hidden completely
                  const containerSelector = '[data-camera-container="true"]';
                  const clonedContainer = documentClone.querySelector(containerSelector);
                  const isInContainer = clonedContainer?.contains(shape);
                  
                  if (!isInContainer) {
                    console.log(`📸 [PHOTO] Shape #${index} is outside container, hiding it`);
                    shape.style.display = 'none';
                    shape.style.visibility = 'hidden';
                    shape.style.opacity = '0';
                  } else {
                    // Only proceed with position adjustment if in container
                    // For shapes inside the container, adjust horizontal position if needed
                    const currentLeft = shape.style.left;
                    if (currentLeft && currentLeft.includes('%')) {
                      const position = parseFloat(currentLeft);
                      // Only flip if not already centered (position !== 50)
                      if (Math.abs(position - 50) > 1) {
                        const newPosition = 100 - position; // Horizontal flip
                        shape.style.left = `${newPosition}%`;
                        console.log(`📸 [PHOTO] Adjusted shape position from ${position}% to ${newPosition}%`);
                      }
                    }
                  }
                }
              }
            });
          } else {
            // For rear camera, just hide any shapes outside the container
            const clonedShapes = documentClone.querySelectorAll('.shape-overlay');
            const containerSelector = '[data-camera-container="true"]';
            const clonedContainer = documentClone.querySelector(containerSelector);
            
            clonedShapes.forEach((shape, index) => {
              if (shape instanceof HTMLElement) {
                const isInContainer = clonedContainer?.contains(shape);
                if (!isInContainer) {
                  console.log(`📸 [PHOTO] Hiding shape #${index} outside container for rear camera`);
                  shape.style.display = 'none';
                }
              }
            });
          }
        }
      });
      
      const image = canvas.toDataURL('image/png');
      setCapturedImage(image);
      
      // Restore original transform if needed
      if (videoElement && originalTransform) {
        videoElement.style.transform = originalTransform;
      }
      
      toast({
        title: "Photo captured!",
        description: "Tap to save or retake your photo"
      });
    } catch (error) {
      console.error('Error capturing photo:', error);
      toast({
        title: "Photo Error",
        description: "Could not capture photo. Please try again.",
        variant: "destructive"
      });
    }
  }, [toast, currentColor, colorValues, cameraFacing, isIOS]);
  
  // Function to handle video recording
  function toggleRecording() {
    console.log("🎥 [RECORD-DEBUG] Toggle recording called. Current state:", isRecording ? "RECORDING" : "NOT RECORDING");
    console.log("🎥 [RECORD-DEBUG] Device info:", { isIOS, userAgent: navigator.userAgent });
    console.log("🎥 [RECORD-DEBUG] Stream status:", stream ? "Available" : "Not available", stream?.active ? "Active" : "Inactive");
    console.log("🎥 [RECORD-DEBUG] Effects visible:", showEffects ? "YES" : "NO");
    
    // CRITICAL FIX: Force effects to be visible before recording
    // This must happen first, before any other recording logic
    console.log("🎥 [RECORD-DEBUG] CRITICAL FIX: Force-enabling effects for recording");
    
    // Force showEffects to true using a direct DOM approach - this avoids React re-render issues
    // that might be causing our shapes to disappear
    const shapeElements = document.querySelectorAll('.shape-overlay');
    
    // First, make sure the color overlay is visible on the container
    if (containerRef.current) {
      // Apply color overlay directly to container
      const color = colorValues[currentColor];
      containerRef.current.style.position = 'relative';
      
      // Create or use overlay element
      let overlayElement = containerRef.current.querySelector('.color-overlay') as HTMLElement;
      if (!overlayElement) {
        overlayElement = document.createElement('div');
        overlayElement.className = 'color-overlay';
        overlayElement.style.position = 'absolute';
        overlayElement.style.top = '0';
        overlayElement.style.left = '0';
        overlayElement.style.width = '100%';
        overlayElement.style.height = '100%';
        overlayElement.style.pointerEvents = 'none'; // CRITICAL: This ensures touch events pass through to shapes
        containerRef.current.appendChild(overlayElement);
      }
      
      // ALWAYS ensure pointer-events is none to allow dragging shapes
      overlayElement.style.pointerEvents = 'none';
      
      // Apply color with blend mode
      overlayElement.style.backgroundColor = color.rgbBright;
      overlayElement.style.opacity = '0.2'; // Subtle but visible
      overlayElement.style.mixBlendMode = 'overlay';
      overlayElement.style.zIndex = '2'; // Lower z-index to keep shapes on top
      
      console.log("🎥 [RECORD-DEBUG] Applied color overlay to container:", color.rgbBright);
    }
    
    // Now enhance each shape element
    shapeElements.forEach(element => {
      if (element instanceof HTMLElement) {
        // Force max visibility
        element.style.opacity = '1';
        element.style.visibility = 'visible';
        element.style.display = 'block';
        element.style.zIndex = '9999';
        
        // Add shadow/glow effect - make it MUCH stronger
        const color = colorValues[currentColor];
        // Triple the shadow for extreme visibility
        element.style.filter = `
          drop-shadow(0 0 15px ${color.rgbBright})
          drop-shadow(0 0 10px ${color.rgbBright})
          drop-shadow(0 0 5px white)
        `;
        // @ts-ignore - WebKit browsers need this
        element.style.webkitFilter = `
          drop-shadow(0 0 15px ${color.rgbBright})
          drop-shadow(0 0 10px ${color.rgbBright})
          drop-shadow(0 0 5px white)
        `;
        
        // Find and force SVG color - make it brighter than normal
        const svg = element.querySelector('svg');
        if (svg) {
          svg.style.fill = color.rgbBright;
          
          // Add stroke to all paths
          const paths = svg.querySelectorAll('path');
          paths.forEach(path => {
            path.setAttribute('stroke', 'white');
            path.setAttribute('stroke-width', '2');
            path.setAttribute('fill', color.rgbBright);
          });
        }
        
        console.log("🎥 [RECORD-DEBUG] Forcing shape element visibility with enhanced color:", element, color.rgbBright);
      }
    });
    
    // Now also set the state for React's tracking
    setShowEffects(true);
    
    // Handle stopping recording
    if (isRecording) {
      stopRecording();
      return;
    }
    
    // Debug current shape state BEFORE we start recording
    console.log("🎥 [RECORD-DEBUG] Shape elements before recording:", document.querySelectorAll('.shape-overlay').length);
    console.log("🎥 [RECORD-DEBUG] currentShape before recording:", currentShape);
    
    // CRITICAL FIX: Handle potential duplicate shapes in video recording
    if (document.querySelectorAll('.shape-overlay').length > 1) {
      console.log("🎥 [RECORD-DEBUG] Found multiple shape overlays - fixing duplicates for recording");
      
      const shapeElements = document.querySelectorAll('.shape-overlay');
      shapeElements.forEach((element, index) => {
        if (element instanceof HTMLElement) {
          // Only show shapes that are in our container
          const isInContainer = containerRef.current?.contains(element);
          
          if (isInContainer) {
            console.log(`🎥 [RECORD-DEBUG] Keeping shape #${index} visible for recording (in container)`);
            element.style.opacity = '1';
            element.style.visibility = 'visible';
            element.style.display = 'block';
          } else {
            console.log(`🎥 [RECORD-DEBUG] Hiding shape #${index} for recording (outside container)`);
            element.style.opacity = '0';
            element.style.visibility = 'hidden';
            element.style.display = 'none';
          }
        }
      });
    }

    // Handle starting recording - for iOS add delay
    if (isIOS) {
      console.log("🎥 [RECORD-DEBUG] Adding iOS-specific recording delay for UI update");
      toast({
        title: "Preparing camera...",
        description: "Setting up video recording",
        duration: 1500
      });
      
      setTimeout(() => {
        startRecording();
      }, 500);
    } else {
      // Direct start for non-iOS
      startRecording();
    }
  }
  
  // Function to stop recording
  function stopRecording() {
    console.log("🎥 [RECORD-DEBUG] Stopping recording...");
    
    // CRITICAL: Update the recording ref first to stop animation loop
    console.log("🎥 [RECORD-DEBUG] Setting isRecordingRef to FALSE - CRITICAL for animation loop");
    if (typeof isRecordingRef !== 'undefined' && isRecordingRef !== null) {
      isRecordingRef.current = false;
    } else {
      console.error("🎥 [RECORD-DEBUG] isRecordingRef is not defined!");
    }
    
    // Then update React state
    setIsRecording(false);
    
    // Handle the emergency shape if it exists
    const emergencyShape = document.getElementById('emergency-shape');
    if (emergencyShape) {
      console.log("🎥 [RECORD-DEBUG] Removing emergency shape");
      emergencyShape.remove();
    }
    
    // Stop recording
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      console.log("🎥 [RECORD-DEBUG] MediaRecorder exists and active, stopping it now");
      console.log("🎥 [RECORD-DEBUG] MediaRecorder state:", mediaRecorderRef.current.state);
      console.log("🎥 [RECORD-DEBUG] MediaRecorder mimeType:", mediaRecorderRef.current.mimeType || "default");
      
      try {
        mediaRecorderRef.current.stop();
        console.log("🎥 [RECORD-DEBUG] MediaRecorder successfully stopped");
      } catch (error) {
        console.error("🎥 [RECORD-DEBUG] Error stopping MediaRecorder:", error);
      }
    } else {
      console.log("🎥 [RECORD-DEBUG] MediaRecorder not available or already inactive", {
        exists: !!mediaRecorderRef.current,
        state: mediaRecorderRef.current?.state
      });
    }
    
    // Clean up canvas-based recording resources
    if (canvasStreamRef.current) {
      console.log("🎬 [CANVAS-RECORD] Cleaning up canvas stream tracks");
      canvasStreamRef.current.getTracks().forEach(track => {
        if (track.kind === 'video') { // Only stop video tracks from canvas
          console.log("🎬 [CANVAS-RECORD] Stopping canvas video track");
          track.stop();
        }
      });
      // Clear the canvas stream reference
      canvasStreamRef.current = null;
    }
    
    if (recordingTimerRef.current) {
      console.log("🎥 [RECORD-DEBUG] Clearing recording timer");
      window.clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    } else {
      console.log("🎥 [RECORD-DEBUG] No recording timer to clear");
    }
  }
  
  // Function to capture the entire view including shapes and video
  const captureARView = async () => {
    if (!containerRef.current) return null;
    
    try {
      // Add color overlay to container for photo
      if (containerRef.current) {
        // Apply color overlay directly to container
        const color = colorValues[currentColor];
        containerRef.current.style.position = 'relative';
        
        // Create or use overlay element
        let overlayElement = containerRef.current.querySelector('.color-overlay') as HTMLElement;
        if (!overlayElement) {
          overlayElement = document.createElement('div');
          overlayElement.className = 'color-overlay';
          overlayElement.style.position = 'absolute';
          overlayElement.style.top = '0';
          overlayElement.style.left = '0';
          overlayElement.style.width = '100%';
          overlayElement.style.height = '100%';
          overlayElement.style.pointerEvents = 'none'; // Don't block interactions
          containerRef.current.appendChild(overlayElement);
        }
        
        // Apply color with blend mode
        overlayElement.style.backgroundColor = color.rgbBright;
        overlayElement.style.opacity = '0.2'; // Subtle but visible
        overlayElement.style.mixBlendMode = 'overlay';
        overlayElement.style.zIndex = '5';
        
        console.log("📸 [PHOTO-DEBUG] Applied color overlay to container for photo:", color.rgbBright);
      }
      
      // Force all shapes to be visible with maximum opacity and effects
      const shapeElements = document.querySelectorAll('.shape-overlay');
      shapeElements.forEach(element => {
        if (element instanceof HTMLElement) {
          element.style.opacity = '1';
          element.style.visibility = 'visible';
          element.style.display = 'block';
          element.style.zIndex = '9999';
          
          const color = colorValues[currentColor];
          // Triple the shadow for extreme visibility
          element.style.filter = `
            drop-shadow(0 0 15px ${color.rgbBright})
            drop-shadow(0 0 10px ${color.rgbBright})
            drop-shadow(0 0 5px white)
          `;
          // @ts-ignore - WebKit browsers need this
          element.style.webkitFilter = `
            drop-shadow(0 0 15px ${color.rgbBright})
            drop-shadow(0 0 10px ${color.rgbBright})
            drop-shadow(0 0 5px white)
          `;
          
          // Find and force SVG color - make it brighter than normal
          const svg = element.querySelector('svg');
          if (svg) {
            svg.style.fill = color.rgbBright;
            
            // Add stroke to all paths
            const paths = svg.querySelectorAll('path');
            paths.forEach(path => {
              path.setAttribute('stroke', 'white');
              path.setAttribute('stroke-width', '2');
              path.setAttribute('fill', color.rgbBright);
            });
          }
          
          console.log("📸 [PHOTO-DEBUG] Enhanced shape visibility for photo:", element);
        }
      });
      
      // Small delay to ensure all styles are applied
      await new Promise(resolve => setTimeout(resolve, 100));
      
      const canvas = await html2canvas(containerRef.current, {
        useCORS: true,
        allowTaint: true,
        backgroundColor: null,
        logging: true,
        scale: 2, // Higher resolution
      });
      
      // Post-process the canvas to add extra color tinting
      const ctx = canvas.getContext('2d');
      if (ctx) {
        // Add a subtle color overlay
        const color = colorValues[currentColor].rgbBright;
        ctx.fillStyle = color.replace('rgb', 'rgba').replace(')', ', 0.15)');
        ctx.globalCompositeOperation = 'overlay';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        
        // Reset composite operation
        ctx.globalCompositeOperation = 'source-over';
      }
      
      return canvas.toDataURL('image/png');
    } catch (error) {
      console.error('Error capturing AR view:', error);
      return null;
    }
  };
  
  // Setup canvas for recording with overlaid shapes
  const setupCanvasRecording = () => {
    console.log("🎬 [CANVAS-RECORD] Setting up canvas-based recording with shape overlay");
    console.log("🎬 [CANVAS-RECORD] Current color:", currentColor);
    console.log("🎬 [CANVAS-RECORD] Current shape:", currentShape);
    console.log("🎬 [CANVAS-RECORD] Current shape position:", shapePosition);
    console.log("🎬 [CANVAS-RECORD] showEffects state:", showEffects);
    
    // Check if shape elements exist in DOM
    const shapeElements = document.querySelectorAll('.shape-overlay');
    console.log("🎬 [CANVAS-RECORD] Number of shape elements found:", shapeElements.length);
    
    // Debug shape visibility
    shapeElements.forEach((element, index) => {
      if (element instanceof HTMLElement) {
        console.log(`🎬 [CANVAS-RECORD] Shape #${index} visibility:`, {
          display: element.style.display || 'not set',
          opacity: element.style.opacity || 'not set',
          visibility: element.style.visibility || 'not set',
          zIndex: element.style.zIndex || 'not set'
        });
        
        // Check if SVG exists
        const svg = element.querySelector('svg');
        console.log(`🎬 [CANVAS-RECORD] Shape #${index} has SVG:`, !!svg);
      }
    });
    
    if (!videoRef.current || !containerRef.current) {
      console.error("🎬 [CANVAS-RECORD] Video or container element not available");
      return null;
    }
    
    try {
      // Create a canvas element if it doesn't exist
      if (!canvasRef.current) {
        console.log("🎬 [CANVAS-RECORD] Creating new canvas element");
        const canvas = document.createElement('canvas');
        canvas.width = videoRef.current.videoWidth || 1280;
        canvas.height = videoRef.current.videoHeight || 720;
        canvasRef.current = canvas;
        
        // Set up canvas context
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          console.error("🎬 [CANVAS-RECORD] Failed to get canvas context");
          return null;
        }
        canvasContextRef.current = ctx;
      }
      
      // Draw video and shapes to canvas on animation frame
      const drawFrameToCanvas = () => {
        console.log("🎬 [CANVAS-RECORD] drawFrameToCanvas function called", {
          isRecording,
          showEffects,
          currentShape,
          currentColor
        });
        
        if (!videoRef.current || !canvasRef.current || !canvasContextRef.current) {
          console.error("🎬 [CANVAS-RECORD] Missing refs for drawing frame:", {
            videoRef: !!videoRef.current,
            canvasRef: !!canvasRef.current,
            contextRef: !!canvasContextRef.current
          });
          return;
        }
        
        // Debug current recording state
        if (isRecording) {
          console.log("🎬 [CANVAS-RECORD-FRAME] Drawing frame while recording:", {
            shape: currentShape,
            color: currentColor,
            position: shapePosition,
            showEffects: showEffects
          });
        }
        
        const canvas = canvasRef.current;
        const ctx = canvasContextRef.current;
        const video = videoRef.current;
        
        // Ensure canvas dimensions match video
        if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
          canvas.width = video.videoWidth || 1280;
          canvas.height = video.videoHeight || 720;
        }
        
        // Clear canvas
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        
        // Draw video frame - handle mirroring for front camera
        if (cameraFacing === 'user') {
          // For front-facing camera, we need to un-mirror the recording
          // since we want the final video to show what the camera actually sees, not mirrored
          ctx.save();
          
          // Flip horizontally
          ctx.translate(canvas.width, 0);
          ctx.scale(-1, 1);
          
          // Draw the video with this transform
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          
          // Restore context
          ctx.restore();
          
          console.log("🎬 [CANVAS-RECORD-FRAME] Un-mirrored front camera video for recording");
        } else {
          // For regular back camera, draw normally
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        }
        
        // Apply multiple color enhancements to ensure visibility in the recording
        
        // First, a base color overlay across the entire frame (subtle)
        const overlayColor = colorValues[currentColor].rgbBright;
        // Parse color components
        const colorParser = overlayColor.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([.\d]+))?\)/);
        
        if (colorParser) {
          const r = colorParser[1];
          const g = colorParser[2];
          const b = colorParser[3];
          
          // Slightly stronger overlay effect
          ctx.fillStyle = `rgba(${r}, ${g}, ${b}, 0.2)`;
          ctx.globalCompositeOperation = 'overlay';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          
          // Add a second color layer with 'screen' blend mode for brightness
          ctx.globalCompositeOperation = 'screen';
          ctx.fillStyle = `rgba(${r}, ${g}, ${b}, 0.15)`;
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        } else {
          // Fallback in case regex doesn't match
          ctx.fillStyle = 'rgba(255, 255, 255, 0.2)'; 
          ctx.globalCompositeOperation = 'overlay';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          
          ctx.globalCompositeOperation = 'screen';
          ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
        
        // Add a vignette effect with the color theme
        const gradient = ctx.createRadialGradient(
          canvas.width / 2, canvas.height / 2, 0,
          canvas.width / 2, canvas.height / 2, canvas.width * 0.8
        );
        gradient.addColorStop(0, 'rgba(255, 255, 255, 0)');
        gradient.addColorStop(0.7, 'rgba(255, 255, 255, 0)');
        // Use the same color parser we already have above
        if (colorParser) {
          const r = colorParser[1];
          const g = colorParser[2];
          const b = colorParser[3];
          gradient.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0.25)`);
        } else {
          gradient.addColorStop(1, 'rgba(255, 255, 255, 0.25)');
        }
        
        ctx.globalCompositeOperation = 'overlay';
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        
        // Reset composite operation
        ctx.globalCompositeOperation = 'source-over';
        
        // Draw shape overlay
        // Calculate positions and sizes relative to canvas
        const shapeSize = calculateShapeSize() * (canvas.width / containerRef.current!.offsetWidth);
        const xPosition = canvas.width * (shapePosition.x / 100);
        const yPosition = canvas.height * (shapePosition.y / 100);
        
        // Set up colors and effects - enhanced for better visibility
        const projectionColor = colorValues[currentColor].rgbBright;
        
        // Use the brightest color possible for recording
        ctx.fillStyle = projectionColor;
        ctx.strokeStyle = 'white'; // White stroke makes colors pop more
        ctx.lineWidth = 4; // Even thicker line for better visibility
        
        // Apply stronger shadow/glow effect
        ctx.shadowColor = projectionColor;
        ctx.shadowBlur = 25; // Increased blur for stronger glow
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;
        
        // Set global composite operation for more vibrant colors
        ctx.globalCompositeOperation = 'lighter';
        
        // Draw the appropriate shape
        ctx.save();
        ctx.translate(xPosition, yPosition);
        
        switch (currentShape) {
          case 'star': {
            // Draw a star
            const starOuterRadius = shapeSize / 2;
            const starInnerRadius = starOuterRadius * 0.4;
            const spikes = 5;
            
            ctx.beginPath();
            for (let i = 0; i < spikes * 2; i++) {
              const radius = i % 2 === 0 ? starOuterRadius : starInnerRadius;
              const angle = (Math.PI / spikes) * i;
              const x = Math.cos(angle) * radius;
              const y = Math.sin(angle) * radius;
              if (i === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            }
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            break;
          }
            
          case 'moon': {
            // Updated moon to match the button icon (crescent moon)
            ctx.beginPath();
            
            // Draw the main circle
            ctx.arc(0, 0, shapeSize / 2, 0, Math.PI * 2);
            
            // Create the crescent effect by drawing another circle to the right
            ctx.globalCompositeOperation = 'destination-out';
            ctx.arc(shapeSize * 0.3, 0, shapeSize * 0.4, 0, Math.PI * 2);
            
            // Reset composite operation for outline
            ctx.globalCompositeOperation = 'source-over';
            
            // Fill and stroke
            ctx.fill();
            ctx.stroke();
            
            // Reset composite operation for future shapes
            ctx.globalCompositeOperation = 'lighter';
            break;
          }
            
          case 'orb': {
            // Draw a circle
            ctx.beginPath();
            ctx.arc(0, 0, shapeSize / 2, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            break;
          }
            
          case 'lotus': {
            // Updated lotus to match the button icon
            // Save context for transformations
            ctx.save();
            
            // Draw main lotus body
            ctx.beginPath();
            
            // Left side petal
            ctx.moveTo(-shapeSize * 0.35, 0);
            ctx.bezierCurveTo(
              -shapeSize * 0.5, -shapeSize * 0.3,
              -shapeSize * 0.15, -shapeSize * 0.4,
              0, -shapeSize * 0.1
            );
            
            // Right side petal
            ctx.bezierCurveTo(
              shapeSize * 0.15, -shapeSize * 0.4,
              shapeSize * 0.5, -shapeSize * 0.3,
              shapeSize * 0.35, 0
            );
            
            // Bottom petals connecting
            ctx.bezierCurveTo(
              shapeSize * 0.25, shapeSize * 0.2,
              shapeSize * 0.1, shapeSize * 0.25,
              0, shapeSize * 0.2
            );
            
            ctx.bezierCurveTo(
              -shapeSize * 0.1, shapeSize * 0.25,
              -shapeSize * 0.25, shapeSize * 0.2,
              -shapeSize * 0.35, 0
            );
            
            ctx.fill();
            ctx.stroke();
            
            // Add center details
            ctx.beginPath();
            ctx.arc(0, 0, shapeSize * 0.1, 0, Math.PI * 2);
            ctx.fill();
            
            // Draw the stems
            ctx.beginPath();
            // Middle stem
            ctx.moveTo(0, shapeSize * 0.2);
            ctx.lineTo(0, shapeSize * 0.35);
            
            // Left stem
            ctx.moveTo(-shapeSize * 0.15, shapeSize * 0.15);
            ctx.lineTo(-shapeSize * 0.15, shapeSize * 0.3);
            
            // Right stem
            ctx.moveTo(shapeSize * 0.15, shapeSize * 0.15);
            ctx.lineTo(shapeSize * 0.15, shapeSize * 0.3);
            
            ctx.stroke();
            
            // Restore context
            ctx.restore();
            break;
          }
        }
        
        // Reset composite operation to default before restoring context
        ctx.globalCompositeOperation = 'source-over';
        ctx.restore();
        
        // Add lens flare effect for extra visibility
        if (isRecording || showEffects) {
          // Create a lens flare effect using the color theme
          const flareRadius = Math.min(canvas.width, canvas.height) * 0.5;
          const flareX = xPosition;
          const flareY = yPosition;
          
          // Create radial gradient for lens flare
          const flareGradient = ctx.createRadialGradient(
            flareX, flareY, 0,
            flareX, flareY, flareRadius
          );
          
          // Add color stops with high transparency
          // Parse the projection color to get RGB components
          const flareColorMatch = projectionColor.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([.\d]+))?\)/);
          
          if (flareColorMatch) {
            const r = flareColorMatch[1];
            const g = flareColorMatch[2];
            const b = flareColorMatch[3];
            flareGradient.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.5)`);
            flareGradient.addColorStop(0.1, `rgba(${r}, ${g}, ${b}, 0.3)`);
            flareGradient.addColorStop(0.2, `rgba(${r}, ${g}, ${b}, 0.1)`);
          } else {
            // Fallback
            flareGradient.addColorStop(0, 'rgba(255, 255, 255, 0.5)');
            flareGradient.addColorStop(0.1, 'rgba(255, 255, 255, 0.3)');
            flareGradient.addColorStop(0.2, 'rgba(255, 255, 255, 0.1)');
          }
          flareGradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
          
          // Draw lens flare with composite operation
          ctx.globalCompositeOperation = 'screen';
          ctx.fillStyle = flareGradient;
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          
          // Reset for next frame
          ctx.globalCompositeOperation = 'source-over';
        }
        
        // CRITICAL: Always continue animation loop while recording to ensure shapes remain visible
        if (isRecording) {
          // Log to debug animation loop
          console.log("🎬 [CANVAS-RECORD-FRAME] Animation loop continuing, isRecording:", isRecording);
          requestAnimationFrame(drawFrameToCanvas);
        } else if (showEffects) {
          // Also continue when showing effects but not recording
          requestAnimationFrame(drawFrameToCanvas);
        }
      };
      
      // Start drawing frames
      drawFrameToCanvas();
      
      // If we already have a canvas stream, return it
      if (canvasStreamRef.current) {
        return canvasStreamRef.current;
      }
      
      // Otherwise create a new stream from the canvas
      console.log("🎬 [CANVAS-RECORD] Creating canvas stream");
      const canvasStream = canvasRef.current.captureStream(30); // 30fps
      
      // If we have audio track, add it to the canvas stream
      if (stream) {
        const audioTrack = stream.getAudioTracks()[0];
        if (audioTrack) {
          console.log("🎬 [CANVAS-RECORD] Adding audio track to canvas stream");
          canvasStream.addTrack(audioTrack);
        }
      }
      
      canvasStreamRef.current = canvasStream;
      
      // Start animation loop
      requestAnimationFrame(drawFrameToCanvas);
      
      return canvasStream;
    } catch (error) {
      console.error("🎬 [CANVAS-RECORD] Error setting up canvas recording:", error);
      return null;
    }
  };
  
  // Function to start recording
  async function startRecording() {
    console.log("🎥 [RECORD-DEBUG] startRecording called");
    console.log("🎥 [RECORD-DEBUG] Checking if MediaRecorder exists in browser:", 
                typeof MediaRecorder !== 'undefined' ? "Yes" : "No");
    
    // CRITICAL FIX: First check if we already have a dynamic shape to use
    // If so, don't create a duplicated emergency shape
    console.log("🎥 [RECORD-DEBUG] SHAPE MANAGEMENT FOR RECORDING");
    
    // First, remove any existing shape from the main Light UI app
    const mainAppShape = document.querySelector('.shape-projection');
    if (mainAppShape instanceof HTMLElement) {
      console.log("🎥 [RECORD-DEBUG] Hiding main app shape to prevent duplicates");
      mainAppShape.style.display = 'none';
    }
    
    // Check for a dynamic shape first
    const dynamicShape = document.querySelector('.dynamic-shape');
    let useExistingShape = false;
    
    if (dynamicShape instanceof HTMLElement) {
      console.log("🎥 [RECORD-DEBUG] Using existing dynamic shape for recording");
      useExistingShape = true;
      
      // Ensure the dynamic shape is positioned and styled correctly
      dynamicShape.style.zIndex = "9999";
      dynamicShape.style.opacity = "1";
      dynamicShape.style.visibility = "visible";
    }
    
    // Only create a new emergency shape if we don't have a dynamic shape
    const emergencyShape = document.getElementById('emergency-shape');
    if (!useExistingShape && !emergencyShape && containerRef.current) {
      console.log("🎥 [RECORD-DEBUG] Creating emergency shape SVG");
      
      // Create SVG element
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.id = "emergency-shape";
      svg.setAttribute("viewBox", "0 0 100 100");
      svg.style.position = "absolute";
      svg.style.left = `${shapePosition.x}%`;
      svg.style.top = `${shapePosition.y}%`;
      svg.style.width = `${calculateShapeSize()}px`;
      svg.style.height = `${calculateShapeSize()}px`;
      svg.style.transform = "translate(-50%, -50%)";
      svg.style.zIndex = "9999";
      svg.style.filter = `drop-shadow(0 0 20px ${colorValues[currentColor].rgbBright})`;
      
      // Create appropriate path based on current shape
      let path;
      switch (currentShape) {
        case 'star':
          path = document.createElementNS("http://www.w3.org/2000/svg", "path");
          path.setAttribute("d", "M50,0 L63,38 L100,38 L69,59 L82,100 L50,75 L18,100 L31,59 L0,38 L37,38 Z");
          break;
        case 'moon':
          path = document.createElementNS("http://www.w3.org/2000/svg", "path");
          path.setAttribute("d", "M50,0 C22.4,0 0,22.4 0,50 C0,77.6 22.4,100 50,100 C77.6,100 100,77.6 100,50 C100,22.4 77.6,0 50,0 Z M50,80 C33.4,80 20,66.6 20,50 C20,33.4 33.4,20 50,20 C33.4,20 20,33.4 20,50 C20,66.6 33.4,80 50,80 Z");
          break;
        case 'orb':
          path = document.createElementNS("http://www.w3.org/2000/svg", "circle");
          path.setAttribute("cx", "50");
          path.setAttribute("cy", "50");
          path.setAttribute("r", "50");
          break;
        case 'lotus':
          path = document.createElementNS("http://www.w3.org/2000/svg", "path");
          path.setAttribute("d", "M50,0 C50,30 80,50 100,50 C80,50 50,70 50,100 C50,70 20,50 0,50 C20,50 50,30 50,0 Z");
          break;
      }
      
      // Set path styling
      path.setAttribute("fill", colorValues[currentColor].rgbBright);
      path.setAttribute("stroke", "white");
      path.setAttribute("stroke-width", "2");
      
      // Add path to SVG
      svg.appendChild(path);
      
      // Add SVG to container
      containerRef.current.appendChild(svg);
      
      console.log("🎥 [RECORD-DEBUG] Emergency shape created and added to DOM");
    } else {
      console.log("🎥 [RECORD-DEBUG] Emergency shape already exists or container ref missing");
    }
    
    // Very important - ensure shapes are visible right from the start of recording
    setShowEffects(true);
    
    // Apply brightest color treatment to shapes
    const shapeElements = document.querySelectorAll('.shape-overlay');
    shapeElements.forEach(element => {
      if (element instanceof HTMLElement) {
        const color = colorValues[currentColor];
        
        // Force extreme visibility styling with maximum brightness
        element.style.opacity = '1';
        element.style.visibility = 'visible';
        element.style.display = 'block';
        element.style.zIndex = '9999';
        element.style.filter = `
          drop-shadow(0 0 20px ${color.rgbBright})
          drop-shadow(0 0 15px ${color.rgbBright})
          drop-shadow(0 0 10px white)
        `;
        // @ts-ignore
        element.style.webkitFilter = `
          drop-shadow(0 0 20px ${color.rgbBright})
          drop-shadow(0 0 15px ${color.rgbBright})
          drop-shadow(0 0 10px white)
        `;
        
        const svg = element.querySelector('svg');
        if (svg) {
          svg.style.fill = color.rgbBright;
          const paths = svg.querySelectorAll('path');
          paths.forEach(path => {
            path.setAttribute('stroke', 'white');
            path.setAttribute('stroke-width', '3');
            path.setAttribute('fill', color.rgbBright);
          });
        }
        
        console.log("🎥 [RECORD-DEBUG] Applied maximum visibility to shape before recording:", color.rgbBright);
      }
    });
    
    // Wait a brief moment to ensure DOM updates
    await new Promise(resolve => setTimeout(resolve, 100));
    
    // First, take a screenshot of the current view with shapes and colors
    console.log("🎥 [RECORD-DEBUG] Capturing current view with shapes for thumbnail/preview");
    const screenshotWithShapes = await captureARView();
    if (screenshotWithShapes) {
      console.log("🎥 [RECORD-DEBUG] Successfully captured view with shapes");
      // Store this for later use when showing the recorded video
      localStorage.setItem('ar_recording_thumbnail', screenshotWithShapes);
    }
    
    if (!stream) {
      console.log("🎥 [RECORD-DEBUG] No stream available for recording!");
      toast({
        title: "Camera Error",
        description: "No camera stream available. Please restart the camera.",
        variant: "destructive"
      });
      return;
    }
    
    console.log("🎥 [RECORD-DEBUG] Stream available and active:", stream.active);
    console.log("🎥 [RECORD-DEBUG] Video tracks:", stream.getVideoTracks().length);
    console.log("🎥 [RECORD-DEBUG] Audio tracks:", stream.getAudioTracks().length);
    
    try {
      // Check if browser supports MediaRecorder
      if (typeof MediaRecorder === 'undefined') {
        throw new Error("MediaRecorder not supported in this browser");
      }
      
      // Check if the stream is valid for recording
      if (!stream.active) {
        throw new Error("Stream is not active");
      }
      
      // Check if we have video tracks
      if (stream.getVideoTracks().length === 0) {
        throw new Error("No video tracks in stream");
      }
    } catch (error) {
      console.error("🎥 [RECORD-DEBUG] Pre-recording check failed:", error);
      toast({
        title: "Recording not supported",
        description: "Your browser doesn't support video recording or camera is not available.",
        variant: "destructive"
      });
      return;
    }
    
    recordedChunksRef.current = [];
    setRecordingTime(0);
    
    console.log("🎥 [RECORD-DEBUG] Preparing to create MediaRecorder instance...");
    
    try {
      console.log("🎥 Starting iOS-enhanced video recording...");
      console.log("🎥 Is iOS?", isIOS);
      console.log("🎥 Browser:", navigator.userAgent);
      
      // iOS Safari compatibility: Check what mime types are supported
      const mimeTypes = [
        'video/mp4',
        'video/mp4;codecs=h264',
        'video/mp4;codecs=avc1',
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm;codecs=h264,opus',
        'video/webm'
      ];
      
      // On iOS, prioritize MP4 formats
      if (isIOS) {
        mimeTypes.sort((a, b) => {
          return a.includes('mp4') ? -1 : b.includes('mp4') ? 1 : 0;
        });
      }
      
      let selectedMimeType = '';
      for (const type of mimeTypes) {
        try {
          if (MediaRecorder.isTypeSupported(type)) {
            selectedMimeType = type;
            console.log(`🎥 Found supported MIME type: ${type}`);
            break;
          } else {
            console.log(`🎥 MIME type not supported: ${type}`);
          }
        } catch (e) {
          console.log(`🎥 Error checking MIME type ${type}:`, e);
        }
      }
      
      if (!selectedMimeType) {
        console.warn("🎥 No supported MIME type found, using default");
        selectedMimeType = ''; // Let browser choose default
      }
      
      // Create MediaRecorder options optimized for platform
      const options: MediaRecorderOptions = { mimeType: selectedMimeType };
      
      // On iOS, we need to ensure better compatibility by limiting quality
      if (isIOS) {
        console.log("🎥 Using iOS-optimized recording settings");
        options.audioBitsPerSecond = 96000;
        options.videoBitsPerSecond = 1500000; // 1.5 Mbps for iOS to reduce memory pressure
      }
      
      console.log("🎥 Stream and track information:", {
        streamActive: stream.active,
        videoTracks: stream.getVideoTracks().length,
        audioTracks: stream.getAudioTracks().length,
        tracks: stream.getTracks().map(t => ({
          kind: t.kind,
          label: t.label,
          enabled: t.enabled,
          readyState: t.readyState
        }))
      });
      
      console.log("🎥 MediaRecorder options:", options);
      
      // MAJOR OVERHAUL: Always use canvas-based recording for shape visibility
      console.log("🎥 [RECORD-DEBUG] FORCING canvas-based recording to ensure shapes are visible");
      
      // Set up canvas for recording if not already set up
      if (!canvasRef.current) {
        console.log("🎥 [RECORD-DEBUG] Creating new canvas for recording");
        const canvas = document.createElement('canvas');
        canvas.width = videoRef.current?.videoWidth || 1280;
        canvas.height = videoRef.current?.videoHeight || 720;
        canvasRef.current = canvas;
        
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          console.error("🎥 [RECORD-DEBUG] Failed to get canvas context");
          throw new Error("Could not get canvas context for recording");
        }
        canvasContextRef.current = ctx;
      }
      
      // CRITICAL FLAG: Set recording flags to true BEFORE creating the animation loop
      console.log("🎥 [RECORD-DEBUG] Setting recording flags to TRUE before creating animation - CRITICAL");
      // First update the ref for immediate visibility to the animation loop
      if (typeof isRecordingRef !== 'undefined' && isRecordingRef !== null) {
        isRecordingRef.current = true;
      } else {
        console.error("🎥 [RECORD-DEBUG] isRecordingRef is not defined during initialization!");
      }
      
      // Then update React state
      setIsRecording(true);
      
      // Set up animation loop for canvas drawing (CRITICAL)
      if (canvasRef.current && videoRef.current && canvasContextRef.current) {
        console.log("🎥 [RECORD-DEBUG] Setting up animation loop for recording");
        
        // This animation function will continuously draw video frames + shape to canvas
        const drawVideoWithShapes = () => {
          // Check if recording is still active - if not, don't continue animation
          if (!canvasRef.current || !videoRef.current || !canvasContextRef.current) {
            console.log("🎥 [RECORD-DEBUG] Animation loop stopping - refs missing");
            return;
          }
          
          // Check recording status but don't stop animation if not recording - just log it
          if (!isRecordingRef.current) {
            console.log("🎥 [RECORD-DEBUG] Animation continuing, but recording flag is FALSE");
          }
          
          const canvas = canvasRef.current;
          const ctx = canvasContextRef.current;
          const video = videoRef.current;
          
          // Clear canvas and draw video frame
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          
          // Draw video frame first
          if (video.readyState >= 2) {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          }
          
          // IMPORTANT: Draw color effects
          const color = colorValues[currentColor].rgbBright;
          
          // Add color tint overlay with transparency
          // Parse the existing rgba color to extract its components
          const colorComponents = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([.\d]+))?\)/);
          if (colorComponents) {
            const r = colorComponents[1];
            const g = colorComponents[2];
            const b = colorComponents[3];
            ctx.fillStyle = `rgba(${r}, ${g}, ${b}, 0.2)`;
          } else {
            // Fallback in case the regex doesn't match
            ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
          }
          ctx.globalCompositeOperation = 'overlay';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          
          // Add brighter center spotlight
          const spotlightGradient = ctx.createRadialGradient(
            canvas.width/2, canvas.height/2, 0,
            canvas.width/2, canvas.height/2, canvas.width * 0.7
          );
          
          // Use the same color components from above to create gradient stops
          if (colorComponents) {
            const r = colorComponents[1];
            const g = colorComponents[2];
            const b = colorComponents[3];
            spotlightGradient.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.3)`);
            spotlightGradient.addColorStop(0.5, `rgba(${r}, ${g}, ${b}, 0.1)`);
          } else {
            // Fallback
            spotlightGradient.addColorStop(0, 'rgba(255, 255, 255, 0.3)');
            spotlightGradient.addColorStop(0.5, 'rgba(255, 255, 255, 0.1)');
          }
          spotlightGradient.addColorStop(1, 'rgba(0,0,0,0)');
          
          ctx.globalCompositeOperation = 'screen';
          ctx.fillStyle = spotlightGradient;
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          
          // Reset composite operation for shape drawing
          ctx.globalCompositeOperation = 'source-over';
          
          // CRITICAL PART: Draw shape with maximum visibility
          // Calculate shape position and size
          // For user-facing camera, we need to reverse the X position to match what's shown in UI
          let xPosition;
          if (cameraFacing === 'user' && videoRef.current && 
              (videoRef.current.classList.contains('transform') || 
               videoRef.current.style.transform.includes('scale'))) {
            // The video is mirrored, so we need to flip the X position for the shape
            xPosition = canvas.width * ((100 - shapePosition.x) / 100);
            console.log("🎥 [RECORD-DEBUG] Mirroring shape X position for user-facing camera:", 
                      shapePosition.x, "->", (100 - shapePosition.x));
          } else {
            // Normal position for rear camera or when video isn't mirrored
            xPosition = canvas.width * (shapePosition.x / 100);
          }
          
          const yPosition = canvas.height * (shapePosition.y / 100);
          const shapeSize = calculateShapeSize() * (canvas.width / (containerRef.current?.offsetWidth || 300));
          
          console.log("🎥 [RECORD-DEBUG] Drawing shape at position:", {
            x: xPosition, 
            y: yPosition, 
            size: shapeSize,
            cameraFacing,
            originalPosition: shapePosition
          });
          
          // Set up shadow for glow effect
          ctx.shadowColor = color;
          ctx.shadowBlur = 30;
          ctx.shadowOffsetX = 0;
          ctx.shadowOffsetY = 0;
          
          // Draw shape based on current selection
          ctx.save();
          ctx.translate(xPosition, yPosition);
          
          // Enhanced glow with composite operations
          ctx.globalCompositeOperation = 'lighter';
          
          // Draw shape with fill and stroke
          ctx.fillStyle = color;
          ctx.strokeStyle = 'white';
          ctx.lineWidth = 3;
          
          switch(currentShape) {
            case 'star': {
              // Draw a star shape
              const outerRadius = shapeSize / 2;
              const innerRadius = outerRadius * 0.4;
              const spikes = 5;
              
              ctx.beginPath();
              for (let i = 0; i < spikes * 2; i++) {
                const radius = i % 2 === 0 ? outerRadius : innerRadius;
                const angle = (Math.PI / spikes) * i;
                const x = Math.cos(angle) * radius;
                const y = Math.sin(angle) * radius;
                if (i === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
              }
              ctx.closePath();
              ctx.fill();
              ctx.stroke();
              break;
            }
            case 'moon': {
              // Draw a crescent moon
              const radius = shapeSize / 2;
              
              // Draw the moon using arc paths
              ctx.beginPath();
              ctx.arc(0, 0, radius, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
              
              // Cut out the crescent
              ctx.globalCompositeOperation = 'destination-out';
              ctx.beginPath();
              ctx.arc(radius * 0.35, 0, radius * 0.8, 0, Math.PI * 2);
              ctx.fill();
              
              // Reset composite operation
              ctx.globalCompositeOperation = 'lighter';
              break;
            }
            case 'orb': {
              // Draw a circle
              ctx.beginPath();
              ctx.arc(0, 0, shapeSize / 2, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
              break;
            }
            case 'lotus': {
              // Draw lotus shape with curves
              const petalSize = shapeSize / 2;
              ctx.beginPath();
              
              // Draw 8 petals
              for (let i = 0; i < 8; i++) {
                const angle = (Math.PI / 4) * i;
                const controlX = Math.cos(angle) * petalSize * 1.5;
                const controlY = Math.sin(angle) * petalSize * 1.5;
                
                ctx.moveTo(0, 0);
                ctx.quadraticCurveTo(controlX, controlY, Math.cos(angle) * petalSize, Math.sin(angle) * petalSize);
              }
              
              ctx.fill();
              ctx.stroke();
              break;
            }
          }
          
          ctx.restore();
          
          // Clear shadow
          ctx.shadowBlur = 0;
          
          // Continue animation loop as long as recording is active
          // Using ref instead of state to avoid closure issues
          if (isRecordingRef.current) {
            requestAnimationFrame(drawVideoWithShapes);
          }
        };
        
        // Start the animation loop immediately
        requestAnimationFrame(drawVideoWithShapes);
      }
      
      // Create a stream from the canvas
      const canvasStream = canvasRef.current.captureStream(30); // 30fps
      console.log("🎥 [RECORD-DEBUG] Created canvas stream with 30fps");
      
      // Add audio track from original stream if available
      if (stream && stream.getAudioTracks().length > 0) {
        const audioTrack = stream.getAudioTracks()[0];
        if (audioTrack) {
          console.log("🎥 [RECORD-DEBUG] Found audio track, adding to canvas stream");
          canvasStream.addTrack(audioTrack);
        } else {
          console.log("🎥 [RECORD-DEBUG] No audio track available in stream");
        }
      } else {
        console.log("🎥 [RECORD-DEBUG] No audio tracks in stream or stream not available");
      }
      
      // Store for later cleanup
      canvasStreamRef.current = canvasStream;
      
      // Always use canvas stream for recording to ensure shapes are visible
      const recordingStream = canvasStream;
      console.log("🎥 [RECORD-DEBUG] Using canvas stream for recording with shapes rendered directly");
      
      // CRITICAL: Verify that shape elements are still visible when recording
      const shapeElements = document.querySelectorAll('.shape-overlay');
      console.log(`🎥 [RECORD-DEBUG] Found ${shapeElements.length} shape elements before recording`);
      
      // Force shape visibility again right before recording starts
      shapeElements.forEach((element, index) => {
        if (element instanceof HTMLElement) {
          element.style.opacity = '1';
          element.style.visibility = 'visible';
          element.style.display = 'block';
          element.style.zIndex = '9999';
          
          // Enhanced shadow/glow for maximum visibility
          const color = colorValues[currentColor].rgbBright;
          element.style.filter = `
            drop-shadow(0 0 20px ${color})
            drop-shadow(0 0 15px ${color})
            drop-shadow(0 0 10px white)
          `;
          
          console.log(`🎥 [RECORD-DEBUG] Enhanced shape #${index} visibility right before recording`);
        }
      });
      
      // Create recorder with platform-specific optimizations
      const mediaRecorder = new MediaRecorder(recordingStream, options);
      
      // Enhanced data collection logic
      mediaRecorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          console.log(`🎥 Data chunk received: ${event.data.size} bytes`);
          recordedChunksRef.current.push(event.data);
        } else {
          console.warn("🎥 Empty data chunk received");
        }
      };
      
      mediaRecorder.onstart = () => {
        console.log(`🎥 MediaRecorder started in ${mediaRecorder.state} state with mimeType:`, 
          mediaRecorder.mimeType || "browser default");
        
        // On iOS, request data immediately to verify recording is working
        if (isIOS) {
          console.log("🎥 iOS-specific: Requesting initial data sample");
          setTimeout(() => {
            if (mediaRecorder && mediaRecorder.state === 'recording') {
              mediaRecorder.requestData();
            }
          }, 100);
        }
      };
      
      mediaRecorder.onerror = (event) => {
        console.error("🎥 MediaRecorder error:", event);
        
        if (recordingTimerRef.current) {
          window.clearInterval(recordingTimerRef.current);
          recordingTimerRef.current = null;
        }
        
        try {
          if (mediaRecorder.state !== 'inactive') {
            mediaRecorder.stop();
          }
        } catch (stopError) {
          console.error("🎥 Error stopping recorder after error:", stopError);
        }
        
        toast({
          title: "Recording Error",
          description: "Could not record video. Please try again.",
          variant: "destructive"
        });
        
        // Update both recording flags on error
        if (typeof isRecordingRef !== 'undefined' && isRecordingRef !== null) {
          isRecordingRef.current = false;
        }
        setIsRecording(false);
      };
      
      mediaRecorder.onstop = () => {
        console.log(`🎥 MediaRecorder stopped. Chunks collected: ${recordedChunksRef.current.length}`);
        
        // Update recording ref FIRST to ensure animation stops
        if (typeof isRecordingRef !== 'undefined' && isRecordingRef !== null) {
          isRecordingRef.current = false;
          console.log("🎥 [RECORD-DEBUG] Reset isRecordingRef to FALSE in onstop handler");
        }
        
        if (recordingTimerRef.current) {
          window.clearInterval(recordingTimerRef.current);
          recordingTimerRef.current = null;
        }
        
        if (recordedChunksRef.current.length === 0) {
          toast({
            title: "Recording Error",
            description: "No video data was captured. Please try again.",
            variant: "destructive"
          });
          setIsRecording(false);
          return;
        }
        
        try {
          // Determine the best MIME type for the blob
          // On iOS, we need to use MP4 format for better compatibility
          const blobMimeType = isIOS ? 'video/mp4' : (mediaRecorder.mimeType || 'video/webm');
          console.log(`🎥 Creating blob with type: ${blobMimeType}`);
          
          // Log the collected chunk sizes to help diagnose issues
          const totalBytes = recordedChunksRef.current.reduce((total, chunk) => total + chunk.size, 0);
          console.log(`🎥 Total bytes: ${totalBytes}, Chunks: ${recordedChunksRef.current.length}`);
          
          const videoBlob = new Blob(recordedChunksRef.current, { type: blobMimeType });
          console.log(`🎥 Blob created: ${videoBlob.size} bytes`);
          
          if (videoBlob.size > 0) {
            const videoUrl = URL.createObjectURL(videoBlob);
            setRecordedVideoURL(videoUrl);
            
            // Store the camera facing mode used for recording to help with playback
            localStorage.setItem('ar_recording_camera_facing', cameraFacing);
            console.log(`🎥 Stored camera facing mode: ${cameraFacing} for correct playback orientation`);
            
            // Check if we have a thumbnail with shapes for playback
            if (!localStorage.getItem('ar_recording_thumbnail')) {
              console.log("🎥 No thumbnail found for recording playback, capturing one now");
              captureARView().then(thumbnail => {
                if (thumbnail) {
                  console.log("🎥 Successfully captured thumbnail for video playback");
                  localStorage.setItem('ar_recording_thumbnail', thumbnail);
                }
              });
            }
            
            toast({
              title: "Recording complete",
              description: "Your video is ready to save"
            });
          } else {
            console.error("🎥 Created an empty video blob");
            toast({
              title: "Recording Error",
              description: "Could not create video. Please try again.",
              variant: "destructive"
            });
          }
        } catch (error) {
          console.error("🎥 Error creating video blob:", error);
          toast({
            title: "Processing Error",
            description: "Could not process the recorded video.",
            variant: "destructive"
          });
        }
        
        // Final state update at the end of recording process
        setIsRecording(false);
      };
      
      // Update recording time every second
      recordingTimerRef.current = window.setInterval(() => {
        setRecordingTime(prevTime => prevTime + 1);
      }, 1000);
      
      // Platform-specific start behavior
      if (isIOS) {
        // For iOS, use shorter time slices to reduce memory pressure
        // This helps prevent crashes on memory-constrained devices
        mediaRecorder.start(500); // 500ms chunks for iOS
        console.log("🎥 MediaRecorder started with 500ms timeslice for iOS");
      } else {
        // For other platforms, collect data more frequently
        mediaRecorder.start(250);
        console.log("🎥 MediaRecorder started with 250ms timeslice");
      }
      
      // Set recording state before mediaRecorder reference to ensure animation loop works
      setIsRecording(true);
      console.log("🎥 [RECORD-DEBUG] Set isRecording state to TRUE");
      
      // Store the mediaRecorder AFTER setting isRecording
      mediaRecorderRef.current = mediaRecorder;
      
      toast({
        title: "Recording started",
        description: "Press the button again to stop recording"
      });
    } catch (error) {
      console.error('🎥 Error starting recording:', error);
      
      // Check for specific permission errors
      if (error instanceof DOMException && error.name === 'NotAllowedError') {
        toast({
          title: "Permission Denied",
          description: "Camera or microphone access was denied. Please check your permissions.",
          variant: "destructive"
        });
      } else {
        toast({
          title: "Recording Error",
          description: "Could not start recording. Please try again.",
          variant: "destructive"
        });
      }
    }
  }
  
  const retakePhoto = async () => {
    setCapturedImage(null);
    
    // Re-initialize camera after photo reset to fix black screen
    console.log("📷 Reinitializing camera after discarding photo");
    setTimeout(() => {
      initCamera();
    }, 300); // Small delay to ensure state update completes
  };
  
  const discardVideo = async () => {
    if (recordedVideoURL) {
      URL.revokeObjectURL(recordedVideoURL);
      setRecordedVideoURL(null);
      
      // Clear the thumbnail from localStorage when discarding video
      localStorage.removeItem('ar_recording_thumbnail');
      localStorage.removeItem('ar_recording_camera_facing');
      console.log("🎥 Cleared video thumbnail and camera orientation from localStorage");
      
      // Re-initialize camera after video reset to fix black screen
      console.log("📷 Reinitializing camera after discarding video");
      setTimeout(() => {
        initCamera();
      }, 300); // Small delay to ensure state update completes
    }
  };
  
  const savePhoto = async () => {
    if (!capturedImage) return;
    
    // Try to capture the entire scene with shapes and effects
    if (containerRef.current) {
      try {
        console.log("🖼️ Attempting to capture enhanced photo with shapes...");
        // Use html2canvas to capture the entire scene with shape overlays
        const canvas = await html2canvas(containerRef.current, {
          useCORS: true,
          allowTaint: true,
          backgroundColor: 'transparent', // Ensure transparent background
          logging: true,
          scale: 2, // Higher resolution for better quality
          onclone: (documentClone, element) => {
            // Find the shape overlay in the cloned document and enhance it
            const shapeElements = element.querySelectorAll('.shape-overlay');
            shapeElements.forEach(shape => {
              // Apply enhanced styles directly to make sure they're captured correctly
              const color = colorValues[currentColor].rgbBright;
              // Apply stronger glow effect for better visibility in saved images
              (shape as HTMLElement).style.filter = `drop-shadow(0 0 15px ${color}) drop-shadow(0 0 25px ${color})`;
            });
          }
        });
        
        // Export as PNG
        const enhancedImage = canvas.toDataURL('image/png');
        
        // Save the enhanced image with shapes
        const link = document.createElement('a');
        link.href = enhancedImage;
        link.download = `lighttup-photo-${Date.now()}.png`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        
        toast({
          title: "Saved with Effects!",
          description: "Photo with light effects saved to your device"
        });
        return;
      } catch (error) {
        console.error('Error capturing enhanced photo:', error);
        // Fall back to original capture if enhanced capture fails
      }
    }
    
    // Fallback to original image if enhanced capture fails
    console.log("🖼️ Falling back to basic photo capture...");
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
  
  const saveVideo = async () => {
    if (!recordedVideoURL) return;
    
    // First try to capture a thumbnail with shapes for the recording
    if (containerRef.current) {
      try {
        console.log("🎬 Capturing thumbnail with shapes for video...");
        // Use html2canvas to capture the current view with shape overlays
        const canvas = await html2canvas(containerRef.current, {
          useCORS: true,
          allowTaint: true,
          backgroundColor: 'transparent', // Ensure transparent background
          logging: true,
          scale: 2, // Higher resolution for better quality
          onclone: (documentClone, element) => {
            // Find the shape overlay in the cloned document and enhance it
            const shapeElements = element.querySelectorAll('.shape-overlay');
            shapeElements.forEach(shape => {
              // Apply enhanced styles directly to make sure they're captured correctly
              const color = colorValues[currentColor].rgbBright;
              // Apply stronger glow effect for better visibility in saved images
              (shape as HTMLElement).style.filter = `drop-shadow(0 0 15px ${color}) drop-shadow(0 0 25px ${color})`;
            });
          }
        });
        
        // Save thumbnail to localStorage for overlay during playback
        const thumbnailImage = canvas.toDataURL('image/png');
        localStorage.setItem('ar_recording_thumbnail', thumbnailImage);
      } catch (error) {
        console.error('Error capturing video thumbnail:', error);
      }
    }
    
    // Save the video file
    const link = document.createElement('a');
    link.href = recordedVideoURL;
    // Use .mp4 extension which is more widely supported
    link.download = `lighttup-video-${Date.now()}.mp4`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    toast({
      title: "Saved with Effects!",
      description: "Video saved to your device with light effects"
    });
  };
  
  const toggleCameraFacing = () => {
    setCameraFacing(prev => prev === 'user' ? 'environment' : 'user');
  };
  
  const toggleCameraMode = () => {
    console.log("🔄 [MODE] Toggling camera mode from", cameraMode);
    
    // Discard any existing media before switching modes
    if (capturedImage) {
      setCapturedImage(null);
    }
    
    if (recordedVideoURL) {
      URL.revokeObjectURL(recordedVideoURL);
      setRecordedVideoURL(null);
      
      // Also clear the thumbnail
      localStorage.removeItem('ar_recording_thumbnail');
    }
    
    const newMode = cameraMode === 'photo' ? 'video' : 'photo';
    console.log("🔄 [MODE] New camera mode will be:", newMode);
    
    // Always enable effects when switching to video mode
    if (newMode === 'video') {
      console.log("🔄 [MODE] Enabling effects for video mode");
      setShowEffects(true);
    }
    
    setCameraMode(newMode);
  };
  
  // Function to handle shape drag start
  const onDragStart = (e: React.MouseEvent | React.TouchEvent) => {
    e.stopPropagation();
    console.log("👆 [DRAG] Drag START");
    setIsDraggingShape(true);
    
    // For touch events
    if ('touches' in e) {
      const touch = e.touches[0];
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      updateShapePosition(touch.clientX - rect.left, touch.clientY - rect.top);
    }
  };
  
  // Function to handle shape dragging
  const onDrag = (e: React.MouseEvent | React.TouchEvent) => {
    e.stopPropagation();
    if (!isDraggingShape) return;
    console.log("🖐️ [DRAG] Dragging...");
    
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    
    // For touch events
    if ('touches' in e) {
      if (e.touches.length === 0) return;
      const touch = e.touches[0];
      updateShapePosition(touch.clientX - rect.left, touch.clientY - rect.top);
    } 
    // For mouse events
    else {
      updateShapePosition(e.clientX - rect.left, e.clientY - rect.top);
    }
  };
  
  // Function to handle shape drag end
  const onDragEnd = (e: React.MouseEvent | React.TouchEvent) => {
    e.stopPropagation();
    console.log("☝️ [DRAG] Drag END");
    setIsDraggingShape(false);
  };
  
  // Function to update shape position based on container dimensions
  const updateShapePosition = (clientX: number, clientY: number) => {
    if (!containerRef.current) return;
    
    const containerWidth = containerRef.current.offsetWidth;
    const containerHeight = containerRef.current.offsetHeight;
    
    // Convert to percentage to make it responsive
    const xPercent = Math.max(0, Math.min(100, (clientX / containerWidth) * 100));
    const yPercent = Math.max(0, Math.min(100, (clientY / containerHeight) * 100));
    
    setShapePosition({ x: xPercent, y: yPercent });
  };
  
  // Calculate shape size based on the screen dimensions
  const calculateShapeSize = () => {
    if (!containerRef.current) return 150;
    
    // Calculate base size as a percentage of the container's smaller dimension
    const containerWidth = containerRef.current.offsetWidth;
    const containerHeight = containerRef.current.offsetHeight;
    const smallerDimension = Math.min(containerWidth, containerHeight);
    
    // Shape should be between 25% and 35% of the smaller dimension
    return smallerDimension * 0.25;
  };
  
  // Apply the current color to the shape
  // We're always using the brightest color during recording/playback regardless of showEffects state
  const getShapeColor = () => {
    const color = colorValues[currentColor];
    
    // During recording or playback, always use the brightest color for maximum visibility
    if (isRecording || recordedVideoURL || capturedImage) {
      return color.rgbBright; // Always use brightest color for recording/playback
    }
    
    // Otherwise use based on effects toggle
    return showEffects ? color.rgb : color.color;
  };
  
  // Get the shape based on current selection
  const renderShape = () => {
    const size = calculateShapeSize();
    const color = getShapeColor();
    const projectionColor = colorValues[currentColor].rgbBright;
    const shapeStyle = {
      position: 'absolute',
      left: `${shapePosition.x}%`,
      top: `${shapePosition.y}%`,
      transform: 'translate(-50%, -50%)',
      width: `${size}px`,
      height: `${size}px`,
      backgroundColor: 'transparent',
      transition: 'box-shadow 0.3s, filter 0.3s',
      cursor: 'grab',
      willChange: 'transform', // Optimize for animations
      // Enhanced glow effects for recording and playback modes
      filter: (isRecording || recordedVideoURL || capturedImage) 
              ? `drop-shadow(0 0 15px ${projectionColor}) drop-shadow(0 0 20px ${projectionColor})` 
              : (showEffects ? `drop-shadow(0 0 10px ${projectionColor})` : 'none'),
      WebkitFilter: (isRecording || recordedVideoURL || capturedImage) 
                   ? `drop-shadow(0 0 15px ${projectionColor}) drop-shadow(0 0 20px ${projectionColor})` 
                   : (showEffects ? `drop-shadow(0 0 10px ${projectionColor})` : 'none'),
      opacity: (showEffects || isRecording || recordedVideoURL || capturedImage) ? 1 : 0.4,
      zIndex: 100, // Make sure shape is always on top of video, using higher z-index
    } as React.CSSProperties;
    
    // Enhanced SVG styling with stroke for better visibility
    const svgStyle = {
      width: '100%',
      height: '100%',
      fill: color,
      stroke: (isRecording || recordedVideoURL || capturedImage) ? projectionColor : 'none', // Add stroke in recording/playback
      strokeWidth: (isRecording || recordedVideoURL || capturedImage) ? '2' : '0', // Add stroke width
      pointerEvents: 'none', // Allow drag events to pass through
    } as React.CSSProperties;
    
    switch (currentShape) {
      case 'star':
        return (
          <div className="shape-overlay" style={shapeStyle}>
            <svg viewBox="0 0 100 100" style={svgStyle} xmlns="http://www.w3.org/2000/svg">
              <path d="M50 0 L61 38 L100 38 L69 61 L82 100 L50 77 L18 100 L31 61 L0 38 L39 38 Z" />
            </svg>
          </div>
        );
      case 'moon':
        return (
          <div className="shape-overlay" style={shapeStyle}>
            <svg viewBox="0 0 100 100" style={svgStyle} xmlns="http://www.w3.org/2000/svg">
              <path d="M50 0 A50 50 0 0 0 50 100 A50 50 0 0 0 50 0 M75 25 A30 30 0 0 1 75 75 A30 30 0 0 1 75 25" />
            </svg>
          </div>
        );
      case 'orb':
        return (
          <div className="shape-overlay" style={shapeStyle}>
            <svg viewBox="0 0 100 100" style={svgStyle} xmlns="http://www.w3.org/2000/svg">
              <circle cx="50" cy="50" r="50" />
            </svg>
          </div>
        );
      case 'lotus':
        return (
          <div className="shape-overlay" style={shapeStyle}>
            <svg viewBox="0 0 100 100" style={svgStyle} xmlns="http://www.w3.org/2000/svg">
              <path d="M50 0 C60 25 90 25 90 50 C90 75 60 75 50 100 C40 75 10 75 10 50 C10 25 40 25 50 0" />
            </svg>
          </div>
        );
      default:
        return null;
    }
  };
  
  // Generate a formatted time string for recording counter
  const formatRecordingTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };
  
  // Only render the component if it's open
  if (!isOpen) return null;
  
  return createPortal(
    <div className="fixed inset-0 z-50 bg-black flex flex-col">
      {/* Close button */}
      <button 
        onClick={() => {
          // Clean up any stored thumbnails when closing
          if (localStorage.getItem('ar_recording_thumbnail')) {
            localStorage.removeItem('ar_recording_thumbnail');
            console.log("🧹 Cleaned up thumbnail on close button click");
          }
          onClose();
        }}
        className="absolute right-4 top-4 z-50 p-2 text-white bg-black bg-opacity-50 rounded-full"
      >
        <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <line x1="18" y1="6" x2="6" y2="18"></line>
          <line x1="6" y1="6" x2="18" y2="18"></line>
        </svg>
      </button>
      
      {/* Camera mode toggle */}
      <div className="absolute left-4 top-4 z-50">
        <button 
          onClick={toggleCameraMode}
          disabled={isRecording || capturedImage !== null || recordedVideoURL !== null}
          className={`p-2 bg-black bg-opacity-50 rounded-full text-white ${isRecording ? 'opacity-50' : ''}`}
        >
          {cameraMode === 'photo' ? (
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polygon points="23 7 16 12 23 17 23 7"></polygon>
              <rect x="1" y="5" width="15" height="14" rx="2" ry="2"></rect>
            </svg>
          ) : (
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path>
              <circle cx="12" cy="13" r="4"></circle>
            </svg>
          )}
        </button>
      </div>
      
      {/* Toggle effects */}
      <div className="absolute left-4 top-16 z-50">
        <button 
          onClick={() => setShowEffects(!showEffects)}
          className={`p-2 bg-black bg-opacity-50 rounded-full text-white ${isRecording ? 'opacity-50' : ''}`}
          disabled={isRecording}
        >
          <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            {showEffects ? (
              <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>
            ) : (
              <circle cx="12" cy="12" r="5"></circle>
            )}
          </svg>
        </button>
      </div>
      
      {/* Effects and camera view */}
      <div className="flex-grow relative overflow-hidden">
      
        {/* Show camera permission dialog if denied */}
        {cameraPermissionDenied ? (
          <div className="h-full w-full flex flex-col items-center justify-center bg-gray-900 text-white p-4">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-16 w-16 mb-4 text-yellow-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path>
              <line x1="12" y1="9" x2="12" y2="13"></line>
              <line x1="12" y1="17" x2="12.01" y2="17"></line>
            </svg>
            <h2 className="text-xl font-bold mb-2">Camera Permission Required</h2>
            <p className="text-center mb-4">Please allow camera access to use AR features. You may need to reset permissions in your browser settings.</p>
            <button 
              onClick={initCamera} 
              className="bg-primary hover:bg-primary/90 text-white font-bold py-2 px-4 rounded"
            >
              Try Again
            </button>
          </div>
        ) : (
          <div 
            ref={containerRef} 
            className="h-full w-full relative" 
            onMouseDown={onDragStart}
            onMouseMove={onDrag}
            onMouseUp={onDragEnd}
            onMouseLeave={onDragEnd}
            onTouchStart={onDragStart}
            onTouchMove={onDrag}
            onTouchEnd={onDragEnd}
          >
            {capturedImage ? (
              // Show captured photo with shape overlay
              <div className="relative h-full w-full">
                <img src={capturedImage} alt="Captured" className="h-full w-full object-cover" />
                {/* Keep showing shape on top of the captured photo */}
                <div className="absolute inset-0 pointer-events-none">
                  {renderShape()}
                </div>
              </div>
            ) : recordedVideoURL ? (
              // Show recorded video with enhanced shape overlay
              <div className="relative h-full w-full">
                <video 
                  src={recordedVideoURL} 
                  controls 
                  autoPlay 
                  loop 
                  className="h-full w-full object-cover"
                  style={{ 
                    /* Apply correct orientation based on camera mode during recording */
                    transform: localStorage.getItem('ar_recording_camera_facing') === 'user' ? 'scaleX(-1)' : 'none' 
                  }}
                  onPlay={(e) => {
                    console.log('🎥 [PLAYBACK] Video playback started with orientation:', 
                      localStorage.getItem('ar_recording_camera_facing') === 'user' ? 'mirrored (front camera)' : 'normal (back camera)');
                    
                    // Make sure video fills the container
                    if (e.currentTarget) {
                      e.currentTarget.style.objectFit = 'cover';
                    }
                  }}
                />
                {/* Enhanced shape rendering for video playback with stronger effect */}
                <div 
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    zIndex: 50, 
                    display: 'flex',
                    justifyContent: 'center',
                    alignItems: 'center'
                  }}
                >
                  {/* Add a subtle color overlay to match the captured video */}
                  <div 
                    className="absolute inset-0" 
                    style={{
                      backgroundColor: colorValues[currentColor].rgbBright,
                      opacity: 0.1,
                      mixBlendMode: 'overlay',
                    }}
                  />
                  
                  {/* Render the shape with stronger visibility for playback */}
                  <div 
                    className="relative" 
                    style={{
                      filter: `drop-shadow(0 0 20px ${colorValues[currentColor].rgbBright}) 
                              drop-shadow(0 0 15px ${colorValues[currentColor].rgbBright}) 
                              drop-shadow(0 0 10px white)`,
                      opacity: 1,
                      transform: `scale(1.1)`, // Slightly larger for better visibility
                    }}
                  >
                    {renderShape()}
                  </div>
                </div>
              </div>
            ) : (
              // Show camera feed with effects
              <>
                <video 
                  ref={videoRef}
                  autoPlay 
                  playsInline 
                  muted
                  className={`h-full w-full object-cover ${isIOS ? 'transform -scale-x-100' : ''}`}
                />
                
                {/* Shape overlay */}
                {renderShape()}
                
                {/* Recording indicator */}
                {isRecording && (
                  <div className="absolute top-4 right-4 flex items-center bg-black bg-opacity-50 rounded-full px-3 py-1">
                    <span className="animate-pulse w-3 h-3 rounded-full bg-red-500 mr-2"></span>
                    <span className="text-white text-sm">{formatRecordingTime(recordingTime)}</span>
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
            onClick={() => {
              console.log("🎮 [RECORD-BUTTON] Button clicked! Camera mode:", cameraMode);
              console.log("🎮 [RECORD-BUTTON] Device info:", { isIOS, browser: navigator.userAgent });
              
              if (cameraMode === 'photo') {
                console.log("🎮 [RECORD-BUTTON] Starting photo countdown");
                startCountdown();
              } else {
                console.log("🎮 [RECORD-BUTTON] Toggling video recording...");
                toggleRecording();
              }
            }}
            disabled={!isCameraReady || (cameraMode === 'photo' && countdown !== null)}
            className={`w-16 h-16 rounded-full ${isRecording ? 'bg-red-500' : 'bg-white'} flex items-center justify-center disabled:opacity-50 ${isRecording ? 'border-4 border-white' : ''} ${isIOS && cameraMode === 'video' ? 'opacity-70' : ''}`}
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