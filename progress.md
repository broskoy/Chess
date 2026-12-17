# Chess with Rulers — Progress

What's done and what's left. The reasons behind each part are in [documentation.md](documentation.md).

## Done

### Rules and engine
- [x] Chess rules written from scratch, with standard check rules as a setting (the tests use it)
- [x] King capture: capturing the ruler wins, and stalemate is a loss
- [x] Promotion to a rook only
- [x] Threefold repetition is a draw
- [x] Removed: drops, en passant, castling and the pawn double step
- [x] Games can start from any position (campaign fights)
- [x] Games are written down as text and replayed (copy button, sandbox paste)

### Rulers
- [x] Each side's ruler is a setting (King, Necromancer, Alchemist)
- [x] Necromancer: the grave, raising, the grave shown on the board and in the player's column, tests
- [x] Alchemist: the budget, conversions, the conversion buttons, tests

### Bot
- [x] Random, then greedy, then an alpha-beta search in a background thread
- [x] Easy, medium and hard, with mistakes that look human
- [x] Tools: bot-against-bot self-play with win rates, and replaying a copied game with the bot's view

### Screens
- [x] Title screen: Campaign, Sandbox, Guide, Settings
- [x] Ruler cards with a hover preview, and a difficulty choice
- [x] Settings dialog (sound), which pauses the game
- [x] Asking before leaving a game in progress
- [x] Sandbox: any rulers, you or a bot level on each side, the Alchemist's budget, continuing a copied game
- [x] Guide: a compendium of Basics, rulers and pieces, with its text in the code

### Game screen
- [x] Landscape layout, with a turn-sideways screen for phones in portrait
- [x] Players' columns (ruler, material, ability) and the side bar (buttons, turn light, item slots)
- [x] Last move, attacked ruler and grave highlights; sounds; hand-drawn icons; copy button
- [x] Moves that would leave your ruler capturable: red dots, and refused once with a shake and a sound

### Campaign
- [x] Step 1: a straight run of 4 fights with a formation you edit, the enemy moving first, a difficulty per run, piece cards after each win, saved in the browser
- [x] The first challenge: fight 3 is "survive 10 turns" against 25 points, with a turns-left counter

### Publishing
- [x] Live on GitHub Pages: https://broskoy.github.io/Chess/

## To do

### Campaign
- [ ] Play-test and tune step 1: starting army, how fast enemies grow, whether the card choice is a real choice
- [ ] Play-test the survival fight: is 10 turns against 25 points tense but fair?
- [ ] Step 2, the rest: more challenges (protect a piece, capture a target), the first upgrades, one native faction with a board rule
- [ ] Step 3: the chessboard map with supplies, and the other kinds of encounters
- [ ] Close the loopholes in fights: leaving a fight retries it, and undo and restart change the game. For the finished game, replace undo and restart with back and forward buttons that only step through the history
- [ ] Decide the open questions in the campaign draft (the ending, run health, run length, naming the "ruler")

### Rules and rulers
- [ ] Rework pawns so promotion stops being a dilemma
- [ ] A registry of rulers, pieces and abilities, before a fourth ruler is added

### Bot
- [ ] Value an open grave's threat (it counts as nothing now)
- [ ] Measure ruler balance again by self-play, since castling and the double step were removed
- Shelved: a strong bot (about 2000 Elo, classic methods) for balance testing and an "Insane" sandbox level

### Art and polish
- [ ] Card artwork, ruler artwork, piece images instead of Unicode symbols
- Later: saving a game in the browser so it survives a reload, with a Continue button
- Later: a post-game review, stepping through a finished or copied game
- Later: opening the guide on the right page from elsewhere (a ruler card, or your ruler's page from Settings)
- Later: a web app manifest so a home-screen install opens sideways and fullscreen
- Later: an Exit button, if the game is ever wrapped as a desktop app

## Not planned
- **Online multiplayer.** There's no server, and the game is designed around the bot.
