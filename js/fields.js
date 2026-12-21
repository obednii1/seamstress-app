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
