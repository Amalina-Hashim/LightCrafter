import { useContext } from "react";
import { LightContext } from "@/context/LightContext";

export default function ShapeOverlay() {
  const { isLightOn, currentShape, currentColor, colorValues } = useContext(LightContext);
  
  if (!isLightOn) return null;
  
  return (
    <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
      {/* Star Shape */}
      <svg 
        className={`w-3/4 h-3/4 filter drop-shadow(0 0 8px rgba(255,255,255,0.8)) ${currentShape === 'star' ? '' : 'hidden'}`}
        viewBox="0 0 24 24" 
        fill="none"
        style={{ color: colorValues[currentColor].color }}
      >
        <path d="M12 2L15.09 8.26L22 9.27L17 14.14L18.18 21.02L12 17.77L5.82 21.02L7 14.14L2 9.27L8.91 8.26L12 2Z" fill="currentColor" stroke="currentColor" strokeWidth="0.5"/>
      </svg>
      
      {/* Moon Shape */}
      <svg 
        className={`w-3/4 h-3/4 filter drop-shadow(0 0 8px rgba(255,255,255,0.8)) ${currentShape === 'moon' ? '' : 'hidden'}`}
        viewBox="0 0 24 24" 
        fill="none"
        style={{ color: colorValues[currentColor].color }}
      >
        <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10 10-4.5 10-10S17.5 2 12 2zm0 18c-4.4 0-8-3.6-8-8s3.6-8 8-8 8 3.6 8 8-3.6 8-8 8z" fill="currentColor" stroke="currentColor" strokeWidth="0.5"/>
        <path d="M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12z" fill="currentColor"/>
      </svg>
      
      {/* Orb Shape */}
      <svg 
        className={`w-3/4 h-3/4 filter drop-shadow(0 0 12px rgba(255,255,255,0.8)) ${currentShape === 'orb' ? '' : 'hidden'}`}
        viewBox="0 0 24 24" 
        fill="none"
        style={{ color: colorValues[currentColor].color }}
      >
        <circle cx="12" cy="12" r="10" fill="currentColor" stroke="currentColor" strokeWidth="0.5"/>
      </svg>
      
      {/* Lotus Flower Shape */}
      <svg 
        className={`w-3/4 h-3/4 filter drop-shadow(0 0 8px rgba(255,255,255,0.8)) ${currentShape === 'lotus' ? '' : 'hidden'}`}
        viewBox="0 0 24 24" 
        fill="none"
        style={{ color: colorValues[currentColor].color }}
      >
        <path d="M12 2C14.5 4 17 4.5 20 4C19.5 7 20 9.5 22 12C20 14.5 19.5 17 20 20C17 19.5 14.5 20 12 22C9.5 20 7 19.5 4 20C4.5 17 4 14.5 2 12C4 9.5 4.5 7 4 4C7 4.5 9.5 4 12 2Z" fill="currentColor" stroke="currentColor" strokeWidth="0.5"/>
        <circle cx="12" cy="12" r="3" fill="currentColor" stroke="currentColor" strokeWidth="0.5"/>
      </svg>
    </div>
  );
}
