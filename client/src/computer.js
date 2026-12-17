// Solo practice mirrors the Anchor rules. Pick the computer move before the human acts.
function roll(player, random) {
  const att = Math.floor(random() * 10) || 5;
  return { ...player, att, def: 10 - att };
}

export function chooseMove(cpu, human, random) {
  if (cpu.mana < 3) return 2;
  if (cpu.att >= human.health || human.mana < 3) return 1;
  const attackChance = cpu.att >= 6 ? 0.85 : cpu.mana < 6 ? 0.35 : 0.55;
  return random() < attackChance ? 1 : 2;
}

export function practice(profile, random = Math.random) {
  const fighter = (name, address) =>
    roll({ playerName: name, playerAddress: address, health: 25, mana: 10 }, random);
  const human = fighter(profile?.playerName || 'Player', profile?.playerAddress || 'Guest');
  const cpu = fighter('Computer', 'Computer');
  return { human, cpu, round: 1, move: chooseMove(cpu, human, random) };
}

export function resolve(state, choice, random = Math.random) {
  if (state.result) return state;
  const { human, cpu, move } = state;
  if (choice !== 1 && choice !== 2) throw Error('Choose attack or defense.');
  if (choice === 1 && human.mana < 3) throw Error('Defend to recover mana. Attacking costs 3.');
  function apply(player, action, opponent, otherAction) {
    const damage = otherAction === 1 ? Math.max(0, opponent.att - (action === 2 ? player.def : 0)) : 0;
    return {
      ...player,
      health: Math.max(0, player.health - damage),
      mana: player.mana + (action === 1 ? -3 : 3),
    };
  }
  const nextHuman = apply(human, choice, cpu, move);
  const nextCpu = apply(cpu, move, human, choice);
  const result = !nextCpu.health ? 'Victory' : !nextHuman.health ? 'Defeat' : null;
  const summary =
    'Computer ' +
    (move === 1 ? 'attacked' : 'defended') +
    ' · You lost ' +
    (human.health - nextHuman.health) +
    ' HP · Computer lost ' +
    (cpu.health - nextCpu.health) +
    ' HP';
  if (result) return { human: nextHuman, cpu: nextCpu, result, summary, round: state.round };
  const a = roll(nextHuman, random),
    b = roll(nextCpu, random);
  return { human: a, cpu: b, round: state.round + 1, move: chooseMove(b, a, random), summary };
}
