import test from 'node:test';
import assert from 'node:assert/strict';
import { HOME, canSwap, legal } from './engine.js';
import { newGame, lockSetup, move, viewFor, resign, offerDraw, tick } from './game.js';

const sq = n => n.charCodeAt(0) - 97 + (8 - n[1]) * 8;
const start = (w, b, tc) => {
  const g = newGame(tc);
  lockSetup(g, 1, w?.map(sq) ?? null);
  lockSetup(g, -1, b?.map(sq) ?? null);
  return g;
};
const play = (g, ...ms) => ms.forEach(m => move(g, g.now.S.t, sq(m.slice(0, 2)) | sq(m.slice(2, 4)) << 6));
const secret = v => ({ ...v, clock: 0 });

test('standard setup has 20 opening moves', () => {
  assert.equal(viewFor(start(), 1).v.legal.length, 20);
});

test('before and at the start, a swap changes nothing the opponent can see', () => {
  const plain = secret(viewFor(start(), -1));
  let checked = 0;
  for (let a = 48; a < 64; a++) for (let z = a + 1; z < 64; z++) {
    const g = newGame();
    if (!canSwap(a, z)) { assert.throws(() => lockSetup(g, 1, [a, z])); continue; }
    lockSetup(g, 1, [a, z]);
    assert.equal(viewFor(g, -1).sw, null);
    lockSetup(g, -1, null);
    const v = secret(viewFor(g, -1));
    assert.deepEqual(v, plain);
    checked++;
  }
  assert.ok(checked > 60);
});

test('a disguise survives odd moves and drops for both pieces on capture', () => {
  const g = start(['d1', 'e2']); // queen dressed as a pawn on e2
  play(g, 'e2a6');
  let v = viewFor(g, -1);
  assert.equal(v.v.view[sq('a6')], 1);
  assert.equal(v.v.log[0], 'a6');
  assert.equal(v.sw, null);
  play(g, 'b7a6');
  v = viewFor(g, -1);
  assert.deepEqual(v.sw, ['d1', 'e2'].map(sq));
  assert.equal(v.v.view[sq('d1')], 1);
  assert.deepEqual(v.v.took[-1], [5]);
});

test('checkmate ends the game', () => {
  const g = start();
  play(g, 'f2f3', 'e7e5', 'g2g4', 'd8h4');
  assert.deepEqual(viewFor(g, 1).v.end, { win: -1, why: 'Checkmate' });
  assert.throws(() => play(g, 'a2a3'));
});

test('no hint of "no swap": check marker and ambiguous moves stay quiet', () => {
  const g = start();
  play(g, 'g1f3', 'a7a6', 'd2d3', 'a6a5', 'b1d2');
  assert.equal(viewFor(g, -1).v.log.at(-1), 'Nd2');
  assert.equal(viewFor(g, 1).v.log.at(-1), 'Nbd2');
  const h = start();
  play(h, 'e2e4', 'f7f6', 'd1h5');
  assert.equal(viewFor(h, -1).v.ck, sq('e8'));
  assert.equal(viewFor(h, 1).v.ck, -1);
  assert.equal(viewFor(h, 1).v.chk, true);
});

test('clocks start after the first move and end the game', () => {
  const g = start(null, null, 1);
  assert.equal(tick(g, Date.now() + 1e6), false);
  play(g, 'e2e4');
  assert.equal(tick(g, Date.now() + 30000), false);
  assert.equal(tick(g, Date.now() + 61000), true);
  assert.equal(viewFor(g, 1).v.end.win, 1);
  assert.throws(() => play(g, 'e7e5'));
});

test('resign and draw', () => {
  const g = start(); resign(g, 1);
  assert.equal(viewFor(g, 1).v.end.win, -1);
  const h = start(); offerDraw(h, 1); offerDraw(h, 1);
  assert.equal(viewFor(h, 1).v.end, null);
  offerDraw(h, -1);
  assert.equal(viewFor(h, 1).v.end.win, 0);
});

test('bad input is refused', () => {
  const g = newGame();
  for (const bad of [[1], 'ab', [48, 99], [48, 8], [0, 1], {}]) assert.throws(() => lockSetup(g, 1, bad));
  assert.throws(() => move(g, 1, 0));
  const h = start();
  for (const bad of [undefined, null, '1', -1, 1e9, NaN]) assert.throws(() => move(h, 1, bad));
});

test('random games never leak a hidden piece', () => {
  const W = [['d1', 'e2'], ['e1', 'a2'], ['b1', 'h1'], ['c1', 'd1']], B = [['d8', 'c7'], ['e8', 'b8'], ['a8', 'g7'], null];
  let hiddenSeen = 0, promos = 0;
  for (let n = 0; n < 60; n++) {
    const g = start(W[n % 4], B[(n >> 2) % 4]);
    for (let i = 0; i < 120 && !g.now.end; i++) {
      const all = legal(g.now.S);
      const m = all[Math.floor(Math.random() * all.length)];
      if (m >> 12) promos++;
      move(g, g.now.S.t, m);
      for (const me of [1, -1]) {
        const v = viewFor(g, me), them = g.now.hid[-me];
        assert.ok(v.v.last < 4096);
        if (!g.now.open[-me]) assert.equal(v[me > 0 ? 'sb' : 'sw'], null);
        if (them) { hiddenSeen++; them.at.forEach((s, j) => {
          assert.equal(v.v.view[s], them.as[j]);
          assert.ok(!v.v.mk.includes(s));
        }); }
      }
    }
  }
  assert.ok(hiddenSeen > 100);
  assert.equal(HOME.length, 64);
});
