// One online game: secret swaps, moves, clocks and endings. Sides are 1 (White) and -1 (Black).
import { canSwap, HOME, legal, replay, sight, who } from './engine.js';

export class GameError extends Error {}
export const CLOCKS = [0, 1, 3, 10]; // minutes each, 0 is no limit

export function newGame(tc = 0) {
  return {
    tc, sw: null, sb: null, locked: { 1: false, '-1': false }, moves: [],
    clock: [tc * 6e4, tc * 6e4], since: 0, flag: 0, over: null, draw: 0, now: null,
  };
}

const refresh = g => { g.now = replay({ ...g, play: true }); };
const live = g => !!g.now && !g.now.end;
function mustBeLive(g) {
  tick(g);
  if (!live(g)) throw new GameError('The game is not in progress.');
}

// Like the artifact, clocks start after the first move.
const running = g => g.tc > 0 && live(g) && g.moves.length > 0;

// Charges the side to move for the time used. True if that ended the game.
export function tick(g, now = Date.now()) {
  if (!running(g)) return false;
  const i = g.now.S.t > 0 ? 0 : 1;
  g.clock[i] = Math.max(0, g.clock[i] - (now - g.since));
  g.since = now;
  if (g.clock[i] > 0) return false;
  g.flag = g.now.S.t;
  refresh(g);
  return true;
}
export const timeLeft = g => (running(g) ? g.clock[g.now.S.t > 0 ? 0 : 1] - (Date.now() - g.since) : null);

export function lockSetup(g, side, swap) {
  if (g.now) throw new GameError('The game has already started.');
  if (g.locked[side]) throw new GameError('You are already locked in.');
  if (swap != null) {
    const ok = Array.isArray(swap) && swap.length === 2 &&
      swap.every(s => Number.isInteger(s) && s >= 0 && s < 64 && HOME[s] * side > 0) && canSwap(...swap);
    if (!ok) throw new GameError('Pick two different kinds of your own pieces.');
    g[side > 0 ? 'sw' : 'sb'] = [...swap];
  }
  g.locked[side] = true;
  if (g.locked[1] && g.locked[-1]) refresh(g);
}

export function move(g, side, m) {
  mustBeLive(g);
  if (g.now.S.t !== side) throw new GameError('It is not your turn.');
  if (!legal(g.now.S).includes(m)) throw new GameError('That move is not allowed.');
  g.moves.push(m);
  g.since = Date.now();
  if (g.draw === -side) g.draw = 0; // moving on declines an offer
  refresh(g);
}

export function resign(g, side) {
  mustBeLive(g);
  g.over = { win: -side, why: `${who(side)} resigned` };
  refresh(g);
}

export function offerDraw(g, side) {
  mustBeLive(g);
  if (g.draw === -side) {
    g.over = { win: 0, why: 'You both agreed' };
    refresh(g);
  } else g.draw = side;
}

// Everything `side` is allowed to know. This is the only game state sent to a player.
export function viewFor(g, side) {
  tick(g);
  const R = g.now;
  const own = side > 0 ? 'sw' : 'sb';
  const mayKnow = (key, t) => (key === own || R?.open[t] ? g[key] : null);
  const base = {
    me: side, tc: g.tc, phase: R ? 'play' : 'swap', clock: [...g.clock], draw: live(g) ? g.draw : 0,
    locked: g.locked[side], theirs: g.locked[-side], sw: mayKnow('sw', 1), sb: mayKnow('sb', -1), v: null,
  };
  if (!R) return base;
  const { view, mk, log, legal: moves, chk, ck, sly } = sight(R, side);
  base.v = {
    eye: side, view: [...view], mk: [...mk], log, legal: moves, chk, ck, sly,
    t: R.S.t, first: R.first, end: R.end, off: R.off, took: R.took, mine: !!R.hid[side],
    // Squares only: the promotion bits would expose a disguised pawn.
    n: g.moves.length, last: g.moves.length ? g.moves.at(-1) & 4095 : null,
  };
  return base;
}
