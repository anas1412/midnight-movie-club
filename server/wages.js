export const WAGES = [[50, 1], [35, 2], [15, 3]];

export function wage() {
  const one = new Uint32Array(1), most = Math.floor(2 ** 32 / 100) * 100;
  do crypto.getRandomValues(one); while (one[0] >= most);
  let n = one[0] % 100;
  return WAGES.find(([chance]) => (n -= chance) < 0)[1];
}

export const drawn = (minutes) => { let sum = 0; return Array.from({ length: minutes }, () => (sum += wage())); };
