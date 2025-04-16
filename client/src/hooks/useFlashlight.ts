import { useState, useEffect, useRef } from 'react';
import { useToast } from '@/hooks/use-toast';

export default function useFlashlight() {
  const [hasFlashlight, setHasFlashlight] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [mediaStream, setMediaStream] = useState<MediaStream | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const { toast } = useToast();

  // Check if the device supports flashlight
  useEffect(() => {
    const checkFlashlightSupport = async () => {
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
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
    
    // Clean up media stream on unmount
    return () => {
      if (mediaStreamRef.current) {
        const tracks = mediaStreamRef.current.getTracks();
        tracks.forEach(track => track.stop());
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
      const capabilities = track.getCapabilities();
      
      if (capabilities && 'torch' in capabilities) {
        try {
          await track.applyConstraints({ 
            advanced: [{ torch: true }] 
          });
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
    if (mediaStream) {
      try {
        const track = mediaStream.getVideoTracks()[0];
        if (track) {
          track.applyConstraints({ advanced: [{ torch: false }] });
        }
        stopMediaTracks(mediaStream);
        setMediaStream(null);
        mediaStreamRef.current = null;
      } catch (error) {
        console.error('Error turning off flashlight:', error);
      }
    }
  };
  
  const stopMediaTracks = (stream: MediaStream) => {
    stream.getTracks().forEach(track => track.stop());
  };

  return {
    hasFlashlight,
    permissionDenied,
    requestCameraPermission,
    turnOffFlashlight
  };
}
