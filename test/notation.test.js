import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    createInitialState, createCustomState, piecesOf, fromFEN, getLegalMoves, applyMove, getStatus, DEFAULT_SETTINGS,
} from '../src/engine.js';
import {
    moveToText, gameToText, gameFromText, parseSquare, parsePlacedPiece, placementText, piecesFromPlacement,
} from '../src/notation.js';
import { randomMove } from '../src/bot.js';

const find = (state, text) => getLegalMoves(state).find(m => moveToText(state, m) === text);

test('moves are written in coordinates', () => {
    assert.ok(find(createInitialState(), 'e2e4'));
    assert.ok(find(createInitialState(), 'g1f3'));

    const castling = fromFEN('4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1');
    assert.equal(find(castling, 'e1g1').castle, 'kingside');

    const promotion = fromFEN('4k3/1P6/8/8/8/8/8/4K3 w - - 0 1');
    assert.equal(find(promotion, 'b7b8r').promotion, 'rook');
});

test('resurrections and conversions have their own notation', () => {
    const grave = fromFEN('4k3/8/8/8/8/8/8/4K3 w - - 0 1', { whiteRuler: 'necromancer' });
    grave.graves.white = { r: 3, c: 3, piece: { type: 'knight', color: 'black', hasMoved: true } };
    assert.equal(find(grave, 'N@d5').type, 'resurrect');

    const alchemy = fromFEN('4k3/8/8/8/3R4/8/8/4K3 w - - 0 1', { whiteRuler: 'alchemist' });
    assert.deepEqual(find(alchemy, 'd4=N'), { type: 'convert', at: { r: 4, c: 3 }, into: 'knight' });
});

test('a written game reads back to the same moves and positions', () => {
    // A seeded random game with both rulers; this seed's game has resurrections and conversions.
    let seed = 16;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const settings = { ...createInitialState().settings, whiteRuler: 'necromancer', blackRuler: 'alchemist', alchemistBudget: 5 };
    let state = createInitialState(settings);
    const moves = [];
    while (moves.length < 120 && getStatus(state).result === 'playing') {
        const move = randomMove(state, random);
        moves.push(move);
        state = applyMove(state, move);
    }

    assert.ok(moves.some(m => m.type === 'resurrect') && moves.some(m => m.type === 'convert'));

    const text = gameToText(settings, moves, { date: new Date(2026, 9, 31) });
    assert.match(text, / [PNBRQ]@[a-h][1-8] /);
    assert.match(text, / [a-h][1-8]=[PNBRQ] /);
    assert.match(text, /\[Date "2026\.10\.31"\]/);
    assert.match(text, /\[WhiteRuler "necromancer"\]/);
    assert.match(text, /^1\. /m);

    const game = gameFromText(text);
    assert.deepEqual(game.settings, settings);
    assert.deepEqual(game.moves, moves);
    assert.deepEqual(game.states[game.states.length - 1].board, state.board);
});

test('an illegal move is reported with its number', () => {
    assert.throws(() => gameFromText('1. e2e4 e7e5 2. e4e5'), /Move 3 \(e4e5\)/);
});

test('squares and placed pieces are read from text', () => {
    assert.deepEqual(parseSquare('a8'), { r: 0, c: 0 });
    assert.deepEqual(parseSquare('e4'), { r: 4, c: 4 });
    assert.deepEqual(parsePlacedPiece('Nf3', 'white'), { type: 'knight', color: 'white', r: 5, c: 5 });
    assert.throws(() => parseSquare('i9'));
    assert.throws(() => parsePlacedPiece('Xe4', 'white'));
});

test('a placement round-trips through text', () => {
    const pieces = piecesOf(createInitialState());
    assert.equal(placementText(pieces), 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR');
    assert.deepEqual(piecesFromPlacement(placementText(pieces)), pieces);
    assert.throws(() => piecesFromPlacement('8/8/8'));
});

test('a game from the usual start has no Position header', () => {
    const text = gameToText(DEFAULT_SETTINGS, [], { start: createInitialState() });
    assert.ok(!text.includes('Position'));
});

test('a game from a custom start writes it down and replays from it', () => {
    const pieces = ['Ke1', 'Pd2', 'Ng1'].map(p => parsePlacedPiece(p, 'white'))
        .concat(['Ke8', 'Pe7'].map(p => parsePlacedPiece(p, 'black')));
    const start = createCustomState(pieces, DEFAULT_SETTINGS);
    let state = start;
    const moves = [];
    for (const text of ['d2d4', 'e7e5', 'd4e5']) {
        const move = find(state, text);
        assert.ok(move, text);
        moves.push(move);
        state = applyMove(state, move);
    }
    const written = gameToText(DEFAULT_SETTINGS, moves, { start });
    assert.ok(written.includes('[Position "4k3/4p3/8/8/8/8/3P4/4K1N1 w"]'));
    const game = gameFromText(written);
    assert.deepEqual(piecesOf(game.states[0]), piecesOf(start));
    assert.deepEqual(piecesOf(game.states.at(-1)), piecesOf(state));
});

test('a custom start where black moves first is written down and replayed', () => {
    const pieces = [parsePlacedPiece('Ke1', 'white'), parsePlacedPiece('Ke8', 'black'), parsePlacedPiece('Pe7', 'black')];
    const start = createCustomState(pieces, DEFAULT_SETTINGS, { turn: 'black' });
    const move = find(start, 'e7e5');
    assert.ok(move, 'black moves first');
    const written = gameToText(DEFAULT_SETTINGS, [move], { start });
    assert.ok(written.includes('[Position "4k3/4p3/8/8/8/8/8/4K3 b"]'));
    const game = gameFromText(written);
    assert.equal(game.states[0].turn, 'black');
    assert.equal(game.states[1].turn, 'white');
});
