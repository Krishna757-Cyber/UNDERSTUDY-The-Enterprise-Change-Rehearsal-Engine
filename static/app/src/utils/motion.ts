import { useEffect, useState, type RefObject } from 'react';
import { animate, createTimeline, stagger, svg } from 'animejs';

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Staggers high-hierarchy container items on infrequent route/state arrivals
 * using animejs v5 createTimeline + stagger (<= 40ms per item, transform/opacity only).
 */
export function useStaggerEntrance(
  containerRef: RefObject<HTMLElement | null>,
  selector: string,
  triggerKey: string,
): void {
  useEffect(() => {
    const root = containerRef.current;
    if (!root || prefersReducedMotion()) return;
    const targets = root.querySelectorAll<HTMLElement>(selector);
    if (targets.length === 0) return;

    const tl = createTimeline({
      defaults: {
        duration: 280,
        ease: 'outCubic',
      },
    });
    tl.add(targets, {
      opacity: [0, 1],
      translateY: [10, 0],
      delay: stagger(36),
    });

    return () => {
      tl.revert(false);
    };
  }, [containerRef, selector, triggerKey]);
}

/**
 * Animates SVG paths/circles via animejs svg.createDrawable when getTotalLength is available.
 * Safe fallback in jsdom/reduced-motion environments.
 */
export function useSvgDrawTimeline(
  svgRef: RefObject<SVGSVGElement | null>,
  selector: string,
  triggerKey: string,
): void {
  useEffect(() => {
    const root = svgRef.current;
    if (!root || prefersReducedMotion()) return;
    const elements = Array.from(root.querySelectorAll<SVGGeometryElement>(selector));
    if (elements.length === 0 || elements.some((el) => typeof el.getTotalLength !== 'function')) {
      return;
    }

    try {
      const drawables = svg.createDrawable(elements);
      if (!drawables || drawables.length === 0) return;

      const tl = createTimeline({
        defaults: {
          duration: 420,
          ease: 'outQuad',
        },
      });
      tl.add(drawables, {
        draw: ['0 0', '0 1'],
        delay: stagger(14),
      });

      return () => {
        tl.revert(false);
      };
    } catch {
      return undefined;
    }
  }, [svgRef, selector, triggerKey]);
}

/**
 * Counts a real stored numeric metric from 0 to target in <= 560ms (no invented metrics).
 */
export function useCountUpMetric(target: number, key: string): number {
  const [val, setVal] = useState<number>(target);

  useEffect(() => {
    if (prefersReducedMotion() || target <= 0) {
      setVal(target);
      return;
    }
    const counter = { current: 0 };
    const anim = animate(counter, {
      current: target,
      duration: 540,
      ease: 'outCubic',
      onUpdate: () => {
        setVal(Math.round(counter.current));
      },
    });

    return () => {
      anim.revert(false);
    };
  }, [target, key]);

  return val;
}

/**
 * Word-by-word kinetic reveal for display headlines (respects prefers-reduced-motion).
 */
export function useWordReveal(elRef: RefObject<HTMLElement | null>, triggerKey: string): void {
  useEffect(() => {
    const el = elRef.current;
    if (!el || prefersReducedMotion()) return;
    const anim = animate(el, {
      opacity: [0, 1],
      translateY: [12, 0],
      duration: 420,
      ease: 'outCubic',
    });
    return () => {
      anim.revert();
    };
  }, [elRef, triggerKey]);
}

/**
 * Delegated rAF-throttled pointer sheen updating --mx / --my on interactive surfaces.
 */
export function usePointerSheen(rootRef: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const root = rootRef.current;
    if (
      !root ||
      prefersReducedMotion() ||
      typeof window === 'undefined' ||
      !window.matchMedia?.('(hover: hover)').matches
    ) {
      return;
    }
    let rafId = 0;
    let lastEvent: PointerEvent | null = null;

    const flush = () => {
      rafId = 0;
      const ev = lastEvent;
      if (!ev) return;
      const target = (ev.target as HTMLElement | null)?.closest?.(
        '.surface-card, .btn-aurora-pill',
      ) as HTMLElement | null;
      if (!target) return;
      const rect = target.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      target.style.setProperty('--mx', Math.round(ev.clientX - rect.left) + 'px');
      target.style.setProperty('--my', Math.round(ev.clientY - rect.top) + 'px');
    };

    const onMove = (ev: PointerEvent) => {
      lastEvent = ev;
      if (!rafId) rafId = window.requestAnimationFrame(flush);
    };

    root.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      root.removeEventListener('pointermove', onMove);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [rootRef]);
}
