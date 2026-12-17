import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getLegalMoves, getStatus, materialOf, piecesOf, applyMove, createCustomState } from '../src/engine.js';
import {
    newRun, isValidRun, fightSetup, fightPieces, movePiece, startFight, abandonFight, finishFight,
    offerCards, chooseCard, placePiece, isFormationSquare, fightCount, attackedSquares, isRulerSafe,
    objectiveProgress, objectiveText,
} from '../src/campaign.js';
import { FIGHTS, CARD_WEIGHTS } from '../src/content/campaign.js';
import { parsePlacedPiece } from '../src/notation.js';

// A fixed sequence of "random" numbers, for repeatable card offers.
const sequence = (...values) => () => values.shift() ?? 0;

test('every fight is a playable position with both rulers', () => {
    FIGHTS.forEach((fight, index) => {
        const run = { ...newRun('alchemist'), fight: index };
        const { settings, start } = fightSetup(run);
        assert.equal(settings.whiteRuler, 'alchemist');
        assert.equal(settings.blackRuler, fight.enemy.ruler);
        assert.equal(getStatus(start).result, 'playing', fight.name);
        assert.equal(start.turn, 'black', 'the enemy moves first');
        assert.ok(getLegalMoves(start).length > 0);
        // Pieces on distinct squares, enemies on their own two ranks.
        assert.equal(piecesOf(start).length, fightPieces(run).length, `${fight.name}: overlapping pieces`);
        for (const text of fight.enemy.army) assert.ok(parsePlacedPiece(text, 'black').r <= 2, text);
    });
});

test('enemy armies grow from fight to fight', () => {
    const enemy = FIGHTS.map((fight, index) => materialOf(fightSetup({ ...newRun('king'), fight: index }).start, 'black'));
    assert.deepEqual(enemy, [6, 11, 25, 28]);
});

test('a new run starts at the first fight with a small army on ranks 1-2', () => {
    const run = newRun('necromancer');
    assert.ok(isValidRun(run));
    assert.equal(run.stage, 'formation');
    assert.equal(run.fight, 0);
    assert.ok(run.army.every(piece => isFormationSquare(piece.square)));
    assert.equal(run.army.filter(piece => piece.type === 'king').length, 1);
    assert.equal(materialOf(fightSetup(run).start, 'white'), 10);
});

test('saved runs are only used if they are whole and of this version', () => {
    assert.ok(!isValidRun(null));
    assert.ok(!isValidRun({ ...newRun('king'), version: 0 }));
    assert.ok(!isValidRun({ ...newRun('king'), fight: 99 }));
    assert.ok(isValidRun(JSON.parse(JSON.stringify(newRun('king')))));
});

test('the formation can be edited: move to an empty square, or swap', () => {
    let run = newRun('king');
    run = movePiece(run, 'g1', 'h2');
    assert.ok(run.army.some(p => p.type === 'knight' && p.square === 'h2'));
    run = movePiece(run, 'e1', 'd2');   // ruler and pawn swap
    assert.ok(run.army.some(p => p.type === 'king' && p.square === 'd2'));
    assert.ok(run.army.some(p => p.type === 'pawn' && p.square === 'e1'));
    assert.equal(movePiece(run, 'd2', 'd5'), run, 'not past rank 2');
    assert.equal(movePiece(run, 'a1', 'a2'), run, 'no piece there');
    assert.equal(movePiece(startFight(run), 'd2', 'a1').army, run.army, 'not during a fight');
});

test('a won fight offers different cards, and the chosen piece is placed', () => {
    let run = startFight(newRun('king'));
    run = finishFight(run, 'won', sequence(0, 0.99, 0));
    assert.equal(run.stage, 'reward');
    assert.equal(new Set(run.offer).size, 3);
    assert.ok(run.offer.every(type => type in CARD_WEIGHTS));

    const type = run.offer[1];
    run = chooseCard(run, 1);
    assert.equal(run.stage, 'place');
    assert.equal(placePiece(run, 'e1'), run, 'occupied');
    assert.equal(placePiece(run, 'a5'), run, 'past rank 2');
    run = placePiece(run, 'a1');
    assert.equal(run.stage, 'formation');
    assert.equal(run.fight, 1);
    assert.ok(run.army.some(p => p.type === type && p.square === 'a1'));
});

