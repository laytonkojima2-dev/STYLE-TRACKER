export const clothingTypes = [
  { label: 'T-Shirts', category: 'Tops', pattern: /\b(?:t[ -]?shirts?|tees?)\b/i },
  { label: 'Shirts', category: 'Tops', pattern: /\b(?:shirts?|blouses?|polos?|button[ -](?:ups?|downs?))\b/i },
  { label: 'Sweaters', category: 'Tops', pattern: /\b(?:sweaters?|cardigans?|pullovers?|jumpers?|turtlenecks?)\b/i },
  { label: 'Hoodies & Sweatshirts', category: 'Tops', pattern: /\b(?:hoodies?|sweatshirts?|crewnecks?)\b/i },
  { label: 'Tops', category: 'Tops' },
  { label: 'Jeans', category: 'Bottoms', pattern: /\bjeans?\b/i },
  { label: 'Pants', category: 'Bottoms', pattern: /\b(?:pants?|trousers?|leggings?|joggers?)\b/i },
  { label: 'Shorts', category: 'Bottoms', pattern: /\bshorts\b/i },
  { label: 'Skirts', category: 'Bottoms', pattern: /\bskirts?\b/i },
  { label: 'Bottoms', category: 'Bottoms' },
  { label: 'Dresses', category: 'Dresses', pattern: /\b(?:dress(?:es)?|gowns?)\b(?![ -](?:shoes?|shirts?))/i },
  { label: 'Jackets & Coats', category: 'Outerwear', pattern: /\b(?:jackets?|coats?|blazers?|parkas?)\b/i },
  { label: 'Outerwear', category: 'Outerwear' },
  { label: 'Shoes', category: 'Shoes', pattern: /\b(?:shoes?|sneakers?|boots?|sandals?|heels?|loafers?)\b/i },
  { label: 'Accessories', category: 'Accessories', pattern: /\b(?:scarves|scarfs?|bags?|belts?|hats?|jewel(?:ry|lery)|earrings?|necklaces?)\b/i },
];

function matchingType(name, category) {
  return clothingTypes.find((type) => (!category || type.category === category) && type.pattern?.test(name))?.label;
}

export function typeForName(name) {
  return matchingType(name) ?? 'Tops';
}

export function clothingType(item) {
  const savedType = clothingTypes.find((type) => type.label === item.clothing_type && type.category === item.type);
  return savedType?.label ?? matchingType(item.name, item.type) ?? matchingType(item.name) ?? item.type;
}

export function groupClothing(items) {
  const itemsByType = new Map();
  for (const item of items) {
    const type = clothingType(item);
    if (!itemsByType.has(type)) itemsByType.set(type, []);
    itemsByType.get(type).push(item);
  }

  return clothingTypes.flatMap(({ label }) => itemsByType.has(label) ? [{ label, items: itemsByType.get(label) }] : []);
}
