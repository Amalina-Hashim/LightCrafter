import { useState, useEffect, useRef } from 'react';
import { useToast } from '@/hooks/use-toast';
import { LightMode } from '@/types';

// Define custom types to fix TypeScript errors for torch constraints
interface TorchCapability {
  torch: boolean;
}

interface ExtendedTrackConstraints extends MediaTrackConstraintSet {
  advanced?: TorchCapability[];
}

export default function useFlashlight() {
  const [hasFlashlight, setHasFlashlight] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [mediaStream, setMediaStream] = useState<MediaStream | null>(null);
  const [isPulsing, setIsPulsing] = useState(false);
  const [currentMode, setCurrentMode] = useState<LightMode>('warm-glow');
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const pulseIntervalRef = useRef<number | null>(null);
  const videoTrackRef = useRef<MediaStreamTrack | null>(null);
  const { toast } = useToast();

  // Check if the device supports flashlight
  useEffect(() => {
    const checkFlashlightSupport = async () => {
      if (navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function') {
        setHasFlashlight(true);
      } else {
        setHasFlashlight(false);
        toast({
          title: "Flashlight not supported",
          description: "Your device doesn't support flashlight. Using screen light instead."
        });
      }
    };
    
    checkFlashlightSupport();
    
    // Clean up media stream and intervals on unmount
    return () => {
      if (mediaStreamRef.current) {
        const tracks = mediaStreamRef.current.getTracks();
        tracks.forEach(track => track.stop());
      }
      
      if (pulseIntervalRef.current !== null) {
        window.clearInterval(pulseIntervalRef.current);
      }
    };
  }, [toast]);

  const requestCameraPermission = async (): Promise<boolean> => {
    if (!hasFlashlight || permissionDenied) {
      return false;
    }
    
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' }
      });
      
      const track = stream.getVideoTracks()[0];
      if (!track) {
        stopMediaTracks(stream);
        return false;
      }
      
      videoTrackRef.current = track;
      // Try to detect if torch is supported
      const capabilities = track.getCapabilities();
      
      // iOS support detection is different, try a platform-specific approach
      const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
      
      // Special handling for iOS
      if (isIOS) {
        try {
          // On iOS, we'll try to set the torch directly
          const constraints: ExtendedTrackConstraints = {
            advanced: [{ torch: true } as TorchCapability]
          };
          
          await track.applyConstraints(constraints as MediaTrackConstraints);
          
          // If we got here without errors, assume it worked for iOS
          setMediaStream(stream);
          mediaStreamRef.current = stream;
          return true;
        } catch (error) {
          console.error('iOS torch error:', error);
          stopMediaTracks(stream);
          setHasFlashlight(false);
          toast({
            title: "Flashlight not available",
            description: "Your device doesn't support torch control. Using screen light instead."
          });
          return false;
        }
      }
      
      // For non-iOS, use the standard capabilities check
      if (capabilities && 'torch' in capabilities) {
        try {
          const constraints: ExtendedTrackConstraints = {
            advanced: [{ torch: true } as TorchCapability]
          };
          
          await track.applyConstraints(constraints as MediaTrackConstraints);
          
          setMediaStream(stream);
          mediaStreamRef.current = stream;
          return true;
        } catch (error) {
          console.error('Error turning on flashlight:', error);
          stopMediaTracks(stream);
          return false;
        }
      } else {
        // No torch capability
        stopMediaTracks(stream);
        setHasFlashlight(false);
        toast({
          title: "Flashlight not available",
          description: "Your device doesn't support torch capability. Using screen light instead."
        });
        return false;
      }
    } catch (error) {
      console.error('Error accessing camera:', error);
      setPermissionDenied(true);
      toast({
        title: "Permission denied",
        description: "Camera permission denied. Using screen light instead."
      });
      return false;
    }
  };
  
  const turnOffFlashlight = () => {
    stopPulsingLight();
    
    if (mediaStream) {
      try {
        const track = mediaStream.getVideoTracks()[0];
        if (track) {
          const constraints: ExtendedTrackConstraints = {
            advanced: [{ torch: false } as TorchCapability]
          };
          
          track.applyConstraints(constraints as MediaTrackConstraints);
        }
        
        stopMediaTracks(mediaStream);
        setMediaStream(null);
        mediaStreamRef.current = null;
        videoTrackRef.current = null;
      } catch (error) {
        console.error('Error turning off flashlight:', error);
      }
    }
  };

  const toggleTorch = async (state: boolean) => {
    if (videoTrackRef.current) {
      try {
        const constraints: ExtendedTrackConstraints = {
          advanced: [{ torch: state } as TorchCapability]
        };
        
        await videoTrackRef.current.applyConstraints(constraints as MediaTrackConstraints);
      } catch (error) {
        console.error('Error toggling torch:', error);
      }
    }
  };
  
  const stopMediaTracks = (stream: MediaStream) => {
    stream.getTracks().forEach(track => track.stop());
  };

  const startPulsingLight = (mode: LightMode) => {
    setCurrentMode(mode);
    setIsPulsing(true);
    
    // Clear any existing interval
    if (pulseIntervalRef.current !== null) {
      window.clearInterval(pulseIntervalRef.current);
    }
    
    // Set up pulsing pattern based on mode
    if (mode === 'memory-pulse') {
      // Slow, gentle pulsing
      pulseIntervalRef.current = window.setInterval(() => {
        toggleTorch(false).then(() => {
          setTimeout(() => toggleTorch(true), 300);
        });
      }, 2000);
    } else if (mode === 'color-cycle') {
      // Faster, rhythmic pattern
      let count = 0;
      pulseIntervalRef.current = window.setInterval(() => {
        // Create a pattern: on-off-on-off-on-long pause
        if (count % 5 === 0) {
          toggleTorch(false).then(() => {
            setTimeout(() => toggleTorch(true), 700);
          });
        } else {
          toggleTorch(false).then(() => {
            setTimeout(() => toggleTorch(true), 100);
          });
        }
        count++;
      }, 800);
    } else if (mode === 'warm-glow') {
      // Subtle, barely noticeable pulsing
      pulseIntervalRef.current = window.setInterval(() => {
        toggleTorch(false).then(() => {
          setTimeout(() => toggleTorch(true), 100);
        });
      }, 5000);
    }
    // For 'shine-to-share', no pulsing needed
  };

  const stopPulsingLight = () => {
    setIsPulsing(false);
    if (pulseIntervalRef.current !== null) {
      window.clearInterval(pulseIntervalRef.current);
      pulseIntervalRef.current = null;
    }
    
    // Make sure torch is on when we stop pulsing
    if (videoTrackRef.current) {
      toggleTorch(true);
    }
  };

  return {
    hasFlashlight,
    permissionDenied,
    isPulsing,
    requestCameraPermission,
    turnOffFlashlight,
    startPulsingLight,
    stopPulsingLight
  };
}
