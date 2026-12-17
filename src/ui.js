import {
    WHITE, BLACK, DEFAULT_SETTINGS, createInitialState, getLegalMoves, getStatus, applyMove, getPiece, findKing, opponent,
    isThreefoldRepetition, isInCheck,
    rulerOf, materialOf, CONVERTIBLE_TYPES, conversionCost,
} from './engine.js';
import { sounds } from './sound.js';
import { setupMenu } from './menu.js';
import { setupGuide } from './guide.js';
import { setupSandbox } from './sandbox.js';
import { setupRunScreen } from './run-screen.js';
import { RULER_INFO } from './content/rulers.js';
import { objectiveProgress } from './campaign.js';
import { gameToText } from './notation.js';
import { SYMBOLS } from './pieces.js';
// The bot never answers faster than this, so its move doesn't appear instantly.
const BOT_DELAY_MS = 500;
// After resuming from a pause, a move the bot found meanwhile waits this long.
const RESUME_DELAY_MS = 400;

const sameSquare = (a, b) => a !== null && b !== null && a.r === b.r && a.c === b.c;
const capitalize = s => s[0].toUpperCase() + s.slice(1);

class ChessUI {
    constructor(elements, settings) {
        this.elements = elements;
        this.settings = settings;
        this.bottomColor = WHITE;   // which side is drawn at the bottom of the screen
        this.bots = { white: false, black: true };   // which sides the bot plays (none, one or both)
        this.botOptions = { white: {}, black: {} };   // how the bot searches for each side (see startGame)
        this.botTimer = null;
        this.botRequest = 0;        // numbers each question to the bot, so stale answers are ignored
        this.onGameEnd = null;      // called with the status when a move ends the game
        this.objective = null;      // a campaign fight's objective for the player (see startGame)
        this.paused = false;        // while paused, the bot's answer is held until resume()
        this.heldMove = null;
        // The bot thinks in a background thread, so the page stays responsive.
        this.botWorker = new Worker(new URL('./bot-worker.js', import.meta.url), { type: 'module' });
        this.botWorker.onmessage = ({ data }) => this.receiveBotMove(data);
        this.newGame();
    }

    // Starts again from the game's starting position (the usual one unless the game
    // was started from another). Every position is kept, which makes undo simple.
    newGame() {
        this.loadPositions([this.start ?? createInitialState(this.settings)], []);
    }

    // states[0] is the start, and moves[i] leads from states[i] to states[i + 1].
    loadPositions(states, moves) {
        this.stopBot();
        this.history = states;
        this.moves = moves;
        this.status = null;   // so a game loaded already over doesn't count as just ended
        this.clearSelection();
        this.update();
    }

    // A new game. bots says which sides the bot plays: by default the player is white
    // and the bot black. The side you play is drawn at the bottom (white if you play
    // both or neither). `start` is a starting position other than the usual one (a
    // campaign fight). A game copied earlier can be continued with `game`, the result
    // of gameFromText; its settings and start come with it. botOptions can make the
    // bot weaker for each side, e.g. { black: { maxDepth: 2 } }; by default it plays
    // at full strength. `objective` is another way for the player to win, from a
    // campaign fight (see objectiveProgress in campaign.js).
    startGame(settings, {
        bots = { white: false, black: true }, start = null, game = null, botOptions = {}, objective = null,
    } = {}) {
        this.settings = game ? game.settings : settings;
        this.objective = objective;
        this.start = game ? game.states[0] : start;
        this.bots = { ...bots };
        this.botOptions = { white: botOptions.white ?? {}, black: botOptions.black ?? {} };
        this.bottomColor = bots.white && !bots.black ? BLACK : WHITE;
        if (game) this.loadPositions([...game.states], [...game.moves]);
        else this.newGame();
    }

    isBot(color) {
        return this.bots[color];
    }

