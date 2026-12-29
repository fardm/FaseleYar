import type { ConfidenceLevel } from "./types";

/** Confidence values used by rules */
export const CONF_HIGH = 0.95;
export const CONF_PREFERENCE = 0.97;
export const CONF_COMPOUND = 0.92;
export const CONF_MEDIUM = 0.65;
export const CONF_LOW = 0.3;

export const LEVEL_HIGH_THRESHOLD = 0.85;
export const LEVEL_MEDIUM_THRESHOLD = 0.5;

export function levelOf(confidence: number): ConfidenceLevel {
  if (confidence >= LEVEL_HIGH_THRESHOLD) return "high";
  if (confidence >= LEVEL_MEDIUM_THRESHOLD) return "medium";
  return "low";
}
