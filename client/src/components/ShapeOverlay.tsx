import { useContext } from "react";
import { LightContext } from "@/context/LightContext";

export default function ShapeOverlay() {
  const { isLightOn, currentShape, currentColor, colorValues } = useContext(LightContext);
  
  if (!isLightOn) return null;
  
  // Enhanced styles for better projection on surfaces
  const shadowEffect = "filter drop-shadow(0 0 15px rgba(255,255,255,0.9)) drop-shadow(0 0 30px rgba(255,255,255,0.7))";
  const baseSize = "w-2/3 h-2/3"; // Slightly smaller for more focused beam
  const shapeStyle = {
    color: colorValues[currentColor].color,
    opacity: 0.9 // Slightly transparent to allow light to pass through
  };
  
  return (
    <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10 projection-container">
      {/* Star Shape */}
      <svg 
        className={`${baseSize} ${shadowEffect} shape-projection ${currentShape === 'star' ? '' : 'hidden'}`}
        viewBox="0 0 24 24" 
        fill="none"
        style={shapeStyle}
      >
        <path d="M12 2L15.09 8.26L22 9.27L17 14.14L18.18 21.02L12 17.77L5.82 21.02L7 14.14L2 9.27L8.91 8.26L12 2Z" fill="currentColor" stroke="currentColor" strokeWidth="0.5"/>
      </svg>
      
      {/* Moon Shape - Updated to match button icon */}
      <svg 
        className={`${baseSize} ${shadowEffect} shape-projection ${currentShape === 'moon' ? '' : 'hidden'}`}
        viewBox="0 0 24 24" 
        fill="none"
        style={shapeStyle}
      >
        <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" fill="currentColor" stroke="currentColor" strokeWidth="0.5"/>
      </svg>
      
      {/* Orb Shape */}
      <svg 
        className={`${baseSize} ${shadowEffect} shape-projection ${currentShape === 'orb' ? '' : 'hidden'}`}
        viewBox="0 0 24 24" 
        fill="none"
        style={shapeStyle}
      >
        <circle cx="12" cy="12" r="10" fill="currentColor" stroke="currentColor" strokeWidth="0.5"/>
      </svg>
      
      {/* Lotus Flower Shape - Updated to match button icon */}
      <svg 
        className={`${baseSize} ${shadowEffect} shape-projection ${currentShape === 'lotus' ? '' : 'hidden'}`}
        viewBox="0 0 24 24" 
        fill="none"
        style={shapeStyle}
      >
        <path d="M12 4a7 7 0 0 0-7 7c0 1 0 3 2 3s2-2 2-3a3 3 0 1 1 6 0c0 1 0 3 2 3s2-2 2-3a7 7 0 0 0-7-7Z" fill="currentColor" stroke="currentColor" strokeWidth="0.5"/>
        <path d="M15.4 12.6a4 4 0 0 0-6.8 0" fill="none" stroke="currentColor" strokeWidth="1"/>
        <path d="M9 17v1" fill="none" stroke="currentColor" strokeWidth="1"/>
        <path d="M12 16v2" fill="none" stroke="currentColor" strokeWidth="1"/>
        <path d="M15 17v1" fill="none" stroke="currentColor" strokeWidth="1"/>
      </svg>
    </div>
  );
}