    // Asks the bot for a move when it's its turn.
    scheduleBotMove() {
        this.stopBot();
        if (this.status.result !== 'playing' || !this.isBot(this.state.turn)) return;
        this.botAskedAt = performance.now();
        this.botWorker.postMessage({ id: this.botRequest, state: this.state, options: this.botOptions[this.state.turn] });
    }

    // Plays the bot's answer, after the minimum delay, unless the game has moved on
    // since the question (undo, restart, back to the menu).
    receiveBotMove({ id, move }) {
        if (id !== this.botRequest || move === null) return;
        const wait = Math.max(0, BOT_DELAY_MS - (performance.now() - this.botAskedAt));
        this.botTimer = setTimeout(() => {
            this.botTimer = null;
            if (this.paused) this.heldMove = move;
            else this.play(move);
        }, wait);
    }

    stopBot() {
        this.botRequest++;
        clearTimeout(this.botTimer);
        this.botTimer = null;
        this.heldMove = null;
    }

    // Pausing keeps the bot from moving behind a dialog. It goes on thinking, and
    // if it finished meanwhile, its move is played a moment after resuming, so the
    // player sees it happen.
    pause() {
        this.paused = true;
    }

    resume() {
        this.paused = false;
        if (this.heldMove === null) return;
        const move = this.heldMove;
        this.heldMove = null;
        this.botTimer = setTimeout(() => {
            this.botTimer = null;
            this.play(move);
        }, RESUME_DELAY_MS);
    }

    get state() {
        return this.history[this.history.length - 1];
    }

    // Recomputes everything derived from the current position, then redraws.
    update() {
        const wasPlaying = this.status?.result === 'playing';
        this.legalMoves = getLegalMoves(this.state);
        this.status = getStatus(this.state, this.legalMoves);
        if (this.status.result === 'playing' && isThreefoldRepetition(this.history)) {
            this.status = { result: 'repetition', winner: null, inCheck: this.status.inCheck };
        }
        // Meeting the objective wins, as long as the game wasn't over already.
        this.progress = objectiveProgress(this.objective, this.history, this.bottomColor);
        if (this.status.result === 'playing' && this.progress?.met) {
            this.status = { result: 'objective', winner: this.bottomColor, inCheck: false };
        }
        this.safeMoveExists = null;   // worked out when first needed (see attempt)
        this.render();
        this.scheduleBotMove();
        if (wasPlaying && this.status.result !== 'playing') this.onGameEnd?.(this.status);
    }

    // A move that leaves the mover's own ruler where the opponent can capture it.
    // The king capture rule allows it, but it loses. Capturing the enemy ruler is
    // never one: that wins straight away.
    isDangerous(move) {
        const next = applyMove(this.state, move);
        return findKing(next, opponent(this.state.turn)) !== null && isInCheck(next, this.state.turn);
    }

    // Plays a move the player chose. A dangerous one is refused the first time, with
    // a shake and a sound, and played if it's chosen again right away. When every
    // move is dangerous there's nothing to warn about, so it's played at once.
    // `shake` is what shakes: { square } on the board, or { into } for a conversion button.
    attempt(move, shake) {
        const key = JSON.stringify(move);
        if (key !== this.warnedMove && this.isDangerous(move)) {
            this.safeMoveExists ??= this.legalMoves.some(m => !this.isDangerous(m));
            if (this.safeMoveExists) {
                this.warnedMove = key;
                this.shake = shake;
                if (this.soundOn) sounds.refuse();
                this.render();
                this.shake = null;   // shake once: later redraws leave the piece still
                return;
            }
        }
        this.play(move);
    }

    play(move) {
        const isCapture = move.type === 'move' && getPiece(this.state, move.to.r, move.to.c) !== null;
        this.history.push(applyMove(this.state, move));
        this.moves.push(move);
        this.clearSelection();
        this.update();
        const special = { resurrect: 'resurrect', convert: 'convert' }[move.type];
        this.playSound(special ?? (isCapture ? 'capture' : 'move'));
    }

