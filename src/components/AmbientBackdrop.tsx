import React, { useEffect, useImperativeHandle, useRef } from 'react';
import type { EditorThemeId } from '../lib/ultraLightFeatures';
import type { MapSampleProvider } from './LiquidGlass';

interface AmbientBackdropProps {
  isDark: boolean;
  theme?: EditorThemeId;
  accentRgb: [number, number, number];
  sampleProviderRef: React.RefObject<MapSampleProvider | null>;
}

/**
 * Calm studio desk backdrop so the PDF document itself remains the primary focus.
 * Keeps sampleRectColor intact for adaptive glass tinting.
 */
export const AmbientBackdrop: React.FC<AmbientBackdropProps> = ({
  isDark,
  theme,
  accentRgb,
  sampleProviderRef,
}) => {
  const effectiveTheme: EditorThemeId = theme ?? (isDark ? 'dark' : 'light');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const themeRef = useRef<EditorThemeId>(effectiveTheme);
  themeRef.current = effectiveTheme;
  const accentRef = useRef(accentRgb);
  accentRef.current = accentRgb;

  useImperativeHandle(
    sampleProviderRef,
    () => ({
      sampleRectColor(rect: DOMRect) {
        const canvas = canvasRef.current;
        if (!canvas) return null;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return null;
        const scaleX = canvas.width / Math.max(1, window.innerWidth);
        const scaleY = canvas.height / Math.max(1, window.innerHeight);
        const cx = Math.max(
          0,
          Math.min(canvas.width - 1, Math.round((rect.left + rect.width * 0.5) * scaleX))
        );
        const cy = Math.max(
          0,
          Math.min(canvas.height - 1, Math.round((rect.top + rect.height * 0.5) * scaleY))
        );
        try {
          const px = ctx.getImageData(cx, cy, 1, 1).data;
          return {
            r: px[0],
            g: px[1],
            b: px[2],
            accent: accentRef.current,
          };
        } catch {
          return null;
        }
      },
    }),
    []
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const drawStaticBackdrop = () => {
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;

      canvas.width = Math.max(320, Math.round(window.innerWidth * 0.35));
      canvas.height = Math.max(200, Math.round(window.innerHeight * 0.35));
      const w = canvas.width;
      const h = canvas.height;
      const activeTheme = themeRef.current;

      // Clean architectural desk surface tailored to active theme
      const base = ctx.createLinearGradient(0, 0, 0, h);
      if (activeTheme === 'oled') {
        base.addColorStop(0, '#000000');
        base.addColorStop(1, '#020203');
      } else if (activeTheme === 'sepia') {
        base.addColorStop(0, '#F5EFE0');
        base.addColorStop(0.55, '#EFE6D1');
        base.addColorStop(1, '#E7DBC1');
      } else if (activeTheme === 'slate') {
        base.addColorStop(0, '#0E1726');
        base.addColorStop(0.55, '#132036');
        base.addColorStop(1, '#0B1220');
      } else if (activeTheme === 'dark') {
        base.addColorStop(0, '#10141A');
        base.addColorStop(0.55, '#141921');
        base.addColorStop(1, '#0E1218');
      } else {
        base.addColorStop(0, '#EDF0F4');
        base.addColorStop(0.5, '#E7ECF2');
        base.addColorStop(1, '#E1E7EF');
      }
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, w, h);

      // Gentle directional overhead vignette so paper and panels sit with natural depth
      if (activeTheme !== 'oled') {
        const light = ctx.createRadialGradient(
          w * 0.5,
          h * 0.24,
          0,
          w * 0.5,
          h * 0.48,
          Math.max(w, h) * 0.72
        );
        if (activeTheme === 'sepia') {
          light.addColorStop(0, 'rgba(255, 250, 236, 0.52)');
          light.addColorStop(1, 'transparent');
        } else if (activeTheme === 'slate') {
          light.addColorStop(0, 'rgba(96, 165, 250, 0.11)');
          light.addColorStop(1, 'transparent');
        } else if (activeTheme === 'dark') {
          light.addColorStop(0, 'rgba(148, 163, 184, 0.08)');
          light.addColorStop(1, 'transparent');
        } else {
          light.addColorStop(0, 'rgba(255, 255, 255, 0.55)');
          light.addColorStop(1, 'transparent');
        }
        ctx.fillStyle = light;
        ctx.fillRect(0, 0, w, h);
      }
    };

    drawStaticBackdrop();
    window.addEventListener('resize', drawStaticBackdrop);
    return () => {
      window.removeEventListener('resize', drawStaticBackdrop);
    };
  }, [effectiveTheme]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 w-full h-full pointer-events-none select-none"
    />
  );
};
