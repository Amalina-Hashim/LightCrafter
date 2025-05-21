import { useContext, useState } from "react";
import { LightContext } from "@/context/LightContext";
import ARSelfieMode from "./ARSelfieMode";

export default function ControlPanel() {
  const [selfieMode, setSelfieMode] = useState(false);
  const { 
    isLightOn, 
    currentMode, 
    currentShape, 
    currentColor, 
    colorValues,
    toggleLight, 
    setActiveMode, 
    setActiveShape, 
    setActiveColor 
  } = useContext(LightContext);

  return (
    <div className="mt-auto z-10 pb-safe control-panel-container">
      {/* AR Selfie Mode */}
      {selfieMode && 
        <ARSelfieMode 
          isOpen={selfieMode} 
          onClose={() => setSelfieMode(false)} 
          currentMode={currentMode}
          currentShape={currentShape}
          currentColor={currentColor}
          colorValues={colorValues}
        />}
      
      {/* Shape Selector */}
      <div className="overflow-x-auto hide-scrollbar px-4 py-3">
        <div className="flex space-x-4 justify-center">
          <button 
            onClick={() => setActiveShape('star')}
            className={`shape-btn w-12 h-12 rounded-full flex items-center justify-center hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-accent active:scale-95 transition ${currentShape === 'star' ? 'bg-primary hover:bg-purple-700' : 'bg-gray-800'}`}
            aria-label="Star shape"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>
            </svg>
          </button>
          
          <button 
            onClick={() => setActiveShape('moon')} 
            className={`shape-btn w-12 h-12 rounded-full flex items-center justify-center hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-accent active:scale-95 transition ${currentShape === 'moon' ? 'bg-primary hover:bg-purple-700' : 'bg-gray-800'}`}
            aria-label="Moon shape"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"></path>
            </svg>
          </button>
          
          <button 
            onClick={() => setActiveShape('orb')} 
            className={`shape-btn w-12 h-12 rounded-full flex items-center justify-center hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-accent active:scale-95 transition ${currentShape === 'orb' ? 'bg-primary hover:bg-purple-700' : 'bg-gray-800'}`}
            aria-label="Orb shape"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10"></circle>
            </svg>
          </button>
          
          <button 
            onClick={() => setActiveShape('lotus')} 
            className={`shape-btn w-12 h-12 rounded-full flex items-center justify-center hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-accent active:scale-95 transition ${currentShape === 'lotus' ? 'bg-primary hover:bg-purple-700' : 'bg-gray-800'}`}
            aria-label="Lotus shape"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 4a7 7 0 0 0-7 7c0 1 0 3 2 3s2-2 2-3a3 3 0 1 1 6 0c0 1 0 3 2 3s2-2 2-3a7 7 0 0 0-7-7Z"></path>
              <path d="M15.4 12.6a4 4 0 0 0-6.8 0"></path>
              <path d="M9 17v1"></path>
              <path d="M12 16v2"></path>
              <path d="M15 17v1"></path>
            </svg>
          </button>
        </div>
      </div>
      
      {/* Overlay Mode Selector */}
      <div className="bg-gray-900 px-4 py-4">
        <div className="grid grid-cols-2 gap-3 mb-4">
          <button 
            onClick={() => setActiveMode('warm-glow')}
            className={`p-3 rounded-lg flex flex-col items-center transition ${currentMode === 'warm-glow' ? 'bg-primary hover:bg-purple-700' : 'bg-gray-800 hover:bg-gray-700'}`}
            aria-label="Warm Glow mode"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#FFC107" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mb-1">
              <circle cx="12" cy="12" r="4"></circle>
              <path d="M12 2v2"></path>
              <path d="M12 20v2"></path>
              <path d="m4.93 4.93 1.41 1.41"></path>
              <path d="m17.66 17.66 1.41 1.41"></path>
              <path d="M2 12h2"></path>
              <path d="M20 12h2"></path>
              <path d="m6.34 17.66-1.41 1.41"></path>
              <path d="m19.07 4.93-1.41 1.41"></path>
            </svg>
            <span className="text-sm">Warm Glow</span>
          </button>
          
          <button 
            onClick={() => setActiveMode('memory-pulse')}
            className={`p-3 rounded-lg flex flex-col items-center transition ${currentMode === 'memory-pulse' ? 'bg-primary hover:bg-purple-700' : 'bg-gray-800 hover:bg-gray-700'}`}
            aria-label="Memory Pulse mode"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#FFC107" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mb-1">
              <path d="M22 12h-4l-3 9L9 3l-3 9H2"></path>
            </svg>
            <span className="text-sm">Memory Pulse</span>
          </button>
          
          <button 
            onClick={() => setActiveMode('color-cycle')}
            className={`p-3 rounded-lg flex flex-col items-center transition ${currentMode === 'color-cycle' ? 'bg-primary hover:bg-purple-700' : 'bg-gray-800 hover:bg-gray-700'}`}
            aria-label="Color Cycle mode"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#FFC107" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mb-1">
              <circle cx="13.5" cy="6.5" r="2.5"></circle>
              <circle cx="19" cy="17" r="2.5"></circle>
              <circle cx="7" cy="16" r="2.5"></circle>
              <path d="M13.5 9v3"></path>
              <path d="M19 14.5v-3"></path>
              <path d="M7 13.5v-3"></path>
              <path d="m13.5 12 5.5-1.5"></path>
              <path d="M19 12.5 7 14"></path>
              <path d="m13.5 12-6.5-2.5"></path>
            </svg>
            <span className="text-sm">Color Cycle</span>
          </button>
          
          <button 
            onClick={() => setActiveMode('shine-to-share')}
            className={`p-3 rounded-lg flex flex-col items-center transition ${currentMode === 'shine-to-share' ? 'bg-primary hover:bg-purple-700' : 'bg-gray-800 hover:bg-gray-700'}`}
            aria-label="Shine to Share mode"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#FFC107" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mb-1">
              <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"></path>
              <polyline points="16 6 12 2 8 6"></polyline>
              <line x1="12" y1="2" x2="12" y2="15"></line>
            </svg>
            <span className="text-sm">Shine to Share</span>
          </button>
        </div>
        
        {/* Color Picker and AR Selfie Button */}
        <div className="flex justify-between items-center mb-6 px-1">
          <div className="flex space-x-3">
            <button 
              onClick={() => setActiveColor('gold')}
              className={`color-btn w-8 h-8 rounded-full bg-yellow-500 border-2 hover:scale-110 transition ${currentColor === 'gold' ? 'border-white scale-125' : 'border-transparent'}`}
              aria-label="Gold color"
            ></button>
            
            <button 
              onClick={() => setActiveColor('pink')}
              className={`color-btn w-8 h-8 rounded-full bg-pink-500 border-2 hover:scale-110 transition ${currentColor === 'pink' ? 'border-white scale-125' : 'border-transparent'}`}
              aria-label="Pink color"
            ></button>
            
            <button 
              onClick={() => setActiveColor('teal')}
              className={`color-btn w-8 h-8 rounded-full bg-teal-500 border-2 hover:scale-110 transition ${currentColor === 'teal' ? 'border-white scale-125' : 'border-transparent'}`}
              aria-label="Teal color"
            ></button>
          </div>
          
          {/* AR Selfie Button */}
          <button
            onClick={() => setSelfieMode(true)}
            className="rounded-full bg-gray-800 hover:bg-gray-700 p-2 transition"
            aria-label="Open AR Selfie mode"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"></path>
              <circle cx="12" cy="13" r="3"></circle>
            </svg>
          </button>
        </div>
        
        {/* Main Toggle Button with extra padding and positioning to ensure visibility on iOS Safari */}
        <div className="relative" style={{marginBottom: '80px', paddingBottom: 'env(safe-area-inset-bottom, 50px)'}}>
          <button 
            onClick={toggleLight}
            className={`w-full py-8 rounded-xl text-white font-semibold flex items-center justify-center space-x-2 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-purple-500 transition-all main-toggle-button ${isLightOn ? 'bg-error hover:bg-red-700 focus:ring-red-500' : 'bg-primary hover:bg-purple-700'}`}
            aria-label={isLightOn ? "Turn off light" : "Light up"}
            style={{marginBottom: '20px'}}
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              {isLightOn ? (
                <path d="M9 18h6M12 6V2M15.5 8.5l2-2M8.5 8.5l-2-2M4 12h2M18 12h2M15.5 15.5l2 2M8.5 15.5l-2 2M12 18v4"></path>
              ) : (
                <path d="M13 2h-2v3h2zM13 19h-2v3h2zM5 15H2v2h3zM22 15h-3v2h3zM9.5 7.5 7 5l-1.5 1.5L8 9zM16 5l-7 7 1.5 1.5L17.5 7zM12 22l4.5-4.5-1.5-1.5-3 3zM8 15l-5 5 1.5 1.5L9.5 17z"></path>
              )}
            </svg>
            <span>{isLightOn ? "Turn Off" : "Light Up"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