    // The move sound, followed by a check or game-end sound when relevant.
    playSound(kind) {
        if (!this.soundOn) return;
        sounds[kind]();
        if (this.status.result !== 'playing') sounds.gameEnd();
        else if (this.status.inCheck) sounds.check();
    }

    // Takes back the last move, and against the bot keeps going back until it's
    // a player's turn again (so both the bot's reply and your move are undone).
    // When the bot plays both sides, it takes back one move.
    undo() {
        if (this.history.length === 1) return;
        this.stopBot();
        this.history.pop();
        this.moves.pop();
        const anyPlayer = !this.isBot(WHITE) || !this.isBot(BLACK);
        while (anyPlayer && this.history.length > 1 && this.isBot(this.state.turn)) {
            this.history.pop();
            this.moves.pop();
        }
        this.clearSelection();
        this.update();
    }

    clearSelection() {
        this.selected = null;           // board square of the selected piece
        this.promotionChoices = null;   // promotion moves waiting for the player to pick a piece
        this.warnedMove = null;         // a dangerous move refused once, played if chosen again
    }

    // Moves available for the selected piece.
    selectedMoves() {
        if (!this.selected) return [];
        return this.legalMoves.filter(m => m.type === 'move' && sameSquare(m.from, this.selected));
    }

    handleTileClick(r, c) {
        if (this.status.result !== 'playing' || this.isBot(this.state.turn)) return;
        const square = { r, c };
        // Clicking the board while choosing a promotion cancels it.
        this.promotionChoices = null;

        if (sameSquare(this.selected, square)) {
            this.clearSelection();
            this.render();
            return;
        }

        const moves = this.selectedMoves().filter(m => sameSquare(m.to, square));
        if (moves.length > 1) {
            // Several moves to one square only happens with promotion: ask which piece.
            this.promotionChoices = moves;
            this.render();
            return;
        }
        if (moves.length === 1) {
            this.attempt(moves[0], { square: this.selected });
            return;
        }

        // Clicking the open grave raises its piece (a selected piece's move there takes priority).
        const resurrect = this.resurrectMove();
        if (resurrect && sameSquare(resurrect.to, square)) {
            this.attempt(resurrect, { square });
            return;
        }

        const piece = getPiece(this.state, r, c);
        this.clearSelection();
        if (piece && piece.color === this.state.turn) this.selected = square;
        this.render();
    }

    resurrectMove() {
        return this.legalMoves.find(m => m.type === 'resurrect') ?? null;
    }

    render() {
        this.renderBoard();
        this.renderPlayerRows();
        this.renderTurnLight();
        this.renderObjective();
        this.elements.undo.disabled = this.history.length === 1;
        this.renderPromotionChoices();
        this.renderConvertChoices();
    }

