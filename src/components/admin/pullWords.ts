/**
 * What people can do with a place in a plan, in words. The ones with a
 * `total` are counted. A plain file: a server page and a table in the
 * browser both read it.
 */
export const DID: Record<string, { one: string; total?: string }> = {
  shown: { one: "Put in a plan", total: "Put in plans" },
  saved: { one: "Plan saved", total: "Saved" },
  shared: { one: "Plan shared", total: "Shared" },
  swapped_away: { one: "Swapped out", total: "Swapped out" },
  swapped_in: { one: "Swapped in" },
  menu_opened: { one: "Menu opened", total: "Menu opened" },
  details_opened: { one: "Details opened" },
  book_tapped: { one: "Tapped Book", total: "Tapped Book" },
  directions_tapped: { one: "Tapped Get there", total: "Tapped Get there" },
  maps_opened: { one: "Opened in Maps" },
  instagram_opened: { one: "Opened Instagram" },
  venue_viewed: { one: "Page opened", total: "Page opened" },
  dish_added: { one: "Dish added" },
  dish_removed: { one: "Dish taken off" },
};
export const COUNTED = Object.keys(DID).filter((k) => DID[k].total);
