"use client";
import { createContext, useContext } from "react";
export const PlayerPortalContext = createContext<HTMLElement | undefined>(
  undefined,
);
export function usePlayerPortal() {
  return useContext(PlayerPortalContext);
}
