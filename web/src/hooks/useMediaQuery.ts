import { useSyncExternalStore } from 'react';

function getMediaQueryList(query: string) {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return null;
  return window.matchMedia(query);
}

export function useMediaQuery(query: string, fallback = true) {
  return useSyncExternalStore(
    (onChange) => {
      const mediaQueryList = getMediaQueryList(query);
      if (!mediaQueryList) return () => {};
      mediaQueryList.addEventListener('change', onChange);
      return () => mediaQueryList.removeEventListener('change', onChange);
    },
    () => getMediaQueryList(query)?.matches ?? fallback,
    () => fallback,
  );
}
