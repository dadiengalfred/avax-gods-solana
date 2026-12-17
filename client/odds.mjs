// Reproduces the README's game maths from the same rules as solo.rs and lib.rs.
// Exact values come from enumerating all 256 byte outcomes; win rates from Monte Carlo.
// Usage: node odds.mjs [games-per-row]
const N = Number(process.argv[2] || 200000);

// Strength roll: one uniform byte, value = byte % 10, with 0 replaced by 5.
const strength = (b) => b % 10 || 5;
const P = Array(10).fill(0);
for (let b = 0; b < 256; b++) P[strength(b)] += 1 / 256;
const mean = P.reduce((s, p, a) => s + p * a, 0);
console.log('Strength distribution (out of 256):');
for (let a = 1; a <= 9; a++) console.log(' ', a, Math.round(P[a] * 256), (P[a] * 100).toFixed(2) + '%');
console.log('E[attack] =', mean.toFixed(4), ' E[defense] =', (10 - mean).toFixed(4));

// Damage taken while defending = max(0, A_attacker - (10 - A_defender)).
let blocked = 0,
  through = 0;
for (let x = 1; x <= 9; x++)
  for (let y = 1; y <= 9; y++) {
    const p = P[x] * P[y],
      d = Math.max(0, x + y - 10);
    through += p * d;
    if (!d) blocked += p;
  }
console.log('Defending: P(no damage) =', (blocked * 100).toFixed(2) + '%', ' E[damage] =', through.toFixed(4));

// CPU attack chance: attack when byte * 100 < odds * 256.
for (const odds of [85, 55, 35]) {
  let n = 0;
  for (let b = 0; b < 256; b++) if (b * 100 < odds * 256) n++;
  console.log('CPU odds', odds, '->', n + '/256 =', ((n / 256) * 100).toFixed(2) + '%');
}

// VRF rarity from the last byte, art from the first byte below 240 among the other 31.
console.log('Rarity: Legendary 13/256 =', ((13 / 256) * 100).toFixed(2) + '%, Rare 51/256 =', ((51 / 256) * 100).toFixed(2) + '%, Common 192/256 =', ((192 / 256) * 100).toFixed(2) + '%');
console.log('Art fallback probability (all 31 bytes >= 240) =', (16 / 256) ** 31);
console.log('Expected bonus HP of a fresh card =', ((192 * 3 + 51 * 6 + 13 * 10) / 256).toFixed(4));

// Monte Carlo of a computer match. Player plays the same heuristic as the integration tests.
const byte = () => (Math.random() * 256) | 0;
function match(bonus) {
  const hp = [25 + bonus, 25],
    mana = [10, 10];
  let att = [strength(byte()), strength(byte())];
  for (let round = 1; round <= 300; round++) {
    const me =
      mana[0] >= 3 && (att[0] >= 4 || mana[1] < 3 || att[0] >= hp[1]) ? 1 : 2;
    const odds = att[1] >= 6 ? 85 : mana[1] < 6 ? 35 : 55;
    const cpu =
      mana[1] < 3 ? 2 : att[1] >= hp[0] || mana[0] < 3 || byte() * 100 < odds * 256 ? 1 : 2;
    const moves = [me, cpu];
    for (let i = 0; i < 2; i++) {
      const shield = moves[i] === 2 ? 10 - att[i] : 0;
      if (moves[1 - i] === 1) hp[i] = Math.max(0, hp[i] - Math.max(0, att[1 - i] - shield));
      mana[i] += moves[i] === 1 ? -3 : 3;
    }
    // Simultaneous knockout goes to the player, as in solo.rs.
    if (hp[1] === 0) return [1, round];
    if (hp[0] === 0) return [0, round];
    att = [strength(byte()), strength(byte())];
  }
  return [0.5, 300];
}
console.log('\n| Equipped card | Starting HP | Win rate | Avg rounds |');
console.log('|---|---|---|---|');
for (const [name, bonus] of [['None', 0], ['Common', 3], ['Rare', 6], ['Legendary', 10]]) {
  let wins = 0,
    rounds = 0;
  for (let i = 0; i < N; i++) {
    const [w, r] = match(bonus);
    wins += w;
    rounds += r;
  }
  console.log(`| ${name} | ${25 + bonus} | ${((wins / N) * 100).toFixed(1)}% | ${(rounds / N).toFixed(1)} |`);
}
