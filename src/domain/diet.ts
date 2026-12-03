export const DIETS = {
  omnivore: 'Omnivore',
  vegetarian: 'Vegetarian',
  vegan: 'Vegan',
  pescetarian: 'Pescatarian',
} as const

export const INTOLERANCES = {
  dairy: 'Lactose',
  gluten: 'Gluten',
  peanut: 'Peanuts',
  egg: 'Eggs',
  grain: 'Grains',
  seafood: 'Seafood',
  sesame: 'Sesame',
  shellfish: 'Shellfish',
  soy: 'Soy',
  sulfite: 'Sulfites',
  treenut: 'Tree nuts',
  wheat: 'Wheat',
} as const

export const RESTRICTIONS = {
  pork: 'Pork',
  sugar: 'Sugar',
  beef: 'Beef',
  alcohol: 'Alcohol',
} as const

export type Diet = keyof typeof DIETS
export type Intolerance = keyof typeof INTOLERANCES
export type Restriction = keyof typeof RESTRICTIONS
