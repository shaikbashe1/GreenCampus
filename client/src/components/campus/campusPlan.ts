// LBRCE's published Google Maps iframe and arrival point (https://www.lbrce.ac.in/).
// Only the campus destination is georeferenced. The issue layer uses artwork coordinates.
export const googleEmbed =
  "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3820.5542887914007!2d80.63260511434504!3d16.74907662530932!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3a35dcd4e3536a51%3A0x2c2b18ea19cc6cfb!2sLakireddy%20Bali%20Reddy%20College%20of%20Engineering!5e1!3m2!1sen!2sin!4v1627914001821!5m2!1sen!2sin";
export const campusDirections =
  "https://www.google.com/maps/dir/?api=1&destination=16.749295,80.634947";
export const googlePlace = "https://goo.gl/maps/KaKQ6idLmvXX9v2a7";

// Satellite-view pixels to campus-plan.svg units. North is up; the main building faces east.
// scripts/draw-plan.py uses the same conversion.
export const toPlan = ([x, y]: [number, number]): [number, number] => [
  (x - 730) * 1.5 + 500,
  (y - 430) * 1.5 + 220,
];
type Place = { label: string; names: string[]; keywords: string; px: [number, number]; approx?: boolean };
// Department groupings follow the painted boards on Blocks I to III.
// approx marks places whose building still needs confirming by the college.
const places: Place[] = [
  { label: "Main building", px: [787, 432], names: ["Admin Block"], keywords: "administration office dome" },
  { label: "Library", px: [772, 474], names: ["Library"], keywords: "central library books", approx: true },
  { label: "Gymnasium", px: [782, 402], names: ["Gymnasium"], keywords: "gym fitness bank atm" },
  { label: "Block I", px: [752, 511], names: ["CSE Block", "AI & ML Block"], keywords: "computer science machine learning" },
  { label: "Block II", px: [654, 498], names: ["EEE Block", "AI & DS Block"], keywords: "triple e electrical electronics data science" },
  { label: "Block III", px: [566, 487], names: ["Mechanical", "Civil Block", "Aerospace Block"], keywords: "mechanical civil aerospace engineering" },
  { label: "Laboratories", px: [470, 408], names: ["Laboratories"], keywords: "machine tools workshop drawing ciie innovation" },
  { label: "ECE Block", px: [672, 354], names: ["ECE Block"], keywords: "electronics communication", approx: true },
  { label: "IT Block", px: [598, 341], names: ["IT Block"], keywords: "information technology", approx: true },
  { label: "Canteen", px: [610, 420], names: ["Canteen"], keywords: "food cafeteria", approx: true },
  { label: "Sports Ground", px: [930, 526], names: ["Sports Ground"], keywords: "field cricket football basketball" },
  { label: "Parking & grounds", px: [505, 372], names: ["Common grounds"], keywords: "bus car bike parking trees road" },
];
export const sites = places.map(({ px, ...p }) => ({ ...p, x: toPlan(px)[0], y: toPlan(px)[1] }));
export type Site = (typeof sites)[number];
export function siteFor(block: string) {
  return sites.find((site) => site.names.includes(block));
}
export function normalize(text: string) {
  return text.toLowerCase().replace(/[^a-z0-9]/g, "");
}
