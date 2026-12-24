import type { GeoProjection } from 'd3-geo';
import type { TransitMode } from '../config/types';

// Minimum and maximum on-screen leg span thresholds (in zoomed 1200x675 SVG viewBox units)
// within which Follow Camera holds its current zoom level and performs a pure pan.
const MIN_ZOOM_SPAN_THRESHOLD = 10;
const MAX_ZOOM_SPAN_THRESHOLD = 380;

// Default steady high-zoom level for Shimanami Kaido micro-cluster island hops
// and the intermediate approach zoom when arriving at the cluster origin (Onomichi).
export const DEFAULT_MICRO_CLUSTER_ZOOM = 185;
const MICRO_CLUSTER_APPROACH_ZOOM = 32;

export function isMicroClusterLeg(
  sourceCoords: [number, number] | undefined,
  destCoords: [number, number] | undefined,
  transport: TransitMode
): boolean {
  if (transport === 'Bike') return true;
  if (!sourceCoords || !destCoords) return false;
  const rawDLon = Math.abs(sourceCoords[0] - destCoords[0]);
  const dLon = Math.min(rawDLon, 360 - rawDLon);
  const dLat = Math.abs(sourceCoords[1] - destCoords[1]);
  return Math.hypot(dLon, dLat) < 0.35;
}

/**
 * Computes an adaptive camera zoom level for a leg with a screen-space min/max distance
 * deadband so consecutive regional stops or micro-cluster island hops pan smoothly
 * at a constant zoom level without unnecessary zooming in and out.
 */
export function getContextualZoomForLeg(
  sourceCoords: [number, number] | undefined,
  destCoords: [number, number],
  transport: TransitMode,
  currentZoomK: number,
  projection: GeoProjection,
  microClusterZoom: number = DEFAULT_MICRO_CLUSTER_ZOOM,
  isApproachingMicroCluster: boolean = false
): number {
  if (isMicroClusterLeg(sourceCoords, destCoords, transport)) {
    return microClusterZoom;
  }
  if (isApproachingMicroCluster) {
    return MICRO_CLUSTER_APPROACH_ZOOM;
  }
  if (!sourceCoords) {
    return 5.8;
  }

  const rawDLon = Math.abs(sourceCoords[0] - destCoords[0]);
  const dLon = Math.min(rawDLon, 360 - rawDLon);
  const dLat = Math.abs(sourceCoords[1] - destCoords[1]);
  const span = Math.hypot(dLon, dLat);

  let idealZoom: number;
  if (span < 18) {
    idealZoom = 5.8;
  } else if (span < 42) {
    idealZoom = 3.6;
  } else {
    idealZoom = 2.6;
  }

  const pSource = projection(sourceCoords);
  const pDest = projection(destCoords);
  if (pSource && pDest && rawDLon < 180) {
    const projectedDist = Math.hypot(pDest[0] - pSource[0], pDest[1] - pSource[1]);
    const zoomedSpan = projectedDist * currentZoomK;
    const isWithinDistanceDeadband =
      zoomedSpan >= MIN_ZOOM_SPAN_THRESHOLD && zoomedSpan <= MAX_ZOOM_SPAN_THRESHOLD;
    const isWithinTierHysteresis =
      currentZoomK >= idealZoom * 0.78 && currentZoomK <= idealZoom * 1.35;

    if (isWithinDistanceDeadband && isWithinTierHysteresis) {
      return currentZoomK;
    }
  }

  return idealZoom;
}

export interface PlaybackViewportMetrics {
  center: [number, number];
  availSvgW: number;
  availSvgH: number;
}

/**
 * Computes the SVG viewBox center and usable dimensions of the remaining unobstructed map area
 * after excluding the top floating bar, bottom playback/legend footer, and top-left photo postcard.
 */
export function computePlaybackViewportMetrics(
  svgEl: SVGSVGElement | null,
  headerEl: HTMLElement | null,
  footerEl: HTMLElement | null,
  postcardEl: HTMLElement | null,
  mapWidth: number,
  mapHeight: number
): PlaybackViewportMetrics | null {
  if (!svgEl) return null;
  const svgRect = svgEl.getBoundingClientRect();
  if (svgRect.width <= 0 || svgRect.height <= 0) return null;

  const svgScale = Math.min(svgRect.width / mapWidth, svgRect.height / mapHeight);
  if (svgScale <= 0) return null;

  const topInset = headerEl ? Math.max(0, headerEl.getBoundingClientRect().bottom - svgRect.top) : 0;
  const bottomInset = footerEl ? Math.max(0, svgRect.bottom - footerEl.getBoundingClientRect().top) : 0;

  let leftInset = 0;
  if (postcardEl) {
    const postcardRect = postcardEl.getBoundingClientRect();
    if (postcardRect.width > 0 && postcardRect.height > 0) {
      leftInset = Math.max(0, postcardRect.right - svgRect.left);
    }
  }

  const availLeft = svgRect.left + leftInset;
  const availRight = svgRect.right;
  const availTop = svgRect.top + topInset;
  const availBottom = svgRect.bottom - bottomInset;

  if (availRight - availLeft < 40 || availBottom - availTop < 40) {
    return null;
  }

  const availCenterX = (availLeft + availRight) / 2;
  const availCenterY = (availTop + availBottom) / 2;
  const svgCenterX = svgRect.left + svgRect.width / 2;
  const svgCenterY = svgRect.top + svgRect.height / 2;

  return {
    center: [
      mapWidth / 2 + (availCenterX - svgCenterX) / svgScale,
      mapHeight / 2 + (availCenterY - svgCenterY) / svgScale,
    ],
    availSvgW: (availRight - availLeft) / svgScale,
    availSvgH: (availBottom - availTop) / svgScale,
  };
}
