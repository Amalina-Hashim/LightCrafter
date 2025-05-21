import { useState, useEffect, useRef } from 'react';
import { useToast } from '@/hooks/use-toast';
import { LightMode } from '@/types';

// Define custom types to fix TypeScript errors for torch constraints
interface TorchCapability {
  torch: boolean;
}

interface FillLightCapability {
  fillLightMode: string;
}

// Extended constraint types to support both standard torch and alternative methods
interface ExtendedTrackConstraints extends MediaTrackConstraintSet {
  advanced?: (TorchCapability | FillLightCapability)[];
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
    
    console.log("🔦 [FLASH] Requesting camera permission for flashlight...");
    
    try {
      // Check if MediaDevices API is available (critical for all browser support)
      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
        console.log("🔦 [FLASH] MediaDevices API not available");
        setHasFlashlight(false);
        toast({
          title: "Flashlight not supported",
          description: "Your browser doesn't support camera access. Using screen light instead."
        });
        return false;
      }
      
      // Detect device platform for platform-specific handling
      const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
      const isAndroid = /Android/.test(navigator.userAgent);
      const isMobile = isIOS || isAndroid;
      
      console.log(`🔦 [FLASH] Device detection: isIOS=${isIOS}, isAndroid=${isAndroid}, isMobile=${isMobile}`);
      
      // Use simplified constraints for better mobile compatibility
      let mediaConstraints: MediaStreamConstraints;
      
      // Platform-specific constraints
      if (isIOS) {
        console.log("🔦 [FLASH] Using iOS-optimized camera constraints");
        // For iOS, simplify the constraints to reduce permission issues
        mediaConstraints = {
          video: true // Simple boolean sometimes works better on iOS
        };
      } else {
        // Standard constraints for other platforms
        mediaConstraints = {
          video: { facingMode: 'environment' }
        };
      }
      
      console.log("🔦 [FLASH] Using constraints:", JSON.stringify(mediaConstraints));
      
      // Request camera access with platform-specific constraints
      const stream = await navigator.mediaDevices.getUserMedia(mediaConstraints);
      console.log("🔦 [FLASH] Camera access granted");
      
      // Verify we have a video track
      const track = stream.getVideoTracks()[0];
      if (!track) {
        console.log("🔦 [FLASH] No video track available");
        stopMediaTracks(stream);
        return false;
      }
      
      console.log(`🔦 [FLASH] Video track obtained: ${track.label}`);
      videoTrackRef.current = track;
      
      // Try to detect torch capabilities, handling different browser implementations
      let hasTorchCapability = false;
      let capabilities: MediaTrackCapabilities | undefined;
      
      try {
        if (track.getCapabilities) {
          capabilities = track.getCapabilities();
          console.log("🔦 [FLASH] Track capabilities:", capabilities);
          
          // Check for standard torch capability
          if (capabilities && 'torch' in capabilities) {
            console.log("🔦 [FLASH] Standard torch capability found");
            hasTorchCapability = true;
          } 
          // Check for fillLightMode (some Android devices)
          else if (capabilities && 'fillLightMode' in capabilities) {
            console.log("🔦 [FLASH] fillLightMode capability found");
            hasTorchCapability = true;
          }
        } else {
          console.log("🔦 [FLASH] getCapabilities not supported by browser");
        }
      } catch (err) {
        console.error("🔦 [FLASH] Error checking capabilities:", err);
      }
      
