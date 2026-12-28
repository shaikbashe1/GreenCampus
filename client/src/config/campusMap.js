// Where each block sits on the campus plan.
//
// The plan drawing is client/public/campus/plan.webp, a schematic of the LBRCE campus seen from above,
// with north up and the main building facing the gate to the east.
//
// x and y are percentages across the drawing, so they stay correct at every size.
// To move a pin, change its x and y. To add a block, add a line with the name exactly as it appears
// under Campus setup > Places. A block with no line here still works: it is listed under the plan.

export const PLAN = {
  image: '/campus/plan.webp',
  // The drawing's own shape, used to reserve the right space while it loads.
  aspect: 1326 / 824,
  alt: 'Plan of the campus seen from above, with the main building in the middle and the gate to the east.',
}

export const SITES = {
  'CSE Block': { x: 52.5, y: 64.7, label: 'CSE' },
  'EEE Block': { x: 41.4, y: 62.4, label: 'EEE' },
  'Mechanical Block': { x: 28.6, y: 57.4, label: 'Mechanical' },
  'Civil Block': { x: 32.4, y: 66.4, label: 'Civil' },
  'IT Block': { x: 35.1, y: 33.8, label: 'IT' },
  'ECE Block': { x: 43.4, y: 36.2, label: 'ECE' },
  Library: { x: 54.8, y: 58.0, label: 'Library' },
  Canteen: { x: 36.4, y: 48.2, label: 'Canteen' },
  Grounds: { x: 72.6, y: 67.5, label: 'Grounds' },
  Parking: { x: 24.6, y: 39.4, label: 'Parking' },
}

// Summed priority of the open issues at which a block moves to the next colour.
export const PRIORITY_STEPS = [3, 8, 16]
