import { useFullscreen } from "@/hooks/useFullscreen";

export default function Header() {
  const { isFullscreen, toggleFullscreen, shouldShowFullscreenButton } = useFullscreen();

  return (
    <header className="px-4 py-3 flex justify-between items-center z-10">
      <h1 className="text-xl font-bold">Light Up</h1>
      {/* Only show fullscreen button on desktop browsers and standalone PWA mode */}
      {shouldShowFullscreenButton && (
        <button 
          onClick={toggleFullscreen}
          className="p-2 rounded-full hover:bg-gray-800"
          aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
        >
          {isFullscreen ? (
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3"></path>
            </svg>
          ) : (
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"></path>
            </svg>
          )}
        </button>
      )}
    </header>
  );
}
