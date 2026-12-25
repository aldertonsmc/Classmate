// Cube Cracker: names and tuning numbers. No imports. Runs in the browser and in Node.

export const GAME_NAME = "Cube Cracker";
export const SAVE_KEY = "cubecracker.v1";
export const SAVE_VERSION = 2;            // 2 adds best splits, daily "started", skins. Version 1 saves load as they are.
export const DEFAULT_NAME = "Player";

// Solve rules
export const PENALTY_MS = 2000;       // added for each wrong answer
export const CHAIN_MS = 2500;         // (old name) the shortest chain window
export const CHAIN_MIN_MS = 2500;     // chain window = the puzzle's 2 star pace per turn, never under this
export const SHOW_ANSWER_AFTER = 2;   // wrong tries on one question before the answer is shown faintly
export const INSPECTION_MS = 3000;    // 3-2-1 before GO
export const INSPECTION_RETRY_MS = 1500;  // a quicker 3-2-1 when the same puzzle is started again
export const SWALLOW_MS = 180;        // digits typed this soon after a right answer are a slip: ignored
export const WRONG_LOCK_MS = 400;     // after a wrong answer the wrong digits show red and keys wait this long
export const CHOICE_SHOW_MS = 600;    // Yes/No: after a wrong tap the right tile flashes this long, then a new question
export const COMEBACK_TURNS = 3;      // a missed fact is asked again this many turns later in the same solve
export const STUCK_MS = 8000;         // nothing typed for this long (or 2.5 chain windows): show the answer faintly
export const STUCK_WINDOWS = 2.5;
export const NEAR_MISS = 0.10;        // within this share of the best counts as "so close"
export const TENSE_TURNS = 3;         // the last turns of a solve: pips pulse, a tick rises
export const LAST_TURN_MS = 320;      // the final turn is slower and deeper
export const CELEBRATE_MS = { full: 2600, short: 1000 };
export const BEST_FULL_MIN = 0.02;    // a new best gets the full party only if it is faster by this share (2%)
export const CHAIN_MILESTONES = [3, 5, 8, 12, 16, 20];
export const CHAIN_WORDS = ["Nice!", "Flow!", "On fire!", "Unstoppable!", "Legend!", "Cube master!"];
export const GHOST_HIDE_BEHIND_MS = 10000;   // further behind the ghost than this: the ghost hides, the chip says "Keep going!"
export const GO_REACTION_MS = 700;    // taken off the first answer of a solve before it is judged slow (the GO reaction)
export const SLOW_FACT_MS = null;     // a "slow" answer is one over the pack's chain window; a number here overrides that
export const FEEDBACK_MS = 900;       // the "7 × 8 = 56 in 1.2 s" chip fades after this
export const FEEDBACK_MIN_MS = 300;   // under this the chip does not show a time
export const HINT_WORDS_TIMES = 3;    // "Type it in" is written under the first few faint answers a player ever sees
export const MAX_SOLVES_KEPT = 50;    // solves kept per puzzle

export const SHELVES = [
  { shelf: 3, title: "Year 3", type: "cube2", blurb: "2 × 2 cubes" },
  { shelf: 4, title: "Year 4", type: "cube3", blurb: "3 × 3 cubes" },
  { shelf: 5, title: "Year 5", type: "mirror", blurb: "Mirror cubes" },
  { shelf: 6, title: "Year 6", type: "cube4", blurb: "4 × 4 cubes" },
];

// Default scramble length by puzzle type (a puzzle may set its own).
export const TURNS = { cube2: 12, cube3: 20, mirror: 20, cube4: 28 };

