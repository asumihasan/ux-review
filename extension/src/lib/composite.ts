/**
 * Composite viewport screenshot with selection highlights drawn on the full page.
 * No cropping — the full viewport is kept, and selected regions are outlined.
 */

export function compositeCapture(
  imageDataUrl: string,
  viewportWidthCss: number,
  viewportHeightCss: number,
  options: {
    cropRect?: { x: number; y: number; width: number; height: number };
    highlightRects?: { x: number; y: number; width: number; height: number }[];
  }
): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scaleX = img.naturalWidth / viewportWidthCss;
      const scaleY = img.naturalHeight / viewportHeightCss;

      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('No canvas context'));
        return;
      }

      ctx.drawImage(img, 0, 0);

      const rects = options.highlightRects ?? [];
      if (options.cropRect && rects.length === 0) {
        rects.push(options.cropRect);
      }

      if (rects.length > 0) {
        ctx.save();
        ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        for (const r of rects) {
          const px = Math.round(r.x * scaleX);
          const py = Math.round(r.y * scaleY);
          const pw = Math.round(r.width * scaleX);
          const ph = Math.round(r.height * scaleY);
          ctx.clearRect(px, py, pw, ph);
          ctx.drawImage(img, px, py, pw, ph, px, py, pw, ph);
        }
        ctx.restore();

        for (let i = 0; i < rects.length; i++) {
          const r = rects[i];
          const px = Math.round(r.x * scaleX);
          const py = Math.round(r.y * scaleY);
          const pw = Math.round(r.width * scaleX);
          const ph = Math.round(r.height * scaleY);

          ctx.strokeStyle = '#FF00FF';
          ctx.lineWidth = Math.max(2, Math.round(2 * scaleX));
          ctx.strokeRect(px, py, pw, ph);

          if (rects.length > 1) {
            const label = `${i + 1}`;
            const fontSize = Math.max(12, Math.round(14 * scaleX));
            ctx.font = `bold ${fontSize}px system-ui, sans-serif`;
            const textW = ctx.measureText(label).width;
            const pad = Math.round(4 * scaleX);
            ctx.fillStyle = '#FF00FF';
            ctx.fillRect(px, py, textW + pad * 2, fontSize + pad * 2);
            ctx.fillStyle = '#ffffff';
            ctx.fillText(label, px + pad, py + fontSize + pad);
          }
        }
      }

      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => reject(new Error('Image load failed'));
    img.src = imageDataUrl;
  });
}
