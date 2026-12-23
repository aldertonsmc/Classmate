/* Wing Run: team kits. Colours only, no badges. pattern: plain, stripes or sleeves (shirt2 is the second colour). */
(function () {
  const WR = (window.WR = window.WR || {});
  const T = (id, name, shirt, shirt2, pattern, shorts, socks, trim, num) => ({ id, name, shirt, shirt2, pattern, shorts, socks, trim, num });
  // The 20 Premier League clubs of 2026/27 (checked 22 December 2026). Update this list each summer.
  WR.TEAMS = [
    T("arsenal", "Arsenal", "#EF0107", "#ffffff", "sleeves", "#ffffff", "#EF0107", "#ffffff", "#ffffff"),
    T("villa", "Aston Villa", "#670E36", "#95BFE5", "sleeves", "#ffffff", "#95BFE5", "#95BFE5", "#ffffff"),
    T("bournemouth", "Bournemouth", "#DA291C", "#111111", "stripes", "#111111", "#111111", "#DA291C", "#ffffff"),
    T("brentford", "Brentford", "#E30613", "#ffffff", "stripes", "#111111", "#111111", "#E30613", "#111111"),
    T("brighton", "Brighton", "#0057B8", "#ffffff", "stripes", "#ffffff", "#0057B8", "#ffffff", "#0b1d4d"),
    T("chelsea", "Chelsea", "#034694", "#034694", "plain", "#034694", "#ffffff", "#ffffff", "#ffffff"),
    T("coventry", "Coventry City", "#59CBE8", "#59CBE8", "plain", "#59CBE8", "#59CBE8", "#ffffff", "#0b1d4d"),
    T("palace", "Crystal Palace", "#C4122E", "#1B458F", "stripes", "#1B458F", "#1B458F", "#C4122E", "#ffffff"),
    T("everton", "Everton", "#003399", "#003399", "plain", "#ffffff", "#ffffff", "#ffffff", "#ffffff"),
    T("fulham", "Fulham", "#ffffff", "#ffffff", "plain", "#111111", "#ffffff", "#111111", "#111111"),
    T("hull", "Hull City", "#F5A12D", "#111111", "stripes", "#111111", "#F5A12D", "#111111", "#ffffff"),
    T("ipswich", "Ipswich Town", "#0033A0", "#0033A0", "plain", "#ffffff", "#0033A0", "#ffffff", "#ffffff"),
    T("leeds", "Leeds United", "#ffffff", "#ffffff", "plain", "#ffffff", "#ffffff", "#FFCD00", "#1D428A"),
    T("liverpool", "Liverpool", "#C8102E", "#C8102E", "plain", "#C8102E", "#C8102E", "#ffffff", "#ffffff"),
    T("mancity", "Manchester City", "#6CABDD", "#6CABDD", "plain", "#ffffff", "#6CABDD", "#1C2C5B", "#1C2C5B"),
    T("manutd", "Manchester United", "#DA291C", "#DA291C", "plain", "#ffffff", "#111111", "#ffffff", "#ffffff"),
    T("newcastle", "Newcastle United", "#111111", "#ffffff", "stripes", "#111111", "#111111", "#ffffff", "#E03A3E"),
    T("forest", "Nottingham Forest", "#DD0000", "#DD0000", "plain", "#ffffff", "#DD0000", "#ffffff", "#ffffff"),
    T("sunderland", "Sunderland", "#EB172B", "#ffffff", "stripes", "#111111", "#111111", "#EB172B", "#111111"),
    T("tottenham", "Tottenham Hotspur", "#ffffff", "#ffffff", "plain", "#132257", "#132257", "#132257", "#132257"),
  ];
  // Clubs no longer in the league: not offered, but a player already saved in one of these kits keeps it until he picks again.
  const PAST = [
    T("burnley", "Burnley", "#6C1D45", "#99D6EA", "sleeves", "#ffffff", "#6C1D45", "#99D6EA", "#ffffff"),
    T("leicester", "Leicester City", "#0053A0", "#0053A0", "plain", "#ffffff", "#0053A0", "#FDBE11", "#ffffff"),
    T("middlesbrough", "Middlesbrough", "#E2231A", "#E2231A", "plain", "#E2231A", "#E2231A", "#ffffff", "#ffffff"),
    T("sheffutd", "Sheffield United", "#EE2737", "#ffffff", "stripes", "#111111", "#111111", "#EE2737", "#111111"),
    T("southampton", "Southampton", "#D71920", "#ffffff", "stripes", "#111111", "#ffffff", "#D71920", "#111111"),
    T("westham", "West Ham United", "#7A263A", "#1BB1E7", "sleeves", "#ffffff", "#7A263A", "#1BB1E7", "#ffffff"),
    T("wolves", "Wolves", "#FDB913", "#FDB913", "plain", "#111111", "#FDB913", "#111111", "#111111"),
  ];
  WR.HAIR = [["Black", "#17120f"], ["Brown", "#5a3820"], ["Blonde", "#e3c16f"]];
  WR.teamById = (id) => WR.TEAMS.concat(PAST).find((t) => t.id === id) || WR.teamById("tottenham");
  WR.isLight = (hex) => {
    const n = parseInt(hex.slice(1), 16);
    return ((n >> 16) & 255) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114 > 150;
  };
  // Which footballer is on the pitch: the saved one, or the one being tried on the setup screen.
  WR.kindNow = () => { const d = WR.store.data; return ((d.draft && d.draft.kind) || d.player.kind) === "girl" ? "girl" : "boy"; };
  // The look of the current player: name, shirt number, kit and hair.
  WR.look = () => {
    const p = WR.store.data.player;
    return { name: p.name, number: p.number, hair: p.hair, kit: WR.teamById(p.team) };
  };
})();
