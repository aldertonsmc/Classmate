# Classmate

Learning games that run in the browser. Each game lives in its own folder and is served by GitHub Pages.

| Game | Folder | Link |
| --- | --- | --- |
| Added Time: football maths for Years 3 to 6 | `added-time/` | https://aldertonsmc.github.io/Classmate/added-time/ |
| Cube Cracker: times tables on a speed cube for Years 3 to 6 | `cube-cracker/` | https://aldertonsmc.github.io/Classmate/cube-cracker/ |
| Good 2 Win: outback bike racing with a quick maths question at the start gate, for Years 2 to 6 | `good-2-win/` | https://aldertonsmc.github.io/Classmate/good-2-win/ |
| Pin Drop: geography on a 3D globe for Years 3 to 6 | `pin-drop/` | https://aldertonsmc.github.io/Classmate/pin-drop/ |
| Wild Track: wildlife science for Years 3 to 6 | `wild-track/` | https://aldertonsmc.github.io/Classmate/wild-track/ |

There is no build step: the files here are the files that are served. To run it locally, start `python3 -m http.server` in this folder and open `http://localhost:8000/` for the Classmate home screen, or `http://localhost:8000/added-time/` for one game. Nothing on the site asks any other server for anything: fonts, pictures and code are all in this repository.

## The Classmate app

The front page is an installable app that holds every game. It is one page (`index.html`) with three views switched by the address: `#games` (the default), `#records` and `#grown-ups`. To see it locally, serve this folder (for example `python3 -m http.server`) and open `http://localhost:8000/`.

| File | Job |
| --- | --- |
| `index.html` | The markup for all three views, the sheets and the icons. No inline script or style (a Content-Security-Policy tag enforces it). The hero picture has its address in the markup so it loads early. |
| `home/boot.js` | Runs before first paint: sets light or dark, asks early for the hero picture of the last game played, and skips the launch moment when coming back from a game. |
| `home/home.css` | All styles. Colours are tokens at the top; dark is the `[data-theme="dark"]` block. Motion lives in one section and is switched off by the reduced-motion block at the end. |
| `home/home.js` | Views, the player, stars, ranks and medals, the streak, Records, Grown-ups, install, toasts, sheets and the loading cover into a game. |
| `home/avatars.js` | The eight player faces, drawn in SVG in one style. |
| `home/saves.js` | Read-only summaries of each game's save (`window.ClassmateSaves`). Also the one list of each game's address, save key and colours. |
| `home/offline.js` | Registers every service worker and reports what is saved for offline play (`window.ClassmateOffline`). `home/home.js` never registers a worker. |
| `home/art/` | Key art with no lettering: `<game>.jpg` for the hero and loading cover, `<game>-tile.webp` for tiles. |

How it behaves:

- The app keeps its own small record under the key `classmate.v1`: the player (nickname, year, face), the last game opened, which days a game was started from the front page, the last rank shown, and the appearance setting. The default nickname is "Player". Nothing is sent anywhere.
- There is one player on each device. Stars and records are shared by everyone who plays there, and Grown-ups says so.
- Nicknames are letters, numbers, spaces and hyphens, 12 at most. A short list of obvious rude words (`RUDE_WORD` and `RUDE_ANY` in `home/home.js`) is refused; a stored name that matches falls back to "Player".
- Stars are never stored by the app. Every time the front page is shown it reads the four game saves again and adds up their stars. Added Time leaves its star count in `classmate.note.added-time`. When the total has gone up since the last look, stars fly from that game's tile into the total, and a new rank is celebrated once.
- The streak ("3 days in a row") is worked out only from the days a game was started from the front page. It shows from two days in a row and ends when a day is missed.
- Anything read from storage is put on the page as plain text only, never as HTML.
- Each sheet adds one history entry while it is open, so the Back button closes the sheet and nothing else.
- With no internet, a game that has not been saved yet cannot be opened: the tile says so and a tap shows a message. "Classmate works with no internet" is only said once the front page's own worker is active as well as every game.
- "Clear everything on this device" in Grown-ups asks a sum only a grown-up is likely to know, then needs a two second hold. It removes `classmate.v1`, `wingrun.v1`, `classmate.note.added-time`, `wildtrack.v1`, `pindrop.v1`, `cubecracker.v1`, `cubecracker.v1.ui`, `cubecracker.v1.bad`, `reddirtrush.v1` and the IndexedDB databases `wildtrack` and `addedtime`. It does not touch caches.
- Credits are shown inside the app: the sheet reads `home/CREDITS.txt` and each game's `CREDITS.txt` and shows them as plain text.
- When the front page's files change, re-make the file list in `sw.js` and raise its `CACHE`, and raise `VERSION` at the top of `home/home.js`.
- To add a game: add it to `GAMES` in `home/saves.js` (address, save key, colours, reader) and in `home/home.js` (name, sub-line, the invitation on its tile, the line for an empty Records card, the loading line), add its tile to `index.html`, its hero and cover picture positions in `home/home.css`, and its two pictures to `home/art/`. Rank thresholds and medal colours are the `RANKS` list in `home/home.js`.

## Adding or changing a game

- All games share one web address, so start each game's storage keys and cache names with something of its own. Added Time uses the save key `wingrun.v1`; changing it would lose players' records.
- Every game has its own service worker (`<game>/sw.js`) that keeps the whole game on the device, in a cache whose name starts with the game's own word (`addedtime-`, `wildtrack-`, `pindrop-`, `cubecracker-`, `good2win-`). Each `sw.js` holds `CACHE` (name and number), `FILES` (every file in the game's folder that is needed to play) and `BYTES` (their total size). When any file in a game changes, raise the number in `CACHE` and re-make `FILES` and `BYTES` from the folder, so players get the new version and it still works offline. The root `sw.js` does the same for the home screen (`index.html`, the manifest and `home/`) in `classmate-home-`.
- Each game's menu, title and first-run screen has a "Back to Classmate" control. On a first run a game starts from the nickname and school year in `classmate.v1` if there is one; it never changes a game save that already exists.
- Wild Track uses the save key `wildtrack.v1` and keeps the player's photos in an IndexedDB database called `wildtrack`. Its fonts are in `wild-track/fonts/`.
- Pin Drop uses the save key `pindrop.v1` and caches starting `pindrop-`. Its places are in `pin-drop/js/places.js`; star and stamp targets are at the top of `pin-drop/js/game.js`. The home screen's reader (`home/saves.js`) keeps a copy of the place list and the stamp rule, so change them together.
- Good 2 Win uses the save key `reddirtrush.v1` (up to four riders) and caches starting `good2win-`. Its file list is made by `node good-2-win/tools/make-sw.cjs` (add `--bump` after a release), its home pictures and link-preview picture by `node good-2-win/tools/make-art.cjs`, and its Classmate glue (worker registration, first-run name and year, Back to Classmate) is `good-2-win/js/classmate.js`. The home screen's reader (`home/saves.js`) keeps a copy of the event list and counts a bronze, silver or gold medal as 1, 2 or 3 stars.
- Records are kept on each player's own device. Nothing is sent anywhere.

## Credits

Third-party models, animations, sounds, maps and fonts, with their licences, are listed in each game's `CREDITS.txt` (`added-time/`, `cube-cracker/`, `good-2-win/`, `pin-drop/`, `wild-track/`). The fonts are under the SIL Open Font License; its text and the copyright notices are in `home/fonts/OFL.txt` and `wild-track/fonts/OFL.txt`. Everything stays under its own terms. In particular the Mixamo animations are included only as part of the game and are not offered as separate assets.
