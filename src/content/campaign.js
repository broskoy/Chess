// The campaign's content for now: a straight run of hand-written fights (step 1 of
// the build order in documentation.md). Pieces are written as a letter and a square:
// K is the ruler, then Q, R, B, N and P. Your pieces stand on ranks 1-2, the
// enemy's on ranks 7-8. These numbers are first guesses, to be tuned by playing.

// What you start a run with, and where it stands. 10 points of material.
export const STARTING_ARMY = ['Ke1', 'Bf1', 'Ng1', 'Pc2', 'Pd2', 'Pe2', 'Pf2'];

// The fights of a run, in order. Each enemy army grows a little faster than yours
// (you gain one piece per win), and the last one is a rival with an ability.
export const FIGHTS = [
    {
        name: 'Scouts',
        enemy: { ruler: 'king', army: ['Ke8', 'Nb8', 'Pd7', 'Pe7', 'Pf7'] },               // 6
    },
    {
        name: 'Patrol',
        enemy: { ruler: 'king', army: ['Ke8', 'Bc8', 'Ng8', 'Pc7', 'Pd7', 'Pe7', 'Pf7', 'Pg7'] },   // 11
    },
    {
        name: 'Garrison',
        enemy: {
            ruler: 'king',
            army: ['Ke8', 'Ra8', 'Bc8', 'Bf8', 'Ng8', 'Pa7', 'Pb7', 'Pc7', 'Pd7', 'Pe7', 'Pf7', 'Pg7'],   // 21
        },
    },
    {
        name: 'Rival Necromancer',
        enemy: {
            ruler: 'necromancer',
            army: ['Ke8', 'Ra8', 'Nb8', 'Bc8', 'Bf8', 'Ng8', 'Rh8', 'Pb7', 'Pc7', 'Pd7', 'Pe7', 'Pf7', 'Pg7'],   // 28
        },
    },
];

// Piece cards offered after a win: three different types, the more common ones
// more often.
export const CARD_WEIGHTS = { pawn: 4, knight: 3, bishop: 3, rook: 2, queen: 1 };
export const CARDS_OFFERED = 3;
