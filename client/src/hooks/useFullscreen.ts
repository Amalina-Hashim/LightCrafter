import { useState, useEffect } from 'react';
import { useToast } from '@/hooks/use-toast';

export function useFullscreen() {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(document.fullscreenElement !== null);
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    };
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        if (document.exitFullscreen) {
          await document.exitFullscreen();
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

  return { isFullscreen, toggleFullscreen };
}
