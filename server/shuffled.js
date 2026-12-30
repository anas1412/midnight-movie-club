export function shuffled() {
  const cards = Array.from({ length: 52 }, (_, i) => i), one = new Uint32Array(1);
  for (let i = 51; i > 0; i--) {
    const most = Math.floor(2 ** 32 / (i + 1)) * (i + 1);
    do crypto.getRandomValues(one); while (one[0] >= most);
    const j = one[0] % (i + 1);
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}
