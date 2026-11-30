"use client";

import { createContext, useContext } from "react";

export type DayState = "trip" | "parked" | "office" | "rest" | "none" | "pending" | "future";
export type DTrip = { ref: string; route: string; from: string; to: string; customer: string | null; outside: boolean; days: number };
export type DriverData = {
  driver: { id: number; name: string; first: string };
  target: number; spots: string[];
  period: { label: string; day: number; days: number };
  today: { iso: string; label: string; state: DayState; spot: string | null; hasPhoto: boolean; at: string | null; tripRef: string | null; reason: string | null; since: string | null; trips: DTrip[]; confirmedRef: string | null; confirmedAt: string | null };
  month: { ratio: number | null; working: number; trip: number; parked: number; office: number; rest: number; days: DayState[] };
  nudge: { tone: "good" | "warn" | "info"; text: string };
  streak: number;
  trips: DTrip[]; upcoming: DTrip[];
  history: { label: string; ratio: number | null; now: boolean }[];
  progress: { from: number | null; to: number | null } | null;
  docs: { label: string; date: string | null; days: number | null; state: "ok" | "soon" | "expired" | "missing" }[];
};

export const Ctx = createContext<{ data: DriverData | null; reload: () => Promise<void> }>({ data: null, reload: async () => {} });
export const useDriver = () => useContext(Ctx);
