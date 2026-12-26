import { useEffect, useRef } from 'react';
import { useDropStore } from '../store/useDropStore';

const RING_INTERVAL_MS = 2000;
const START_RADIUS = 24;

export function RadarBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const theme = useDropStore((s) => s.settings.theme);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let cx = width / 2;
    let cy = height - 110;
    let rafId = 0;
    let elapsedMs = 0;
    let lastTimestamp = performance.now();

    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    const updateOrigin = () => {
      const originEl = document.getElementById('radar-origin-icon');
      if (originEl) {
        const rect = originEl.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          cx = rect.left + rect.width / 2;
          cy = rect.top + rect.height / 2;
          return;
        }
      }
      cx = width / 2;
      cy = height - 110;
    };

    const resizeCanvas = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      updateOrigin();
    };

    const drawFrame = (currentElapsedMs: number) => {
      ctx.clearRect(0, 0, width, height);

      const isDark = document.documentElement.classList.contains('dark');
      const maxRadius = Math.hypot(
        Math.max(cx, width - cx),
        Math.max(cy, height - cy)
      );
      const ringSpacing = Math.max(72, Math.min(width, height) / 7.5);
      const offset = prefersReducedMotion
        ? 0
        : ((currentElapsedMs / RING_INTERVAL_MS) % 1) * ringSpacing;

      ctx.lineWidth = 1;

      for (
        let r = START_RADIUS + offset;
        r <= maxRadius;
        r += ringSpacing
      ) {
        const t = Math.min(
          1,
          Math.max(0, (r - START_RADIUS) / Math.max(1, maxRadius - START_RADIUS))
        );
        const fadeIn = Math.min(1, (r - START_RADIUS) / 40);
        const fadeOut = Math.pow(1 - t, 1.35);
        const alpha = (isDark ? 0.22 : 0.14) * fadeIn * fadeOut;

        if (alpha <= 0.002) continue;

        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.strokeStyle = isDark
          ? `rgba(255, 255, 255, ${alpha.toFixed(4)})`
          : `rgba(15, 23, 42, ${alpha.toFixed(4)})`;
        ctx.stroke();
      }
    };

    resizeCanvas();

    const resizeObserver = new ResizeObserver(() => {
      updateOrigin();
      if (prefersReducedMotion) {
        drawFrame(0);
      }
    });

    const originEl = document.getElementById('radar-origin-icon');
    if (originEl) {
      resizeObserver.observe(originEl);
    }
    resizeObserver.observe(document.body);

    const onResize = () => {
      resizeCanvas();
      if (prefersReducedMotion) {
        drawFrame(0);
      }
    };
    window.addEventListener('resize', onResize);

    if (prefersReducedMotion) {
      drawFrame(0);
    } else {
      const tick = (now: number) => {
        const dt = now - lastTimestamp;
        lastTimestamp = now;
        // Skip oversized dt jumps when tab was backgrounded
        elapsedMs += dt > 100 ? 16 : Math.max(0, dt);
        updateOrigin();
        drawFrame(elapsedMs);
        rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      resizeObserver.disconnect();
    };
  }, [theme]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 h-full w-full"
    />
  );
}
