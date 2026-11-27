import { useEffect, useRef, useState } from 'react';

export interface MobileKeyboardLayoutState {
  isCompactViewport: boolean;
  isKeyboardOpen: boolean;
  isInputFocused: boolean;
  viewportHeight: number;
  viewportOffsetTop: number;
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (target instanceof HTMLTextAreaElement) {
    return !target.readOnly && !target.disabled;
  }
  if (target instanceof HTMLInputElement) {
    const nonTextTypes = new Set([
      'button',
      'checkbox',
      'color',
      'file',
      'hidden',
      'image',
      'radio',
      'range',
      'reset',
      'submit',
    ]);
    return !nonTextTypes.has(target.type) && !target.readOnly && !target.disabled;
  }
  return false;
}

export function useMobileKeyboardLayout(active: boolean): MobileKeyboardLayoutState {
  const baselineHeightRef = useRef<number>(
    typeof window !== 'undefined' ? window.innerHeight : 844
  );

  const lastWidthRef = useRef<number>(
    typeof window !== 'undefined' ? window.innerWidth : 390
  );

  const [state, setState] = useState<MobileKeyboardLayoutState>(() => {
    if (typeof window === 'undefined') {
      return {
        isCompactViewport: false,
        isKeyboardOpen: false,
        isInputFocused: false,
        viewportHeight: 844,
        viewportOffsetTop: 0,
      };
    }
    const vv = window.visualViewport;
    return {
      isCompactViewport: window.innerWidth < 1024,
      isKeyboardOpen: false,
      isInputFocused: false,
      viewportHeight: Math.round(vv?.height ?? window.innerHeight),
      viewportOffsetTop: Math.round(vv?.offsetTop ?? 0),
    };
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const measure = (focusedOverride?: boolean) => {
      const width = window.innerWidth;
      const isCompact = width < 1024;
      const vv = window.visualViewport;
      const vvHeight = Math.round(vv?.height ?? window.innerHeight);
      const vvOffsetTop = Math.round(vv?.offsetTop ?? 0);

      const activeInputFocused =
        typeof focusedOverride === 'boolean'
          ? focusedOverride
          : isEditableElement(document.activeElement);

      if (
        Math.abs(width - lastWidthRef.current) > 2 ||
        (!activeInputFocused && Math.abs(window.innerHeight - vvHeight) < 60)
      ) {
        lastWidthRef.current = width;
        baselineHeightRef.current = vvHeight;
      } else if (vvHeight > baselineHeightRef.current) {
        baselineHeightRef.current = vvHeight;
      }

      const heightDelta = Math.max(0, baselineHeightRef.current - vvHeight);
      const visualInsetDelta = Math.max(0, Math.round(window.innerHeight - vvHeight));
      const shrunkForKeyboard =
        isCompact && (visualInsetDelta > 110 || (activeInputFocused && heightDelta > 110));
      const isKeyboardOpen = active && isCompact && (shrunkForKeyboard || activeInputFocused);

      if (active && isCompact && vvOffsetTop !== 0) {
        window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      }

      setState((prev) => {
        if (
          prev.isCompactViewport === isCompact &&
          prev.isKeyboardOpen === isKeyboardOpen &&
          prev.isInputFocused === activeInputFocused &&
          prev.viewportHeight === vvHeight &&
          prev.viewportOffsetTop === vvOffsetTop
        ) {
          return prev;
        }
        return {
          isCompactViewport: isCompact,
          isKeyboardOpen,
          isInputFocused: activeInputFocused,
          viewportHeight: vvHeight,
          viewportOffsetTop: vvOffsetTop,
        };
      });
    };

    const handleFocusIn = (event: FocusEvent) => {
      if (isEditableElement(event.target)) {
        measure(true);
      }
    };

    const handleFocusOut = () => {
      window.setTimeout(() => {
        measure(isEditableElement(document.activeElement));
      }, 60);
    };

    const handleResizeOrScroll = () => measure();

    measure();

    const vv = window.visualViewport;
    vv?.addEventListener('resize', handleResizeOrScroll);
    vv?.addEventListener('scroll', handleResizeOrScroll);
    window.addEventListener('resize', handleResizeOrScroll);
    window.addEventListener('orientationchange', handleResizeOrScroll);
    document.addEventListener('focusin', handleFocusIn);
    document.addEventListener('focusout', handleFocusOut);

    return () => {
      vv?.removeEventListener('resize', handleResizeOrScroll);
      vv?.removeEventListener('scroll', handleResizeOrScroll);
      window.removeEventListener('resize', handleResizeOrScroll);
      window.removeEventListener('orientationchange', handleResizeOrScroll);
      document.removeEventListener('focusin', handleFocusIn);
      document.removeEventListener('focusout', handleFocusOut);
    };
  }, [active]);

  return state;
}
