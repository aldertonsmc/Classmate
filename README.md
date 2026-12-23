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

The front page (`index.html`, with its files in `home/`, `manifest.webmanifest` and `sw.js`) is an installable app that holds every game. Its worker uses caches starting `classmate-` and also asks each game's own worker to install, so all games are saved for offline play. When the front page's files change, raise `CACHE` in `sw.js`. When a game is added, add its tile to `index.html`, its `sw.js` to the list in `home/home.js` and its picture to `FILES` in `sw.js`.

## Adding or changing a game

- All games share one web address, so start each game's storage keys and cache names with something of its own. Added Time uses the save key `wingrun.v1`; changing it would lose players' records.
- When Added Time's files change, raise the number in `CACHE` in `added-time/sw.js`, and add any new file to `FILES` there so it works offline.
- Wild Track uses the save key `wildtrack.v1` and keeps the player's photos in an IndexedDB database called `wildtrack`. It has no service worker yet, so it needs a connection to load.
- Pin Drop uses the save key `pindrop.v1` and caches starting `pindrop-`. Its places are in `pin-drop/js/places.js`; star and stamp targets are at the top of `pin-drop/js/game.js`. When its files change, raise `CACHE` in `pin-drop/sw.js`.
- Records are kept on each player's own device. Nothing is sent anywhere.

## Credits

Third-party models, animations, sounds and fonts, with their licences, are listed in `added-time/CREDITS.txt` and `wild-track/CREDITS.txt`. They stay under their own terms. In particular the Mixamo animations are included only as part of the game and are not offered as separate assets.