// Star pace: milliseconds PER TURN. Star target = pace × turns.
// Stars: 1 = cracked it at any time (the first number is only a "steady" marker now),
// 2 and 3 = the second and third numbers, crown = CROWN_FACTOR × the third.
// Tuned for a child typing on a phone keypad (typing a two digit answer is about 1 s by itself).
export const PACE = {
  warm:     [4200, 2800, 1800],   // 2, 5, 10 times tables
  table:    [4500, 3000, 2000],   // one or two digit answers
  bigTable: [5000, 3400, 2300],   // 11 and 12 times tables: many three digit answers
  square:   [4500, 3000, 2000],
  cube:     [5500, 3800, 2600],
  tap:      [3500, 2400, 1500],   // choice tiles, quick recall (primes to 20)
  tapThink: [5000, 3500, 2400],   // choice tiles that need working out (primes to 100)
  factor:   [5000, 3400, 2300],
  tens:     [5500, 4000, 2800],   // up to four digits to type
  order:    [7000, 5000, 3500],   // order of operations: two steps
  hcflcm:   [8000, 5500, 4000],
  percent:  [7000, 5000, 3500],
  algebra:  [8000, 5500, 4000],
  mean:     [10000, 7000, 5000],  // add three or four numbers, then divide
};

export const CROWN_FACTOR = 0.65;     // crown time = this × the 3 star time (1.3 s a turn for tables)

// To open a shelf above the player's own year you need, on the shelf BEFORE it,
// this many stars AND this many puzzles cracked. (Shelf 3 has 5 puzzles, shelf 4 has 7, shelf 5 has 6.)
// Year 4: cracking all five Year 3 cubes opens it at any speed (5 stars); a quick child still
// needs 4 cracked, so at least 4 solves, never 3.
export const UNLOCK_STARS = { 4: 5, 5: 9, 6: 8 };
export const UNLOCK_CRACKED = { 4: 4, 5: 5, 6: 4 };

// Tables Check (copies the Year 4 Multiplication Tables Check).
export const CHECK = {
  questions: 25,
  limitMs: 6000,        // time allowed for each question
  pauseMs: 3000,        // gap between questions in the real check (not used: ours is gapMs)
  gapMs: 1000,          // a breather between questions, the next one hidden
  swallowMs: 250,       // stray digits ignored after an answer
  stars: [15, 20, 25],  // score needed for 1, 2, 3 stars
  crackScore: 15,       // under this the puzzle is not "cracked" and stays scrambled on the shelf
  flurryMs: 90,         // at the end the turns still owed play out this fast (score 15 or more)
  // How many questions each table may have: [fewest, most]. The table is the first number.
  perTable: {
    2: [0, 2], 3: [1, 3], 4: [1, 3], 5: [1, 3], 6: [2, 4], 7: [2, 4],
    8: [2, 4], 9: [2, 4], 10: [0, 2], 11: [1, 3], 12: [2, 4],
  },
  emphasis: { 6: 3, 7: 3, 8: 3, 9: 3, 12: 3 },   // extra pull when filling the spare places
};

// Tables packs: share of questions that are division or missing-number (the rest are a × b).
export const MIX_OTHER = 0.34;
export const RARE_ONES = 0.06;        // relative weight of a "× 1" fact (a normal fact is 1)
export const AVOID_RECENT = 4;        // do not repeat any of the last few facts (fewer in tiny packs)

// Learning engine
export const LEARN = {
  fastMs: 3000,          // average at or under this = "fast"
  steadyMs: 5500,        // average at or under this = "steady", slower = "learning"
  capMs: 15000,          // one answer never counts as slower than this
  smooth: 0.4,           // how much the newest answer moves the average
  missDecay: 0.6,        // how quickly an old mistake is forgiven
  weightUnseen: 3,
  weightFast: 1,
  weightSteady: 1.8,
  weightLearning: 4,
  weightMax: 8,
  restDays: 7,           // a fact not seen for this long gets a small boost
  sessionLog: 300,       // answers remembered in memory for the result screen
};

// Daily Scramble: what each year gets. "parts" are [pack, share].
export const DAILY = {
  3: { type: "cube2", turns: 12, pace: "table", parts: [["tables:2,3,4,5,8,10", 1]] },
  4: { type: "cube3", turns: 20, pace: "table", parts: [["all", 1]] },
  5: { type: "mirror", turns: 20, pace: "factor",
       parts: [["all", 0.4], ["square", 0.15], ["cube", 0.1], ["factor", 0.15], ["tens", 0.2]] },
  6: { type: "cube4", turns: 24, pace: "order",
       parts: [["order", 0.35], ["hcflcm", 0.2], ["all", 0.25], ["tens", 0.2]] },
};

