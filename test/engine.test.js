import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    createInitialState, fromFEN, getLegalMoves, getStatus, applyMove, materialOf, positionKey, isThreefoldRepetition,
    createCustomState, piecesOf,
} from '../src/engine.js';

// Standard chess rules, where moves into check are illegal.
const STANDARD = { kingCapture: false };

// Counts leaf positions at a given depth; the standard way to validate move generation.
function perft(state, depth) {
    if (depth === 0) return 1;
    let count = 0;
    for (const move of getLegalMoves(state)) count += perft(applyMove(state, move), depth - 1);
    return count;
}

// Castling, en passant and promotion can't happen in the first 4 plies,
// so these known values already hold without them.
test('perft from the starting position', () => {
    const start = createInitialState(STANDARD);
    assert.equal(perft(start, 1), 20);
    assert.equal(perft(start, 2), 400);
    assert.equal(perft(start, 3), 8902);
    assert.equal(perft(start, 4), 197281);
});

test("fool's mate is checkmate", () => {
    const state = fromFEN('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3', STANDARD);
    assert.deepEqual(getStatus(state), { result: 'checkmate', winner: 'black', inCheck: true });
});

test('stalemate is detected', () => {
    const state = fromFEN('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1', STANDARD);
    assert.deepEqual(getStatus(state), { result: 'stalemate', winner: null, inCheck: false });
});

test('pinned pieces cannot move off the pin', () => {
    // The e2 bishop is pinned to the white king by the e8 rook.
    const state = fromFEN('4r2k/8/8/8/8/8/4B3/4K3 w - - 0 1', STANDARD);
    const bishopMoves = getLegalMoves(state).filter(m => m.from.r === 6 && m.from.c === 4);
    assert.equal(bishopMoves.length, 0);
});

test('a pawn that has not moved can double step from any rank', () => {
    // The double step depends on the hasMoved flag: white pawn on e4 with hasMoved = false.
    const state = fromFEN('4k3/8/8/8/8/8/8/4K3 w - - 0 1');
    state.board[4][4] = { type: 'pawn', color: 'white', hasMoved: false };
    const targets = getLegalMoves(state)
        .filter(m => m.from.r === 4 && m.from.c === 4)
        .map(m => m.to.r);
    assert.deepEqual(targets.sort(), [2, 3]);
});

