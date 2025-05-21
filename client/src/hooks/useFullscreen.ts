import { useState, useEffect, useMemo } from 'react';
import { useToast } from '@/hooks/use-toast';

export function useFullscreen() {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isMobileBrowser, setIsMobileBrowser] = useState(false);
  const { toast } = useToast();

  // Detect mobile browser - runs only once in useEffect
  useEffect(() => {
    const detectMobile = () => {
      const userAgent = navigator.userAgent || navigator.vendor || (window as any).opera;
      
      // Check for common mobile patterns in userAgent
      const mobileRegex = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i;
      
      // iOS Safari specific detection
      const isIOS = /iPhone|iPad|iPod/i.test(userAgent) && /WebKit/i.test(userAgent);
      
      // Android browser detection
      const isAndroid = /Android/i.test(userAgent);
      
      // Check if in standalone mode (installed as PWA)
      const isStandalone = (window.navigator as any).standalone === true || 
                            window.matchMedia('(display-mode: standalone)').matches;
      
      // Set mobile browser flag - true if mobile browser and not in standalone mode
      const isMobile = mobileRegex.test(userAgent) && !isStandalone;
      setIsMobileBrowser(isMobile);
      
      console.log("📱 Device detection for fullscreen:", { 
        isMobile: mobileRegex.test(userAgent),
        isIOS,
        isAndroid,
        isStandalone
      });
    };
    
    detectMobile();
  }, []);
  
  // Set up fullscreen change event listeners
  useEffect(() => {
    const handleFullscreenChange = () => {
      const isInFullscreen = document.fullscreenElement !== null || 
                            // @ts-ignore - Browser prefixes
                            document.webkitFullscreenElement !== null || 
                            // @ts-ignore - Browser prefixes
                            document.mozFullScreenElement !== null || 
                            // @ts-ignore - Browser prefixes
                            document.msFullscreenElement !== null;
      
      setIsFullscreen(isInFullscreen);
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
    document.addEventListener('mozfullscreenchange', handleFullscreenChange);
    document.addEventListener('MSFullscreenChange', handleFullscreenChange);
    
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange);
      document.removeEventListener('mozfullscreenchange', handleFullscreenChange);
      document.removeEventListener('MSFullscreenChange', handleFullscreenChange);
    };
  }, []);

  // Type definition to handle browser vendor prefixes
  interface FullscreenDocument extends Document {
    webkitFullscreenElement?: Element | null;
    mozFullScreenElement?: Element | null; 
    msFullscreenElement?: Element | null;
    webkitExitFullscreen?: () => Promise<void>;
    mozCancelFullScreen?: () => Promise<void>;
    msExitFullscreen?: () => Promise<void>;
  }

  interface FullscreenElement extends HTMLElement {
    webkitRequestFullscreen?: () => Promise<void>;
    mozRequestFullScreen?: () => Promise<void>;
    msRequestFullscreen?: () => Promise<void>;
  }

  const toggleFullscreen = async () => {
    try {
      // Cast document with vendor prefixes
      const doc = document as FullscreenDocument;
      const docEl = document.documentElement as FullscreenElement;
      
      if (!doc.fullscreenElement && 
          !doc.webkitFullscreenElement && 
          !doc.mozFullScreenElement && 
          !doc.msFullscreenElement) {
        
        // Request fullscreen using appropriate method
        if (docEl.requestFullscreen) {
          await docEl.requestFullscreen();
        } 
        else if (docEl.webkitRequestFullscreen) {
          await docEl.webkitRequestFullscreen();
        }
        else if (docEl.mozRequestFullScreen) {
          await docEl.mozRequestFullScreen();
        }
        else if (docEl.msRequestFullscreen) {
          await docEl.msRequestFullscreen();
        }
      } else {
        // Exit fullscreen using appropriate method
        if (doc.exitFullscreen) {
          await doc.exitFullscreen();
        } 
        else if (doc.webkitExitFullscreen) {
          await doc.webkitExitFullscreen();
        }
        else if (doc.mozCancelFullScreen) {
          await doc.mozCancelFullScreen();
        }
        else if (doc.msExitFullscreen) {
          await doc.msExitFullscreen();
        }
      }
    } catch (err) {
      toast({
        title: "Fullscreen Error",
        description: `Fullscreen request failed: ${(err as Error).message}`,
        variant: "destructive"
      });
    }
  };

  // Use useMemo to calculate derived state to avoid re-renders
  const shouldShowFullscreenButton = useMemo(() => !isMobileBrowser, [isMobileBrowser]);

  return { isFullscreen, toggleFullscreen, shouldShowFullscreenButton };
}
