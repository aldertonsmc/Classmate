/* Added Time: the celebrations. Each is a motion-captured move; most are unlocked by winning stars.
   move: how it is played. clip is the recording in models/party.json (or models/moves.json for the first two);
   once and then: play it through and carry on with another; face: turn him side-on (radians); travel: it carries him over the grass. */
(function () {
  const WR = window.WR;
  WR.PARTIES = [
    { id: "win", name: "Fist pump", stars: 0, move: {} },
    { id: "dance", name: "Hip hop", stars: 0, move: {} },
    { id: "moonwalk", name: "Moonwalk", stars: 0, move: { clip: "Moonwalk", once: true, then: "groove", face: Math.PI / 2, travel: true, fade: 0.3 } },
    { id: "chicken", name: "Chicken dance", stars: 3, move: { clip: "Chicken" } },
    { id: "backflip", name: "Backflip", stars: 6, move: { clip: "Backflip", once: true, then: "cheer", travel: true, fade: 0.2 } },
    { id: "silly", name: "Silly dance", stars: 10, move: { clip: "Silly" } },
    { id: "cartwheel", name: "Cartwheel", stars: 15, move: { clip: "Cartwheel", once: true, then: "cheer", face: Math.PI / 2, travel: true, fade: 0.25 } },
    { id: "cossack", name: "Cossack kicks", stars: 20, move: { clip: "Cossack" } },
    { id: "charleston", name: "Charleston", stars: 26, move: { clip: "Charleston" } },
    { id: "disco", name: "Disco", stars: 33, move: { clip: "Disco" } },
    { id: "breakdance", name: "Breakdance", stars: 42, move: { clip: "Breakdance", once: true, then: "win", travel: true, fade: 0.3 } },
    { id: "stomp", name: "Stomp", stars: 52, move: { clip: "Stomp" } },
  ];
  // moves used after a celebration, or for a quieter result: not on the list to choose from
  WR.PARTY_EXTRA = [{ id: "groove", move: { clip: "Groove" } }, { id: "cheer", move: { clip: "Cheer" } }];
  // Which celebration fits a result. A record or two stars and up earns his own pick; one star a cheer; nothing, a breather.
  let last = "";
  WR.partyFor = (stars, record) => {
    if (stars < 1 && !record) return "idle";
    if (stars < 2 && !record) return "cheer";
    const d = WR.store.data, have = WR.Goals.allStars(), open = WR.PARTIES.filter((p) => p.stars <= have);
    const mine = open.find((p) => p.id === d.party);
    if (mine) return mine.id;
    const pool = open.filter((p) => p.id !== last); // mix it up: never the same one twice running
    last = pool[Math.floor(Math.random() * pool.length)].id;
    return last;
  };
})();