test('moving a rook removes that castling right', () => {
    const state = fromFEN('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
    const rookMove = getLegalMoves(state).find(m => m.from.r === 7 && m.from.c === 7 && m.to.r === 6);
    const next = applyMove(state, rookMove);
    assert.deepEqual(next.castling.white, { kingside: false, queenside: true });
    assert.deepEqual(next.castling.black, { kingside: true, queenside: true });
});

test('with king capture, moving into check is allowed', () => {
    // Same pin as above: the bishop may now leave e2.
    const state = fromFEN('4r2k/8/8/8/8/8/4B3/4K3 w - - 0 1');
    const bishopMoves = getLegalMoves(state).filter(m => m.from.r === 6 && m.from.c === 4);
    assert.ok(bishopMoves.length > 0);
});

test('capturing the king wins the game', () => {
    // Black has left the king attacked on the e-file.
    const exposed = fromFEN('4k3/8/8/8/8/8/8/4R1K1 w - - 0 1');
    const capture = getLegalMoves(exposed).find(m => m.to.r === 0 && m.to.c === 4);
    const next = applyMove(exposed, capture);
    assert.deepEqual(getStatus(next), { result: 'king-captured', winner: 'white', inCheck: false });
    assert.equal(getLegalMoves(next).length, 0);
});

test('with king capture, a stalemate position is not over yet', () => {
    const state = fromFEN('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
    assert.equal(getStatus(state).result, 'playing');
    assert.ok(getLegalMoves(state).length > 0);
});

const castles = state => getLegalMoves(state).filter(m => m.castle).map(m => m.castle).sort();

test('castling on both sides', () => {
    const state = fromFEN('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
    assert.deepEqual(castles(state), ['kingside', 'queenside']);

    const kingside = getLegalMoves(state).find(m => m.castle === 'kingside');
    const next = applyMove(state, kingside);
    assert.equal(next.board[7][6].type, 'king');
    assert.equal(next.board[7][5].type, 'rook');
    assert.equal(next.board[7][7], null);
    assert.deepEqual(next.castling.white, { kingside: false, queenside: false });
});

test('no castling out of, through, or into an attacked square', () => {
    // Out of check: the e4 rook attacks e1.
    assert.deepEqual(castles(fromFEN('4k3/8/8/8/4r3/8/8/R3K2R w KQ - 0 1')), []);
    // Through: the f4 rook attacks f1, so only queenside remains.
    assert.deepEqual(castles(fromFEN('4k3/8/8/8/5r2/8/8/R3K2R w KQ - 0 1')), ['queenside']);
    // Into: the g4 rook attacks g1. Same for king capture rules and standard rules.
    assert.deepEqual(castles(fromFEN('4k3/8/8/8/6r1/8/8/R3K2R w KQ - 0 1')), ['queenside']);
    assert.deepEqual(castles(fromFEN('4k3/8/8/8/6r1/8/8/R3K2R w KQ - 0 1', STANDARD)), ['queenside']);
    // b1 may be attacked: the king never crosses it.
    assert.deepEqual(castles(fromFEN('4k3/8/8/8/1r6/8/8/R3K2R w KQ - 0 1')), ['kingside', 'queenside']);
});

test('no castling when blocked or without the right', () => {
    assert.deepEqual(castles(fromFEN('4k3/8/8/8/8/8/8/RN2K1NR w KQ - 0 1')), []);
    // A rook on h1 without the castling right (one that arrived there later) cannot castle.
    assert.deepEqual(castles(fromFEN('4k3/8/8/8/8/8/8/R3K2R w Q - 0 1')), ['queenside']);
});

test('perft depth 1 with castling ("Kiwipete" position)', () => {
    const state = fromFEN('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', STANDARD);
    assert.equal(perft(state, 1), 48);
});

const findMove = (state, from, to) => getLegalMoves(state).find(m =>
    m.from && m.from.r === from[0] && m.from.c === from[1] && m.to.r === to[0] && m.to.c === to[1]);

test('a pawn reaching the last rank promotes to a rook', () => {
    const state = fromFEN('4k3/1P6/8/8/8/8/8/4K3 w - - 0 1');
    const promotions = getLegalMoves(state).filter(m => m.from.r === 1 && m.from.c === 1);
    assert.deepEqual(promotions.map(m => m.promotion), ['rook']);

    const next = applyMove(state, promotions[0]);
    assert.deepEqual(next.board[0][1], { type: 'rook', color: 'white', hasMoved: true });
});

// Standard test positions, one move deep. Deeper known counts include
// en passant, which this game doesn't have.
test('perft depth 1 on positions with castling and promotion', () => {
    const position4 = fromFEN('r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', STANDARD);
    assert.equal(perft(position4, 1), 6);

    // Standard count is 44, including 4 promotions for d7xc8. Rook-only promotion leaves 1 of them.
    const position5 = fromFEN('rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', STANDARD);
    assert.equal(perft(position5, 1), 41);
});

test('there is no en passant', () => {
    // White pawn on e5, black plays d7-d5: capturing on d6 is not allowed.
    let state = fromFEN('4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1');
    state = applyMove(state, findMove(state, [1, 3], [3, 3]));
    assert.equal(findMove(state, [3, 4], [2, 3]), undefined);
});

const NECRO = { whiteRuler: 'necromancer' };
const resurrect = state => getLegalMoves(state).find(m => m.type === 'resurrect');

test("a Necromancer's capture leaves a grave under the capturing piece", () => {
    const state = fromFEN('4k3/8/8/3n4/8/1B6/8/4K3 w - - 0 1', NECRO);
    const next = applyMove(state, findMove(state, [5, 1], [3, 3]));  // Bb3xd5
    assert.deepEqual(next.graves.white, { r: 3, c: 3, piece: state.board[3][3] });
});

test('the grave holds the last piece the Necromancer captured', () => {
    let state = fromFEN('4k3/8/8/3n4/8/1B6/p7/R3K3 w - - 0 1', NECRO);
    state = applyMove(state, findMove(state, [5, 1], [3, 3]));  // Bxd5
    state = applyMove(state, findMove(state, [0, 4], [0, 3]));
    state = applyMove(state, findMove(state, [7, 0], [6, 0]));  // Rxa2
    const { r, c, piece } = state.graves.white;
    assert.deepEqual([r, c, piece.type], [6, 0, 'pawn']);
});

test('the grave is blocked until the capturer moves away', () => {
    let state = fromFEN('4k3/8/8/3n4/8/1B6/8/4K3 w - - 0 1', NECRO);
    state = applyMove(state, findMove(state, [5, 1], [3, 3]));  // Bxd5, bishop stands on the grave
    state = applyMove(state, findMove(state, [0, 4], [0, 3]));
    assert.equal(resurrect(state), undefined);

    state = applyMove(state, findMove(state, [3, 3], [2, 4]));  // bishop steps off
    state = applyMove(state, findMove(state, [0, 3], [0, 2]));
    assert.deepEqual(resurrect(state), { type: 'resurrect', to: { r: 3, c: 3 } });
});

test('only a Necromancer can resurrect', () => {
    let state = fromFEN('4k3/8/8/3n4/8/1B6/8/4K3 w - - 0 1');
    state = applyMove(state, findMove(state, [5, 1], [3, 3]));
    state = applyMove(state, findMove(state, [0, 4], [0, 3]));
    state = applyMove(state, findMove(state, [3, 3], [2, 4]));
    assert.equal(resurrect(state), undefined, 'black has a plain king');
});

test('a Necromancer raises an enemy piece in their own color', () => {
    // Black's knight dies on d5 to a white piece; white raises it as white.
    let state = fromFEN('4k3/8/8/3n4/8/1B6/8/4K3 w - - 0 1', NECRO);
    state = applyMove(state, findMove(state, [5, 1], [3, 3]));  // Bxd5
    state = applyMove(state, findMove(state, [0, 4], [0, 3]));
    state = applyMove(state, findMove(state, [3, 3], [2, 4]));  // bishop steps off
    state = applyMove(state, findMove(state, [0, 3], [0, 2]));
    state = applyMove(state, resurrect(state));
    assert.deepEqual(state.board[3][3], { type: 'knight', color: 'white', hasMoved: true });
    assert.equal(state.graves.white, null);
    assert.equal(state.turn, 'black');
});

test("losing a piece doesn't give the Necromancer a grave", () => {
    let state = fromFEN('4k3/8/8/2b5/3N4/8/8/4K3 b - - 0 1', NECRO);
    state = applyMove(state, findMove(state, [3, 2], [4, 3]));  // Bxd4
    assert.equal(state.graves.white, null);
    assert.equal(resurrect(state), undefined);
});

test("the opponent's captures can't replace the grave", () => {
    // White's Necromancer wins a knight; black taking a white pawn doesn't change the grave.
    let state = fromFEN('4k2r/8/8/3n4/8/1B6/7P/4K3 w - - 0 1', NECRO);
    state = applyMove(state, findMove(state, [5, 1], [3, 3]));  // Bxd5
    state = applyMove(state, findMove(state, [0, 4], [0, 3]));
    state = applyMove(state, findMove(state, [3, 3], [2, 4]));  // bishop steps off
    state = applyMove(state, findMove(state, [0, 7], [6, 7]));  // ...Rxh2
    assert.equal(state.graves.white.piece.type, 'knight');
    assert.ok(resurrect(state));
});

test('a recapture leaves the enemy piece tied to the grave', () => {
    let state = fromFEN('4k3/8/4p3/3n4/8/1B6/8/4K3 w - - 0 1', NECRO);
    state = applyMove(state, findMove(state, [5, 1], [3, 3]));  // Bxd5
    state = applyMove(state, findMove(state, [2, 4], [3, 3]));  // ...exd5: white's bishop dies on the grave
    assert.equal(state.graves.white.piece.type, 'knight');
    assert.equal(resurrect(state), undefined, 'the d5 pawn blocks it');

    state = applyMove(state, findMove(state, [7, 4], [7, 3]));
    state = applyMove(state, findMove(state, [3, 3], [4, 3]));  // the pawn leaves
    assert.ok(resurrect(state));
});

test('a raised pawn has no double step', () => {
    // A black pawn dies on d4 and rises as a white pawn that has already moved.
    let state = fromFEN('4k3/8/8/8/3p4/2B5/8/4K3 w - - 0 1', NECRO);
    state = applyMove(state, findMove(state, [5, 2], [4, 3]));  // Bxd4
    state = applyMove(state, findMove(state, [0, 4], [0, 3]));
    state = applyMove(state, findMove(state, [4, 3], [3, 4]));  // bishop steps off to e5
    state = applyMove(state, findMove(state, [0, 3], [0, 2]));
    state = applyMove(state, resurrect(state));
    state = applyMove(state, findMove(state, [0, 2], [0, 1]));
    assert.ok(findMove(state, [4, 3], [3, 3]), 'd4-d5');
    assert.equal(findMove(state, [4, 3], [2, 3]), undefined, 'no d4-d6');
});

test('two Necromancers each have their own grave', () => {
    let state = fromFEN('4k3/8/4p3/3n4/8/1B6/8/4K3 w - - 0 1', { whiteRuler: 'necromancer', blackRuler: 'necromancer' });
    state = applyMove(state, findMove(state, [5, 1], [3, 3]));  // Bxd5
    state = applyMove(state, findMove(state, [2, 4], [3, 3]));  // ...exd5
    assert.equal(state.graves.white.piece.type, 'knight');
    assert.equal(state.graves.black.piece.type, 'bishop');

    state = applyMove(state, findMove(state, [7, 4], [7, 3]));
    state = applyMove(state, findMove(state, [3, 3], [4, 3]));  // the pawn leaves, opening both
    state = applyMove(state, findMove(state, [7, 3], [7, 2]));  // white doesn't raise
    state = applyMove(state, resurrect(state));
    assert.deepEqual(state.board[3][3], { type: 'bishop', color: 'black', hasMoved: true });
});

test('under standard rules, a resurrection can block check', () => {
    // White's Necromancer on e1 is checked along the first rank; the grave is on c1.
    const state = fromFEN('4k3/8/8/8/8/8/8/r3K3 w - - 0 1', { ...STANDARD, ...NECRO });
    state.graves.white = { r: 7, c: 2, piece: { type: 'knight', color: 'black', hasMoved: true } };
    assert.ok(resurrect(state));
});

test('material counts piece values on the board', () => {
    const start = createInitialState();
    assert.equal(materialOf(start, 'white'), 39);
    assert.equal(materialOf(start, 'black'), 39);

    // A raised enemy piece counts for the Necromancer.
    const state = fromFEN('4k3/8/8/3N4/8/8/8/4K3 w - - 0 1');
    state.board[3][3] = { type: 'knight', color: 'black', hasMoved: true };
    assert.equal(materialOf(state, 'black'), 3);
    assert.equal(materialOf(state, 'white'), 0);
});

const ALCHEMIST = { whiteRuler: 'alchemist' };
const converts = state => getLegalMoves(state).filter(m => m.type === 'convert');
const convertsAt = (state, r, c) => converts(state).filter(m => m.at.r === r && m.at.c === c).map(m => m.into).sort();
const findConvert = (state, [r, c], into) => converts(state).find(m => m.at.r === r && m.at.c === c && m.into === into);

test('an Alchemist with no points can only downgrade or swap', () => {
    const state = fromFEN('4k3/8/8/8/3R4/8/8/4K3 w - - 0 1', ALCHEMIST);
    assert.equal(state.budget.white, 0);
    assert.deepEqual(convertsAt(state, 4, 3), ['bishop', 'knight', 'pawn']);
});

test('downgrading earns points and upgrading spends them', () => {
    let state = fromFEN('4k3/8/8/8/3R4/8/3P4/4K3 w - - 0 1', ALCHEMIST);
    state = applyMove(state, findConvert(state, [4, 3], 'knight'));   // rook -> knight: +2
    assert.equal(state.budget.white, 2);
    assert.deepEqual(state.board[4][3], { type: 'knight', color: 'white', hasMoved: true });

    state = applyMove(state, findMove(state, [0, 4], [0, 3]));
    assert.ok(findConvert(state, [6, 3], 'bishop'), 'pawn -> bishop costs exactly 2');
    assert.equal(findConvert(state, [6, 3], 'rook'), undefined, 'pawn -> rook costs 4');
    state = applyMove(state, findConvert(state, [6, 3], 'bishop'));
    assert.equal(state.budget.white, 0);
});

test('swapping between equal values is free', () => {
    const state = fromFEN('4k3/8/8/8/3N4/8/8/4K3 w - - 0 1', ALCHEMIST);
    const next = applyMove(state, findConvert(state, [4, 3], 'bishop'));
    assert.equal(next.budget.white, 0);
    assert.equal(next.board[4][3].type, 'bishop');
});

test('a queen can be made with enough points', () => {
    const state = fromFEN('4k3/8/8/8/8/8/3P4/4K3 w - - 0 1', { ...ALCHEMIST, alchemistBudget: 8 });
    assert.equal(state.budget.white, 8);
    assert.ok(findConvert(state, [6, 3], 'queen'));
});

test('the ruler cannot be converted', () => {
    const state = fromFEN('4k3/8/8/8/8/8/8/4K3 w - - 0 1', { ...ALCHEMIST, alchemistBudget: 20 });
    assert.equal(converts(state).length, 0);
});

test('new pawns only in your own half, including the back rank', () => {
    const state = fromFEN('4k3/1R6/8/8/3R4/8/8/R3K3 w - - 0 1', ALCHEMIST);
    assert.ok(convertsAt(state, 4, 3).includes('pawn'), 'rank 4');
    assert.ok(convertsAt(state, 7, 0).includes('pawn'), 'rank 1');
    assert.ok(!convertsAt(state, 1, 1).includes('pawn'), 'rank 7: would promote right away');

    const black = fromFEN('4k3/8/8/8/8/8/1r6/4K3 b - - 0 1', { blackRuler: 'alchemist' });
    assert.ok(!convertsAt(black, 6, 1).includes('pawn'), "black's rank 2 is in white's half");
});

test('a converted pawn has no double step', () => {
    let state = fromFEN('4k3/8/8/8/8/8/3N4/4K3 w - - 0 1', ALCHEMIST);
    state = applyMove(state, findConvert(state, [6, 3], 'pawn'));
    state = applyMove(state, findMove(state, [0, 4], [0, 3]));
    assert.ok(findMove(state, [6, 3], [5, 3]), 'd2-d3');
    assert.equal(findMove(state, [6, 3], [4, 3]), undefined, 'no d2-d4');
});

test('converting a rook on its corner ends that castling right', () => {
    const state = fromFEN('4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1', ALCHEMIST);
    const next = applyMove(state, findConvert(state, [7, 7], 'knight'));
    assert.deepEqual(next.castling.white, { kingside: false, queenside: true });
});

test('only an Alchemist can convert', () => {
    for (const ruler of ['king', 'necromancer']) {
        const state = fromFEN('4k3/8/8/8/3R4/8/8/4K3 w - - 0 1', { whiteRuler: ruler });
        assert.equal(converts(state).length, 0, ruler);
    }
});

// Plays knight moves out and back, returning every state along the way.
function shuffleKnights(state, times) {
    const history = [state];
    const route = [[[7, 6], [5, 5]], [[0, 6], [2, 5]], [[5, 5], [7, 6]], [[2, 5], [0, 6]]];
    for (let i = 0; i < times; i++) {
        for (const [from, to] of route) {
            history.push(applyMove(history[history.length - 1], findMove(history[history.length - 1], from, to)));
        }
    }
    return history;
}

test('the same position three times is a draw', () => {
    const history = shuffleKnights(createInitialState(), 1);
    assert.equal(isThreefoldRepetition(history), false, 'start position seen twice');
    const longer = shuffleKnights(createInitialState(), 2);
    assert.equal(isThreefoldRepetition(longer), true, 'start position seen three times');
});

test('positions that look alike but differ in the grave or budget are not repeats', () => {
    const a = fromFEN('4k3/8/8/8/8/8/8/4K3 w - - 0 1');
    const b = fromFEN('4k3/8/8/8/8/8/8/4K3 w - - 0 1');
    b.graves.white = { r: 3, c: 3, piece: { type: 'queen', color: 'black', hasMoved: true } };
    assert.notEqual(positionKey(a), positionKey(b));

    const c = fromFEN('4k3/8/8/8/8/8/8/4K3 w - - 0 1', { alchemistBudget: 3 });
    assert.notEqual(positionKey(a), positionKey(c));
});

test('a pawn that can still double step makes a different position', () => {
    const a = fromFEN('4k3/8/8/8/8/8/3P4/4K3 w - - 0 1');
    const b = fromFEN('4k3/8/8/8/8/8/3P4/4K3 w - - 0 1');
    b.board[6][3] = { ...b.board[6][3], hasMoved: true };
    assert.notEqual(positionKey(a), positionKey(b));
});

test('a custom start: pieces unmoved, castling only from the usual squares', () => {
    const state = createCustomState([
        { type: 'king', color: 'white', r: 7, c: 4 },
        { type: 'rook', color: 'white', r: 7, c: 7 },
        { type: 'rook', color: 'white', r: 6, c: 0 },
        { type: 'pawn', color: 'white', r: 7, c: 3 },
        { type: 'king', color: 'black', r: 1, c: 4 },
        { type: 'rook', color: 'black', r: 0, c: 0 },
    ]);
    assert.deepEqual(state.castling, {
        white: { kingside: true, queenside: false },
        black: { kingside: false, queenside: false },
    });
    assert.equal(state.turn, 'white');
    for (const { r, c } of piecesOf(state)) assert.equal(state.board[r][c].hasMoved, false);
    // A pawn on the back row is unmoved too, so it may double step.
    const pawnMoves = getLegalMoves(state).filter(m => m.type === 'move' && m.from.r === 7 && m.from.c === 3);
    assert.deepEqual(pawnMoves.map(m => m.to.r).sort(), [5, 6]);
    assert.ok(getLegalMoves(state).some(m => m.castle === 'kingside'));
});
