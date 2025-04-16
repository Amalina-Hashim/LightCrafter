import { useEffect } from 'react';

type WakeLockSentinel = {
  release: () => Promise<void>;
};

export default function useWakeLock(enable: boolean) {
  useEffect(() => {
    let wakeLock: WakeLockSentinel | null = null;
    
    const requestWakeLock = async () => {
      try {
        if ('wakeLock' in navigator) {
          wakeLock = await (navigator as any).wakeLock.request('screen');
          console.log('Screen wake lock activated');
          
          // Listen for visibility change to re-acquire wake lock if needed
          document.addEventListener('visibilitychange', handleVisibilityChange);
        }
      } catch (err) {
        console.error('Wake lock request failed:', err);
      }
    };
    
    const handleVisibilityChange = async () => {
      if (document.visibilityState === 'visible' && wakeLock === null) {
        await requestWakeLock();
      }
    };
    
    if (enable) {
      requestWakeLock();
    }
    
    return () => {
      if (wakeLock) {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
        wakeLock.release()
          .then(() => {
            console.log('Wake lock released');
            wakeLock = null;
          })
          .catch((err) => {
            console.error('Failed to release wake lock:', err);
          });
      }
    };
  }, [enable]);
}
