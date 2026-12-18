import test from 'node:test';
import assert from 'node:assert/strict';
import { practice, resolve, chooseMove } from './src/computer.js';
test('solo attack, guard, knockout and replay', () => {
  const start = practice(null, () => 0.7);
  assert.equal(start.move, 1);
  const first = resolve(start, 2, () => 0.7);
  assert.equal(first.human.health, 21);
  assert.equal(first.human.mana, 13);
  assert.equal(first.cpu.mana, 7);
  assert.equal(first.cpu.health, 25);
  const lethal = resolve({ ...first, cpu: { ...first.cpu, health: 1 } }, 1);
  assert.equal(lethal.result, 'Victory');
  assert.equal(resolve(lethal, 1), lethal);
  assert.equal(practice().human.health, 25);
  assert.equal(resolve({ ...start, human: { ...start.human, health: 1 } }, 2).result, 'Defeat');
});
test('neither fighter can attack without mana', () => {
  const start = practice();
  assert.equal(chooseMove({ ...start.cpu, mana: 2 }, start.human, Math.random), 2);
  assert.throws(() => resolve({ ...start, human: { ...start.human, mana: 1 } }, 1), /mana/);
});
