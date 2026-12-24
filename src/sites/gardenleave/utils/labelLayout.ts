export interface LabelInputNode {
  id: string;
  name: string;
  x: number;
  y: number;
  radius: number;
  priority: number;
  forceShow?: boolean;
}

export interface LabelPlacement {
  visible: boolean;
  dx: number;
  dy: number;
  textAnchor: 'middle' | 'start' | 'end';
}

interface BoundingBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

function boxesOverlap(a: BoundingBox, b: BoundingBox): boolean {
  return !(a.maxX < b.minX || a.minX > b.maxX || a.maxY < b.minY || a.minY > b.maxY);
}

interface CandidateSlot {
  dx: number;
  dy: number;
  textAnchor: 'middle' | 'start' | 'end';
  box: BoundingBox;
  dirX: number;
  dirY: number;
}

interface CandidateDirectionSpec {
  textAnchor: 'middle' | 'start' | 'end';
  dirX: number;
  dirY: number;
  dxFn: (gap: number, diagGap: number, invScale: number) => number;
  dyFn: (gap: number, diagGap: number, estHeight: number) => number;
  boxFn: (
    nx: number,
    ny: number,
    gap: number,
    diagGap: number,
    estW: number,
    estH: number,
    padX: number,
    padY: number
  ) => BoundingBox;
}

const DIRECTION_SPECS: readonly CandidateDirectionSpec[] = [
  // Top-center
  {
    textAnchor: 'middle',
    dirX: 0,
    dirY: -1,
    dxFn: () => 0,
    dyFn: (gap) => -gap,
    boxFn: (nx, ny, gap, _d, w, h, px, py) => ({
      minX: nx - w / 2 - px,
      minY: ny - gap - h - py,
      maxX: nx + w / 2 + px,
      maxY: ny - gap + py,
    }),
  },
  // Bottom-center
  {
    textAnchor: 'middle',
    dirX: 0,
    dirY: 1,
    dxFn: () => 0,
    dyFn: (gap, _d, h) => gap + h * 0.82,
    boxFn: (nx, ny, gap, _d, w, h, px, py) => ({
      minX: nx - w / 2 - px,
      minY: ny + gap - py,
      maxX: nx + w / 2 + px,
      maxY: ny + gap + h + py,
    }),
  },
  // Right-middle
  {
    textAnchor: 'start',
    dirX: 1,
    dirY: 0,
    dxFn: (gap, _d, inv) => gap + 1.0 * inv,
    dyFn: (_g, _d, h) => h * 0.32,
    boxFn: (nx, ny, gap, _d, w, h, px, py) => ({
      minX: nx + gap - px * 0.5,
      minY: ny - h / 2 - py,
      maxX: nx + gap + w + px,
      maxY: ny + h / 2 + py,
    }),
  },
  // Left-middle
  {
    textAnchor: 'end',
    dirX: -1,
    dirY: 0,
    dxFn: (gap, _d, inv) => -(gap + 1.0 * inv),
    dyFn: (_g, _d, h) => h * 0.32,
    boxFn: (nx, ny, gap, _d, w, h, px, py) => ({
      minX: nx - gap - w - px,
      minY: ny - h / 2 - py,
      maxX: nx - gap + px * 0.5,
      maxY: ny + h / 2 + py,
    }),
  },
  // Top-right
  {
    textAnchor: 'start',
    dirX: 0.707,
    dirY: -0.707,
    dxFn: (_g, diag, inv) => diag + 1.0 * inv,
    dyFn: (_g, diag) => -diag,
    boxFn: (nx, ny, _g, diag, w, h, px, py) => ({
      minX: nx + diag - px * 0.5,
      minY: ny - diag - h - py,
      maxX: nx + diag + w + px,
      maxY: ny - diag + py,
    }),
  },
  // Top-left
  {
    textAnchor: 'end',
    dirX: -0.707,
    dirY: -0.707,
    dxFn: (_g, diag, inv) => -(diag + 1.0 * inv),
    dyFn: (_g, diag) => -diag,
    boxFn: (nx, ny, _g, diag, w, h, px, py) => ({
      minX: nx - diag - w - px,
      minY: ny - diag - h - py,
      maxX: nx - diag + px * 0.5,
      maxY: ny - diag + py,
    }),
  },
  // Bottom-right
  {
    textAnchor: 'start',
    dirX: 0.707,
    dirY: 0.707,
    dxFn: (_g, diag, inv) => diag + 1.0 * inv,
    dyFn: (_g, diag, h) => diag + h * 0.8,
    boxFn: (nx, ny, _g, diag, w, h, px, py) => ({
      minX: nx + diag - px * 0.5,
      minY: ny + diag - py,
      maxX: nx + diag + w + px,
      maxY: ny + diag + h + py,
    }),
  },
  // Bottom-left
  {
    textAnchor: 'end',
    dirX: -0.707,
    dirY: 0.707,
    dxFn: (_g, diag, inv) => -(diag + 1.0 * inv),
    dyFn: (_g, diag, h) => diag + h * 0.8,
    boxFn: (nx, ny, _g, diag, w, h, px, py) => ({
      minX: nx - diag - w - px,
      minY: ny + diag - py,
      maxX: nx - diag + px * 0.5,
      maxY: ny + diag + h + py,
    }),
  },
];

