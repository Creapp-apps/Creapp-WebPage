import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canDock, clampTermWidth, defaultTermWidth, TERM_MIN } from './terminalDock.ts';

test('defaultTermWidth: 42 % con tope 560 y piso 320', () => {
  assert.equal(defaultTermWidth(1000), 420);
  assert.equal(defaultTermWidth(2000), 560);
  assert.equal(defaultTermWidth(500), TERM_MIN);
});
test('clampTermWidth: respeta mínimo, 70 % de la ventana y valores inválidos', () => {
  assert.equal(clampTermWidth(100, 1600), TERM_MIN);
  assert.equal(clampTermWidth(5000, 1600), 1000);
  assert.equal(clampTermWidth(5000, 1200), 840);
  assert.equal(clampTermWidth(600, 1600), 600);
  assert.equal(clampTermWidth(NaN, 1600), defaultTermWidth(1600));
});
test('canDock: solo en ventanas anchas', () => {
  assert.equal(canDock(1440), true);
  assert.equal(canDock(900), false);
});