    renderBoard() {
        const board = this.elements.board;
        board.innerHTML = '';
        const selectedMoves = this.selectedMoves();
        const targets = selectedMoves.map(m => m.to);
        // Red dots for moves that would leave your ruler capturable.
        const dangers = selectedMoves.filter(m => this.isDangerous(m)).map(m => m.to);
        const checkedKing = this.status.inCheck ? findKing(this.state, this.state.turn) : null;
        // Two Necromancers' graves can share a square; the side to move's is shown.
        const graveOwners = [this.state.turn, opponent(this.state.turn)]
            .filter(color => this.state.graves[color] !== null);
        const canRaise = this.resurrectMove() !== null && this.status.result === 'playing';
        const lastMove = this.moves[this.moves.length - 1] ?? null;
        // A resurrection only has the square where the piece rose, a conversion only the piece's square.
        const lastSquares = lastMove ? [lastMove.from ?? null, lastMove.to ?? null, lastMove.at ?? null] : [];

        // With black at the bottom the board is rotated 180°, so both rows and columns reverse.
        const flipped = this.bottomColor !== WHITE;
        for (let row = 0; row < 8; row++) {
            for (let col = 0; col < 8; col++) {
                const r = flipped ? 7 - row : row;
                const c = flipped ? 7 - col : col;
                const tile = document.createElement('div');
                const square = { r, c };
                tile.className = `tile ${(r + c) % 2 === 1 ? 'dark-tile' : 'light-tile'}`;

                const piece = getPiece(this.state, r, c);
                if (piece) {
                    tile.textContent = SYMBOLS[`${piece.color}-${piece.type}`];
                    tile.classList.add(`${piece.color}-piece`);
                }
                if (lastSquares.some(s => sameSquare(s, square))) tile.classList.add('last-move');
                if (sameSquare(this.selected, square)) tile.classList.add('selected');
                if (sameSquare(checkedKing, square)) tile.classList.add('in-check');
                if (targets.some(t => sameSquare(t, square))) tile.classList.add('highlight');
                if (dangers.some(t => sameSquare(t, square))) tile.classList.add('danger');
                const owner = graveOwners.find(color => sameSquare(this.state.graves[color], square));
                if (owner) this.decorateGrave(tile, piece, owner, canRaise && owner === this.state.turn);
                if (piece && piece.type === 'king') tile.classList.add(`ruler-${rulerOf(this.state, piece.color)}`);
                if (sameSquare(this.shake?.square ?? null, square)) this.shakePiece(tile);

                tile.onclick = () => this.handleTileClick(r, c);
                board.appendChild(tile);
            }
        }
    }

    // Shakes the piece (or the grave's ghost) on a square, but not the square itself.
    shakePiece(tile) {
        let piece = tile.querySelector('.ghost');
        if (!piece) {
            piece = document.createElement('span');
            piece.textContent = tile.textContent;
            tile.textContent = '';
            tile.appendChild(piece);
        }
        piece.classList.add('shake');
    }

    // The grave has a purple border, even with a piece standing on it. While it's
    // open, a faded ghost shows the dead piece; when the side to move can raise it,
    // the ghost takes their color (the color it would rise as) and the border pulses.
    decorateGrave(tile, piece, owner, canRaise) {
        tile.classList.add('grave');
        if (piece) return;
        const dead = this.state.graves[owner].piece;
        const color = canRaise ? owner : dead.color;
        // The ghost is its own element so fading it doesn't fade the square.
        const ghost = document.createElement('span');
        ghost.className = `ghost ${color}-piece`;
        ghost.textContent = SYMBOLS[`${color}-${dead.type}`];
        tile.appendChild(ghost);
        if (canRaise) {
            tile.classList.add('can-raise');
            tile.title = `Raise the ${dead.type}`;
        }
    }

    renderRulerIcon(element, color) {
        const info = RULER_INFO[rulerOf(this.state, color)];
        element.textContent = info.art;
        element.title = info.name;
        element.style.setProperty('--accent', info.accent);
    }

    // The objective's box: the turns left to survive, green once survived.
    renderObjective() {
        const element = this.elements.objective;
        element.hidden = this.progress === null;
        if (element.hidden) return;
        const { turnsLeft, met } = this.progress;
        this.elements.objectiveCount.textContent = turnsLeft;
        element.classList.toggle('met', met);
        element.title = met ? 'Survived'
            : `Survive ${turnsLeft} more ${turnsLeft === 1 ? 'turn' : 'turns'} (your move and the enemy's reply)`;
    }

    // Each player's row: ruler icon, material on the board, and ruler ability.
    renderPlayerRows() {
        for (const [position, color] of [['Top', opponent(this.bottomColor)], ['Bottom', this.bottomColor]]) {
            this.renderRulerIcon(this.elements[`icon${position}`], color);
            const material = this.elements[`material${position}`];
            material.textContent = materialOf(this.state, color);
            material.title = `${capitalize(color)}'s material on the board`;
            this.renderAbility(this.elements[`ability${position}`], color);
        }
    }

