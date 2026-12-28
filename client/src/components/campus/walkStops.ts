import { toPlan } from "./campusPlan";
// Stops use pixel positions read from satellite view; toPlan maps them onto campus-plan.svg.
// Heading is degrees clockwise from north. A pano is one turning video joined into a level panorama.
export type Exit = { to: string; label: string; dir: "ahead" | "left" | "right" | "back" };
export type Stop = {
  id: string;
  name: string;
  sign?: string[];
  note: string;
  block: string;
  at: [number, number];
  heading: number;
  // Degrees. heading is where yaw 0 points; look is the first view; tilt limits looking up and down.
  pano?: { span: [number, number]; rise: [number, number]; look: [number, number]; fov: number; tilt?: [number, number]; pan?: [number, number] };
  // at: vanishing point as a fraction of the photo. Distances are rough metres.
  depth?: { at: [number, number]; far: number; left?: number; right?: number; top?: number; step: number };
  // Official Google Street View embed, for the public road outside the gate.
  embed?: string;
  look?: number;
  approx?: boolean;
  exits: Exit[];
};
const ahead = (to: string, label: string): Exit => ({ to, label, dir: "ahead" });
const back = (to: string, label: string): Exit => ({ to, label, dir: "back" });
const left = (to: string, label: string): Exit => ({ to, label, dir: "left" });
const right = (to: string, label: string): Exit => ({ to, label, dir: "right" });
type Raw = Omit<Stop, "at"> & { px: [number, number] };
const raw: Raw[] = [
  {
    id: "gate", name: "College gate", block: "Common grounds", px: [1040, 497], heading: 285,
    note: "Google Street View on the public road, July 2022.",
    embed:
      "https://www.google.com/maps/embed?pb=!4v1!6m8!1m7!1s-GXClM6c-WUCs0ZGlJD-ZQ!2m2!1d16.7487063!2d80.6372864!3f285!4f2!5f0.8",
    exits: [ahead("steps", "Enter the campus")],
  },
  {
    id: "steps", name: "Main entrance steps", block: "Admin Block", px: [808, 446], heading: 90,
    note: "The front lawn, with the college gates straight ahead.",
    pano: { span: [-133.6, 139.5], rise: [-31.5, 41.9], look: [0, 1], fov: 52 },
    exits: [ahead("gate", "College gate"), left("north-road", "North road"), right("corner", "Block I side"), back("rotunda", "Rotunda")],
  },
  {
    id: "rotunda", name: "Rotunda staircase", block: "Admin Block", px: [790, 446], heading: 200,
    note: "The hall under the dome, seen from the stairs.",
    pano: { span: [-26.0, 145.6], rise: [-59.1, 43.6], look: [48, -20], fov: 50, tilt: [-32, -17] },
    exits: [ahead("dome", "Under the dome"), right("corridor", "Data Science Lab"), back("steps", "Front steps")],
  },
  {
    id: "dome", name: "Under the dome", block: "Admin Block", px: [787, 444], heading: 270,
    note: "Look up at the gilded ceiling.",
    pano: { span: [-180, 180], rise: [-11.6, 88.0], look: [0, 60], fov: 46, tilt: [40, 66], pan: [-6, 14] },
    exits: [right("corridor", "Data Science Lab"), back("rotunda", "Staircase")],
  },
  {
    id: "corridor", name: "Data Science Lab corridor", block: "Admin Block", px: [788, 470], heading: 180,
    sign: ["Data Science Lab"], note: "Inside the main building.", look: 50, depth: { at: [0.62, 0.6], far: 14, left: 1.4, right: 1.3, top: 1.6, step: 2.2 }, approx: true,
    exits: [back("rotunda", "Staircase")],
  },
  {
    id: "north-road", name: "North road", block: "Admin Block", px: [815, 390], heading: 278,
    note: "Main building on the left, new construction on the right.",
    pano: { span: [-24.0, 78.0], rise: [-26.3, 54.4], look: [6, 6], fov: 50 },
    exits: [ahead("bank", "Bank and gymnasium"), back("steps", "Front steps")],
  },
  {
    id: "bank", name: "Bank and gymnasium", block: "Gymnasium", px: [787, 387], heading: 278,
    sign: ["Central Bank of India", "Gymnasium"], note: "On the ground floor of the main building.",
    pano: { span: [-138.1, 50.7], rise: [-43.2, 44.5], look: [-62, 0], fov: 48, tilt: [-14, 3] },
    exits: [ahead("trees", "Tree parking"), back("north-road", "North road")],
  },
  {
    id: "trees", name: "Tree parking", block: "Common grounds", px: [682, 374], heading: 250,
    note: "Two-wheeler parking under the neem trees.", look: 66, depth: { at: [0.5, 0.595], far: 26, left: 7, right: 4, top: 7, step: 3 }, approx: true,
    exits: [ahead("car-shed", "Car shed"), back("bank", "Bank and gymnasium")],
  },
  {
    id: "car-shed", name: "Car shed", block: "Common grounds", px: [560, 358], heading: 278,
    note: "Covered car parking beside the avenue.", look: 62, depth: { at: [0.42, 0.605], far: 34, left: 4, right: 2.2, top: 3.4, step: 3.2 }, approx: true,
    exits: [ahead("bus-bay", "Bus bay"), back("trees", "Tree parking")],
  },
  {
    id: "bus-bay", name: "Bus bay", block: "Common grounds", px: [491, 352], heading: 184,
    note: "College buses on the left, laboratories on the right.", look: 66, depth: { at: [0.62, 0.625], far: 40, left: 5, right: 4, top: 6, step: 3.5 },
    exits: [ahead("machines-lab", "Laboratories"), back("car-shed", "Car shed")],
  },
  {
    id: "machines-lab", name: "Mechanics of Machines Lab", block: "Laboratories", px: [489, 372], heading: 274,
    sign: ["Mechanics of Machines Lab"], note: "ME, CE, ASE laboratories and CIIE start here.", look: 62, depth: { at: [0.5, 0.62], far: 11, step: 3.2 },
    exits: [left("ciie", "Innovation centre"), right("bus-bay", "Bus bay")],
  },
  {
    id: "ciie", name: "Innovation centre", block: "Laboratories", px: [488, 390], heading: 274,
    sign: ["Centre for Innovation Incubation and Entrepreneurship"], note: "The college incubator, known as CIIE.", look: 48, depth: { at: [0.5, 0.6], far: 5.5, step: 1.6 },
    exits: [left("ipfc", "IP centre"), right("machines-lab", "Machines lab")],
  },
  {
    id: "ipfc", name: "Intellectual property centre", block: "Laboratories", px: [488, 407], heading: 274,
    sign: ["Bali Reddy Intellectual Property Facilitation Centre"], note: "Help with patents and filings.", look: 45, depth: { at: [0.5, 0.6], far: 5.5, step: 1.6 },
    exits: [left("machine-tools", "Machine Tools Lab"), right("ciie", "Innovation centre")],
  },
  {
    id: "machine-tools", name: "Machine Tools Lab", block: "Laboratories", px: [487, 424], heading: 274,
    sign: ["Machine Tools Lab"], note: "Room 7107.", look: 46, depth: { at: [0.5, 0.6], far: 4.2, step: 1.2 },
    exits: [left("drawing-hall", "Drawing hall"), right("ipfc", "IP centre")],
  },
  {
    id: "drawing-hall", name: "Drawing hall", block: "Laboratories", px: [487, 442], heading: 274,
    sign: ["Drawing Hall / Tutorials Room"], note: "Engineering drawing and tutorials.", look: 50, depth: { at: [0.5, 0.6], far: 4.4, step: 1.2 },
    exits: [left("road-block3", "Block III avenue"), right("machine-tools", "Machine Tools Lab")],
  },
  {
    id: "road-block3", name: "Block III avenue", block: "Mechanical", px: [505, 470], heading: 97,
    note: "Block III is behind the hedge on the right.", look: 58, depth: { at: [0.36, 0.555], far: 45, left: 4, right: 4.5, top: 8, step: 3.5 },
    exits: [ahead("block2", "Block II"), right("block3", "Block III"), back("drawing-hall", "Laboratories")],
  },
  {
    id: "block3", name: "Block III", block: "Mechanical", px: [566, 474], heading: 188,
    sign: ["Aerospace Engineering", "Civil Engineering Department", "Mechanical Engineering"],
    note: "Three departments, one on each floor sign.", look: 68, depth: { at: [0.5, 0.72], far: 11, step: 3 },
    exits: [left("block2", "Block II"), right("road-block3", "Avenue")],
  },
  {
    id: "block2", name: "Block II", block: "EEE Block", px: [652, 482], heading: 188,
    sign: ["Artificial Intelligence & Data Science", "Electrical & Electronics Engg."],
    note: "AI & DS above, EEE below.", look: 50, depth: { at: [0.5, 0.72], far: 11, step: 3 },
    exits: [left("road-block1", "Block I avenue"), right("block3", "Block III")],
  },
  {
    id: "road-block1", name: "Block I avenue", block: "CSE Block", px: [704, 489], heading: 98,
    note: "Block I is on the right.", look: 54, depth: { at: [0.42, 0.51], far: 45, left: 4, right: 4.5, top: 7, step: 3.5 },
    exits: [ahead("library", "Central Library"), right("block1", "Block I"), back("block2", "Block II")],
  },
  {
    id: "block1", name: "Block I", block: "CSE Block", px: [750, 496], heading: 188,
    sign: ["Computer Science & Engineering"], note: "Main entrance to the CSE department.", look: 66, depth: { at: [0.5, 0.75], far: 8, step: 2.2 },
    exits: [left("library", "Central Library"), right("road-block1", "Avenue")],
  },
  {
    id: "library", name: "Central Library", block: "Library", px: [774, 499], heading: 10,
    sign: ["Central Library"], note: "Reached by the ramp beside the bicycle stand.", look: 52, depth: { at: [0.5, 0.62], far: 10, step: 2.4 }, approx: true,
    exits: [right("corner", "No-vehicle point"), left("block1", "Block I")],
  },
  {
    id: "corner", name: "No-vehicle point", block: "Common grounds", px: [812, 503], heading: 230,
    note: "Motorbikes stop here. No noise, no pollution.", look: 62, depth: { at: [0.5, 0.65], far: 12, step: 3 }, approx: true,
    exits: [ahead("steps", "Front steps"), back("library", "Central Library")],
  },
];
export const stops: Stop[] = raw.map(({ px, ...s }) => ({ ...s, at: toPlan(px) }));
export const stopById = (id: string) => stops.find((s) => s.id === id) ?? stops[1];
export const stopForBlock = (block: string) =>
  stops.find((s) => s.sign && s.block === block) ?? stops.find((s) => s.block === block);
export const source = (s: Stop) => `/${s.pano ? "pano" : "walk"}/${s.id}.webp`;
const angles = { ahead: 0, left: -78, right: 78, back: 180 };
// Exit direction in the same degrees as the view's yaw.
export const exitYaw = (s: Stop, e: Exit) => angles[e.dir] + (s.pano || !s.depth ? 0 : centreYaw(s));
export const centreYaw = (s: Stop) =>
  s.pano ? s.pano.look[0] : s.depth ? ((0.5 - s.depth.at[0]) * (720 / 1080) * 180) / Math.PI : 0;
