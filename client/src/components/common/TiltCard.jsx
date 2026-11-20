import React, { useRef, useState } from 'react';

export default function TiltCard({
  children,
  className = '',
  maxTilt = 6,
  glare = true,
  disabled = false,
  onClick,
  ...props
}) {
  const cardRef = useRef(null);
  const [tiltState, setTiltState] = useState({
    rx: 0,
    ry: 0,
    hovered: false,
  });
  const [glarePos, setGlarePos] = useState({ x: 50, y: 50, opacity: 0 });

  const handleMouseMove = (e) => {
    if (disabled || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const centerX = rect.width / 2;
    const centerY = rect.height / 2;

    const rotateX = ((y - centerY) / centerY) * -maxTilt;
    const rotateY = ((x - centerX) / centerX) * maxTilt;

    setTiltState({ rx: rotateX, ry: rotateY, hovered: true });

    if (glare) {
      setGlarePos({
        x: (x / rect.width) * 100,
        y: (y / rect.height) * 100,
        opacity: 1,
      });
    }
  };

  const handleMouseLeave = () => {
    setTiltState({ rx: 0, ry: 0, hovered: false });
    setGlarePos((prev) => ({ ...prev, opacity: 0 }));
  };

  const dynamicStyle = disabled
    ? undefined
    : {
        transform: tiltState.hovered
          ? `perspective(1000px) rotateX(${tiltState.rx.toFixed(2)}deg) rotateY(${tiltState.ry.toFixed(2)}deg) translateY(-2px) scale3d(1.015, 1.015, 1.015)`
          : 'perspective(1000px) rotateX(0deg) rotateY(0deg) translateY(0px) scale3d(1, 1, 1)',
        transition: tiltState.hovered
          ? 'transform 90ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 240ms cubic-bezier(0.22, 1, 0.36, 1)'
          : 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 300ms cubic-bezier(0.22, 1, 0.36, 1)',
      };

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onClick={onClick}
      style={dynamicStyle}
      className={`relative overflow-hidden ${className}`}
      {...props}
    >
      {glare && !disabled && (
        <div
          className="pointer-events-none absolute inset-0 z-10 transition-opacity duration-300"
          style={{
            opacity: glarePos.opacity,
            background: `radial-gradient(circle at ${glarePos.x}% ${glarePos.y}%, var(--glare-color) 0%, transparent 62%)`,
          }}
        />
      )}
      {children}
    </div>
  );
}
