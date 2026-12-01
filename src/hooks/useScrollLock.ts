import { useLayoutEffect } from 'react';

let activeLockCount = 0;
let savedScrollY = 0;
let prevHtmlOverflow = '';
let prevHtmlOverscrollBehavior = '';
let prevBodyOverflow = '';
let prevBodyOverscrollBehavior = '';
let prevBodyPosition = '';
let prevBodyTop = '';
let prevBodyLeft = '';
let prevBodyRight = '';
let prevBodyWidth = '';
let prevBodyPaddingRight = '';

function lockScroll() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  if (activeLockCount === 0) {
    const html = document.documentElement;
    const body = document.body;

    savedScrollY = window.scrollY || html.scrollTop || 0;
    const scrollbarWidth = window.innerWidth - html.clientWidth;

    prevHtmlOverflow = html.style.overflow;
    prevHtmlOverscrollBehavior = html.style.overscrollBehavior;
    prevBodyOverflow = body.style.overflow;
    prevBodyOverscrollBehavior = body.style.overscrollBehavior;
    prevBodyPosition = body.style.position;
    prevBodyTop = body.style.top;
    prevBodyLeft = body.style.left;
    prevBodyRight = body.style.right;
    prevBodyWidth = body.style.width;
    prevBodyPaddingRight = body.style.paddingRight;

    html.style.overflow = 'hidden';
    html.style.overscrollBehavior = 'none';

    body.style.overflow = 'hidden';
    body.style.overscrollBehavior = 'none';
    body.style.position = 'fixed';
    body.style.top = `-${savedScrollY}px`;
    body.style.left = '0';
    body.style.right = '0';
    body.style.width = '100%';

    if (scrollbarWidth > 0) {
      const computedPadRight =
        parseFloat(window.getComputedStyle(body).paddingRight) || 0;
      body.style.paddingRight = `${computedPadRight + scrollbarWidth}px`;
    }
  }

  activeLockCount += 1;
}

function unlockScroll() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (activeLockCount <= 0) return;

  activeLockCount -= 1;

  if (activeLockCount === 0) {
    const html = document.documentElement;
    const body = document.body;

    const prevScrollBehavior = html.style.scrollBehavior;
    html.style.scrollBehavior = 'auto';

    html.style.overflow = prevHtmlOverflow;
    html.style.overscrollBehavior = prevHtmlOverscrollBehavior;

    body.style.overflow = prevBodyOverflow;
    body.style.overscrollBehavior = prevBodyOverscrollBehavior;
    body.style.position = prevBodyPosition;
    body.style.top = prevBodyTop;
    body.style.left = prevBodyLeft;
    body.style.right = prevBodyRight;
    body.style.width = prevBodyWidth;
    body.style.paddingRight = prevBodyPaddingRight;

    window.scrollTo(0, savedScrollY);
    html.style.scrollBehavior = prevScrollBehavior;
  }
}

export function useScrollLock(isLocked: boolean): void {
  useLayoutEffect(() => {
    if (!isLocked) return;
    lockScroll();
    return () => {
      unlockScroll();
    };
  }, [isLocked]);
}
