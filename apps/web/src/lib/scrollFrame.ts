export interface FrameOptions {
  /**
   * 'ensure': scrolls only when the element is clipped above the sticky header
   *           or extends past the bottom edge of the viewport.
   * 'top':    aligns the top of the element cleanly below the sticky header.
   * 'center': centers the element vertically within the visible viewport.
   */
  mode?: 'ensure' | 'top' | 'center';
  /** Extra spacing from the top of the viewport to clear sticky headers. */
  topOffset?: number;
  /** Extra breathing room below the element. */
  bottomPadding?: number;
  /** Optional delay (ms) to wait for CSS expand animations before measuring. */
  delayMs?: number;
}

export function prefersReducedMotionNow(): boolean {
  if (typeof window === 'undefined') return true;
  const attr = document.documentElement.dataset.reducedMotion;
  if (attr === 'true') return true;
  if (attr === 'false') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function resolveDefaultHeaderOffset(): number {
  if (typeof window === 'undefined') return 84;
  return window.innerWidth >= 768 ? 92 : 78;
}

/**
 * Smoothly frames an element inside the visible viewport so opened dropdowns,
 * accordions, forms, or steps are never clipped behind the sticky header or bottom fold.
 */
export function frameElementInView(
  element: HTMLElement | null | undefined,
  options: FrameOptions = {}
): void {
  if (!element || typeof window === 'undefined') return;

  const {
    mode = 'ensure',
    topOffset = resolveDefaultHeaderOffset(),
    bottomPadding = 24,
    delayMs = 0,
  } = options;

  const run = () => {
    if (!element.isConnected) return;
    const rect = element.getBoundingClientRect();
    const viewportHeight = window.innerHeight;
    const behavior: ScrollBehavior = prefersReducedMotionNow() ? 'auto' : 'smooth';

    if (mode === 'top') {
      const targetY = Math.max(0, window.scrollY + rect.top - topOffset);
      window.scrollTo({ top: targetY, behavior });
      return;
    }

    if (mode === 'center') {
      const usableHeight = Math.max(120, viewportHeight - topOffset);
      const centeredTop = topOffset + Math.max(0, (usableHeight - rect.height) / 2);
      const delta = rect.top - centeredTop;
      if (Math.abs(delta) > 8) {
        window.scrollTo({ top: Math.max(0, window.scrollY + delta), behavior });
      }
      return;
    }

    // mode === 'ensure'
    const usableHeight = Math.max(120, viewportHeight - topOffset - bottomPadding);
    const clipsTop = rect.top < topOffset;
    const clipsBottom = rect.bottom > viewportHeight - bottomPadding;

    if (!clipsTop && !clipsBottom) {
      return;
    }

    if (clipsTop || rect.height >= usableHeight) {
      const targetY = Math.max(0, window.scrollY + rect.top - topOffset);
      window.scrollTo({ top: targetY, behavior });
      return;
    }

    if (clipsBottom) {
      const overflowBottom = rect.bottom - (viewportHeight - bottomPadding);
      const targetY = Math.max(0, window.scrollY + overflowBottom);
      window.scrollTo({ top: targetY, behavior });
    }
  };

  if (delayMs > 0) {
    window.setTimeout(() => window.requestAnimationFrame(run), delayMs);
  } else {
    window.requestAnimationFrame(run);
  }
}
