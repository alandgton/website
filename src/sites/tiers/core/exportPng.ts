import { TierBucket } from './types';

export interface ExportPngOptions {
  title: string;
  subtitle?: string;
  filename: string;
  buckets: readonly TierBucket[];
  showMeta?: boolean;
  watermark?: string;
}

const IMAGE_LOAD_TIMEOUT_MS = 5000;
const MAX_CANVAS_PIXELS = 16_000_000;

function loadCanvasImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (result: HTMLImageElement | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(result);
    };
    const timer = window.setTimeout(() => finish(null), IMAGE_LOAD_TIMEOUT_MS);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => finish(img);
    img.onerror = () => finish(null);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let clipped = text;
  while (clipped.length > 1 && ctx.measureText(`${clipped}…`).width > maxWidth) {
    clipped = clipped.slice(0, -1);
  }
  return `${clipped}…`;
}

/**
 * Renders a crisp, high-DPI (2× pixel ratio) PNG image of the Classic Horizontal Tier Board
 * using zero external dependencies and downloads it directly in the browser.
 */
export async function exportTierBoardPng({
  title,
  subtitle,
  filename,
  buckets,
  showMeta = true,
  watermark = '',
}: ExportPngOptions): Promise<void> {
  let dpr = 2;
  const boardWidth = 1120;
  const paddingX = 28;
  const paddingY = 26;
  const headerHeight = subtitle ? 64 : 46;
  const railWidth = 88;
  const cardWidth = 166;
  const cardHeight = 64;
  const cardGap = 10;
  const rowPadY = 12;
  const rowPadX = 14;
  const cardsAreaWidth = boardWidth - paddingX * 2 - railWidth - rowPadX * 2;
  const colsPerRow = Math.max(1, Math.floor((cardsAreaWidth + cardGap) / (cardWidth + cardGap)));

  // Preload thumbnails gracefully (failures silently fall back to flag/monogram tiles)
  const imageCache = new Map<string, HTMLImageElement | null>();
  const uniqueSrcs = new Set<string>();
  for (const bucket of buckets) {
    for (const entry of bucket.items) {
      if (entry.item.image) {
        uniqueSrcs.add(entry.item.image);
      }
    }
  }
  await Promise.all(
    Array.from(uniqueSrcs).map(async (src) => {
      imageCache.set(src, await loadCanvasImage(src));
    })
  );

  // Measure row heights
  const rowHeights = buckets.map((bucket) => {
    const lines = Math.max(1, Math.ceil(bucket.items.length / colsPerRow));
    return Math.max(88, rowPadY * 2 + lines * cardHeight + (lines - 1) * cardGap);
  });

  const totalRowsHeight = rowHeights.reduce((sum, h) => sum + h, 0);
  const footerHeight = 32;
  const totalHeight = paddingY * 2 + headerHeight + totalRowsHeight + footerHeight;

  if (boardWidth * totalHeight * dpr * dpr > MAX_CANVAS_PIXELS) {
    dpr = Math.max(1, Math.sqrt(MAX_CANVAS_PIXELS / (boardWidth * totalHeight)));
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(boardWidth * dpr);
  canvas.height = Math.round(totalHeight * dpr);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    canvas.width = 0;
    canvas.height = 0;
    return;
  }

  ctx.scale(dpr, dpr);

  // Canvas background (#060913)
  ctx.fillStyle = '#060913';
  ctx.fillRect(0, 0, boardWidth, totalHeight);

  // Header
  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 22px Inter, system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'top';
  ctx.fillText(title, paddingX, paddingY);

  if (subtitle) {
    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 12px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(subtitle, paddingX, paddingY + 32);
  }

  // Board container
  const boardX = paddingX;
  const boardY = paddingY + headerHeight;
  const boardInnerW = boardWidth - paddingX * 2;

  ctx.save();
  drawRoundedRect(ctx, boardX, boardY, boardInnerW, totalRowsHeight, 14);
  ctx.clip();

  let curY = boardY;
  buckets.forEach((bucket, bIdx) => {
    const rowH = rowHeights[bIdx];

    // Row backdrop
    ctx.fillStyle = '#0d1424';
    ctx.fillRect(boardX, curY, boardInnerW, rowH);

    // Colored Tier Rail
    ctx.fillStyle = bucket.style.hex;
    ctx.fillRect(boardX, curY, railWidth, rowH);

    // Tier Label centered in rail
    ctx.fillStyle = bucket.style.hexText;
    ctx.font = '700 20px Inter, system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const railLabel = truncateText(ctx, bucket.label, railWidth - 12);
    ctx.fillText(railLabel, boardX + railWidth / 2, curY + rowH / 2);
    ctx.textAlign = 'left';

    // Cards
    if (bucket.items.length === 0) {
      ctx.fillStyle = '#64748b';
      ctx.font = 'italic 12px Inter, system-ui, -apple-system, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.fillText('—', boardX + railWidth + rowPadX, curY + rowH / 2);
    } else {
      bucket.items.forEach((entry, idx) => {
        const col = idx % colsPerRow;
        const line = Math.floor(idx / colsPerRow);
        const cx = boardX + railWidth + rowPadX + col * (cardWidth + cardGap);
        const cy = curY + rowPadY + line * (cardHeight + cardGap);

        drawRoundedRect(ctx, cx, cy, cardWidth, cardHeight, 10);
        ctx.fillStyle = '#111b2e';
        ctx.fill();
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 1;
        ctx.stroke();

        // Thumbnail or flag tile
        const thumbSize = 44;
        const tx = cx + 10;
        const ty = cy + (cardHeight - thumbSize) / 2;
        const loadedImg = entry.item.image ? imageCache.get(entry.item.image) : null;

        if (loadedImg) {
          ctx.save();
          drawRoundedRect(ctx, tx, ty, thumbSize, thumbSize, 8);
          ctx.clip();
          const scale = Math.max(
            thumbSize / loadedImg.naturalWidth,
            thumbSize / loadedImg.naturalHeight
          );
          const sw = loadedImg.naturalWidth * scale;
          const sh = loadedImg.naturalHeight * scale;
          ctx.drawImage(loadedImg, tx + (thumbSize - sw) / 2, ty + (thumbSize - sh) / 2, sw, sh);
          ctx.restore();
        } else {
          drawRoundedRect(ctx, tx, ty, thumbSize, thumbSize, 8);
          ctx.fillStyle = '#0a101f';
          ctx.fill();
          ctx.strokeStyle = '#1e293b';
          ctx.stroke();
          ctx.fillStyle = '#e2e8f0';
          ctx.font = '600 18px Inter, system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const badgeGlyph = entry.item.flag || entry.item.title.slice(0, 2).toUpperCase();
          ctx.fillText(badgeGlyph, tx + thumbSize / 2, ty + thumbSize / 2 + 1);
          ctx.textAlign = 'left';
        }

        // Card Text
        const textX = tx + thumbSize + 9;
        const textMaxW = cardWidth - (textX - cx) - 8;

        const sub =
          showMeta && entry.item.city && entry.item.city !== entry.item.title
            ? entry.item.city
            : '';

        if (sub) {
          ctx.fillStyle = '#f8fafc';
          ctx.font = '600 12px Inter, system-ui, -apple-system, sans-serif';
          ctx.textBaseline = 'top';
          ctx.fillText(truncateText(ctx, entry.item.title, textMaxW), textX, cy + 14);

          ctx.fillStyle = '#94a3b8';
          ctx.font = '500 11px "JetBrains Mono", ui-monospace, monospace';
          ctx.fillText(truncateText(ctx, sub, textMaxW), textX, cy + 34);
        } else {
          ctx.fillStyle = '#f8fafc';
          ctx.font = '600 12px Inter, system-ui, -apple-system, sans-serif';
          ctx.textBaseline = 'middle';
          ctx.fillText(truncateText(ctx, entry.item.title, textMaxW), textX, cy + cardHeight / 2);
          ctx.textBaseline = 'top';
        }
      });
    }

    // Horizontal divider between tier rows
    if (bIdx < buckets.length - 1) {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(boardX, curY + rowH - 1, boardInnerW, 1);
    }
    curY += rowH;
  });

  ctx.restore();

  // Outer border
  drawRoundedRect(ctx, boardX, boardY, boardInnerW, totalRowsHeight, 14);
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Footer summary
  const quotaText = buckets.map((b) => `${b.label}: ${b.count}`).join(' · ');
  ctx.fillStyle = '#64748b';
  ctx.font = '500 11px "JetBrains Mono", ui-monospace, monospace';
  ctx.textBaseline = 'top';
  ctx.fillText(
    watermark ? `${quotaText}   |   ${watermark}` : quotaText,
    paddingX,
    boardY + totalRowsHeight + 12
  );

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png')
  );
  canvas.width = 0;
  canvas.height = 0;
  if (!blob) return;

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.png') ? filename : `${filename}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
