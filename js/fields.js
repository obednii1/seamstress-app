// Measurement fields. These lists are a first guess: replace them with the
// names the seamstress really uses (from her notebook).
export const KINDS = {
  dress:    { label: 'Dress',    fields: ['Bust', 'Waist', 'Hip', 'Shoulder', 'Sleeve length', 'Dress length'] },
  skirt:    { label: 'Skirt',    fields: ['Waist', 'Hip', 'Skirt length'] },
  top:      { label: 'Top',      fields: ['Bust', 'Waist', 'Shoulder', 'Sleeve length', 'Top length'] },
  trousers: { label: 'Trousers', fields: ['Waist', 'Hip', 'Thigh', 'Inseam', 'Trouser length'] },
  shirt:    { label: 'Shirt',    fields: ['Neck', 'Chest', 'Waist', 'Shoulder', 'Sleeve length', 'Shirt length'] },
  jacket:   { label: 'Jacket',   fields: ['Chest', 'Waist', 'Shoulder', 'Sleeve length', 'Jacket length'] }
};

export const GROUPS = {
  female: { label: 'Women’s', kinds: ['dress', 'skirt', 'top', 'trousers'] },
  male:   { label: 'Men’s',   kinds: ['shirt', 'trousers', 'jacket'] },
  all:    { label: 'All',     kinds: Object.keys(KINDS) }
};

// Gender picks which list shows first. "other" or unset shows everything.
export function groupFor(gender) {
  return gender === 'female' || gender === 'male' ? gender : 'all';
}

// Quick-pick garment names for a new order. A first guess too; she can always type her own.
export const GARMENTS = {
  female: ['Dress', 'Kaba and slit', 'Skirt', 'Blouse', 'Trousers', 'Two-piece'],
  male:   ['Shirt', 'Trousers', 'Jacket', 'Suit', 'Kaftan', 'Batakari'],
  all:    ['Dress', 'Kaba and slit', 'Skirt', 'Blouse', 'Shirt', 'Trousers', 'Jacket', 'Suit']
};

// Plausible ranges in inches, used only to warn about typing slips (never to block).
const RANGES = {
  'Bust': [22, 70], 'Chest': [22, 70], 'Waist': [18, 70], 'Hip': [24, 75], 'Shoulder': [10, 28],
  'Sleeve length': [8, 40], 'Neck': [10, 24], 'Thigh': [12, 40], 'Inseam': [18, 45],
  'Dress length': [20, 70], 'Skirt length': [10, 50], 'Top length': [12, 40],
  'Shirt length': [20, 45], 'Jacket length': [20, 45], 'Trouser length': [25, 55]
};

// Returns a short message when a value looks like a slip, else ''.
export function unusual(field, value, unit) {
  const r = RANGES[field];
  if (!r) return '';
  const inches = unit === 'cm' ? value / 2.54 : value;
  if (inches < r[0]) return field + ' ' + value + ' looks too small';
  if (inches > r[1]) return field + ' ' + value + ' looks too big';
  return '';
}