test('card offers draw each type at most once', () => {
    for (let i = 0; i < 50; i++) {
        const offer = offerCards();
        assert.equal(new Set(offer).size, offer.length);
        assert.equal(offer.length, 3);
    }
});

test('losing ends the run, a draw replays the fight, and the last win ends it', () => {
    const run = startFight(newRun('king'));
    assert.equal(finishFight(run, 'lost').stage, 'lost');
    assert.equal(finishFight(run, 'draw').stage, 'formation');
    assert.equal(abandonFight(run).stage, 'formation');
    const last = startFight({ ...newRun('king'), fight: fightCount() - 1 });
    assert.equal(finishFight(last, 'won').stage, 'won');
});

test('squares the enemy attacks at the start are reported, and the ruler may not stand on one', () => {
    // In the first fight nothing reaches your ranks.
    assert.deepEqual(attackedSquares(newRun('king')), []);

    // In the last fight the rival's rook on a8 looks down the empty a-file.
    let run = { ...newRun('king'), fight: 3 };
    assert.ok(attackedSquares(run).includes('a1'));
    assert.ok(attackedSquares(run).includes('a2'));
    run = movePiece(run, 'e1', 'a1');
    assert.ok(!isRulerSafe(run));
    assert.equal(startFight(run).stage, 'formation', "the fight doesn't start");

    // A pawn on a2 blocks the file.
    run = movePiece(run, 'c2', 'a2');
    assert.ok(!attackedSquares(run).includes('a1'));
    assert.ok(isRulerSafe(run));
    assert.equal(startFight(run).stage, 'fight');
});

test('the difficulty sets the enemy bot\'s mistakes, the fight how far it looks', () => {
    const hard = fightSetup(newRun('king', 'hard')).bot;
    assert.equal(hard.maxDepth, 1);
    assert.equal(hard.mistakes, undefined);
    const easy = fightSetup(newRun('king', 'easy')).bot;
    assert.equal(easy.maxDepth, 1);
    assert.ok(easy.mistakes.margin > 0);
    // Runs saved before difficulties existed play at medium.
    const { difficulty, ...old } = newRun('king');
    assert.deepEqual(fightSetup(old).bot, fightSetup(newRun('king', 'medium')).bot);
});

test('fight 3 is a survival challenge that leaves your two ranks safe at the start', () => {
    const run = { ...newRun('king'), fight: 2 };
    assert.deepEqual(fightSetup(run).objective, { type: 'survive', turns: 10 });
    assert.deepEqual(attackedSquares(run), []);
    assert.match(objectiveText(fightSetup(run).objective), /Survive 10 turns/);
    assert.equal(fightSetup({ ...run, fight: 0 }).objective, null);
});

test('surviving counts your moves, and is met once the enemy has answered the last one', () => {
    // Two lone rulers, the enemy (black) first. Each side shuffles its ruler back and forth.
    const pieces = [{ type: 'king', color: 'white', r: 7, c: 0 }, { type: 'king', color: 'black', r: 0, c: 7 }];
    let history = [createCustomState(pieces, {}, { turn: 'black' })];
    const objective = { type: 'survive', turns: 3 };
    const progress = () => objectiveProgress(objective, history, 'white');
    const step = () => history.push(applyMove(history.at(-1), getLegalMoves(history.at(-1))[0]));

    assert.deepEqual(progress(), { turnsLeft: 3, met: false });
    step();                                                     // the enemy's first move
    assert.deepEqual(progress(), { turnsLeft: 3, met: false });
    for (let turn = 1; turn <= 3; turn++) {
        step();                                                 // your move
        assert.deepEqual(progress(), { turnsLeft: 3 - turn, met: false });
        step();                                                 // the enemy's reply
        assert.deepEqual(progress(), { turnsLeft: 3 - turn, met: turn === 3 });
    }
    assert.equal(objectiveProgress(null, history), null);
});
