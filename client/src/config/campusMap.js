// The campus map is a simple plan, not a scale drawing.
//
// It has two arrangements: `wide` for tablets and computers, and `phone` for narrow screens.
// Both are 24 columns wide. Every block has a position { x, y, w, h } in each arrangement:
//   x, y   column and row of its top-left corner, counted from 1
//   w, h   how many columns wide and how many rows tall it is
//
// To move a block, change x and y. To resize it, change w and h. Keep x + w at 25 or less, and leave an
// empty row or column between neighbours so the paths stay visible.
//
// The name on the left must match the block name under Campus setup > Places exactly.
// `label` is the short name on the tile. `shape` is optional: "ground" or "parking" adds a plan drawing.
// A block that is not listed here still shows up, in its own row under the plan.

export const COLUMNS = 24
export const ROWS = { wide: 14, phone: 24 }

export const BLOCKS = {
  'CSE Block': { label: 'CSE', wide: { x: 1, y: 1, w: 6, h: 6 }, phone: { x: 1, y: 1, w: 11, h: 5 } },
  'IT Block': { label: 'IT', wide: { x: 8, y: 1, w: 4, h: 4 }, phone: { x: 14, y: 1, w: 11, h: 4 } },
  Library: { label: 'Library', wide: { x: 13, y: 1, w: 5, h: 3 }, phone: { x: 14, y: 6, w: 11, h: 4 } },
  Canteen: { label: 'Canteen', wide: { x: 13, y: 5, w: 5, h: 2 }, phone: { x: 1, y: 16, w: 9, h: 4 } },
  Grounds: { label: 'Grounds', shape: 'ground', wide: { x: 19, y: 1, w: 6, h: 6 }, phone: { x: 11, y: 16, w: 14, h: 4 } },
  'ECE Block': { label: 'ECE', wide: { x: 1, y: 8, w: 5, h: 3 }, phone: { x: 1, y: 7, w: 11, h: 3 } },
  'Mechanical Block': { label: 'Mechanical', wide: { x: 7, y: 8, w: 5, h: 4 }, phone: { x: 9, y: 11, w: 8, h: 4 } },
  'EEE Block': { label: 'EEE', wide: { x: 1, y: 12, w: 5, h: 3 }, phone: { x: 1, y: 11, w: 7, h: 4 } },
  'Civil Block': { label: 'Civil', wide: { x: 7, y: 13, w: 5, h: 2 }, phone: { x: 18, y: 11, w: 7, h: 4 } },
  'Girls hostel': { label: 'Girls hostel', wide: { x: 13, y: 8, w: 5, h: 4 }, phone: { x: 1, y: 21, w: 8, h: 4 } },
  'Boys hostel': { label: 'Boys hostel', wide: { x: 19, y: 8, w: 6, h: 3 }, phone: { x: 10, y: 21, w: 8, h: 4 } },
  Parking: { label: 'Parking', shape: 'parking', wide: { x: 19, y: 12, w: 6, h: 3 }, phone: { x: 19, y: 21, w: 6, h: 4 } },
}

// Walkways between the blocks. Decoration only.
export const PATHS = {
  wide: [
    { x: 1, y: 7, w: 24, h: 1 },
    { x: 12, y: 1, w: 1, h: 14 },
    { x: 18, y: 7, w: 1, h: 8 },
  ],
  phone: [
    { x: 1, y: 10, w: 24, h: 1 },
    { x: 12, y: 1, w: 2, h: 10 },
    { x: 1, y: 15, w: 24, h: 1 },
    { x: 1, y: 20, w: 24, h: 1 },
  ],
}

// Trees on open ground. Decoration only.
export const TREES = {
  wide: [
    { x: 7, y: 2 },
    { x: 7, y: 4 },
    { x: 8, y: 6 },
    { x: 9, y: 6 },
    { x: 10, y: 6 },
    { x: 6, y: 9 },
    { x: 6, y: 13 },
    { x: 13, y: 13 },
    { x: 14, y: 14 },
    { x: 15, y: 13 },
    { x: 16, y: 14 },
    { x: 18, y: 2 },
    { x: 18, y: 5 },
  ],
  phone: [
    { x: 3, y: 6 },
    { x: 8, y: 6 },
    { x: 17, y: 5 },
    { x: 22, y: 5 },
  ],
}

// Where the summed priority of a block's open issues moves up to the next colour step.
export const PRIORITY_STEPS = [5, 12, 24]
