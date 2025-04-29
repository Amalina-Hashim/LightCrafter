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
  
  // Function to stop recording
  const stopRecording = useCallback(() => {
    console.log("🎥 [RECORD-DEBUG] Stopping recording...");
    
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
    
    if (recordingTimerRef.current) {
      console.log("🎥 [RECORD-DEBUG] Clearing recording timer");
      window.clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    } else {
      console.log("🎥 [RECORD-DEBUG] No recording timer to clear");
    }
  }, []);
  
  const toggleRecording = useCallback(() => {
    console.log("🎥 [RECORD-DEBUG] Toggle recording called. Current state:", isRecording ? "RECORDING" : "NOT RECORDING");
    console.log("🎥 [RECORD-DEBUG] Device info:", { isIOS, userAgent: navigator.userAgent });
    console.log("🎥 [RECORD-DEBUG] Stream status:", stream ? "Available" : "Not available", stream?.active ? "Active" : "Inactive");
    console.log("🎥 [RECORD-DEBUG] Effects visible:", showEffects ? "YES" : "NO");
    
    // CRITICAL FIX: Force effects to be visible before recording
    // This must happen first, before any other recording logic
    console.log("🎥 [RECORD-DEBUG] CRITICAL FIX: Force-enabling effects for recording");
    setShowEffects(true);
    
    // For iOS/Safari, add a small delay to ensure the UI updates before proceeding
    if (isIOS && !isRecording) {
      console.log("🎥 [RECORD-DEBUG] Adding iOS-specific recording delay for UI update");
      toast({
        title: "Preparing camera...",
        description: "Setting up video recording",
        duration: 1500
      });
      
      setTimeout(() => {
        if (isRecording) {
          stopRecording();
        } else {
          startRecording();
        }
      }, 500);
      return;
    }
    
    // For non-iOS devices or when stopping a recording, proceed immediately
    if (isRecording) {
      stopRecording();
    } else {
      startRecording();
    }
  }, [isRecording, stream, isIOS, cameraMode, showEffects, stopRecording, startRecording, toast]);
  
  const startRecording = useCallback(() => {
    console.log("🎥 [RECORD-DEBUG] startRecording called");
    console.log("🎥 [RECORD-DEBUG] Checking if MediaRecorder exists in browser:", 
                typeof MediaRecorder !== 'undefined' ? "Yes" : "No");
    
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
      
      // Create recorder with platform-specific optimizations
      const mediaRecorder = new MediaRecorder(stream, options);
      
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
        
        setIsRecording(false);
      };
      
      mediaRecorder.onstop = () => {
        console.log(`🎥 MediaRecorder stopped. Chunks collected: ${recordedChunksRef.current.length}`);
        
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
      
      mediaRecorderRef.current = mediaRecorder;
      setIsRecording(true);
      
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
  }, [stream, toast, isIOS]);
  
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
    console.log("🔄 [MODE] Toggling camera mode from", cameraMode);
    
    // Discard any existing media before switching modes
    if (capturedImage) {
      setCapturedImage(null);
    }
    
    if (recordedVideoURL) {
      URL.revokeObjectURL(recordedVideoURL);
      setRecordedVideoURL(null);
    }
    
    const newMode = cameraMode === 'photo' ? 'video' : 'photo';
    console.log("🔄 [MODE] New camera mode will be:", newMode);
    
    // Always enable effects when switching to video mode
    if (newMode === 'video') {
      console.log("🔄 [MODE] Ensuring effects are visible for video mode");
      setShowEffects(true);
    }
    
    setCameraMode(newMode);
    
    // Make sure effects stay visible when switching modes
    if (!showEffects) {
      console.log("🔄 [MODE] Enabling effects when switching to", newMode);
      setShowEffects(true);
    }
    
    // Show message when switching to video mode (for all platforms)
    if (newMode === 'video') {
      setTimeout(() => {
        toast({
          title: "Camera Mode",
          description: "Switched to video mode. Tap anywhere to place shapes.",
          variant: "default",
          duration: 2000
        });
      }, 100);
    }
  };
  
  const toggleEffects = () => {
    console.log("🎬 [EFFECTS] Toggling effects from", showEffects, "to", !showEffects);
    setShowEffects(prev => !prev);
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
        <div 
          className="flex-1 relative overflow-hidden" 
          ref={containerRef}
          style={{ touchAction: 'none' }} // Disable browser's default touch actions
        >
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
                <div className="absolute inset-0 overflow-hidden">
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
                    {/* Simple tap-to-place overlay for iOS */}
                    <div 
                      className="absolute inset-0 z-10"
                      style={{ touchAction: isIOS ? 'auto' : 'none' }}
                      onClick={(e) => {
                        // Move shape to clicked position (more reliable on iOS)
                        const container = containerRef.current;
                        if (container && !isRecording && !countdown) {
                          console.log("🔄 [DRAG-CLICK] Position update via click");
                          const rect = container.getBoundingClientRect();
                          const x = ((e.clientX - rect.left) / rect.width) * 100;
                          const y = ((e.clientY - rect.top) / rect.height) * 100;
                          
                          // For iOS: Directly update DOM for immediate feedback
                          if (isIOS) {
                            try {
                              console.log("🔄 [DRAG-CLICK] Direct DOM update for iOS");
                              const allShapes = document.querySelectorAll('.shape-draggable');
                              allShapes.forEach(el => {
                                if (el instanceof HTMLElement) {
                                  el.style.left = `${x}%`;
                                  el.style.top = `${y}%`;
                                }
                              });
                              
                              // Visual feedback for tap (iOS specific)
                              const feedback = document.createElement('div');
                              feedback.style.position = 'absolute';
                              feedback.style.left = `${e.clientX - 20}px`;
                              feedback.style.top = `${e.clientY - 20}px`;
                              feedback.style.width = '40px';
                              feedback.style.height = '40px';
                              feedback.style.borderRadius = '50%';
                              feedback.style.backgroundColor = 'rgba(255,255,255,0.3)';
                              feedback.style.transform = 'scale(0)';
                              feedback.style.transition = 'transform 0.3s ease-out, opacity 0.3s ease-out';
                              feedback.style.opacity = '1';
                              feedback.style.zIndex = '9999';
                              feedback.style.pointerEvents = 'none';
                              
                              document.body.appendChild(feedback);
                              
                              // Animate the feedback
                              setTimeout(() => {
                                feedback.style.transform = 'scale(1)';
                                setTimeout(() => {
                                  feedback.style.opacity = '0';
                                  setTimeout(() => {
                                    if (document.body.contains(feedback)) {
                                      document.body.removeChild(feedback);
                                    }
                                  }, 300);
                                }, 200);
                              }, 10);
                            } catch (err: any) {
                              console.error("🔄 [DRAG-CLICK] Error updating DOM:", err?.message || "Unknown error");
                            }
                          }
                          
                          // Update React state
                          setShapePosition({ x, y });
                        }
                      }}
                      onTouchStart={(e) => {
                        // For mobile - use touch events
                        const container = containerRef.current;
                        console.log("🔄 [DRAG] Touch start event:", {
                          hasContainer: !!container,
                          isRecording,
                          countdownActive: !!countdown,
                          touches: e.touches.length,
                          x: e.touches[0]?.clientX,
                          y: e.touches[0]?.clientY,
                          target: e.target instanceof HTMLElement ? e.target.tagName : "unknown",
                          isIOS,
                          userAgent: navigator.userAgent
                        });
                        
                        if (container && !isRecording && !countdown) {
                          // For iOS we prevent default to avoid zoom/pan
                          e.preventDefault();
                          e.stopPropagation();
                          
                          console.log("🔄 [DRAG] Shape touch started at:", e.touches[0].clientX, e.touches[0].clientY);
                          setIsDraggingShape(true);
                          
                          const touch = e.touches[0];
                          const rect = container.getBoundingClientRect();
                          console.log("🔄 [DRAG] Container bounds:", {
                            left: rect.left,
                            top: rect.top,
                            width: rect.width,
                            height: rect.height
                          });
                          
                          console.log("🔄 [DRAG] Touch details:", {
                            identifier: touch.identifier,
                            clientX: touch.clientX,
                            clientY: touch.clientY,
                            pageX: touch.pageX,
                            pageY: touch.pageY,
                            screenX: touch.screenX,
                            screenY: touch.screenY,
                            // These properties are experimental and not in all browsers
                            // radiusX: touch.radiusX,
                            // radiusY: touch.radiusY,
                            // force: touch.force
                          });
                          
                          const x = ((touch.clientX - rect.left) / rect.width) * 100;
                          const y = ((touch.clientY - rect.top) / rect.height) * 100;
                          console.log("🔄 [DRAG] Calculated position:", { x, y });
                          
                          // Immediately update shape position and give visual feedback
                          setShapePosition({ x, y });
                          
                          // For iOS: provide visual feedback in a simpler way
                          if (isIOS) {
                            console.log("🔄 [DRAG] Adding iOS visual feedback");
                            // Flash the screen slightly with an overlay div
                            const flashContainer = containerRef.current;
                            if (flashContainer) {
                              try {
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
                                console.log("🔄 [DRAG] Added flash element to container");
                                
                                // Fade out
                                setTimeout(() => {
                                  flash.style.opacity = '0';
                                  console.log("🔄 [DRAG] Fading out flash");
                                  
                                  setTimeout(() => {
                                    try {
                                      if (flashContainer.contains(flash)) {
                                        flashContainer.removeChild(flash);
                                        console.log("🔄 [DRAG] Removed flash element");
                                      } else {
                                        console.log("🔄 [DRAG] Flash element already removed");
                                      }
                                    } catch (err: any) {
                                      console.error("🔄 [DRAG] Error removing flash:", err?.message || "Unknown error");
                                    }
                                  }, 300);
                                }, 50);
                              } catch (err: any) {
                                console.error("🔄 [DRAG] Error creating flash:", err?.message || "Unknown error");
                              }
                            } else {
                              console.log("🔄 [DRAG] No flash container available");
                            }
                          }
                        } else {
                          console.log("🔄 [DRAG] Touch start blocked:", {
                            hasContainer: !!container,
                            isRecording,
                            countdownActive: !!countdown
                          });
                        }
                      }}
                      onTouchMove={(e) => {
                        // Update position during drag for iOS
                        const container = containerRef.current;
                        console.log("🔄 [DRAG] Touch move event:", {
                          hasContainer: !!container,
                          isDragging: isDraggingShape,
                          isRecording,
                          countdownActive: !!countdown,
                          touches: e.touches.length,
                          target: e.target instanceof HTMLElement ? e.target.tagName : "unknown",
                          currentPosition: shapePosition
                        });
                        
                        if (container && isDraggingShape && !isRecording && !countdown) {
                          // Critical for iOS to prevent scrolling
                          e.preventDefault();
                          e.stopPropagation();
                          
                          const touch = e.touches[0];
                          console.log("🔄 [DRAG] Move touch details:", {
                            identifier: touch.identifier,
                            clientX: touch.clientX,
                            clientY: touch.clientY,
                            pageX: touch.pageX,
                            pageY: touch.pageY
                          });
                          
                          const rect = container.getBoundingClientRect();
                          console.log("🔄 [DRAG] Move container bounds:", {
                            left: rect.left,
                            top: rect.top,
                            width: rect.width,
                            height: rect.height
                          });
                          
                          const x = ((touch.clientX - rect.left) / rect.width) * 100;
                          const y = ((touch.clientY - rect.top) / rect.height) * 100;
                          
                          console.log("🔄 [DRAG] Moving shape to:", { x, y, 
                            previousX: shapePosition?.x,
                            previousY: shapePosition?.y,
                            deltaX: shapePosition ? x - shapePosition.x : 0,
                            deltaY: shapePosition ? y - shapePosition.y : 0
                          });
                          
                          // iOS-specific: Use direct DOM manipulation first for immediate feedback
                          // Apply direct DOM updates for all devices for smoother rendering
                          try {
                            // Get all shape elements by class
                            const shapeElements = document.querySelectorAll('.shape-draggable');
                            console.log("🔄 [DRAG] Shape elements found:", shapeElements.length);
                            
                            // Apply style directly to each shape for immediate visual feedback
                            shapeElements.forEach(el => {
                              if (el instanceof HTMLElement) {
                                // Use transform instead of left/top for better performance
                                el.style.transform = `translate(${x}%, ${y}%)`;
                                // Also update left/top as fallback
                                el.style.left = `${x}%`;
                                el.style.top = `${y}%`;
                                // Remove transition to avoid lag
                                el.style.transition = 'none';
                              }
                            });
                          } catch (err: any) {
                            console.error("🔄 [DRAG] Error directly updating DOM:", err?.message || "Unknown error");
                          }
                          
                          // Then use React state for consistent data model
                          // Use requestAnimationFrame to optimize performance
                          requestAnimationFrame(() => {
                            console.log("🔄 [DRAG] RAF updating shape position");
                            setShapePosition({ x, y });
                          });
                        } else {
                          console.log("🔄 [DRAG] Move conditions not met:", {
                            hasContainer: !!container,
                            isDragging: isDraggingShape,
                            isRecording,
                            countdownActive: !!countdown
                          });
                        }
                      }}
                      onTouchEnd={(e) => {
                        // End drag - critical for mobile UX to clean up properly
                        console.log("🔄 [DRAG] Touch end event:", {
                          isDragging: isDraggingShape,
                          changedTouches: e.changedTouches?.length,
                          touches: e.touches?.length,
                          endedTouches: Array.from(e.changedTouches || []).map(t => ({
                            identifier: t.identifier,
                            clientX: t.clientX,
                            clientY: t.clientY
                          })),
                          currentPosition: shapePosition,
                          target: e.target instanceof HTMLElement ? e.target.tagName : "unknown"
                        });
                        
                        // iOS touch events need preventDefault to work reliably
                        e.preventDefault();
                        e.stopPropagation();
                        
                        // Fix for touch event handling on all devices
                        try {
                          console.log("🔄 [DRAG] Touch end handling");
                          // Reset all transition effects for smoother animations
                          const shapeElements = document.querySelectorAll('.shape-draggable');
                          shapeElements.forEach(el => {
                            if (el instanceof HTMLElement) {
                              // Restore transitions for smooth future interactions
                              el.style.transition = 'transform 0.2s cubic-bezier(0.175, 0.885, 0.32, 1.275)';
                              console.log("🔄 [DRAG] Reset transition on element:", el.className);
                            }
                          });
                          
                          // Force a document redraw to ensure visual updates
                          if (isIOS) {
                            document.body.style.minHeight = (document.body.offsetHeight + 1) + 'px';
                            setTimeout(() => {
                              document.body.style.minHeight = '';
                            }, 5);
                          }
                        } catch (err: any) {
                          console.error("🔄 [DRAG] Error in touch end handling:", err?.message || "Unknown error");
                        }
                        
                        setIsDraggingShape(false);
                        console.log("🔄 [DRAG] Drag state cleared, final position:", shapePosition);
                      }}
                    ></div>
                    {/* Instructions hint - iOS specific */}
                    {!isRecording && !capturedImage && !recordedVideoURL && !countdown && (
                      <div className="absolute top-16 left-0 right-0 text-center animate-fade-in-out">
                        <span className="bg-black bg-opacity-50 text-white px-3 py-1 rounded-full text-sm">
                          {isIOS ? "Tap anywhere to place shape" : "Tap and drag to move shape"}
                        </span>
                      </div>
                    )}
                    
                    {/* Star Shape */}
                    {currentShape === 'star' && (
                      <div 
                        className="absolute shape-draggable"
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
                        className="absolute shape-draggable"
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
                        className="absolute shape-draggable"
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
                        className="absolute shape-draggable"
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