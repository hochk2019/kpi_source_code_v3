/* eslint-disable react-hooks/exhaustive-deps -- mock phan chieu radix upstream: mang refs tu rest param la khoa memo co chu dich */
import * as React from "react";

export function useComposedRefs(...refs) {
  return React.useCallback(
    (node) => {
      refs.forEach((ref) => {
        if (typeof ref === "function") {
          ref(node);
        } else if (ref !== null && ref !== undefined) {
          ref.current = node;
        }
      });
    },
    refs
  );
}

export function composeRefs(...refs) {
  return (node) => {
    refs.forEach((ref) => {
      if (typeof ref === "function") {
        ref(node);
      } else if (ref !== null && ref !== undefined) {
        ref.current = node;
      }
    });
  };
}
