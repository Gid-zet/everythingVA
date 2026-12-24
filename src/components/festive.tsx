"use client";

import * as React from "react";

import { FestiveLights } from "@/components/festive-decor";
import { applyFestive, useFestive, wantsFestive } from "@/lib/use-festive";

/**
 * The Christmas look. `<html class="xmas">` is the only switch: a script in the root layout sets it
 * before the first paint (src/lib/season.ts) and the styles are in globals.css. Everything here is
 * decoration: hidden from screen readers, never in the way of a click, still with reduced motion.
 */

type Flake = { x: number; y: number; r: number; speed: number; sway: number; phase: number };

/** Light snowfall over the page. */
function Snow() {
  const ref = React.useRef<HTMLCanvasElement>(null);
  React.useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    let w = 0;
    let h = 0;
    let flakes: Flake[] = [];
    const resize = () => {
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = w * ratio;
      canvas.height = h * ratio;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      const count = Math.min(60, Math.round((w * h) / 32_000));
      flakes = Array.from({ length: count }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        r: 3 + Math.random() * 4,
        speed: 14 + Math.random() * 22,
        sway: 6 + Math.random() * 14,
        phase: Math.random() * Math.PI * 2,
      }));
    };
    let frame = 0;
    let last = 0;
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      if (now - last < 32) return; // 30 frames a second is plenty for snow
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = getComputedStyle(canvas).color;
      ctx.lineWidth = 1.1;
      ctx.lineCap = "round";
      ctx.beginPath();
      for (const f of flakes) {
        f.y += f.speed * dt;
        if (f.y > h + 5) {
          f.y = -5;
          f.x = Math.random() * w;
        }
        const x = f.x + Math.sin(now / 1800 + f.phase) * f.sway;
        // Three crossed lines, turning slowly: a six-pointed flake.
        for (let arm = 0; arm < 3; arm++) {
          const angle = f.phase + now / 6000 + (arm * Math.PI) / 3;
          const dx = Math.cos(angle) * f.r;
          const dy = Math.sin(angle) * f.r;
          ctx.moveTo(x - dx, f.y - dy);
          ctx.lineTo(x + dx, f.y + dy);
        }
      }
      ctx.stroke();
    };
    resize();
    window.addEventListener("resize", resize);
    frame = requestAnimationFrame(draw); // the browser pauses this while the tab is hidden
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
    };
  }, []);
  return <canvas ref={ref} className="festive-snow" aria-hidden data-glass-skip="" />;
}

/** Lights along the top of the app, and snow. The homepage hangs its own lights under its header. */
export function FestiveLayer() {
  const on = useFestive();
  const [still, setStill] = React.useState(true);
  // If React has to rebuild the page in the browser, <html> loses the class the script gave it.
  React.useEffect(() => applyFestive(wantsFestive()), []);
  React.useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setStill(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  if (!on) return null;
  return (
    <>
      <FestiveLights className="festive-lights-app" />
      {!still && <Snow />}
    </>
  );
}