// "Fix these": a short solve made from the slowest and missed facts of the last result.
export const FIX = { turns: 6, facts: 3, type: "cube2", fixedMs: 4000 };

// Rewards earned with stars (skins) and Daily streaks (mats). Data only: the stage applies the colours.
// colours: sticker colours for faces U D L R F B. body: the plastic between stickers.
// finish: "gloss" | "matte" | "metal" | "glow". Mats: colour of the mat, accent for its lines.
export const REWARDS = {
  skins: [
    { id: "classic",  name: "Classic",     stars: 0,  body: "#0b0d10", finish: "gloss",
      colours: { U: "#ffffff", D: "#ffd60a", L: "#ff8413", R: "#ff3b47", F: "#19c46b", B: "#3b82ff" } },
    { id: "stickerless", name: "Stickerless", stars: 1, body: null, finish: "matte",
      colours: { U: "#f4f6f8", D: "#ffe24a", L: "#ff9a3d", R: "#ff5964", F: "#3ddc84", B: "#4d96ff" } },
    { id: "carbon",   name: "Carbon",      stars: 4,  body: "#15181c", finish: "matte",
      colours: { U: "#e8edf2", D: "#f2c200", L: "#f07000", R: "#e02030", F: "#10a858", B: "#2a6ae0" } },
    { id: "neon",     name: "Neon",        stars: 9, body: "#05070a", finish: "glow",
      colours: { U: "#f5ffff", D: "#f6ff3a", L: "#ff9d2e", R: "#ff3d81", F: "#39ff9c", B: "#35c8ff" } },
    { id: "pastel",   name: "Pastel",      stars: 16, body: "#f3eee8", finish: "matte",
      colours: { U: "#ffffff", D: "#ffe9a3", L: "#ffc9a1", R: "#ffa8b4", F: "#b4ecc4", B: "#abd0ff" } },
    { id: "galaxy",   name: "Galaxy",      stars: 26, body: "#0a0620", finish: "gloss",
      colours: { U: "#e9e4ff", D: "#ffd36b", L: "#ff7ad9", R: "#ff4f6d", F: "#45e0c8", B: "#6c63ff" } },
    { id: "gold",     name: "Gold",        stars: 40, body: "#2a1c05", finish: "metal",
      // (six shades of gold could not be told apart on a cube: jewel-metal tiles on a gold body, as the stage draws it)
      colours: { U: "#fff3d0", D: "#ffc21a", L: "#ff7a1a", R: "#e0243a", F: "#12b86a", B: "#2f6df0" } },
  ],
  mats: [
    { id: "studio",  name: "Studio",   streak: 0,  colour: "#0d2429", accent: "#3dffd2" },
    { id: "ember",   name: "Ember",    streak: 2,  colour: "#2b1408", accent: "#ffb020" },
    { id: "aurora",  name: "Aurora",   streak: 5,  colour: "#0c1f3a", accent: "#7df9ff" },
    { id: "royal",   name: "Royal",    streak: 10, colour: "#22103a", accent: "#ffd60a" },
  ],
};

// The First cube: every new player's very first solve, whatever their year. Not on the shelf.
// It always ends with the first skin (REWARDS.skins[1]).
export const FIRST = { id: "first", type: "cube2", turns: 12, pace: "warm", packYear3: "tables:2,5,10", pack: "all",
  // the oldest start on a proper 3 × 3 with facts that suit them
  5: { type: "cube3", pack: "tables:3,4,6,7,8,9", pace: "table" }, 6: { type: "cube3", pack: "tables:6,7,8,9,11,12", pace: "table" } };

// Versus (pass the phone): the grown-up starts with this much time already on the clock.
export const VERSUS = {
  handicaps: [
    { ms: 0, label: "Fair" },
    { ms: 5000, label: "+5 s" },
    { ms: 10000, label: "+10 s" },
    { ms: 20000, label: "+20 s" },
  ],
  defaultMs: 5000,
  tryFairAfter: 3,      // child wins in a row at a handicap before "Try Fair?" is suggested
};
