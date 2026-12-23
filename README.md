# Classmate

Learning games that run in the browser. Each game lives in its own folder and is served by GitHub Pages.

| Game | Folder | Link |
| --- | --- | --- |
| Added Time: football maths for Years 3 to 6 | `added-time/` | https://aldertonsmc.github.io/Classmate/added-time/ |
| Cube Cracker: times tables on a speed cube for Years 3 to 6 | `cube-cracker/` | https://aldertonsmc.github.io/Classmate/cube-cracker/ |
| Pin Drop: geography on a 3D globe for Years 3 to 6 | `pin-drop/` | https://aldertonsmc.github.io/Classmate/pin-drop/ |
| Wild Track: wildlife science for Years 3 to 6 | `wild-track/` | https://aldertonsmc.github.io/Classmate/wild-track/ |

There is no build step: the files here are the files that are served. To run a game locally, start `python3 -m http.server` in this folder and open `http://localhost:8000/added-time/`.

## The Classmate app

The front page is an installable app that holds every game. It is one page (`index.html`) with three views switched by the address: `#games` (the default), `#records` and `#grown-ups`.

| File | Job |
| --- | --- |
| `index.html` | The markup for all three views, the sheets and the icons. No inline script or style (a Content-Security-Policy tag enforces it). |
| `home/boot.js` | Runs before first paint: sets light or dark, and skips the launch moment when coming back from a game. |
| `home/home.css` | All styles. Colours are tokens at the top; dark is the `[data-theme="dark"]` block. |
| `home/home.js` | Views, the player, stars and ranks, Records, Grown-ups, install, toasts and the loading cover into a game. |
| `home/avatars.js` | The eight player faces, drawn in SVG. |
| `home/saves.js` | Read-only summaries of each game's save (`window.ClassmateSaves`). |
| `home/offline.js` | Registers every service worker and reports what is saved for offline play (`window.ClassmateOffline`). `home/home.js` never registers a worker. |
| `home/art/` | Key art with no lettering: `<game>.jpg` for the hero and loading cover, `<game>-tile.webp` for tiles. |

How it behaves:

- The app keeps its own small record under the key `classmate.v1`: the player (nickname, year, face), the last game opened, which days a game was opened, and the appearance setting. The default nickname is "Player". Nothing is sent anywhere.
- Stars are never stored by the app. Every time the front page is shown it reads the four game saves again and adds up their stars. Added Time leaves its star count in `classmate.note.added-time`.
- Anything read from storage is put on the page as plain text only, never as HTML.
- "Clear everything on this device" in Grown-ups removes `classmate.v1`, `wingrun.v1`, `classmate.note.added-time`, `wildtrack.v1`, `pindrop.v1`, `cubecracker.v1`, `cubecracker.v1.ui`, `cubecracker.v1.bad` and the `wildtrack` database. It does not touch caches.
- When the front page's files change, re-make the file list in `sw.js` and raise its `CACHE`, and raise `VERSION` at the top of `home/home.js`.
- To add a game: add it to `GAMES` in `home/saves.js` and in `home/home.js` (name, sub-line, subject, the line for an empty Records card), add its tile to `index.html` and its credits link to the Credits sheet, and add its two pictures to `home/art/`. Rank thresholds are the `RANKS` list in `home/home.js`.

## Adding or changing a game

- All games share one web address, so start each game's storage keys and cache names with something of its own. Added Time uses the save key `wingrun.v1`; changing it would lose players' records.
- When Added Time's files change, raise the number in `CACHE` in `added-time/sw.js`, and add any new file to `FILES` there so it works offline.
- Wild Track uses the save key `wildtrack.v1` and keeps the player's photos in an IndexedDB database called `wildtrack`. It has no service worker yet, so it needs a connection to load.
- Pin Drop uses the save key `pindrop.v1` and caches starting `pindrop-`. Its places are in `pin-drop/js/places.js`; star and stamp targets are at the top of `pin-drop/js/game.js`. When its files change, raise `CACHE` in `pin-drop/sw.js`.
- Records are kept on each player's own device. Nothing is sent anywhere.

## Credits

Third-party models, animations, sounds and fonts, with their licences, are listed in `added-time/CREDITS.txt` and `wild-track/CREDITS.txt`. They stay under their own terms. In particular the Mixamo animations are included only as part of the game and are not offered as separate assets.
