# Chess with Rulers — Plan

A single-player chess game against a bot, where each side's king is a ruler with a special ability. The first two rulers are the **Necromancer**, who raises the most recent dead piece, and the **Alchemist**, who converts pieces using a budget.

## Direction

- **Rulers replace the king.** A ruler moves and is captured like a king, and capturing it wins. Each ruler adds one ability, used instead of a normal move.
- **Bot only.** You play against the bot, eventually over **multiple rounds** with different rulers and armies.
- **Fun over fairness.** Rulers should be balanced against each other to a certain degree. Since it's single player, what matters is that rounds feel beatable but tense, which is tuned with the bot's strength, its ruler and its army.
- **Asymmetric playstyles.** The Necromancer generates value over time, so it plays defensively to grow its army. The Alchemist can start with a larger budget and rush. Gameplay should favor these interactions to not repeat the same strategy.

### Why not drops anymore
The first version let you drop captured pieces back onto the board (like shogi / Crazyhouse). Play-testing showed this reduces tactics and rewards aggression too much: every capture counts twice, so games turn into attacking races. The ruler abilities are deliberately local and limited instead. The drop code lives in the git history (commits "Add drops to the engine" through "Add a rules panel") if it's ever needed again.

## Rulers

### Necromancer
- The **grave** is the square where the **last piece the Necromancer captured** died. It holds that piece, and the Necromancer's next capture replaces it.
- **Resurrect:** the Necromancer spends their turn to raise the piece in the grave, on the grave's square, **in the Necromancer's color**.
- **Only enemy pieces can be raised, and the Necromancer's own deaths don't touch the grave.** The opponent's captures can't change it.
  - Why only enemy pieces: raising your own rewarded throwing strong pieces into danger, and reviving your own bishop with check felt more annoying than interesting.
  - Why own deaths don't count: originally the grave held the last death from either side, but in play the ability was rarely usable. The opponent could replace the grave with any capture, and an ordinary exchange replaced it straight away. Now a recapture leaves the enemy piece standing on the grave, tied down.
