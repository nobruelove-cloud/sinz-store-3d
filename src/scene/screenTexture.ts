import * as THREE from 'three';
import type { PhoneModelSpec } from '../data/models';

const textureCache = new Map<string, THREE.CanvasTexture>();

/**
 * Generates a sharp OLED screen wallpaper CanvasTexture matched to each phone's finish color.
 * Pure luminous geometric light arcs — no trademark logos, no fake prices or phone numbers.
 */
export function getScreenWallpaperTexture(model: PhoneModelSpec): THREE.CanvasTexture {
  const existing = textureCache.get(model.key);
  if (existing) return existing;

  const w = 768;
  const h = 1620;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Rich OLED base gradient
  const base = ctx.createLinearGradient(0, 0, w * 0.4, h);
  base.addColorStop(0, '#070a0f');
  base.addColorStop(0.5, model.theme.screenAccentB);
  base.addColorStop(1, '#090c12');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);

  // Soft luminous curved ribbons echoing the hardware finish color
  const drawGlowOrb = (cx: number, cy: number, r: number, color: string, alpha: number) => {
    const g = ctx.createRadialGradient(cx, cy, r * 0.08, cx, cy, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  drawGlowOrb(w * 0.72, h * 0.34, w * 0.92, model.theme.screenAccentA, 0.95);
  drawGlowOrb(w * 0.22, h * 0.66, w * 0.85, model.theme.swatch, 0.78);
  drawGlowOrb(w * 0.52, h * 0.5, w * 0.46, '#ffffff', 0.24);

  // Sculptural diagonal ribbon arc
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate(-0.42);
  const arcGrad = ctx.createLinearGradient(-w, -180, w, 180);
  arcGrad.addColorStop(0, 'rgba(255,255,255,0)');
  arcGrad.addColorStop(0.42, 'rgba(255,255,255,0.22)');
  arcGrad.addColorStop(0.55, model.theme.swatch);
  arcGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = arcGrad;
  ctx.beginPath();
  ctx.ellipse(0, -120, w * 0.85, h * 0.14, 0, 0, Math.PI * 2);
  ctx.fill();

  const arcGrad2 = ctx.createLinearGradient(-w, 160, w, 340);
  arcGrad2.addColorStop(0, 'rgba(0,0,0,0)');
  arcGrad2.addColorStop(0.5, 'rgba(255,255,255,0.28)');
  arcGrad2.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = arcGrad2;
  ctx.beginPath();
  ctx.ellipse(40, 210, w * 0.82, h * 0.085, 0.14, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Subtle dark top scrim for crisp legibility around island/notch
  const topScrim = ctx.createLinearGradient(0, 0, 0, h * 0.24);
  topScrim.addColorStop(0, 'rgba(0,0,0,0.52)');
  topScrim.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = topScrim;
  ctx.fillRect(0, 0, w, h * 0.24);

  // Subtle minimalist display typography
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = '700 132px Figtree, system-ui, sans-serif';
  ctx.fillText('09:41', w / 2, h * 0.22);

  ctx.fillStyle = 'rgba(255,255,255,0.72)';
  ctx.font = '600 32px Figtree, system-ui, sans-serif';
  ctx.fillText(model.name, w / 2, h * 0.86);

  ctx.fillStyle = 'rgba(255,255,255,0.48)';
  ctx.font = '500 22px "JetBrains Mono", monospace';
  ctx.fillText(model.specs.layar.split(' ')[0] + ' · ' + model.specs.chip, w / 2, h * 0.892);

  // Clean bottom home indicator bar
  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  const indW = 240;
  const indH = 10;
  const indX = (w - indW) / 2;
  const indY = h - 42;
  ctx.beginPath();
  ctx.roundRect(indX, indY, indW, indH, 6);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  textureCache.set(model.key, tex);
  return tex;
}
