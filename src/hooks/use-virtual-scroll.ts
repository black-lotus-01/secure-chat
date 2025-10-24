import { useState, useEffect, useRef, useCallback } from 'react';

export interface VirtualScrollOptions {
  itemHeight: number;
  containerHeight: number;
  overscan?: number;
  totalItems: number;
}

export interface VirtualScrollResult {
  virtualItems: Array<{
    index: number;
    start: number;
    size: number;
  }>;
  totalHeight: number;
  scrollToIndex: (index: number, align?: 'start' | 'center' | 'end') => void;
  scrollToBottom: () => void;
  containerRef: React.RefObject<HTMLDivElement>;
}

/**
 * Virtual scrolling hook for efficient rendering of large lists
 * Only renders visible items plus overscan buffer
 */
export function useVirtualScroll({
  itemHeight,
  containerHeight,
  overscan = 3,
  totalItems,
}: VirtualScrollOptions): VirtualScrollResult {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);

  const totalHeight = itemHeight * totalItems;
  const startIndex = Math.max(0, Math.floor(scrollTop / itemHeight) - overscan);
  const endIndex = Math.min(
    totalItems - 1,
    Math.ceil((scrollTop + containerHeight) / itemHeight) + overscan
  );

  const virtualItems = [];
  for (let i = startIndex; i <= endIndex; i++) {
    virtualItems.push({
      index: i,
      start: i * itemHeight,
      size: itemHeight,
    });
  }

  const handleScroll = useCallback(() => {
    if (containerRef.current) {
      setScrollTop(containerRef.current.scrollTop);
    }
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    container.addEventListener('scroll', handleScroll, { passive: true });
    return () => container.removeEventListener('scroll', handleScroll);
  }, [handleScroll]);

  const scrollToIndex = useCallback(
    (index: number, align: 'start' | 'center' | 'end' = 'start') => {
      const container = containerRef.current;
      if (!container) return;

      let scrollPosition = index * itemHeight;

      if (align === 'center') {
        scrollPosition -= containerHeight / 2 - itemHeight / 2;
      } else if (align === 'end') {
        scrollPosition -= containerHeight - itemHeight;
      }

      container.scrollTo({
        top: Math.max(0, Math.min(scrollPosition, totalHeight - containerHeight)),
        behavior: 'smooth',
      });
    },
    [itemHeight, containerHeight, totalHeight]
  );

  const scrollToBottom = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;

    container.scrollTo({
      top: totalHeight,
      behavior: 'smooth',
    });
  }, [totalHeight]);

  return {
    virtualItems,
    totalHeight,
    scrollToIndex,
    scrollToBottom,
    containerRef,
  };
}
