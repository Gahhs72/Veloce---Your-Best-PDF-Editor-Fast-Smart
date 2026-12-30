import React from 'react';

/**
 * Hidden optical SVG filter definitions used exclusively inside CSS backdrop-filter
 * to bend light behind Liquid Glass surfaces without ever distorting foreground text.
 */
export const LiquidGlassFilters: React.FC = () => (
  <svg
    aria-hidden="true"
    focusable="false"
    style={{
      position: 'fixed',
      width: 0,
      height: 0,
      pointerEvents: 'none',
      overflow: 'hidden',
    }}
  >
    <defs>
      {/* Gentle curved-edge optical refraction for floating panels & sidebars */}
      <filter
        id="veloce-glass-refract"
        x="-12%"
        y="-12%"
        width="124%"
        height="124%"
        colorInterpolationFilters="sRGB"
      >
        <feTurbulence
          type="fractalNoise"
          baseFrequency="0.011 0.014"
          numOctaves="2"
          seed="7"
          result="noise"
        />
        <feGaussianBlur in="noise" stdDeviation="2.4" result="smoothNoise" />
        <feDisplacementMap
          in="SourceGraphic"
          in2="smoothNoise"
          scale="4"
          xChannelSelector="R"
          yChannelSelector="G"
        />
      </filter>

      {/* Richer convex liquid lens refraction for floating docks, popups & modals */}
      <filter
        id="veloce-glass-refract-strong"
        x="-16%"
        y="-16%"
        width="132%"
        height="132%"
        colorInterpolationFilters="sRGB"
      >
        <feTurbulence
          type="fractalNoise"
          baseFrequency="0.009 0.012"
          numOctaves="2"
          seed="11"
          result="noise"
        />
        <feGaussianBlur in="noise" stdDeviation="2.8" result="smoothNoise" />
        <feDisplacementMap
          in="SourceGraphic"
          in2="smoothNoise"
          scale="6"
          xChannelSelector="R"
          yChannelSelector="G"
        />
      </filter>
    </defs>
  </svg>
);