    // A Necromancer's box shows what they could raise: the grave's enemy piece,
    // faded while something blocks the grave. A plain King has no ability, so its
    // box is hidden.
    renderAbility(element, color) {
        element.className = 'slot ability';
        element.textContent = '';
        element.title = '';
        element.onclick = null;
        const ruler = rulerOf(this.state, color);
        if (ruler === 'alchemist') {
            element.classList.add('alchemist');
            element.textContent = this.state.budget[color];
            element.title = `${capitalize(color)}'s Alchemist budget`;
            return;
        }
        if (ruler !== 'necromancer') {
            element.classList.add('none');
            return;
        }

        element.classList.add('necromancer');
        const grave = this.state.graves[color];
        if (grave === null) {
            element.title = 'Grave: nothing to raise';
            return;
        }
        const type = grave.piece.type;
        const blocked = this.state.board[grave.r][grave.c] !== null;
        element.textContent = SYMBOLS[`${color}-${type}`];
        element.classList.add(`${color}-piece`, blocked ? 'locked' : 'open');
        element.title = blocked ? `Grave: ${type}, blocked` : `Grave: ${type}, ready to raise`;

        const raise = this.resurrectMove();
        if (raise && color === this.state.turn && !this.isBot(color) && this.status.result === 'playing') {
            element.classList.add('clickable');
            element.onclick = () => this.attempt(raise, { square: raise.to });
        }
    }

    // The marker sits on the side to move, in that side's color. Once the game
    // is over it stays with the winner, or parks in the middle in gray on a draw.
    renderTurnLight() {
        const { result, winner } = this.status;
        const color = result === 'playing' ? this.state.turn : winner;
        const position = color === null ? 'middle' : color === this.bottomColor ? 'bottom' : 'top';
        this.elements.turnMarker.className = `${position} ${color ?? 'draw'}`;
    }

    // The Alchemist's conversion buttons, beside the bottom player's column. They
    // belong to the bottom player, except when two players share the screen: then
    // they belong to whoever's turn it is. They stay greyed out without prices until
    // one of that player's pieces is selected; then each shows its price and lights
    // up if allowed.
    renderConvertChoices() {
        const element = this.elements.convert;
        const twoPlayers = !this.isBot(WHITE) && !this.isBot(BLACK);
        const color = twoPlayers ? this.state.turn : this.bottomColor;
        element.innerHTML = '';
        element.hidden = rulerOf(this.state, color) !== 'alchemist' || this.promotionChoices !== null;
        if (element.hidden) return;

        const piece = this.selected ? getPiece(this.state, this.selected.r, this.selected.c) : null;
        const active = piece !== null && piece.color === color && piece.type !== 'king'
            && this.status.result === 'playing';

        for (const into of CONVERTIBLE_TYPES) {
            const button = document.createElement('button');
            button.className = `choice ${color}-piece`;
            button.textContent = SYMBOLS[`${color}-${into}`];
            button.title = into;
            button.disabled = true;
            if (active && into !== piece.type) {
                const cost = conversionCost(piece.type, into);
                const price = document.createElement('span');
                price.className = 'price';
                price.textContent = cost < 0 ? `+${-cost}` : cost > 0 ? `−${cost}` : '0';
                button.appendChild(price);

                const move = this.legalMoves.find(m =>
                    m.type === 'convert' && sameSquare(m.at, this.selected) && m.into === into);
                if (move) {
                    button.disabled = false;
                    button.title = `Turn into a ${into}`;
                    button.onclick = () => this.attempt(move, { into });
                    if (this.isDangerous(move)) button.classList.add('danger');
                    if (this.shake?.into === into) button.classList.add('shake');
                } else {
                    button.title = into === 'pawn' && cost <= this.state.budget[color]
                        ? 'New pawns can only be made in your own half'
                        : 'Not enough points';
                }
            }
            element.appendChild(button);
        }
    }

