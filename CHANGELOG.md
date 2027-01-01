# Friend Clue: what changed, and when

Every change to the game gets an entry here, newest first. The version number is the same one
shown in small print on the TV's start screen and on the phone join screen, so you can tell at a
glance which version a screen is running.

Times are Pacific.

## 1.12.0 · January 1, 2027

- The launcher's "Manage running games" panel can now watch this game: with the admin PIN it opens the TV's
  view of a room, without sound and without any controls. A watcher doesn't count as a TV or a player.

## 1.11.0 · January 1, 2027

- Game Night's launcher can now end a game that was left running. With the admin PIN, its "Manage running
  games" panel lists the rooms open here and ends any of them. Every TV and phone in an ended room shows
  "This game was ended" and forgets it, so the room can't come back by itself. Saved games are kept.
- The same panel shows who is connected right now, by name.

## 1.10.0 · December 26, 2026

- **A new lobby**, in step with the newer games and in the same paper, brass and wax. The TV shows all six suspects with whoever is playing them, the game in four steps, and the case as tiles you click to change. The small print around the board is bigger.
- **Admin controls.** Menu, then Admin controls, then the PIN (`ADMIN_PIN` on the server). Pause, skip the story, play or end a turn for someone, open the case file, make someone else captain, rename, kick, and block a name from coming back.
- **Pause.** The captain, an admin or the TV can stop the clocks. Notebooks still work while it's paused, and it picks up where it was, even after a server restart.
- **The captain's phone sets up the case**: board, dice, notebook, turn clock and bots. The TV still can.
- **How close was everyone?** The last screen charts how many cards each detective still had to suspect after every suggestion, and says who had seen enough to name the killer, and when. History then shows which card was handed over each time.
- Phones have a top bar with **How to play** and a menu, and a QR code and share button in the lobby. Leaving the game moved into the menu.
- A kicked phone can no longer slip back in on its old key.

## 1.9.0 · December 26, 2026

**A walkthrough for first-time hosts**
- The TV now walks people through the start, one step at a time: whoever is in charge scans in first, then everyone else joins,
  and it says who has to tap start. It leaves by itself when the game starts.
- On the phone in charge, a card says what to do next, with a start button when the game is ready.
- "Skip the walkthrough" (TV) and "Hide" (phone) are remembered. A small button brings it back.
- Opening the TV page on a phone now offers to set that phone up as the TV, full screen, from Game Night.
- It is the same file, guide.js, in every game. It only reads the lobby and presses its buttons.

## 1.8.0 · December 19, 2026

- **Phones only.** No TV needed any more. On the join screen, type your name and tap **No TV? Start a phones-only game**: that phone starts the room and joins it, and everyone else joins with its code as usual.
- In a phones-only game every phone gets a **Board** button that shows the TV screen right on the phone, full size and turned sideways. The phone that started the game sees the real TV screen there, so its settings and buttons work; everyone else sees a view-only copy with the sound off.
- The starting phone keeps the TV screen running out of sight, so the room keeps its big-screen controls, sound and backup: a refresh, or a server restart, brings the game back from that phone.
- A game started on a TV works exactly as before; the Board button only shows in phones-only games.
- Shared code: `phones.js` (the same file in every TV-led game), a few lines in `tv.html` (`?frame=own|view`), and a `phones` flag on the room in `server.js`.

## 1.7.0 · December 17, 2026

- **Player profiles.** A phone with a Game Night profile now shows a "Play as" switch on the join screen: Guest (the default) or the player's own profile. Phones without a profile get a small "Track your stats" link to the hub.
- When a game ends, the results of everyone who played as their profile are saved to their stats on the Game Night hub (win or loss, score, and a few numbers from this game). Guests and bots are never saved, and nothing is sent when nobody played as a profile.
- Saving needs `RESULTS_KEY` on Render (the `game-night-profiles` env group). Without it the game plays exactly as before.
- Shared code: `profiles.js` (the server side) and the "Game Night profiles" block at the end of `common.js`. Master copies live in the Game-Night repo under `profiles/`.

## 1.6.0 · December 17, 2026

