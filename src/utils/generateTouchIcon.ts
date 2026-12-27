/**
 * Generates a crisp 180x180 PNG apple-touch-icon of Concept #13D
 * (Sonic Vortex Swoosh Outline X in Pure White & Orbital Silver)
 * centered on a solid Pure OLED Black (#000000) square background.
 */
export function ensureCanvasAppleTouchIcon(): void {
  if (typeof document === 'undefined') return;
  try {
    const size = 180;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Solid Pure OLED Black square background
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, size, size);

    // Scale 64x64 viewBox cleanly into the centered safe area of 180x180
    const scale = (size / 64) * 0.86;
    const offset = (size - 64 * scale) / 2;
    ctx.save();
    ctx.translate(offset, offset);
    ctx.scale(scale, scale);

    ctx.lineJoin = 'miter';
    ctx.miterLimit = 10;
    ctx.lineWidth = 1.6;

    // Draw swooshes first, then mask away any overlap inside the ascending blade
    // Secondary inner orbital-silver slipstream curl
    ctx.beginPath();
    ctx.moveTo(21.6, 39.2);
    ctx.bezierCurveTo(25.6, 41.6, 30.6, 43.8, 36.2, 45.6);
    ctx.bezierCurveTo(29.6, 44.2, 24.8, 42.2, 20.6, 40.6);
    ctx.closePath();
    ctx.fillStyle = 'rgba(148, 163, 184, 0.72)';
    ctx.fill();

    // Primary elongated orbital-silver slipstream swoosh extending to bottom-right pinpoint
    ctx.beginPath();
    ctx.moveTo(23.8, 35.6);
    ctx.bezierCurveTo(30.2, 40.6, 40.8, 45.2, 57.2, 47.2);
    ctx.bezierCurveTo(39.2, 46.5, 29.0, 42.6, 22.8, 38.2);
    ctx.closePath();
    ctx.fillStyle = '#94A3B8';
    ctx.fill();

    // Ascending kinetic blade (Pure OLED black fill masks swooshes cleanly, white outline on top)
    ctx.beginPath();
    ctx.moveTo(10.0, 44.2);
    ctx.bezierCurveTo(17.2, 35.8, 26.2, 20.6, 50.2, 14.8);
    ctx.bezierCurveTo(37.4, 19.6, 28.6, 29.6, 19.8, 44.2);
    ctx.closePath();
    ctx.fillStyle = '#000000';
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.stroke();

    // Descending kinetic blade (Pure OLED black mask over ascending blade, white outline on top)
    ctx.beginPath();
    ctx.moveTo(10.0, 18.2);
    ctx.lineTo(19.6, 18.2);
    ctx.bezierCurveTo(24.2, 27.6, 33.0, 38.4, 50.6, 44.8);
    ctx.bezierCurveTo(31.6, 41.2, 20.4, 31.6, 10.0, 18.2);
    ctx.closePath();
    ctx.fillStyle = '#000000';
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.stroke();

    ctx.restore();

    const dataUrl = canvas.toDataURL('image/png');
    let link = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]');
    if (!link) {
      link = document.createElement('link');
      link.rel = 'apple-touch-icon';
      document.head.appendChild(link);
    }
    link.sizes = '180x180';
    link.href = dataUrl;
  } catch {
    // Keep static /apple-touch-icon.png fallback intact
  }
}
