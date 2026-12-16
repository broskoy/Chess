// Writing games down and reading them back, in a PGN-like format: header lines with
// the rulers and rules, then the numbered moves. Real PGN has no way to write a
// resurrection or a conversion, so moves use coordinates instead of standard notation:
//   e2e4, e1g1 (castling), e7e8r (promotion)   a move from one square to another
//   N@d5                                       raise a knight from the grave on d5
//   d4=B                                       the Alchemist turns the piece on d4 into a bishop
// A game that didn't start from the usual position (a campaign fight) also has a
// Position header: the board in FEN's placement format (every piece unmoved), then
// w or b for the side that moved first.
// No DOM access, so games can also be replayed in Node.

import {
    createInitialState, createCustomState, piecesOf, getLegalMoves, applyMove, DEFAULT_SETTINGS, WHITE, BLACK,
} from './engine.js';

const LETTERS = { pawn: 'P', knight: 'N', bishop: 'B', rook: 'R', queen: 'Q', king: 'K' };
const TYPES = Object.fromEntries(Object.entries(LETTERS).map(([type, letter]) => [letter, type]));

export function squareName({ r, c }) {
    return 'abcdefgh'[c] + (8 - r);
}

// 'e4' → { r: 4, c: 4 }
export function parseSquare(name) {
    const match = /^([a-h])([1-8])$/.exec(name);
    if (!match) throw new Error(`Not a square: ${name}`);
    return { r: 8 - Number(match[2]), c: match[1].charCodeAt(0) - 97 };
}

// A piece on a square, as used for armies: 'Ne4' is a knight on e4, 'Pd2' a pawn
// on d2, 'Ke1' the ruler on e1. The color is given separately.
export function parsePlacedPiece(text, color) {
    const type = TYPES[text[0]];
    if (!type) throw new Error(`Not a piece: ${text}`);
    return { type, color, ...parseSquare(text.slice(1)) };
}

// The board as FEN's placement field (white in capitals), e.g. '4k3/8/8/8/8/8/8/4K3'.
export function placementText(pieces) {
    const board = Array.from({ length: 8 }, () => Array(8).fill(null));
    for (const { type, color, r, c } of pieces) {
        board[r][c] = color === WHITE ? LETTERS[type] : LETTERS[type].toLowerCase();
    }
    return board.map(row => {
        let text = '';
        let empty = 0;
        for (const cell of row) {
            if (cell === null) { empty++; continue; }
            if (empty) text += empty;
            text += cell;
            empty = 0;
        }
        return empty ? text + empty : text;
    }).join('/');
}

// The start of a game from a Position header: placement, then w or b to move first.
function stateFromPosition(position, settings) {
    const [placement, turn = 'w'] = position.trim().split(/\s+/);
    return createCustomState(piecesFromPlacement(placement), settings, { turn: turn === 'b' ? BLACK : WHITE });
}

export function piecesFromPlacement(placement) {
    const rows = placement.split('/');
    if (rows.length !== 8) throw new Error(`Not a board: ${placement}`);
    const pieces = [];
    rows.forEach((row, r) => {
        let c = 0;
        for (const ch of row) {
            if (/\d/.test(ch)) { c += Number(ch); continue; }
            const type = TYPES[ch.toUpperCase()];
            if (!type || c > 7) throw new Error(`Not a board: ${placement}`);
            pieces.push({ type, color: ch === ch.toUpperCase() ? WHITE : BLACK, r, c });
            c++;
        }
    });
    return pieces;
}

export function moveToText(state, move) {
    if (move.type === 'resurrect') return `${LETTERS[state.graves[state.turn].piece.type]}@${squareName(move.to)}`;
    if (move.type === 'convert') return `${squareName(move.at)}=${LETTERS[move.into]}`;
    const promotion = move.promotion ? LETTERS[move.promotion].toLowerCase() : '';
    return squareName(move.from) + squareName(move.to) + promotion;
}

// Header names for each setting. Values are written as text and read back by type.
const HEADERS = {
    whiteRuler: 'WhiteRuler',
    blackRuler: 'BlackRuler',
    alchemistBudget: 'AlchemistBudget',
    kingCapture: 'KingCapture',
};

// `start` is the position the game began from, if it wasn't the usual one.
export function gameToText(settings, moves, { date = new Date(), start = null } = {}) {
    const day = `${date.getFullYear()}.${String(date.getMonth() + 1).padStart(2, '0')}.${String(date.getDate()).padStart(2, '0')}`;
    const lines = ['[Event "Chess with Rulers"]', `[Date "${day}"]`];
    for (const [key, header] of Object.entries(HEADERS)) lines.push(`[${header} "${settings[key]}"]`);

    const usual = `${placementText(piecesOf(createInitialState(settings)))} w`;
    const position = start ? `${placementText(piecesOf(start))} ${start.turn === BLACK ? 'b' : 'w'}` : usual;
    if (position !== usual) lines.push(`[Position "${position}"]`);

    let state = position === usual ? createInitialState(settings) : stateFromPosition(position, settings);
    const words = [];
    moves.forEach((move, i) => {
        if (i % 2 === 0) words.push(`${i / 2 + 1}.`);
        words.push(moveToText(state, move));
        state = applyMove(state, move);
    });
    return `${lines.join('\n')}\n\n${words.join(' ')}\n`;
}

// Reads a game written by gameToText and replays it. Returns the settings, the moves
// and every position (states[0] is the start, states[i + 1] follows moves[i]).
export function gameFromText(text) {
    const settings = { ...DEFAULT_SETTINGS };
    let placement = null;
    for (const [, header, value] of text.matchAll(/\[(\w+) "([^"]*)"\]/g)) {
        if (header === 'Position') placement = value;
        const key = Object.keys(HEADERS).find(k => HEADERS[k] === header);
        if (key === undefined) continue;
        const type = typeof DEFAULT_SETTINGS[key];
        settings[key] = type === 'number' ? Number(value) : type === 'boolean' ? value === 'true' : value;
    }

    const movetext = text.replace(/\[[^\]]*\]/g, ' ');
    const words = movetext.split(/\s+/).filter(word => word && !/^\d+\.$/.test(word));
    const states = [placement ? stateFromPosition(placement, settings) : createInitialState(settings)];
    const moves = [];
    for (const word of words) {
        const state = states[states.length - 1];
        const move = getLegalMoves(state).find(m => moveToText(state, m) === word);
        if (!move) throw new Error(`Move ${moves.length + 1} (${word}) isn't legal in that position`);
        moves.push(move);
        states.push(applyMove(state, move));
    }
    return { settings, moves, states };
}
