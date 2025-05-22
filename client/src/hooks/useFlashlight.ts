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
      console.log("🔦 [FLASH] Checking flashlight support...");
      
      // Detect device platform - we'll assume iOS/Android have flashlight capability
      const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
      const isAndroid = /Android/.test(navigator.userAgent);
      const isMobile = isIOS || isAndroid;
      
      console.log(`🔦 [FLASH] Device detection: isIOS=${isIOS}, isAndroid=${isAndroid}, isMobile=${isMobile}`);
      
      // For mobile devices, assume flashlight is available without checking capabilities
      // This works better for iOS since iOS often doesn't report torch capability
      if (isMobile && navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function') {
        console.log("🔦 [FLASH] Mobile device detected with camera API - assuming flashlight availability");
        setHasFlashlight(true);
        return;
      }
      
      // For non-mobile devices, do a thorough capability check
      if (navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function') {
        try {
          console.log("🔦 [FLASH] MediaDevices API is available, attempting camera access test");
          const testStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
          
          // Check if we have a video track
          const videoTracks = testStream.getVideoTracks();
          if (videoTracks.length > 0) {
            console.log("🔦 [FLASH] Camera access test successful, found video tracks:", videoTracks.length);
            
            // Check for torch capability
            let hasTorch = false;
            const track = videoTracks[0];
            
            if (track.getCapabilities) {
              const capabilities = track.getCapabilities();
              console.log("🔦 [FLASH] Camera capabilities:", capabilities);
              
              if (capabilities && ('torch' in capabilities || 'fillLightMode' in capabilities)) {
                console.log("🔦 [FLASH] 🎉 Torch capability confirmed!");
                hasTorch = true;
              }
            }
            
            // Clean up test stream
            videoTracks.forEach(track => track.stop());
            
            if (hasTorch) {
              console.log("🔦 [FLASH] Device supports flashlight!");
              setHasFlashlight(true);
            } else {
              console.log("🔦 [FLASH] Camera accessible but no torch capability found");
              setHasFlashlight(false);
              toast({
                title: "Flashlight not available",
                description: "Your device's camera doesn't support flashlight control. Using screen light instead."
              });
            }
          } else {
            console.log("🔦 [FLASH] Camera accessible but no video tracks found");
            setHasFlashlight(false);
            toast({
              title: "Flashlight not supported",
              description: "Your device doesn't support flashlight. Using screen light instead."
            });
          }
        } catch (error) {
          console.error("🔦 [FLASH] Camera access test failed:", error);
          setHasFlashlight(false);
          toast({
            title: "Camera access failed",
            description: "Cannot access camera for flashlight. Using screen light instead."
          });
        }
      } else {
        console.log("🔦 [FLASH] MediaDevices API not available");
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
      console.log("🔦 [FLASH] Skipping camera permission - flashlight not available or permission denied");
      return false;
    }
    
    console.log("🔦 [FLASH] 🚨 Starting camera permission request for flashlight...");
    
    try {
      // Double-check MediaDevices API is available
      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
        console.log("🔦 [FLASH] ❌ MediaDevices API not available");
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
      
      console.log(`🔦 [FLASH] 📱 Device detection: isIOS=${isIOS}, isAndroid=${isAndroid}, isMobile=${isMobile}`);
      
      // IMPORTANT: First close any existing streams to avoid permission conflicts
      if (mediaStreamRef.current) {
        console.log("🔦 [FLASH] Cleaning up existing streams before requesting new one");
        stopMediaTracks(mediaStreamRef.current);
        mediaStreamRef.current = null;
        videoTrackRef.current = null;
      }
      
      // Try different constraint combinations based on platform
      // This sequential approach gives us multiple chances to get the camera with torch
      const constraintOptions = [];
      
      // Add platform-specific constraints first
      if (isIOS) {
        // iOS Safari requires special handling for flashlight access
        console.log("🔦 [FLASH] Adding iOS-optimized constraint options");
        
        // First try: Simple video constraint (often works best on iOS)
        constraintOptions.push({ 
          video: true,
          audio: false
        });
        
        // Second try: Just request environment camera (rear)
        constraintOptions.push({ 
          video: { 
            facingMode: 'environment' 
          },
          audio: false
        });
      
      } else if (isAndroid) {
        // Android-specific constraints
        constraintOptions.push({ video: { facingMode: 'environment', advanced: [{ torch: true }] } });
        constraintOptions.push({ video: { facingMode: 'environment' } });
      }
      
      // Add general fallback constraints as last resort
      constraintOptions.push({ video: { facingMode: 'environment' } });
      constraintOptions.push({ video: true });
      
      // Try each constraint option until one works
      let stream = null;
      let successConstraint = null;
      
      for (const constraints of constraintOptions) {
        try {
          console.log("🔦 [FLASH] Trying camera constraints:", JSON.stringify(constraints));
          stream = await navigator.mediaDevices.getUserMedia(constraints);
          successConstraint = constraints;
          console.log("🔦 [FLASH] ✅ Camera access granted with constraints:", JSON.stringify(constraints));
          break; // Exit loop on success
        } catch (err) {
          console.log("🔦 [FLASH] ❌ Failed with constraints:", JSON.stringify(constraints), err);
          // Continue to next constraint option
        }
      }
      
      // If all constraints failed
      if (!stream) {
        console.error("🔦 [FLASH] ❌ All camera access attempts failed");
        setPermissionDenied(true);
        toast({
          title: "Camera access failed",
          description: "Could not access camera after multiple attempts. Using screen light instead."
        });
        return false;
      }
      
      // Verify we have a video track
      const track = stream.getVideoTracks()[0];
      if (!track) {
        console.log("🔦 [FLASH] ❌ No video track available in stream");
        stopMediaTracks(stream);
        return false;
      }
      
      console.log(`🔦 [FLASH] 📹 Video track obtained: ${track.label}`);
      videoTrackRef.current = track;
      
      // Try to detect torch capabilities
      let hasTorchCapability = false;
      let torchMethod = "unknown";
      let capabilities: MediaTrackCapabilities | undefined;
      
      try {
        if (track.getCapabilities) {
          capabilities = track.getCapabilities();
          console.log("🔦 [FLASH] Track capabilities:", capabilities);
          
          if (capabilities) {
            // Check for standard torch capability
            if ('torch' in capabilities) {
              console.log("🔦 [FLASH] ✅ Standard torch capability found");
              hasTorchCapability = true;
              torchMethod = "standard";
            } 
            // Check for fillLightMode (some Android devices)
            else if ('fillLightMode' in capabilities) {
              console.log("🔦 [FLASH] ✅ fillLightMode capability found");
              hasTorchCapability = true;
              torchMethod = "fillLight";
            }
          }
        } else {
          console.log("🔦 [FLASH] getCapabilities not supported, trying anyway");
          // Some older devices might support torch but not report it - try anyway
          hasTorchCapability = true;
          torchMethod = "legacy";
        }
      } catch (err) {
        console.error("🔦 [FLASH] Error checking capabilities:", err);
      }
      
      // Now try to activate the torch based on detected capabilities and platform
      try {
        console.log(`🔦 [FLASH] 🔆 Attempting to activate torch for ${isIOS ? 'iOS' : isAndroid ? 'Android' : 'desktop'} device`);
        
        // iOS-specific torch activation approach
        if (isIOS) {
          console.log("🔦 [FLASH] Using iOS-specific torch activation sequence");
          
          // iOS Safari requires some special approaches
          // First try the simplest approach with direct constraint
          try {
            console.log("🔦 [FLASH] iOS: First attempt - simple torch constraint");
            await track.applyConstraints({ torch: true } as MediaTrackConstraints);
            console.log("🔦 [FLASH] ✅ iOS torch activated with simple constraint!");
          } catch (simpleError) {
            console.log("🔦 [FLASH] iOS: First attempt failed, trying advanced constraint");
            
            // Second try with the advanced array format
            try {
              const constraint = {
                advanced: [{ torch: true }]
              } as MediaTrackConstraints;
              
              await track.applyConstraints(constraint);
              console.log("🔦 [FLASH] ✅ iOS torch activated with advanced constraint!");
            } catch (advancedError) {
              console.log("🔦 [FLASH] iOS: Second attempt failed, trying alternative constraint structure");
              
              // Last attempt with a different structure that works on some iOS versions
              const altConstraint = {
                advanced: [{ torch: true }]
              } as unknown as MediaTrackConstraints;
              
              await track.applyConstraints(altConstraint);
              console.log("🔦 [FLASH] ✅ iOS torch activated with alternative constraint structure!");
            }
          }
        } 
        // Standard capabilities-based approach for other platforms
        else if (torchMethod === "standard" || torchMethod === "legacy") {
          // Try standard torch constraint
          const torchConstraint: ExtendedTrackConstraints = {
            advanced: [{ torch: true } as TorchCapability]
          };
          
          console.log("🔦 [FLASH] Applying standard torch constraint");
          await track.applyConstraints(torchConstraint as MediaTrackConstraints);
          console.log("🔦 [FLASH] ✅ Standard torch activated successfully!");
        } else if (torchMethod === "fillLight") {
          // Try fillLightMode constraint (some Android devices)
          const fillLightConstraint = {
            advanced: [{ fillLightMode: 'flash' } as FillLightCapability]
          };
          
          console.log("🔦 [FLASH] Applying fillLightMode constraint");
          await track.applyConstraints(fillLightConstraint as unknown as MediaTrackConstraints);
          console.log("🔦 [FLASH] ✅ FillLightMode activated successfully!");
        } else {
          // Last resort - try standard torch anyway
          console.log("🔦 [FLASH] No specific capability detected, trying standard constraint");
          const lastResortConstraint: ExtendedTrackConstraints = {
            advanced: [{ torch: true } as TorchCapability]
          };
          
          await track.applyConstraints(lastResortConstraint as MediaTrackConstraints);
          console.log("🔦 [FLASH] ✅ Last resort torch activation succeeded!");
        }
        
        // Store the stream
        setMediaStream(stream);
        mediaStreamRef.current = stream;
        
        // Verify torch is actually on with a follow-up check
        setTimeout(() => {
          console.log("🔦 [FLASH] Performing follow-up torch verification");
          const currentSettings = track.getSettings();
          console.log("🔦 [FLASH] Current track settings:", currentSettings);
          
          if (currentSettings && 'torch' in currentSettings) {
            console.log(`🔦 [FLASH] Torch status verification: ${currentSettings.torch ? 'ON' : 'OFF'}`);
          } else {
            console.log("🔦 [FLASH] Torch status not available in settings");
          }
        }, 500);
        
        return true;
      } catch (error) {
        console.error('🔦 [FLASH] ❌ Failed to activate torch:', error);
        
        // Try one more alternative approach before giving up
        try {
          console.log("🔦 [FLASH] Trying alternative torch activation method");
          // Some devices use a different constraint structure
          const alternativeConstraints = { torch: true };
          await track.applyConstraints(alternativeConstraints as MediaTrackConstraints);
          console.log("🔦 [FLASH] ✅ Alternative torch activation succeeded!");
          
          // Store the stream
          setMediaStream(stream);
          mediaStreamRef.current = stream;
          return true;
        } catch (altError) {
          console.error('🔦 [FLASH] ❌ Alternative activation also failed:', altError);
          stopMediaTracks(stream);
          setHasFlashlight(false);
          toast({
            title: "Flashlight error",
            description: "Your device has a camera but the flashlight couldn't be activated. Using screen light instead."
          });
          return false;
        }
      }
    } catch (error) {
      console.error('🔦 [FLASH] ❌ Camera permission error:', error);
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
