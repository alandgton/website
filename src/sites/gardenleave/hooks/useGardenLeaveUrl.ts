import { useCallback, useEffect, useRef, useState } from 'react';

export type GardenLeaveSurface = 'schedule' | 'map';
export type ScheduleViewMode = 'calendar' | 'list';

function readUrlViewState(): { surface: GardenLeaveSurface; scheduleMode: ScheduleViewMode } {
  if (typeof window === 'undefined') {
    return { surface: 'schedule', scheduleMode: 'calendar' };
  }
  const view = new URLSearchParams(window.location.search).get('view')?.trim().toLowerCase();
  if (view === 'map') {
    return { surface: 'map', scheduleMode: 'calendar' };
  }
  if (view === 'list') {
    return { surface: 'schedule', scheduleMode: 'list' };
  }
  return { surface: 'schedule', scheduleMode: 'calendar' };
}

function buildGardenLeaveUrl(surface: GardenLeaveSurface, scheduleMode: ScheduleViewMode): string {
  const url = new URL(window.location.href);
  if (surface === 'map') {
    url.searchParams.set('view', 'map');
  } else if (scheduleMode === 'list') {
    url.searchParams.set('view', 'list');
  } else {
    url.searchParams.delete('view');
  }
  return `${url.pathname}${url.search}${url.hash}`;
}

export function useGardenLeaveUrl(onEnterSchedule: () => void) {
  const initialRef = useRef<{ surface: GardenLeaveSurface; scheduleMode: ScheduleViewMode } | null>(
    null
  );
  if (initialRef.current === null) {
    initialRef.current = readUrlViewState();
  }

  const [activeSurface, setActiveSurface] = useState<GardenLeaveSurface>(initialRef.current.surface);
  const [scheduleMode, setScheduleMode] = useState<ScheduleViewMode>(
    initialRef.current.scheduleMode
  );

  const openMap = useCallback(() => {
    setActiveSurface('map');
    const nextUrl = buildGardenLeaveUrl('map', scheduleMode);
    const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (nextUrl !== currentUrl) {
      window.history.pushState(null, '', nextUrl);
    }
  }, [scheduleMode]);

  const openSchedule = useCallback(() => {
    onEnterSchedule();
    setActiveSurface('schedule');
    const nextUrl = buildGardenLeaveUrl('schedule', scheduleMode);
    const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (nextUrl !== currentUrl) {
      window.history.pushState(null, '', nextUrl);
    }
  }, [onEnterSchedule, scheduleMode]);

  const handleScheduleModeChange = useCallback(
    (nextMode: ScheduleViewMode) => {
      setScheduleMode(nextMode);
      if (activeSurface === 'schedule') {
        window.history.replaceState(null, '', buildGardenLeaveUrl('schedule', nextMode));
      }
    },
    [activeSurface]
  );

  useEffect(() => {
    const handlePopState = () => {
      const next = readUrlViewState();
      if (next.surface === 'schedule') {
        onEnterSchedule();
        setScheduleMode(next.scheduleMode);
      }
      setActiveSurface(next.surface);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [onEnterSchedule]);

  return {
    activeSurface,
    scheduleMode,
    openMap,
    openSchedule,
    handleScheduleModeChange,
  };
}