**Back to Game Night**
- Every phone and TV page now has a way back to the Game Night page (friendgamenight.onrender.com) to switch games. It is the same in every game on Game Night.
- Phone: a small house button at the left of the top bar, by your portrait while you're in a game, and in the top-left corner on the join screen.
- TV: a "Game Night" tab at the top. It fades away after a few seconds so it stays off the screen, and comes back when you move the mouse.
- If the page is in a room it asks first ("Switch games?"), since leaving takes this phone out of the game, or takes the big screen away. On the join screen it goes straight back.

## 1.4.1 · December 11, 2026

**Phones**
- A new screen now always opens at its top. Before, the scroll from the join page (or from the phone's keyboard) carried over after joining, so the top of the lobby or the game (your name, the room code) could open cut off.

**Join a game list**
- The Game Night page's "Join a game" list no longer offers a room that everyone has left. The `/rooms` list now counts only the phones connected right now, and leaves off a room with no phone and no TV open. Before, a finished or abandoned game stayed on the list, with its old player count, for up to 45 minutes.

## 1.4.0 · December 11, 2026

**Join from the Game Night page**
- Every room code now starts with this game's own letter, **C** (for example CKMT). The other
  three letters are still random. That first letter is how the Game Night page
  (friendgamenight.onrender.com) knows which game a code belongs to, so a friend can tap
  "Join a game" there, type the code, and land in this room without being sent this game's link.
- New `/rooms` address: lists the rooms open right now (code, how many people are in, and whether
  the game has started; no names) for that "Join a game" button. Only the Game Night page may read
  it from another site. Rooms quiet for 45 minutes are left off the list.
- Nothing else changed: same rules, same screens.

## 1.3.1 · November 10, 2026

**Fix: boxed in no longer stalls the game**
- When every door out of your room (or every hallway square around you) is blocked by other
  pieces, the phone used to show the "Where to?" list with every room greyed out and no way to
  end the turn, so the whole game waited on you. Now a boxed-in turn shows BOXED IN with Accuse
  and End turn, the TV says "boxed in: every way out is blocked", and the turn moves on by itself
  after six seconds if you don't accuse (the clock bar shows the countdown). The same happens
  whether you were boxed in before rolling or only found out after the roll.
- If your doors are blocked but your room has a secret passage, you can still take it; rolling
  instead just costs you the turn, as in the real game.

## 1.3 · October 28, 2026

**Every screen redrawn to Camden's "Clue Screens" design**
- The whole game now sits on a detective's desk: a dark green card table, parchment case notes
  with a double rule, brass plaque buttons, a wax-red Accuse button, and a typewritten notebook.
  Three typefaces do the work: Anton for titles and buttons, Special Elite for labels, the
  notebook and the log, Libre Baskerville italic for the story and the flavor copy.
- **Phones:** the join form is a paper slip with the room code in big block letters; the lobby
  puts the suspects on paper and the players and the start button on a dark panel; the main card
  stays a fixed 420 px so the tabs and buttons below never move, with a red "YOUR MOVE" tab when
  it's yours; the die itself is the roll button ("TAP TO ROLL"); "Where to?" lists the rooms as
  brass rows you can walk into and paper rows you head toward; the suggestion and accusation
  sheets are parchment with the picked tiles going brass; showing a card is the one dark screen,
  marked PRIVATE; the tabs are file-folder tabs leading into the ruled Detective Notes; game over
  opens the confidential envelope with the solution, the awards and the standings.
- **TV:** brass inlay around the felt on the start and winner screens; the lobby's join box and
  setup sheet are paper with the code on cream tiles, the players on a dark panel; in the game
  the board sits full height on the left with a brass divider, the "now" box is a paper telegram,
  the player plates are dark with a suspect-colored spine, a felt-backed card fan and a brass
  count, and the log is a typewriter ticker; suggestions and accusations come up on parchment
  over a dimmed board, numbered on a red tab, with the ask chain in pills under the cards; the
  winner screen ends with the three cards, the standings and paper award plaques.
- **The Mansion's cards are painted now**: close-cropped portraits of the six suspects, each
  weapon held big against a stormy sky, and a top-down view of every room (from Camden's
  `clue-icons.js`). They show on the cards, the notebook, the tiles, the plates and the pieces on
  the board. The other boards keep their emoji casts in the same card frames. A custom cast keeps
  the Mansion's pictures for the names it leaves alone and gets plain icons for the ones it
  renames.
- The Mansion's table is now green felt (it was wine red); the other boards keep their own colors,
  and their accent still tints the medallion ring and the room glow.

## 1.2 · October 28, 2026

**The boards from Camden's Claude Design file**
- Every board is now drawn to Camden's designs (Clue Board v2 for the mansion, Themed Boards for
  the other five): a framed board with the six suspects' alcoves and START squares outside the
  rooms, slate (or themed) hallway tiles, each room with its own floor (wood planks, carpet,
  checkerboard, grass, sand), trim and a soft inner shadow, windows on the outside walls, door
  leaves swung open at every doorway, a pill plaque with the room's name, labeled secret-passage
  stairs, and a case file in the middle with the board's name, the envelope and the story (the
  mansion gets the staircase down to the cellar instead). Las Vegas glows neon. The phone's map
  shows the same board.
