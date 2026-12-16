// The pieces' pages in the guide: name, symbol and text. Values come from the engine,
// so the guide can't disagree with the game. Text is written as in rulers.js.

import { PIECE_VALUES as V } from '../engine.js';

const points = n => `${n} ${n === 1 ? 'point' : 'points'}`;

export const PIECE_INFO = {
    pawn: {
        name: 'Pawn',
        art: '♟',
        guide: `
Worth ${points(V.pawn)}.

- Moves one square straight ahead, never two.
- Captures one square diagonally forward.
- **No en passant.**
- Reaching the last rank, it **promotes to a rook**.
`,
    },

    knight: {
        name: 'Knight',
        art: '♞',
        guide: `
Worth ${points(V.knight)}.

- Moves in an L: two squares in one direction, then one to the side.
- The only piece that jumps over others.
`,
    },

    bishop: {
        name: 'Bishop',
        art: '♝',
        guide: `
Worth ${points(V.bishop)}.

- Moves diagonally, any distance.
- A bishop normally stays on its starting color, but an Alchemist can make a new one on either color.
`,
    },

    rook: {
        name: 'Rook',
        art: '♜',
        guide: `
Worth ${points(V.rook)}.

- Moves straight along ranks and files, any distance.
- This is what pawns promote to.
`,
    },

    queen: {
        name: 'Queen',
        art: '♛',
        guide: `
Worth ${points(V.queen)}.

- Moves like a rook and a bishop together: straight or diagonally, any distance.
- Pawns don't promote to a queen, so a lost queen is usually gone for good. An Alchemist can make one, and a Necromancer can raise yours.
`,
    },
};