    // Shown in the bottom row, in place of the conversion buttons, when a pawn
    // can promote to more than one piece.
    renderPromotionChoices() {
        const element = this.elements.promotion;
        element.innerHTML = '';
        element.hidden = !this.promotionChoices;
        if (!this.promotionChoices) return;

        for (const move of this.promotionChoices) {
            const button = document.createElement('button');
            button.className = `choice ${this.state.turn}-piece`;
            button.textContent = SYMBOLS[`${this.state.turn}-${move.promotion}`];
            button.title = `Promote to a ${move.promotion}`;
            button.onclick = () => this.attempt(move, { square: move.from });
            element.appendChild(button);
        }
    }
}

// Preferences are remembered in this browser. Storage can be unavailable
// (private windows, blocked site data), so failures fall back to defaults.
function loadStored(key, fallback) {
    try {
        const stored = JSON.parse(localStorage.getItem(key));
        return stored ?? fallback;
    } catch {
        return fallback;
    }
}

function saveStored(key, value) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch {
        // Not remembered, but the change still applies for this visit.
    }
}

const SOUND_KEY = 'chess-sound';

const ui = new ChessUI({
    board: document.getElementById('board'),
    turnMarker: document.getElementById('turn-marker'),
    materialTop: document.getElementById('material-top'),
    materialBottom: document.getElementById('material-bottom'),
    abilityTop: document.getElementById('ability-top'),
    abilityBottom: document.getElementById('ability-bottom'),
    iconTop: document.getElementById('icon-top'),
    iconBottom: document.getElementById('icon-bottom'),
    promotion: document.getElementById('promotion'),
    convert: document.getElementById('convert'),
    objective: document.getElementById('objective'),
    objectiveCount: document.getElementById('objective-count'),
    undo: document.getElementById('undo'),
}, DEFAULT_SETTINGS);
document.getElementById('restart').onclick = () => ui.newGame();
document.getElementById('undo').onclick = () => ui.undo();
document.addEventListener('keydown', event => {
    if (gameScreen.hidden || document.querySelector('dialog[open]')) return;
    if ((event.ctrlKey || event.metaKey) && event.key === 'z') {
        event.preventDefault();
        ui.undo();
    }
});

// Screens: the title screen, the ruler choice (campaign), the sandbox setup, the guide
// and the game itself.
const titleScreen = document.getElementById('title');
const guideScreen = document.getElementById('guide');
const sandboxScreen = document.getElementById('sandbox');
const runScreen = document.getElementById('run');
const menuScreen = document.getElementById('menu');
const gameScreen = document.getElementById('game');
function showScreen(screen) {
    for (const each of [titleScreen, menuScreen, runScreen, sandboxScreen, guideScreen, gameScreen]) {
        each.hidden = each !== screen;
    }
}

document.getElementById('menu-back').onclick = () => showScreen(titleScreen);

// The guide opens on the entry shown last time (How to Play the first time).
const openGuide = setupGuide({
    navElement: document.getElementById('guide-nav'),
    pageElement: document.getElementById('guide-page'),
});
document.getElementById('open-guide').onclick = () => {
    showScreen(guideScreen);
    openGuide();
};
document.getElementById('guide-back').onclick = () => showScreen(titleScreen);

// The sandbox starts any game: any rulers, the bot on either side, both or neither.
const SANDBOX_KEY = 'chess-sandbox';
setupSandbox({
    element: sandboxScreen,
    load: () => loadStored(SANDBOX_KEY, {}),
    save: choice => saveStored(SANDBOX_KEY, choice),
    onStart({ settings, bots, botOptions, game }) {
        ui.startGame(settings, { bots, botOptions, game });
        inCampaignFight = false;
        showScreen(gameScreen);
    },
});
document.getElementById('open-sandbox').onclick = () => showScreen(sandboxScreen);
document.getElementById('sandbox-back').onclick = () => showScreen(titleScreen);

