import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, lockSetup, move, viewFor, movesFor } from './game.js';

const sq = n => n.charCodeAt(0) - 97 + (n[1] - 1) * 8;
const start = (w, b) => {
  const g = newGame();
  lockSetup(g, 'w', w?.map(sq) ?? null);
  lockSetup(g, 'b', b?.map(sq) ?? null);
  return g;
};
const play = (g, ...ms) => ms.forEach(m => move(g, g.turn, sq(m.slice(0, 2)), sq(m.slice(2, 4)), m[4]));

test('standard setup has 20 opening moves', () => {
  assert.equal(Object.values(movesFor(start(), 'w')).flat().length, 20);
});

test('opponent view is identical whether or not a swap happened', () => {
  const plain = viewFor(start(), 'b');
  const pairs = [];
  for (let a = 0; a < 16; a++) for (let b = a + 1; b < 16; b++) pairs.push([a, b]);
  for (const pair of pairs) {
    const g = newGame();
    if (g.board[pair[0]].t === g.board[pair[1]].t) { assert.throws(() => lockSetup(g, 'w', pair)); continue; }
    lockSetup(g, 'w', pair);
    lockSetup(g, 'b', null);
    assert.deepEqual(viewFor(g, 'b'), plain);
  }
});

test('disguise survives a plausible move and breaks on an impossible one', () => {
  const g = start(['d1', 'e2']); // queen on e2 dressed as a pawn
  play(g, 'e2e4', 'a7a6');
  assert.equal(viewFor(g, 'b').board[sq('e4')].t, 'p');
  assert.equal(viewFor(g, 'b').log[0].t, 'p');
  play(g, 'e4h4');
  assert.equal(viewFor(g, 'b').board[sq('h4')].t, 'q');
  assert.equal(viewFor(g, 'b').log[2].exposed, 'p');
});

test('fake pawn can be taken en passant', () => {
  const g = start(['d1', 'e2'], null);
  play(g, 'a2a3', 'd7d5', 'a3a4', 'd5d4', 'e2e4', 'd4e3');
  assert.equal(g.board[sq('e4')], null);
  assert.deepEqual(g.log.at(-1).taken, { t: 'q', look: 'p' });
});

test('taking the decoy king does not win, taking the real one does', () => {
  const g = start(null, ['e8', 'd8']); // real king on d8
  play(g, 'e2e4', 'f7f6', 'd1h5', 'a7a6', 'h5e8');
  assert.equal(g.phase, 'play');
  play(g, 'a6a5', 'e8d8');
  assert.equal(g.winner, 'w');
  assert.equal(g.reason, 'king');
});

test('a hidden attacker gives no danger warning, a visible one does', () => {
  const hidden = start(['d1', 'e2']);
  play(hidden, 'e2e4', 'e7e5', 'a2a3', 'd7d6', 'a3a4', 'd6d5', 'e4d5', 'a7a6');
  assert.equal(viewFor(hidden, 'b').board[sq('d5')].t, 'p'); // took like a pawn
  play(hidden, 'd5d6', 'a6a5', 'd6e6'); // sideways: exposed
  assert.equal(viewFor(hidden, 'b').danger, sq('e8'));
  const quiet = start(['d1', 'e2']);
  play(quiet, 'e2e4', 'f7f5', 'e4f5', 'e7e5', 'f5e6'); // looks like en passant square, but queen did not capture
  assert.equal(viewFor(quiet, 'b').board[sq('e6')].t, 'q');
  assert.ok(quiet.board[sq('e5')]);
  const silent = start(['d1', 'e2']);
  play(silent, 'e2e4', 'd7d5', 'e4d5', 'e7e6', 'd5e6');
  assert.equal(viewFor(silent, 'b').board[sq('e6')].t, 'p');
  assert.equal(viewFor(silent, 'b').danger, null);
});

test('castling needs the real king and rook at home', () => {
  const line = ['g1f3', 'a7a6', 'g2g3', 'a6a5', 'f1g2', 'a5a4', 'e1g1'];
  const g = start();
  play(g, ...line);
  assert.equal(g.board[sq('f1')].t, 'r');
  assert.throws(() => play(start(['h1', 'a2']), ...line));
});

test('promotion exposes a disguised pawn', () => {
  const g = start(['b1', 'a2']); // pawn on b1 dressed as a knight
  g.board.fill(null, 8, 64);
  g.board[sq('h8')] = { c: 'b', t: 'k', look: 'k', moved: true };
  g.board[sq('b7')] = g.board[sq('b1')];
  g.board[sq('b1')] = null;
  play(g, 'b7b8r');
  assert.equal(viewFor(g, 'b').board[sq('b8')].t, 'r');
});

test('random games never leak a hidden type', () => {
  for (let n = 0; n < 200; n++) {
    const g = start([['d1', 'e2'], ['e1', 'a2'], ['b1', 'h1']][n % 3], [['d8', 'c7'], ['e8', 'b8'], ['a8', 'g7']][n % 3]);
    for (let i = 0; i < 300 && g.phase === 'play'; i++) {
      const all = Object.entries(movesFor(g, g.turn)).flatMap(([f, ts]) => ts.map(t => [+f, t]));
      move(g, g.turn, ...all[Math.floor(Math.random() * all.length)]);
      if (g.phase !== 'play') break;
      for (const c of ['w', 'b']) {
        viewFor(g, c).board.forEach((p, s) => { if (p && p.c !== c) assert.equal(p.t, g.board[s].look); });
      }
    }
  }
});
