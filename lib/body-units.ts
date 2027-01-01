// Pounds and feet for the screen; the app stores kilograms and centimeters.
import { round } from "./types";

const KG_PER_LB = 0.45359237;
export type BodyUnits = "us" | "metric";

export const weightUnit = (u: BodyUnits) => (u === "us" ? "lb" : "kg");
export const shownToKg = (n: number, u: BodyUnits) => (u === "us" ? n * KG_PER_LB : n);
export const kgToShown = (kg: number, u: BodyUnits) => round(u === "us" ? kg / KG_PER_LB : kg);

// For a typed number when you switch units. Two decimals, so switching back gives the same number.
export const convertWeight = (n: number, from: BodyUnits, to: BodyUnits) => {
  const kg = shownToKg(n, from);
  return round(to === "us" ? kg / KG_PER_LB : kg, 2);
};

export const feetToCm = (feet: number, inches: number) => round((feet * 12 + inches) * 2.54, 2);
export function cmToFeet(cm: number): { feet: number; inches: number } {
  const total = Math.round(cm / 2.54); // round first, so it's never "5 ft 12 in"
  return { feet: Math.floor(total / 12), inches: total % 12 };
}