- The grave square must be **empty**. Right after a capture, the capturing piece stands on the grave and blocks it. The grave opens only once that piece moves away. This keeps the ability tame for now.
- Range: anywhere on the board (the grave's location is the only constraint).
- **Tactics this creates:**
  - The capturer can stay on the grave to block it, or step off and allow a resurrection.
  - The grave is usually on a contested square, so a raised piece may be captured again straight away. Keeping a threat on the grave is a defence.
  - **Bait:** while the opponent's queen is in the grave, a greedy capture by the Necromancer replaces it with a lesser piece. The Necromancer must weigh the material in front of them against the piece they could raise.
  - With two Necromancers, each has their own grave. After an exchange they can share a square, and whoever gets a turn first once it's empty raises their piece.
- **The real value is the lock, not the material** (found in play-testing):
  - A grave holding a strong enemy piece is a standing threat. An opponent's piece on the grave is effectively **pinned** there: if it moves, the dead piece rises.
  - The Necromancer's own piece on the grave becomes a **trigger**: it can step off with a threat of its own (attack, check), leaving the opponent two problems at once, like a discovered attack.
  - Ways out exist (cover the square, step off when the raise wouldn't hurt), but each costs a move or a commitment.
  - So the Necromancer converts material into **time and tension**. It's stronger in slow positions than in races, which fits its defensive identity.
  - It gets **stronger later in the game**: with fewer pieces left, locking one of two major pieces stings more. A full test game was close.
  - No cheesy tactics found so far, and positions are harder to calculate for both sides, in a good way.
- Watch in play-testing: a dead queen now stays a threat until the Necromancer captures something else, so this could turn out too strong. If it does, a possible limit is the grave expiring after some turns.
- Rejected buff: **two graves** holding the last two deaths. After an exchange both would sit on one square, which needs an extra rule for which piece rises, and denial would just take two captures.
- For the bot: an evaluation that only counts material will misjudge the Necromancer. It needs to value a strong enemy piece in a grave that can open, and treat a piece standing on that grave as less free than it looks.

### Alchemist
- **Convert:** the Alchemist spends their turn to turn one of their pieces into another type (pawn, knight, bishop, rook or queen). The ruler can't be converted, and nothing can become a ruler.
- Has a **budget** of points, using the piece values (pawn 1, knight 3, bishop 3, rook 5, queen 9):
  - **Downgrading** a piece earns the difference (rook → knight: +2).
  - **Upgrading** a piece costs the difference (pawn → bishop: −2). You can't spend more than you have.
  - **Equal-value swaps** (knight ↔ bishop) are free, but still cost the turn.
  - Points come **only from downgrading**: nothing from captures or time.
- **Queens are allowed.** Bigger isn't automatically better: two rooks that protect each other often beat a queen, and a starting budget of 0 makes a queen expensive (pawn → queen costs 8).
- **New pawns only in your own half** (ranks 1–4 for white, 5–8 for black). A pawn made by alchemy hasn't marched anywhere. This also blocks two exploits:
  - Creating a pawn next to promotion that promotes straight away.
  - A points farm: rook on the 7th → pawn (+4), promote back to a rook, repeat.
- **Starting budget** is a setting (default 0, applies to new games). It's the main tuning lever: a bigger budget suits the Alchemist's rushing playstyle against the slower Necromancer.
- Known shortcut, accepted for now: a pawn about to promote can become a rook for free, then a queen for 4 points (queen promotion for 4 points and an extra turn). Watch it in play-testing.
- The same point values can define **army budgets**, allowing different starting setups per round.

## Base rules

These carry over from standard chess, with a few deliberate changes.

### King capture
- The ruler can be captured, and **capturing it wins the game**. Moves that leave your ruler attacked are allowed, so mistakes are punished rather than prevented.
- Checkmate still works in practice: every move loses the ruler next turn. Stalemate becomes a loss, since you have to move into capture.
- The ruler is highlighted when attacked, and a sound plays.
- The engine setting `kingCapture` (on, not exposed in the game) switches back to standard check rules. The tests use it.

### No pawn double step
- Removed. Pawns move one square at a time, even from their starting rank. Double steps pushed pawns too far too fast, and without en passant nothing held a double-stepping pawn back. It also removes the question of whether a raised, converted or campaign-placed pawn has moved.
- Pawns are still the most problematic piece. They may be reworked later so promotion stops being a dilemma.

### Promotion
- A pawn reaching the last rank **promotes to a rook** for now. Some promotion is needed so pushing pawns stays a goal, but a free queen is too strong.
- Rulers may get their own promotion rules later.

### No en passant
- Removed. It exists to stop a double-stepping pawn from slipping past an enemy pawn, which can't happen without double steps, and many casual players don't know it.
- It also means every capture leaves the dead piece under the capturer, so every grave starts blocked.

### No castling
- Removed. It makes no sense with campaign formations, where the ruler and rooks rarely stand on their usual squares, and it was another rule tied to pieces that have or haven't moved. An artifact could give something similar (such as swapping the ruler with a rook) later.
- With both gone, the engine has no per-piece `hasMoved` flag and no castling rights: a piece is just its type and color.

## Campaign (draft)

A run-based campaign: pick a ruler, descend, collect pieces and upgrades along the way, and fight your way to the bottom. Written down early so levels are built on a fixed premise rather than reworked after testing.

### Premise
- **The depths opened.** Below the known world lies a hollow earth, layer after layer, each deeper one more dangerous and more rewarding.
- **Every faction sends someone down.** A kingdom sends its representative; others go on their own (the Alchemist goes because he wants to, and doesn't need a monarchy behind him). Choosing a ruler card means choosing who goes down. Nobody has to be a hero: each has their own reason, so the Necromancer fits as well as the King.
- **Rivals:** the other factions' representatives are down there too, racing for the same loot. They're the infighting: met as enemies along the way.
- **Natives:** the depths have their own inhabitants (goblins, golems, deeper things) who belong to no faction. Since nobody plays them, they don't need to be fair.
- **The planet is alive** (leading idea, details to be worked out). Everyone came down for greed, but the depths are a living world, and taking from it harms it.
  - **Natives defend it.** The fauna is aggressive because the expeditions threaten their world and their survival. So natives fight to block, protect and close the way rather than to hunt, and a layer's board rule can be the planet itself reacting (cave-ins, passages closing).
  - **The ending is detrimental.** The heart at the bottom is a place, not a person, so it isn't a ruler to capture. The last fight ends with the party damaging it, which wastes the planet. Reaching the goal is the harm.
  - **The leaders above knew.** The factions' higher-ups keep these facts secret on purpose. Each faction may know a different part of the truth, so rival representatives can drop different hints.
  - **Told in fragments.** Flavor text scattered about: on cards, pieces, enemies, rocks, animals and the cities of the depths. Hints build up along the way instead of being explained.
  - Thematic neighbours to stay distinct from: Made in Abyss (its defining parts are the curse on going back up and child relic hunters; avoid a descent that punishes ascending), Sol Cesto, Nausicaä, Avatar. The theme is common; the distinct part is how the mechanics carry it (greed as a choice, below).
  - **Avoid preaching.** Greed shouldn't be simply "wrong". It should pay off, with the cost showing up later, so it's a real trade.
- Why this premise: there's no ending where one playable ruler beats all the others (which would drag as rulers are added), no forced alliance between rulers who wouldn't get along, and full freedom for asymmetric enemies.

### Structure
- **Layers are the acts.** Each layer has its own native faction and its own board rule (ideas: blocked squares in tunnels, cave-ins that close squares mid-fight, darkness where you only see near your pieces). Terrain is probably the strongest tool for short, asymmetric fights.
- **Each layer's map is a chessboard.** Every square is an encounter (fights, challenges, elites, recruiting or a shop, events, the layer's boss), and the goal is to reach the **hole** down to the next layer. Moving across it means planning a route, rather than picking a path on a Slay the Spire-style branching map.
  - **Supplies limit the moves.** Your crew consumes supplies with every move on the map. Start with one per move; later, bigger armies could eat more, so growing your army has a cost and the map adds depth.
  - Ideas to try later: how the expedition moves on the map (one square like a king, or like a piece in your army, so your army shapes your mobility); how much of the map you can see ahead; squares that refill supplies; what happens when supplies run out (a penalty, like losing a piece, rather than ending the run).
- **Fights are small.** Chess games are long, so fights use fewer pieces, and many are **challenges** instead of full games: survive N turns against an overwhelming army, protect a piece, capture a target.
- **Bosses and elites have overpowered abilities**, meant as puzzles. They're always shown before they happen (like enemy intents in Slay the Spire), so they can be planned around.
- **Your army is your deck and carries over.** Pieces survive fights by default. Losing pieces for good happens only where an enemy makes it the threat (a boss that destroys what it captures).
- **Rival fights have stakes:** the loser gives up loot (a card). Natives just block the way.
- **Greed as a mechanic** (proposal): taking loot disturbs the planet. The bigger the reward taken, the more it pushes back later (stronger natives, curses, the board fighting back). Each card pick becomes a choice between greed and safety, and the player feels the theme through decisions rather than being told it. Rulers could differ in how greedy they are.
- **Rewards are cards** from three pools: pieces, the ruler's own upgrades (each ruler has its own pool, like a class), and general relics. **Curses** are the restrictions. Each category gets its own card frame, so a choice is recognizable at a glance. Cards decide *what*; a setup step on the board before a fight decides *where*.
- **Campaign:** one run per ruler, like chapters. Permanent progress is **unlocks, not power**: new rulers, more upgrades in the pools, higher difficulty levels. Permanent stat boosts would undo the balance work.
- **Balance:** the playable rulers still need to be roughly even against each other (they meet as rivals, and picking one shouldn't be a trap). Everything native is free to be asymmetric.
- **The Guide as a bestiary** (proposal): native species, rocks and cities get entries in the Guide's compendium as you meet them, with their flavor text. The compendium already exists, so it's a ready place to tell the story in pieces.
- Natives can start as **reskins** of the standard pieces (new art, same moves), with one or two unique pieces per layer later.

### Open questions
- **What's at the bottom?** Leading idea: the living planet's heart (see Premise). Still open: what exactly draws everyone down, what the last fight looks like, and whether there's another ending (for example, turning back without damaging the heart).
- **Run health:** what ends a run? Options: the ruler has a few lives and losing a fight costs one; failing a challenge only costs its reward; a loss costs a piece of your choice.
- **What happens when a run ends** (in victory or not)? Loot brought back to the surface could feed the faction's unlocks.
- **Run length:** how many layers, and how big each layer's chessboard map is (and how many supplies a layer allows).
- **Naming:** the playable leader is a representative, not always a monarch. "Ruler" can stay as the rules term for the piece whose capture loses.
- Does the player always play white? (Rivals and natives might start differently anyway.)

### Build order
1. A straight run without a map: pick a ruler, 3–4 small fights of rising difficulty, a card pick after each win, and a setup step to place new pieces. Test whether carrying the army over is fun, and how long a run takes.
2. Challenges (survive N turns) and one native faction with a board rule.
3. The chessboard map with supplies, and the other kinds of encounters.

## Open questions (decide through play-testing)

- **Necromancer:**
  - A raised piece comes back as the type that died, so a promoted rook rises as a rook. If it should rise as a pawn instead, pieces would need to remember that they were promoted (removed for now, since nothing used it).
  - Can a resurrection capture or give check? (It can't capture, since the square must be empty; giving check is allowed for now.)
- **Alchemist:** what the right starting budget is; whether the promote-then-upgrade shortcut is too strong.
- **Rounds:** how many, what changes between them (bot ruler, army budget, bot strength), and what the player keeps between rounds.

## Scope

### Phase 1 — Standard chess (done)
- [x] Check, checkmate and stalemate (standard rules mode)
- [x] King capture rule (setting, on by default)
- [x] Castling (removed later, along with the pawn double step)
- [x] Promotion (rook only for now; the UI shows a picker only when there's a choice)
- [x] Removed en passant
- [x] Game-over message, restart, undo
- [x] Threefold repetition is a draw. A position includes the board, turn, the graves and the Alchemist budgets. The UI checks it over its list of positions; the engine state doesn't keep history, to keep copying cheap for the bot.
- Skipped for now: the 50-move rule. Probably rare here; add it if play-testing shows games dragging on. If added, conversions shouldn't reset the count (free knight-bishop swaps could stall forever).
- Not a draw: lone rulers. Wandering around until someone slips up isn't fun, but abilities make "can anyone still win?" hard to decide. Idea for later: a 10-turn limit once both sides are below 5 material.
- Later: post-game review (step back and forward through a finished game, or a copied one). Every position is already stored, so it's mostly UI.

### Phase 2 — Rulers framework and the Necromancer
- [x] Remove drops (engine, hands UI, drop settings)
- [x] Each side has a ruler type (settings `whiteRuler` / `blackRuler`: plain king, Necromancer, later Alchemist)
- [x] Track the grave: square and dead piece, updated on every capture
- [x] Resurrect move, available when the grave square is empty and the side's ruler is a Necromancer
- [x] Show the grave on the board (purple border, also while a piece stands on it; a faded ghost of the dead piece while it's open, in the color it would rise as and with a pulsing border when you can raise it). Click the open grave to resurrect
- [x] Choose your ruler in the main menu; ruler icons beside the board
- [x] Tests for grave tracking, blocking, resurrection colors

### Phase 3 — Alchemist
- [x] Budget in the game state, conversion moves (`{ type: 'convert', at, into }`)
- [x] UI: conversion buttons for all five types in the player's row, always visible; greyed out without prices until a piece is selected, then priced and lit up where allowed. Blue budget squircle in the player's row; conversion sound. The starting budget is an engine setting (`alchemistBudget`, default 0), not in the game's UI yet
- [x] Tests

### Main menu
- [x] Title screen, the hub every screen goes back to: the game's name (placeholder) above four buttons
  - **Campaign** continues the run in progress, or opens the ruler cards below to start one (see Phase 5). A back arrow in the corner (or Esc) returns to the title
  - **Guide** opens the guide (below)
  - **Sandbox** sets up any game, for trying things out and play-testing:
    - Each side picks a ruler (small cards) and who plays it: **You**, or the bot at **Easy**, **Medium** or **Hard**. So you can play either color, watch the bot play itself (or one level against another), or play both sides on one screen. The side you play is drawn at the bottom (white if you play both or neither)
    - The Alchemist's starting points (shown only when a side is an Alchemist)
    - **Continue a copied game:** paste text from the copy button. It's checked as you paste; while it's valid, its rulers and budget are used (shown, but locked) and the game continues from its last position
    - The choices are remembered in the browser. Restart starts the same setup from the beginning
    - With two players on one screen, the conversion buttons under the board belong to whoever's turn it is, and undo takes back one move. When the bot plays both sides, undo also takes back one move (and the bot plays on); pause with Settings to stop it
  - **Settings** opens the settings dialog (below)
  - No Exit button: browsers only let a page close a tab that a script opened, so on the website it couldn't do anything. Worth adding if the game is ever wrapped as a desktop app
  - The home button in the game goes back to the title screen
- [x] Ruler cards in playing-card proportions (5:7) with placeholder art: King, Necromancer, Alchemist, and a locked "Coming soon" card
- [x] Hovering (or keyboard-focusing) a card previews it: the card grows and glows in its ruler's color, and its name fades into "Start as the ...". Clicking a card starts the game. On phones a tap starts directly, since there's no hover
- [x] Picking a card starts a campaign run with that ruler. The name shows "..." while no card is hovered
- [x] Settings is one dialog over a dimmed screen (like an Android dialog), opened from the title screen and from the gear in the game's side bar (or Esc in the game). Like most games, there's a single settings place that every menu opens, rather than the same controls repeated in several places. Only Sound for now, as an on/off switch
  - It's a dialog rather than a screen so the game stays visible behind it. (Switching screens wouldn't lose the game either: screens are only hidden, and the game stays in memory.)
  - Opened in the game, it **pauses** it: the button says Resume, undo is blocked, and the bot keeps thinking but holds its move until you resume, then plays it after a short delay so you see it happen
- [x] The home button asks "Leave this game?" (Stay / Leave) when a game is in progress: started and not over. Otherwise it leaves straight away. Stay has the focus, so Enter doesn't leave by accident; Esc also stays. The game is paused while it asks, like with Settings
- Later: saving the game in the browser so it survives a reload, with a Continue button on the title screen. The copy button's text format could store it
- [ ] Card artwork

### Phase 4 — Bot
Built in steps that are each playable. The bot ([src/bot.js](src/bot.js)) only uses the engine, so it also runs in Node.
- [x] Random bot: plays black (a plain King) and picks any legal move after a short pause. Undo takes back both its reply and your move
- [x] Greedy bot: takes the most valuable capture available (the ruler above all), otherwise a random move
- [x] Search (alpha-beta with iterative deepening, about 0.8s per move) in a Web Worker so the page doesn't freeze. Evaluation: material, plus small bonuses for central knights/bishops and advanced pawns; capturing the ruler is a win (faster wins preferred). Past the search depth it follows captures until quiet, and responds when its ruler is attacked. Reaches depth 4-5 in the middlegame and about 7 in endgames (200-600k positions/s). Equal moves are picked at random so games vary
  - An Alchemist's unspent points count as one pawn each, since they turn back into material one for one. Leaving them at 0 was a real bug found in play: after the player turned their queen into a rook, the bot saw itself 4 points ahead and let its queen be traded for that rook. The weight can be tuned by self-play
- [ ] Teach it the rest of the rulers' potential. Resurrecting and converting are already moves, so the search sees what they do; what it can't see yet is an open grave's threat (a strong enemy piece waiting, a piece tied to the grave). That value starts at 0
- [x] Difficulty levels: easy, medium and hard (`BOT_LEVELS` in [src/bot.js](src/bot.js)). Hard always plays its best move. Easier levels make mistakes that look human rather than stupid: the bot scores every move, then picks among the moves close to the best one (better moves more likely), never one its search sees as more than a margin worse (2 pawns on easy, 1 on medium). So they miss good moves and drift into worse positions, but don't hang a piece outright, never miss capturing the ruler, and play their best move when the game is won or lost. In the campaign the fight also limits how far it looks ahead; in the sandbox it searches for its usual time
  - To tune: the margins and how often they deviate (`temperature`). If easy still feels too solid, it could also look less far ahead

**What each bot is for.** The campaign's difficulty comes from the run (buffs, restrictions, armies, board rules), not from a maximally strong bot. A strong bot is for balance testing in self-play behind the scenes, and as an "Insane" level in the sandbox for fun. Target around 2000 Elo with classic methods only, no neural networks: transposition table and better move ordering, then pruning (null-move, late-move reductions) and piece-square tables, then tuning the evaluation from self-play results. Each step is measured in self-play against the previous version. Shelved for now.

**Tuning by self-play, not guessing.** Nobody knows yet what an open grave is worth, or whether one pawn per alchemy point is the right weight. [tools/selfplay.mjs](tools/selfplay.mjs) plays bot-against-bot games and reports win rates, so those values and ruler balance can be measured.

First results (2026-10-31): 100 games per pair, depth 3, Alchemist budget 0. With this sample each count is only good to about ±10.

| Pair (A vs B) | A wins | B wins | Draws | Unfinished | Ability uses per game (A / B) |
|---|---|---|---|---|---|
| King vs King | 32 | 39 | 21 | 8 | 0 / 0 |
| King vs Necromancer | 27 | 53 | 19 | 1 | 0 / 1.3 |
| King vs Alchemist | 13 | 64 | 19 | 4 | 0 / 12.9 |
| Necromancer vs Alchemist | 27 | 56 | 14 | 3 | 0.9 / 12.6 |

- White won 167 of the 311 decided games (54%), so any first-move edge is small.
- The Necromancer beats the King about 2 to 1 with roughly one raise per game, and the bot doesn't even value the grave yet.
- The Alchemist is the strongest ruler already at budget 0, so the earlier idea of giving it a bigger starting budget looks unnecessary.
- How it wins (10 inspected games, 107 conversions): mostly breaking big pieces into small ones. It downgrades a queen or rook to a bishop or knight, then spends the points turning pawns into minor pieces. Only 21 of the conversions were on an attacked piece. This matches the "more pieces beat bigger pieces" tip, but it could partly come from the evaluation's center bonus for minor pieces, or from shallow bots handling many minor pieces badly. Worth checking against a human.

After the grave change (it now holds the last piece the Necromancer captured), same settings and seed. Pairs without a Necromancer came out identical, as they should:

| Pair (A vs B) | A wins | B wins | Draws | Unfinished | Ability uses per game (A / B) |
|---|---|---|---|---|---|
| King vs Necromancer | 14 | 65 | 19 | 2 | 0 / 2.5 |
| Necromancer vs Alchemist | 42 | 38 | 18 | 2 | 2.3 / 11.7 |

- Raises roughly doubled per game, and the Necromancer went from losing 2 to 1 against the Alchemist to about even. With these bots it's now as strong against the King as the Alchemist is.

### Phase 5 — Campaign
See [Campaign (draft)](#campaign-draft) for the premise and plan.
- [x] A straight run of small fights with card rewards between them (build order step 1). Playable for testing; the numbers are first guesses
  - **Content** in [src/content/campaign.js](src/content/campaign.js): the starting army (ruler, bishop, knight, 4 pawns: 10 points), four hand-written fights whose enemy armies grow (6, 11, 21 and 28 points, the last a rival Necromancer), and the card weights
  - **The run** ([src/campaign.js](src/campaign.js)) is plain data saved in the browser after every step, so leaving or reloading continues it. Stages: formation, fight, reward, place, then won or lost
  - **Formation:** your army against the next enemy, shown before the fight. Click a piece, then a square on your first two ranks, to move it there or swap it. The formation lasts for the whole run, so it only needs editing when you want to
  - **Fights** start from that position (the engine can start from any position; copied games record it, and who moves first, in a Position header). Leaving a fight sends you back to the formation and it starts over (for now this also allows retrying a fight that's going badly)
  - **The enemy moves first.** Found in play-testing: with small armies there are open lines, and white moving first let a formation line up on an undefended enemy piece and take it on move one (a bishop on h2 against the knight on b8). Now the enemy reacts to your formation instead, and your own undefended pieces are your risk. To keep that fair, the formation screen tints the squares the enemy attacks at the start red, and a fight can't start with your ruler on one
  - **Design rule for fights:** enemy armies shouldn't attack much of your two ranks at the start, so a safe formation always exists. Currently only the last fight does (its rooks see down the open a- and h-files: 4 squares)
  - **Bot strength per fight** (`bot` in the content): how many moves ahead it looks, from 1 in the first fight to 3 in the third, and full strength (its usual time limit) in the last. Also found in play-testing: at full strength the first fight was very hard, since the bot keeps its pawns on the other color from your bishop and refuses trades
  - **Difficulty per run:** Easy, Medium or Hard, chosen under the ruler cards (remembered for the next run). The fight sets how far the enemy looks ahead; the difficulty sets its mistakes (see Phase 4). Hard is what the fights played like before: no mistakes
  - **Finding from play-testing (2026-12-16): fair fights against a solid bot are a grind.** Even looking only three moves ahead, the bot doesn't hang pieces, avoids trades it doesn't like and harasses your ruler, so a fight is decided by material: with less of it you can't win, which is what happened in fight 3 (about 16 points against 21). So the run's excitement can't come from even chess. Difficulty should come from objectives (survive N turns), enemy numbers and predictable enemy behavior, and the player's edge from upgrades that bend the rules. "Crazier mechanics" are needed, not a smarter or dumber bot. No hidden aggression bonus either: on easier levels, the bot's mistakes do that work
  - **Results:** a dialog over the final position. A win offers **3 piece cards** (different types, weighted: pawn 4, knight 3, bishop 3, rook 2, queen 1); the chosen piece is placed on an empty square of your first two ranks, then the next fight follows. A draw replays the fight. Losing ends the run; winning the fourth fight completes it
  - Not yet: piece ids (not needed while nothing that happens in a fight carries over), upgrades, the map, supplies, challenges, terrain
- [ ] Play-test and tune: starting army, how fast enemies grow, whether the card choice is a real choice (if it's always "take the rook", cards need more variety)
- [ ] Army budgets and different starting setups

### Polish (done so far)
- [x] Published on GitHub Pages: https://broskoy.github.io/Chess/ (serves `main` as static files; every push updates it)
- [x] Turn indicator ("stoplight" beside the board): one marker slides to the side to move, changing from white through gray to black. No glow (a glowing black light looked odd). At game end it stays with the winner; on a draw it parks in the middle in gray
- [x] Sounds (synthesized in the browser, no audio files; on/off switch in Settings, remembered in the browser)
- [x] Icon buttons: house (main menu), gear (settings), circular arrow (restart), curved arrow (undo). Drawn by hand as inline SVG, so there's no icon license to track
- Removed the flip board button (not needed once you always play from your own side). The board can still be drawn with black at the bottom, for playing the bot as black later. Auto-flip each turn was tried earlier and felt disorienting.
- Removed the Rules panel (it changed rules mid-game; the menu picks rulers now). Rule settings aren't saved in the browser anymore, only the sound preference is.
- [x] No status line: the turn light, the red ruler square and the grave glow already show what it said
- [x] **Landscape only.** The game is laid out sideways: the players' columns, the board and the side bar in one row, so the board can take the window's height (squares up to 80px). Asked around, most people don't mind a mandatory orientation, and one layout done well beats two done halfway
  - Phones in portrait get a "turn your phone sideways" screen (an animated phone icon) over everything, and the game pauses until they turn it. It's for touch screens up to 600px wide, so tablets and narrow desktop windows still show the game
  - Phones in landscape (about 330-410px of height once the address bar is gone): the board fills the height, the squircles stay about 40-45px so they're easy to tap, and the other screens get more compact (title buttons two by two, smaller gaps, the back button's room on the left instead of above). Heights use `100dvh`, the space left by the browser's address bar
  - The campaign run screen follows the same idea: its text, reward cards and buttons in a panel left of the board
  - Taps go through immediately (`touch-action: manipulation` turns off the double-tap-zoom wait)
  - Later: a web app manifest with `"orientation": "landscape"` and fullscreen, so a game added to the home screen opens sideways without the browser's bars
- [x] Resurrect sound
- [x] Last move highlighted on the board (for a resurrection, the square where the piece rose)
- [x] Players' columns left of the board (they used to be rows above and below it, which took height that landscape doesn't have): the opponent's at the top, yours at the bottom, each with the ruler icon (placeholder art in the ruler's color) in the corner, material, and the ruler ability box toward the middle. For the Alchemist, the five conversion buttons appear in an outer column beside yours
  - Material: total piece values on the board per side (pawn 1, knight 3, bishop 3, rook 5, queen 9), so players don't have to recount after raises and conversions
  - Necromancer box: the grave's enemy piece in the Necromancer's color; faded while blocked, glowing when it can be raised (click to raise); empty when there's nothing to raise
  - A plain King has no ability box
  - Alchemist box: budget in blue
- [x] Side bar right of the board, spanning its height, for general controls: home, settings, restart and undo two by two at the top, the turn light in the middle, and 4 empty slots for items two by two at the bottom (symmetric, so the light sits in the middle). Its squircles scale with the board so it always fits beside it; two columns keep them big enough to tap on a phone
- [x] Copy game button (testing tool, in the first item slot for now): copies the game so far in the PGN-like format of [src/notation.js](src/notation.js) — headers with the rulers and rules, then coordinate moves (`e2e4`, `N@d5` for a resurrection, `d4=B` for a conversion). Paste it to share a position for debugging
- [x] Guide: a compendium. A list on the left (Basics as text links, rulers as small cards in their colors, pieces as square tiles) and the chosen entry's page on the right, each scrolling on its own. It opens on How to Play the first time, then on the entry you looked at last; Esc or the back arrow return to the title
  - The instructions live in the compendium itself, as its Basics group, rather than in a separate place
  - The text lives in the code, next to what it describes: each ruler's page with its name and color in [src/content/rulers.js](src/content/rulers.js), each piece's in [src/content/pieces.js](src/content/pieces.js), and the Basics pages in [src/content/basics.js](src/content/basics.js). A new ruler or piece shows up in the list by itself. Numbers like piece values are filled in from the engine, so the guide can't disagree with the rules. It started as a separate guide.md, but nobody read that as a file (the game is where you read descriptions), and its numbers had to be kept in step with the rules by hand
  - The text is written in a small part of Markdown (paragraphs, `- ` lists, `**bold**`, `*italics*`; a paragraph that is all bold is a heading), which [src/guide.js](src/guide.js) turns into the page
  - Later: open the guide on the right page from elsewhere, e.g. an info button on each ruler card, or a Guide button in the Settings dialog that opens your ruler's page during a game
- Later: piece images instead of Unicode, ruler artwork

### Not planned
- **Online multiplayer.** There's no server, and the game is designed around the bot.

## Technical approach

- Plain HTML/CSS/JavaScript with ES modules, no build step and no framework for now.
- **Rules engine written from scratch** (no chess.js), so new rules and abilities are easy to add.

### Files
- [src/guide.js](src/guide.js): the Guide screen. Gathers the pages from the content files and renders the small part of Markdown they use. Keep the pages updated as rules change and as play-testing turns up new tips.
- [src/engine.js](src/engine.js): rules only, no DOM. Runs in the browser and in Node.
- [src/ui.js](src/ui.js): rendering and input. Keeps a list of every position, which undo uses.
- [src/sound.js](src/sound.js): sound effects generated with the Web Audio API.
- [src/menu.js](src/menu.js): the ruler choice screen (ruler cards and start text).
- [src/sandbox.js](src/sandbox.js): the sandbox setup screen.
- [src/content/](src/content/): what the game is made of, as data and text. [rulers.js](src/content/rulers.js): each ruler's name, placeholder art, color and guide page, shared by the menu, the game and the guide. [pieces.js](src/content/pieces.js) and [basics.js](src/content/basics.js): the pieces' and Basics guide pages. [campaign.js](src/content/campaign.js): the campaign's army, fights and cards.
- [src/campaign.js](src/campaign.js): a campaign run's state and the steps that change it (no DOM). Its content (army, fights, cards) is in [src/content/campaign.js](src/content/campaign.js).
- [src/run-screen.js](src/run-screen.js): the run's screen between fights (formation, rewards, placing, the end).
- [src/pieces.js](src/pieces.js): how pieces are drawn (Unicode symbols for now).
- [src/bot.js](src/bot.js): the computer opponent (random, greedy, and the search it plays with).
- [src/bot-worker.js](src/bot-worker.js): runs the bot's search in a background thread.
- [src/notation.js](src/notation.js): writing games as text (PGN-like) and replaying them.
- [test/engine.test.js](test/engine.test.js): engine tests, including perft (counting positions to a fixed depth, the standard check for move generation).
- [test/bot.test.js](test/bot.test.js), [test/notation.test.js](test/notation.test.js), [test/guide.test.js](test/guide.test.js), [test/campaign.test.js](test/campaign.test.js): bot behavior, writing and replaying games, the guide's pages, and campaign runs.
- [tools/replay.mjs](tools/replay.mjs): replays a copied game and shows what the bot thinks.
- [tools/selfplay.mjs](tools/selfplay.mjs): plays bot-against-bot games and reports win rates.

### Engine design
- **Game state is one plain object**: board, turn, each Necromancer's grave, Alchemist budgets and settings (including each side's ruler). Everything the rules depend on lives there.
- **Pure functions**: `applyMove(state, move)` returns a new state and never changes the old one. Pieces are never mutated, so copies can share them cheaply.
- **Abilities are move types**, so the UI, undo and the bot handle them like any other move:
  - Board move: `{ type: 'move', from, to, promotion? }`
  - Resurrect: `{ type: 'resurrect', to }` (the grave holds the square and piece)
  - Convert (Alchemist): `{ type: 'convert', at, into }`
- Legal move generation: generate all moves including abilities, then (in standard-rules mode) discard any that leave your own king in check.
- `fromFEN` loads standard FEN positions, mainly for tests.

### Running
- Game: `npm run serve`, then open http://localhost:8000. ES modules don't load from `file://`, so opening index.html directly won't work. The server ([serve.py](serve.py)) disables browser caching so edits show up on a normal reload.
- Tests: `npm test`.
- Bot-against-bot games: `npm run selfplay -- --games 100 --depth 3 --budget 0 --seed 1`. Every ruler pair plays with colors swapped each game; the same seed repeats the same games.
- Replaying a copied game: save it to a file, then `npm run replay -- game.txt [half-moves]`. Shows the position (rulers, grave, points), the move the bot would play and how deep it searched, and every legal move with its score ([tools/replay.mjs](tools/replay.mjs)).