      // Apply platform-specific approaches for turning on the torch
      if (isIOS) {
        try {
          console.log("🔦 [FLASH] Using iOS-specific torch activation");
          // For iOS, directly apply torch constraint
          const constraints: ExtendedTrackConstraints = {
            advanced: [{ torch: true } as TorchCapability]
          };
          
          await track.applyConstraints(constraints as MediaTrackConstraints);
          console.log("🔦 [FLASH] iOS torch activated successfully");
          
          // Store the stream
          setMediaStream(stream);
          mediaStreamRef.current = stream;
          return true;
        } catch (error) {
          console.error('🔦 [FLASH] iOS torch error:', error);
          stopMediaTracks(stream);
          setHasFlashlight(false);
          toast({
            title: "Flashlight unavailable",
            description: "Your device doesn't support flashlight control. Using screen light instead."
          });
          return false;
        }
      } else if (isAndroid) {
        try {
          console.log("🔦 [FLASH] Using Android-specific torch activation");
          
          // Try standard torch approach first
          if (capabilities && 'torch' in capabilities) {
            console.log("🔦 [FLASH] Applying standard torch constraint for Android");
            const constraints: ExtendedTrackConstraints = {
              advanced: [{ torch: true } as TorchCapability]
            };
            
            await track.applyConstraints(constraints as MediaTrackConstraints);
            console.log("🔦 [FLASH] Android torch activated successfully");
          } 
          // Try fillLight as a fallback (for some Android devices)
          else if (capabilities && 'fillLightMode' in capabilities) {
            console.log("🔦 [FLASH] Trying fillLightMode for Android");
            // Use a more thorough type assertion to handle fillLightMode
            const fillLightConstraint = {
              advanced: [{ fillLightMode: 'flash' } as FillLightCapability]
            };
            await track.applyConstraints(fillLightConstraint as unknown as MediaTrackConstraints);
            console.log("🔦 [FLASH] Android fillLightMode activated");
          } 
          // Last resort - try anyway even without detected capability
          else {
            console.log("🔦 [FLASH] No torch capabilities detected, trying anyway");
            const constraints: ExtendedTrackConstraints = {
              advanced: [{ torch: true } as TorchCapability]
            };
            
            await track.applyConstraints(constraints as MediaTrackConstraints);
            console.log("🔦 [FLASH] Android torch activated (without capability detection)");
          }
          
          // Store the stream
          setMediaStream(stream);
          mediaStreamRef.current = stream;
          return true;
        } catch (error) {
          console.error('🔦 [FLASH] Android torch error:', error);
          stopMediaTracks(stream);
          setHasFlashlight(false);
          toast({
            title: "Flashlight error",
            description: "Couldn't activate your device's flashlight. Using screen light instead."
          });
          return false;
        }
      } else {
        // For desktop browsers and other devices
        if (hasTorchCapability) {
          try {
            console.log("🔦 [FLASH] Using standard torch approach");
            
            // Standard torch application
            const constraints: ExtendedTrackConstraints = {
              advanced: [{ torch: true } as TorchCapability]
            };
            
            await track.applyConstraints(constraints as MediaTrackConstraints);
            console.log("🔦 [FLASH] Standard torch activated");
            
            // Store the stream
            setMediaStream(stream);
            mediaStreamRef.current = stream;
            return true;
          } catch (error) {
            console.error('🔦 [FLASH] Failed to apply torch constraint:', error);
            stopMediaTracks(stream);
            setHasFlashlight(false);
            toast({
              title: "Flashlight error",
              description: "Couldn't activate the flashlight. Using screen light instead."
            });
            return false;
          }
        } else {
          // No torch capability detected
          console.log("🔦 [FLASH] No torch capability detected");
          stopMediaTracks(stream);
          setHasFlashlight(false);
          toast({
            title: "Flashlight unavailable",
            description: "Your device doesn't support flashlight control. Using screen light instead."
          });
          return false;
        }
      }
    } catch (error) {
      console.error('🔦 [FLASH] Camera permission error:', error);
      setPermissionDenied(true);
      setHasFlashlight(false);
      toast({
        title: "Camera permission needed",
        description: "Please allow camera access to use the flashlight. Using screen light instead."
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
        // Log the attempt to toggle torch
        console.log(`🔦 [FLASH] Attempting to toggle torch: ${state ? 'ON' : 'OFF'}`);
        
        // First try with standard constraint
        const constraints: ExtendedTrackConstraints = {
          advanced: [{ torch: state } as TorchCapability]
        };
        
        // Try applying the standard constraint
        try {
          await videoTrackRef.current.applyConstraints(constraints as MediaTrackConstraints);
          console.log(`🔦 [FLASH] Standard torch toggle ${state ? 'ON' : 'OFF'} successful`);
          return true;
        } catch (standardError) {
          console.log(`🔦 [FLASH] Standard torch toggle failed, trying fallbacks:`, standardError);
          
          // Try Android fillLightMode fallback
          try {
            const fillLightConstraint = {
              advanced: [{ fillLightMode: state ? 'flash' : 'off' } as FillLightCapability]
            };
            await videoTrackRef.current.applyConstraints(fillLightConstraint as unknown as MediaTrackConstraints);
            console.log(`🔦 [FLASH] Android fillLightMode toggle ${state ? 'ON' : 'OFF'} successful`);
            return true;
          } catch (fillLightError) {
            console.log(`🔦 [FLASH] Android fillLightMode toggle failed:`, fillLightError);
            
            // Last resort - try with a different constraint structure
            try {
              // Some devices use a different constraints structure
              const alternativeConstraints = {
                torch: state
              };
              await videoTrackRef.current.applyConstraints(alternativeConstraints as MediaTrackConstraints);
              console.log(`🔦 [FLASH] Alternative torch toggle ${state ? 'ON' : 'OFF'} successful`);
              return true;
            } catch (altError) {
              console.log(`🔦 [FLASH] Alternative torch toggle failed:`, altError);
              throw new Error("All torch toggle methods failed");
            }
          }
        }
      } catch (error) {
        console.error('🔦 [FLASH] Error toggling torch after trying all methods:', error);
        return false;
      }
    } else {
      console.warn('🔦 [FLASH] Cannot toggle torch: No video track available');
      return false;
    }
  };
  
  const stopMediaTracks = (stream: MediaStream) => {
    stream.getTracks().forEach(track => track.stop());
  };

  const startPulsingLight = (mode: LightMode) => {
    console.log(`🔦 [FLASH] Starting pulse for mode: ${mode}`);
    setCurrentMode(mode);
    setIsPulsing(true);
    
    // Clear any existing interval
    if (pulseIntervalRef.current !== null) {
      window.clearInterval(pulseIntervalRef.current);
      pulseIntervalRef.current = null;
    }
    
    // First ensure flashlight is on before starting pulse
    toggleTorch(true).then(success => {
      if (!success) {
        console.warn("🔦 [FLASH] Could not turn on flashlight before starting pulse");
        
        // Try one more time with a delay
        setTimeout(() => {
          toggleTorch(true).then(retrySuccess => {
            if (!retrySuccess) {
              console.error("🔦 [FLASH] Failed to enable flashlight after retry, cannot pulse");
              return;
            }
          });
        }, 500);
      }
      
      console.log(`🔦 [FLASH] Setting up pulse pattern for ${mode}`);
      
      // Set up pulsing pattern based on mode
      if (mode === 'memory-pulse') {
        // Slow, gentle pulsing
        console.log("🔦 [FLASH] Starting memory-pulse pattern");
        let isOn = true;
        
        pulseIntervalRef.current = window.setInterval(() => {
          isOn = !isOn;
          toggleTorch(isOn).then(success => {
            if (!success && isOn) {
              // If turning on fails, try one more time
              setTimeout(() => toggleTorch(true), 100);
            }
          });
        }, 1800);
      } else if (mode === 'color-cycle') {
        // Faster, rhythmic pattern
        console.log("🔦 [FLASH] Starting color-cycle pattern");
        let count = 0;
        
        pulseIntervalRef.current = window.setInterval(() => {
          const isOn = count % 2 === 0;
          // Create a pattern: on-off-on-off-on-long pause
          toggleTorch(isOn).then(success => {
            if (!success && isOn) {
              // If turning on fails, try one more time
              setTimeout(() => toggleTorch(true), 100);
            }
          });
          
          count++;
        }, 600);
      } else if (mode === 'warm-glow') {
        // Subtle, barely noticeable pulsing
        console.log("🔦 [FLASH] Starting warm-glow pattern");
        
        // More reliable pattern - toggle every 5 seconds
        pulseIntervalRef.current = window.setInterval(() => {
          // Briefly turn off then on for a "glow" effect
          toggleTorch(false).then(() => {
            // Short delay before turning back on
            setTimeout(() => {
              toggleTorch(true).then(success => {
                if (!success) {
                  // If turning on fails, try one more time
                  setTimeout(() => toggleTorch(true), 200);
                }
              });
            }, 150);
          });
        }, 5000);
      } else if (mode === 'shine-to-share') {
        // For shine-to-share, keep flashlight steady on
        console.log("🔦 [FLASH] Keeping flashlight steady on for shine-to-share");
        toggleTorch(true);
      }
    });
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