- The classic rooms are furnished the way the design has them: the Study's desk and lamp, the
  Hall's runner and grandfather clock, the Lounge's green rug by the fire, the laid dining table
  under its chandelier, the Ballroom's parquet medallion, the Kitchen's range, pantry and roast.
- The dice on the TV moved down below the case file, so they never cover the envelope.

## 1.1 · October 28, 2026

**Furnished rooms, The Office, and centered pieces**
- **Every room is furnished now**, like the printed board: a billiard table with racked balls in
  the Billiard Room, a grand piano and parquet in the Ballroom, a dining table laid for dinner,
  sofas, armchairs and a fireplace in the Lounge, bookshelves in the Library, a stove and sink in
  the Kitchen, palms in the Conservatory, and so on. Every board has its own furniture: coffins,
  cauldrons and cobwebs in the Haunted Manor; jets on the Midway deck, a ball field at Petco Park
  and the sea at La Jolla Cove in San Diego; slot machines, card tables and wedding pews in Las
  Vegas; a hot tub, beer pong and a DJ booth at the House Party. The furniture shows on the TV and
  on the phone's map. Weapons and pieces sit on top of it, as on the real board.
- **New board: The Office.** Michael Scott, Dwight Schrute, Angela Martin, Kevin Malone, Jim
  Halpert and Pam Beesly; the Dundie Award, a stapler in Jell-O, a pot of chili, a katana, a ream
  of paper and a pretzel; Michael's Office (secret passage down to the Warehouse), Reception, the
  Conference Room (secret passage to Schrute Farms), the Break Room, the Bullpen, the Annex and
  Accounting. Toby from HR is the victim. Its own look: carpet, cubicles, vending machines.
- **Fix:** the emoji on the colored circles (your suspect on the phone, the plates and pieces on
  the TV) sat off-center on iPhones. They're centered now, and iPhones no longer enlarge them.

## 1.0 · October 27, 2026

**The first version**
- The official rules: a sealed case file, the rest dealt out, the first suspect plays first and
  it goes to the left, dice and doors and blocked hallways, secret passages, suggestions only in
  the room you just walked into (or one you were dragged into), questioning to the left with a
  card shown privately, accusations on your turn, a wrong accuser is out but still shows cards,
  and the killer gets away if everyone guesses wrong.
- 2 to 6 players, one per suspect, plus bots (Casual: learn only from their own suggestions;
  Sharp: read every clue on the table).
- Five boards with their own look: The Mansion (classic), Haunted Manor, San Diego, Las Vegas,
  House Party (18+), plus **My casts…** on the TV for your own suspects, weapons and rooms.
- On the phone: your cards, a tap-to-mark detective notebook (fills in what you'd write anyway,
  or more, or nothing: picked on the TV), a map you can tap to move, the suggestion history, and
  private chat.
- On the TV: the story at the start, pieces walking square by square, the suggestion panel with
  a card flying to whoever asked, the accusation drum roll, and an end screen with the case file
  and awards.
- One die or two, an optional turn clock, save and resume, and the same reconnect and
  restart-survival as the other games. `npm test` plays whole games and checks the rules.
