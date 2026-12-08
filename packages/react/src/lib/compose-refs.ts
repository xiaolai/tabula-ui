import type * as React from "react";

/**
 * Composes multiple React refs (object refs or callback refs) while preserving
 * React 19 callback-ref cleanup functions returned by any consumer ref.
 */
export function composeRefs<T>(
  ...refs: Array<React.Ref<T> | undefined>
): React.RefCallback<T> {
  return (node: T | null) => {
    const cleanups: Array<() => void> = [];
    for (const ref of refs) {
      if (!ref) continue;
      if (typeof ref === "function") {
        const cleanup: unknown = ref(node);
        if (typeof cleanup === "function") {
          cleanups.push(cleanup as () => void);
        }
      } else {
        (ref as React.MutableRefObject<T | null>).current = node;
      }
    }
    if (cleanups.length > 0) {
      return () => {
        for (const ref of refs) {
          if (ref && typeof ref !== "function") {
            (ref as React.MutableRefObject<T | null>).current = null;
          }
        }
        for (const fn of cleanups) {
          fn();
        }
      };
    }
  };
}
