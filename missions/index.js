// Which worlds have missions, and where theirs stand. They have files of their own, not a line in the world's: the baked land depends on that one, and a mission's time must be free to change without baking it again.
const LISTS = { bhaktapur: './bhaktapur.js' };
export const missionsOf = async (world) => (LISTS[world] ? (await import(LISTS[world])).default : []);
