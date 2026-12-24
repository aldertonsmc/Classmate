// Classmate: the eight player faces. One family: the same disc, the same eyes (ink dot with a white glint, wrapped in
// <g class="eye"> so the home screen can make them blink), a mouth on every face and soft cheeks.
// Every string here is fixed artwork written in this file; nothing from storage is ever mixed in.
(function (root) {
  "use strict";
  var INK = "#1b2340";
  function eye(x, y) { return '<g class="eye"><circle cx="' + x + '" cy="' + y + '" r="3" fill="' + INK + '"/><circle cx="' + (x + 1) + '" cy="' + (y - 1) + '" r="1" fill="#fff"/></g>'; }
  function eyes(y, x1, x2) { return eye(x1 || 25, y) + eye(x2 || 39, y); }
  function smile(y, w) { w = w || 8; return '<path d="M' + (32 - w / 2) + " " + y + "q" + w / 2 + " " + (w * 0.44).toFixed(1) + " " + w + ' 0" stroke="' + INK + '" stroke-width="2" stroke-linecap="round" fill="none"/>'; }
  function cheeks(y, x) { x = x || 21; return '<circle cx="' + x + '" cy="' + y + '" r="3" fill="#ff8fa3" opacity=".45"/><circle cx="' + (64 - x) + '" cy="' + y + '" r="3" fill="#ff8fa3" opacity=".45"/>'; }
  function head(c, r) { return '<circle cx="32" cy="35" r="' + (r || 20) + '" fill="' + c + '"/>'; }
  var mane = "";
  for (var i = 0; i < 12; i++) {
    var a = (i / 12) * Math.PI * 2;
    mane += '<circle cx="' + (32 + Math.cos(a) * 19.5).toFixed(1) + '" cy="' + (35 + Math.sin(a) * 19.5).toFixed(1) + '" r="6.2" fill="#e07b1a"/>';
  }
  var ART = {
    fox: ["#ffe2c2", "Fox",
      '<path d="M13.5 25 16.5 6.5 30 17zM50.5 25 47.5 6.5 34 17z" fill="#f58a3c" stroke="#f58a3c" stroke-width="2" stroke-linejoin="round"/>' +
      '<path d="M18 19 19 11.5 24.500 16zM46 19 45 11.500 39.500 16z" fill="#fff" stroke="#fff" stroke-width="1" stroke-linejoin="round"/>' +
      head("#f58a3c") + '<path d="M32 15.200c4 0 7 1.300 9 2.800L32 29.500 23 18c2-1.500 5-2.800 9-2.800z" fill="#e06f1f"/>' +
      '<path d="M32 37.500c-7 0-14.500 5-16.700 8.500a20 20 0 0 0 33.400 0C46.500 42.500 39 37.500 32 37.500z" fill="#fff"/>' +
      cheeks(41, 20.500) + eyes(32) + '<ellipse cx="32" cy="41.300" rx="2.800" ry="2.200" fill="' + INK + '"/>' + smile(45.500, 7)],
    owl: ["#e3eeff", "Owl",
      '<ellipse cx="18.500" cy="18.500" rx="3.600" ry="7.500" transform="rotate(-38 18.500 18.500)" fill="#6f52b8"/><ellipse cx="45.500" cy="18.500" rx="3.600" ry="7.500" transform="rotate(38 45.500 18.500)" fill="#6f52b8"/>' +
      head("#8a6bd1") + '<ellipse cx="32" cy="45" rx="11.500" ry="8.500" fill="#a78bea"/>' +
      '<path d="M26.500 47.500q2.700 2 5.500 0M32 47.500q2.700 2 5.500 0M29.200 51q2.800 2 5.600 0" stroke="#8a6bd1" stroke-width="1.400" stroke-linecap="round" fill="none"/>' +
      '<circle cx="24.500" cy="32" r="8.200" fill="#fff3d6"/><circle cx="39.500" cy="32" r="8.200" fill="#fff3d6"/>' + eyes(32, 25, 39) +
      '<path d="M29.300 38.500h5.400L32 43z" fill="#ffb020" stroke="#ffb020" stroke-width="1.600" stroke-linejoin="round"/>'],
    cat: ["#ffe9ef", "Cat",
      '<path d="M13.500 26 15.500 7 29 17zM50.500 26 48.500 7 35 17z" fill="#8f9bbd" stroke="#8f9bbd" stroke-width="2" stroke-linejoin="round"/>' +
      '<path d="M18 19.500 19 12 24.500 16.200zM46 19.500 45 12 39.500 16.200z" fill="#ff9db5" stroke="#ff9db5" stroke-width="1" stroke-linejoin="round"/>' +
      head("#8f9bbd") + '<path d="M27.500 16.500 29 22M32 15.500V21.500M36.500 16.500 35 22" stroke="#6f7ba0" stroke-width="2" stroke-linecap="round" fill="none"/>' +
      '<ellipse cx="32" cy="43.500" rx="9.500" ry="7" fill="#dfe5f5"/>' + cheeks(41, 19.500) + eyes(32) +
      '<path d="M29.800 39.200h4.400L32 41.800z" fill="#ff7f9f" stroke="#ff7f9f" stroke-width="1.400" stroke-linejoin="round"/>' + smile(44.500, 7) +
      '<path d="M20 43.500l-6.500-1M20 46.500l-6.500 1.300M44 43.500l6.500-1M44 46.500l6.500 1.300" stroke="#6f7ba0" stroke-width="1.300" stroke-linecap="round" fill="none"/>'],
    panda: ["#e2f5e6", "Panda",
      '<circle cx="17" cy="19" r="7.200" fill="#27305a"/><circle cx="47" cy="19" r="7.200" fill="#27305a"/>' + head("#fff") +
      '<ellipse cx="24.500" cy="32.500" rx="5.800" ry="7" transform="rotate(18 24.500 32.500)" fill="#27305a"/><ellipse cx="39.500" cy="32.500" rx="5.800" ry="7" transform="rotate(-18 39.500 32.500)" fill="#27305a"/>' +
      '<circle cx="25" cy="32.500" r="3.900" fill="#fff"/><circle cx="39" cy="32.500" r="3.900" fill="#fff"/>' + eyes(32.500) +
      cheeks(43.500, 19.500) + '<ellipse cx="32" cy="41.500" rx="2.800" ry="2" fill="' + INK + '"/>' + smile(45.500, 7)],
    frog: ["#fff3d6", "Frog",
      '<circle cx="21.500" cy="19.500" r="7.800" fill="#3fb56b"/><circle cx="42.500" cy="19.500" r="7.800" fill="#3fb56b"/>' + head("#3fb56b") +
      '<ellipse cx="32" cy="45" rx="12" ry="7.500" fill="#7fd69b"/>' +
      '<circle cx="21.500" cy="19.500" r="5.400" fill="#fff"/><circle cx="42.500" cy="19.500" r="5.400" fill="#fff"/>' + eyes(20, 22, 42) +
      '<circle cx="19.500" cy="40" r="3" fill="#2a8a4d" opacity=".35"/><circle cx="44.500" cy="40" r="3" fill="#2a8a4d" opacity=".35"/><circle cx="30" cy="35" r=".9" fill="#2a8a4d"/><circle cx="34" cy="35" r=".9" fill="#2a8a4d"/>' + smile(41, 15)],
    lion: ["#eaf2ff", "Lion",
      mane + '<circle cx="15.500" cy="17" r="6" fill="#ffc64a"/><circle cx="48.500" cy="17" r="6" fill="#ffc64a"/><circle cx="15.500" cy="17" r="3" fill="#e07b1a"/><circle cx="48.500" cy="17" r="3" fill="#e07b1a"/>' +
      '<circle cx="32" cy="35" r="16.500" fill="#ffc64a"/><ellipse cx="32" cy="42.500" rx="8" ry="6" fill="#ffe3a0"/>' + cheeks(40, 21.500) + eyes(32) +
      '<path d="M29.800 38.300h4.400L32 41z" fill="#7a3d12" stroke="#7a3d12" stroke-width="1.600" stroke-linejoin="round"/><path d="M32 41v2.500" stroke="#7a3d12" stroke-width="1.600" stroke-linecap="round"/>' +
      '<path d="M27.500 43.500q2.250 2.600 4.500 0q2.250 2.600 4.500 0" stroke="' + INK + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>'],
    penguin: ["#dff3f7", "Penguin",
      head("#27305a") + '<ellipse cx="32" cy="46" rx="11" ry="8.500" fill="#fff"/><circle cx="25.500" cy="35" r="9" fill="#fff"/><circle cx="38.500" cy="35" r="9" fill="#fff"/>' +
      cheeks(41, 21.500) + eyes(33.500, 25.500, 38.500) +
      '<path d="M28.200 39.500h7.600L32 44z" fill="#ff9a1f" stroke="#ff9a1f" stroke-width="2" stroke-linejoin="round"/>' +
      '<ellipse cx="26" cy="56.500" rx="4" ry="2.200" fill="#ff9a1f"/><ellipse cx="38" cy="56.500" rx="4" ry="2.200" fill="#ff9a1f"/>'],
    robot: ["#dfe8ff", "Robot",
      '<path d="M32 18V10" stroke="#7a84a3" stroke-width="2.600" stroke-linecap="round"/><circle cx="32" cy="8.500" r="3.800" fill="#ffb020"/><circle cx="33" cy="7.500" r="1" fill="#fff" opacity=".8"/>' +
      '<rect x="8.500" y="29" width="6" height="11" rx="2.500" fill="#8e9cc8"/><rect x="49.500" y="29" width="6" height="11" rx="2.500" fill="#8e9cc8"/>' +
      '<rect x="12" y="17" width="40" height="36" rx="9" fill="#b8c6ee"/><path d="M19.500 20h25" stroke="#dbe3fb" stroke-width="2" stroke-linecap="round"/>' +
      '<rect x="17" y="24.500" width="30" height="14" rx="7" fill="#eef2ff"/>' + eyes(31.500) + cheeks(43.500, 19.500) +
      '<rect x="27" y="42.500" width="10" height="4" rx="2" fill="#55607e"/>'],
  };
  var IDS = Object.keys(ART);
  root.ClassmateAvatars = {
    IDS: IDS,
    name: function (id) { return (ART[id] || ART.fox)[1]; },
    has: function (id) { return Object.prototype.hasOwnProperty.call(ART, id); },
    // Fixed SVG markup for one face.
    svg: function (id) {
      var a = ART[id] || ART.fox;
      return '<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false"><circle cx="32" cy="32" r="32" fill="' + a[0] + '"/>' + a[2] + "</svg>";
    },
  };
})(window);