/**
 * Computes collision-free multi-direction label placements for city pins in SVG space.
 *
 * 1. Initializes pin circles as obstacles so labels never cover neighboring pins.
 * 2. Sorts cities by priority (selected/active -> connected -> nights stayed).
 * 3. Evaluates 8 candidate anchor directions around each pin, preferring directions
 *    pointing away from nearby neighbor pins, and culls any label that cannot fit
 *    without overlapping a higher-priority label or pin.
 */
export function computeSmartLabelLayout(
  nodes: LabelInputNode[],
  invScale: number,
  fontSize: number,
  zoomK: number = 1
): Record<string, LabelPlacement> {
  const result: Record<string, LabelPlacement> = {};
  if (nodes.length === 0) return result;

  // Give slightly more breathing room between labels at global zoom (zoomK < 2.2)
  const densityMultiplier = zoomK < 2.2 ? 1.35 : 1.0;

  const pinBoxes: Array<{ id: string; box: BoundingBox }> = nodes.map((n) => {
    const pad = n.radius + 1.6 * invScale * densityMultiplier;
    return {
      id: n.id,
      box: {
        minX: n.x - pad,
        minY: n.y - pad,
        maxX: n.x + pad,
        maxY: n.y + pad,
      },
    };
  });

  const placedLabelBoxes: BoundingBox[] = [];
  const sortedNodes = [...nodes].sort((a, b) => b.priority - a.priority);

  const labelPadX = 2.6 * invScale * densityMultiplier;
  const labelPadY = 1.6 * invScale * densityMultiplier;

  for (const node of sortedNodes) {
    const estWidth = (node.name.length * 0.56 + 0.6) * fontSize;
    const estHeight = fontSize * 1.05;
    const gap = node.radius + 2.8 * invScale;
    const diagGap = (node.radius + 2.2 * invScale) * 0.78;

    let repulseX = 0;
    let repulseY = -0.25;
    const neighborRadius = 42 * invScale;

    for (const other of nodes) {
      if (other.id === node.id) continue;
      const vx = node.x - other.x;
      const vy = node.y - other.y;
      const dist = Math.hypot(vx, vy);
      if (dist > 0.001 && dist < neighborRadius) {
        const weight = (neighborRadius - dist) / neighborRadius;
        repulseX += (vx / dist) * weight;
        repulseY += (vy / dist) * weight;
      }
    }

    const candidates: CandidateSlot[] = DIRECTION_SPECS.map((spec) => ({
      dx: spec.dxFn(gap, diagGap, invScale),
      dy: spec.dyFn(gap, diagGap, estHeight),
      textAnchor: spec.textAnchor,
      dirX: spec.dirX,
      dirY: spec.dirY,
      box: spec.boxFn(node.x, node.y, gap, diagGap, estWidth, estHeight, labelPadX, labelPadY),
    }));

    // Sort candidates so directions aligned with the repulsion vector (away from neighbors) are tried first
    candidates.sort((a, b) => {
      const scoreA = a.dirX * repulseX + a.dirY * repulseY;
      const scoreB = b.dirX * repulseX + b.dirY * repulseY;
      return scoreB - scoreA;
    });

    let chosen: CandidateSlot | null = null;

    for (const cand of candidates) {
      // Check against other city pins
      let collidesWithPin = false;
      for (const pin of pinBoxes) {
        if (pin.id === node.id) continue;
        if (boxesOverlap(cand.box, pin.box)) {
          collidesWithPin = true;
          break;
        }
      }
      if (collidesWithPin) continue;

      // Check against already placed higher-priority labels
      let collidesWithLabel = false;
      for (const placed of placedLabelBoxes) {
        if (boxesOverlap(cand.box, placed)) {
          collidesWithLabel = true;
          break;
        }
      }
      if (!collidesWithLabel) {
        chosen = cand;
        break;
      }
    }

    if (chosen) {
      placedLabelBoxes.push(chosen.box);
      result[node.id] = {
        visible: true,
        dx: chosen.dx,
        dy: chosen.dy,
        textAnchor: chosen.textAnchor,
      };
    } else if (node.forceShow) {
      // Always show explicitly selected / active timeline city even in extreme density
      const fallback = candidates[0];
      placedLabelBoxes.push(fallback.box);
      result[node.id] = {
        visible: true,
        dx: fallback.dx,
        dy: fallback.dy,
        textAnchor: fallback.textAnchor,
      };
    } else {
      result[node.id] = {
        visible: false,
        dx: 0,
        dy: -gap,
        textAnchor: 'middle',
      };
    }
  }

  return result;
}