// Settings is a dialog over the current screen, so leaving it never loses a game.
// Opened over a game it pauses it, and the close button says Resume. Esc opens it
// in the game; Esc in the dialog closes it (the browser does that).
const settingsDialog = document.getElementById('settings');
const settingsClose = document.getElementById('settings-close');
function openSettings() {
    const inGame = !gameScreen.hidden;
    settingsClose.textContent = inGame ? 'Resume' : 'Close';
    if (inGame) ui.pause();
    settingsDialog.showModal();
}
settingsDialog.addEventListener('close', () => {
    if (!portrait.matches) ui.resume();
});
settingsClose.onclick = () => settingsDialog.close();
document.getElementById('open-settings').onclick = openSettings;
document.getElementById('open-game-settings').onclick = openSettings;
document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || document.querySelector('dialog[open]')) return;
    if (!menuScreen.hidden || !guideScreen.hidden || !sandboxScreen.hidden || !runScreen.hidden) showScreen(titleScreen);
    else if (!gameScreen.hidden) {
        // Without this, the browser treats the same key press as closing the dialog.
        event.preventDefault();
        openSettings();
    }
});

// Asks a yes-or-no question in a dialog; resolves to true for yes. Esc, or the
// safe answer (which has the focus), resolve to false.
const confirmDialog = document.getElementById('confirm');
function confirm({ title, text, yes, no }) {
    document.getElementById('confirm-heading').textContent = title;
    document.getElementById('confirm-text').textContent = text;
    document.getElementById('confirm-yes').textContent = yes;
    document.getElementById('confirm-no').textContent = no;
    confirmDialog.returnValue = '';
    confirmDialog.showModal();
    return new Promise(resolve => {
        confirmDialog.addEventListener('close', () => resolve(confirmDialog.returnValue === 'yes'), { once: true });
    });
}
document.getElementById('confirm-yes').onclick = () => confirmDialog.close('yes');
document.getElementById('confirm-no').onclick = () => confirmDialog.close();

// Campaign: Campaign continues the run in progress, or starts one by choosing a
// ruler. The run is stored in the browser, so it survives leaving and reloading.
const RUN_KEY = 'chess-run';
let inCampaignFight = false;   // whether the game on screen is a campaign fight
const run = setupRunScreen({
    element: runScreen,
    load: () => loadStored(RUN_KEY, null),
    save: state => saveStored(RUN_KEY, state),
    clear: () => saveStored(RUN_KEY, null),
    confirm,
    onFight({ settings, start, bot, objective }) {
        ui.startGame(settings, { start, botOptions: { black: bot }, objective });
        inCampaignFight = true;
        showScreen(gameScreen);
    },
    onExit: () => showScreen(titleScreen),
});

// When a campaign fight ends, its result goes into the run at once (so leaving
// can't undo it), and a dialog over the final position says what happens next.
// Closing it goes back to the run. You play white.
const resultDialog = document.getElementById('fight-result');
function resultText(result, status, lastFight) {
    const held = status.result === 'objective' ? 'You held out. ' : '';
    if (result === 'won' && lastFight) return ['Victory', `${held}That was the last fight. The run is complete.`, 'Continue'];
    if (result === 'won') return ['Victory', `${held}Choose a piece to add to your army.`, 'Choose a reward'];
    if (result === 'draw') return ['Draw', 'Nobody won, so the fight will be played again.', 'Back to formation'];
    const how = status.result === 'no-moves' ? 'You had no moves left' : 'Your ruler was captured';
    return ['Defeat', `${how}, and the run ends here.`, 'Continue'];
}
ui.onGameEnd = status => {
    if (!inCampaignFight) return;
    inCampaignFight = false;
    const result = status.winner === WHITE ? 'won' : status.winner === null ? 'draw' : 'lost';
    const lastFight = run.isLastFight();
    run.finish(result);
    const [heading, text, button] = resultText(result, status, lastFight);
    document.getElementById('result-heading').textContent = heading;
    document.getElementById('result-text').textContent = text;
    document.getElementById('result-continue').textContent = button;
    resultDialog.showModal();
};
document.getElementById('result-continue').onclick = () => resultDialog.close();
resultDialog.addEventListener('close', () => showScreen(runScreen));
function openCampaign() {
    if (run.hasRun()) {
        run.resume();
        showScreen(runScreen);
    } else {
        showScreen(menuScreen);
    }
}
document.getElementById('campaign').onclick = openCampaign;
document.getElementById('run-back').onclick = () => showScreen(titleScreen);

