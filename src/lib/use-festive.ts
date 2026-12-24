"use client";

import * as React from "react";

import { FESTIVE_CLASS, FESTIVE_KEY, isChristmasSeason } from "@/lib/season";

const CHANGE = "festive-change";
const subscribe = (notify: () => void) => {
  window.addEventListener(CHANGE, notify);
  return () => window.removeEventListener(CHANGE, notify);
};

/** Is the Christmas look on? Always false on the server and in the first render. */
export function useFestive() {
  return React.useSyncExternalStore(
    subscribe,
    () => document.documentElement.classList.contains(FESTIVE_CLASS),
    () => false,
  );
}

export function applyFestive(on: boolean) {
  document.documentElement.classList.toggle(FESTIVE_CLASS, on);
  window.dispatchEvent(new Event(CHANGE));
}

export function setFestive(on: boolean) {
  try {
    if (on) localStorage.removeItem(FESTIVE_KEY);
    else localStorage.setItem(FESTIVE_KEY, "off");
  } catch {
    // Storage is blocked: the choice lasts until the page is reloaded.
  }
  applyFestive(on);
}

/** In season, and not turned off by this person. */
export function wantsFestive() {
  try {
    return isChristmasSeason(new Date()) && localStorage.getItem(FESTIVE_KEY) !== "off";
  } catch {
    return false;
  }
}