// The difficulty for a new run (how well the enemy bots play), remembered for next time.
const DIFFICULTY_KEY = 'chess-difficulty';
let difficulty = loadStored(DIFFICULTY_KEY, 'medium');
const difficultyButtons = [...document.querySelectorAll('#difficulty button')];
function showDifficulty() {
    for (const button of difficultyButtons) {
        const on = button.dataset.level === difficulty;
        button.classList.toggle('current', on);
        button.setAttribute('aria-checked', String(on));
    }
}
for (const button of difficultyButtons) {
    button.onclick = () => {
        difficulty = button.dataset.level;
        saveStored(DIFFICULTY_KEY, difficulty);
        showDifficulty();
    };
}
if (!difficultyButtons.some(button => button.dataset.level === difficulty)) difficulty = 'medium';
showDifficulty();

// The player is white; the run decides the opponents.
setupMenu({
    cardsElement: document.getElementById('ruler-cards'),
    startText: document.getElementById('start-text'),
    startName: document.getElementById('start-name'),
    onStart(ruler) {
        run.start(ruler, difficulty);
        showScreen(runScreen);
    },
});

// The home button asks first if leaving would lose a game in progress (one that has
// started and isn't over). While it asks, the game is paused. A campaign fight left
// this way starts over from your formation; the home button returns there.
function leaveGame() {
    ui.stopBot();
    ui.resume();   // un-pauses; the bot's held move was dropped by stopBot
    if (inCampaignFight) {
        inCampaignFight = false;
        openCampaign();
    } else {
        showScreen(titleScreen);
    }
}
document.getElementById('to-menu').onclick = async () => {
    if (ui.status.result !== 'playing' || ui.moves.length === 0) {
        leaveGame();
        return;
    }
    ui.pause();
    const leave = await confirm(inCampaignFight
        ? { title: 'Leave this fight?', text: 'You can fight it again from your formation.', yes: 'Leave', no: 'Stay' }
        : { title: 'Leave this game?', text: 'The game in progress will be lost.', yes: 'Leave', no: 'Stay' });
    if (leave) leaveGame();
    else ui.resume();
};
showScreen(titleScreen);

// Phones in portrait are asked to turn sideways (the query matches the one in
// styles.css). The game pauses until they do, unless a dialog keeps it paused.
const portrait = matchMedia('(orientation: portrait) and (pointer: coarse) and (max-width: 600px)');
portrait.addEventListener('change', () => {
    if (gameScreen.hidden) return;
    if (portrait.matches) ui.pause();
    else if (!document.querySelector('dialog[open]')) ui.resume();
});

// Copies the game so far (rulers and every move) to the clipboard, e.g. to share a
// position for debugging. The icon turns into a check mark for a moment. If the
// clipboard isn't available, the text is shown in a box to copy from instead.
const copyButton = document.getElementById('copy-game');
copyButton.onclick = async () => {
    const text = gameToText(ui.history[0].settings, ui.moves, { start: ui.history[0] });
    try {
        await navigator.clipboard.writeText(text);
        copyButton.classList.add('copied');
        setTimeout(() => copyButton.classList.remove('copied'), 1500);
    } catch {
        window.prompt('Copy this game:', text);
    }
};

// The sound switch in Settings. The choice is remembered in the browser.
const soundSwitch = document.getElementById('sound-switch');
const showSound = () => soundSwitch.setAttribute('aria-checked', String(ui.soundOn));
ui.soundOn = loadStored(SOUND_KEY, true);
showSound();
soundSwitch.onclick = () => {
    ui.soundOn = !ui.soundOn;
    saveStored(SOUND_KEY, ui.soundOn);
    showSound();
};
