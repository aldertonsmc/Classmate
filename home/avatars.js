// Classmate: the eight player faces. One shared build (background disc, head, two eyes) so they look like a family.
// Every string here is fixed artwork written in this file; nothing from storage is ever mixed in.
(function (root) {
  "use strict";
  var INK = "#1b2340";
  var eyes = '<circle cx="25" cy="33" r="2.6" fill="' + INK + '"/><circle cx="39" cy="33" r="2.6" fill="' + INK + '"/>';
  var head = function (c) { return '<circle cx="32" cy="35" r="20" fill="' + c + '"/>'; };
  var mane = "";
  for (var i = 0; i < 10; i++) {
    var a = (i / 10) * Math.PI * 2;
    mane += '<circle cx="' + (32 + Math.cos(a) * 20).toFixed(1) + '" cy="' + (35 + Math.sin(a) * 20).toFixed(1) + '" r="6.5" fill="#e58a2b"/>';
  }
  var ART = {
    fox: ["#ffe2c2", "Fox",
      '<path d="M13.5 25 16.5 6.5 30 17zM50.5 25 47.5 6.5 34 17z" fill="#f58a3c"/><path d="M17.5 19 18.6 11 24.5 15.8zM46.5 19 45.4 11 39.5 15.8z" fill="#7a3a12"/>' +
      head("#f58a3c") + '<path d="M32 37.5c-7 0-14.500 5-16.700 8.500a20 20 0 0 0 33.400 0C46.500 42.500 39 37.500 32 37.500z" fill="#fff"/>' + eyes + '<circle cx="32" cy="41.500" r="2.500" fill="' + INK + '"/>'],
    owl: ["#e3eeff", "Owl",
      '<path d="M15 24 14.500 9 27 17zM49 24 49.500 9 37 17z" fill="#6f52b8"/>' + head("#8a6bd1") +
      '<circle cx="25" cy="33" r="8" fill="#fff3d6"/><circle cx="39" cy="33" r="8" fill="#fff3d6"/>' + eyes + '<path d="M28.800 39.500h6.400L32 44.500z" fill="#ffb020"/>'],
    cat: ["#ffe9ef", "Cat",
      '<path d="M13.500 26 15.500 7 29 17zM50.500 26 48.500 7 35 17z" fill="#5f6b8a"/><path d="M17.500 19.500 18.500 11.500 24.500 16.200zM46.500 19.500 45.500 11.500 39.500 16.200z" fill="#ff9db5"/>' +
      head("#5f6b8a") + '<circle cx="25" cy="33" r="3.800" fill="#fff"/><circle cx="39" cy="33" r="3.800" fill="#fff"/><circle cx="25" cy="33" r="2.200" fill="' + INK + '"/><circle cx="39" cy="33" r="2.200" fill="' + INK + '"/>' +
      '<path d="M29.600 39.500h4.800L32 42.500z" fill="#ff9db5"/><path d="M22 41.500l-7.500-1.500M22 43.500h-7.500M22 45.500l-7.500 1.500M42 41.500l7.500-1.500M42 43.500h7.500M42 45.500l7.500 1.500" stroke="#dfe4f0" stroke-width="1.300" stroke-linecap="round" fill="none"/>'],
    panda: ["#e2f5e6", "Panda",
      '<circle cx="17" cy="19" r="7" fill="' + INK + '"/><circle cx="47" cy="19" r="7" fill="' + INK + '"/>' + head("#fff") +
      '<ellipse cx="24.500" cy="33" rx="5.500" ry="6.800" transform="rotate(18 24.500 33)" fill="' + INK + '"/><ellipse cx="39.500" cy="33" rx="5.500" ry="6.800" transform="rotate(-18 39.500 33)" fill="' + INK + '"/>' +
      '<circle cx="25.300" cy="32.500" r="2.100" fill="#fff"/><circle cx="38.700" cy="32.500" r="2.100" fill="#fff"/><ellipse cx="32" cy="42" rx="2.800" ry="2.100" fill="' + INK + '"/>'],
    frog: ["#fff3d6", "Frog",
      '<circle cx="21.500" cy="19.500" r="7.500" fill="#3fb56b"/><circle cx="42.500" cy="19.500" r="7.500" fill="#3fb56b"/>' + head("#3fb56b") +
      '<circle cx="21.500" cy="19.500" r="5" fill="#fff"/><circle cx="42.500" cy="19.500" r="5" fill="#fff"/><circle cx="22.500" cy="20" r="2.600" fill="' + INK + '"/><circle cx="41.500" cy="20" r="2.600" fill="' + INK + '"/>' +
      '<path d="M22.500 39.500Q32 48 41.500 39.500" stroke="' + INK + '" stroke-width="2.300" stroke-linecap="round" fill="none"/>'],
    lion: ["#eaf2ff", "Lion",
      mane + '<circle cx="32" cy="35" r="17" fill="#ffc94d"/>' + eyes + '<path d="M29.200 39h5.600L32 42.500z" fill="' + INK + '"/>'],
    penguin: ["#dff3f7", "Penguin",
      head(INK) + '<circle cx="25.500" cy="36.500" r="9.500" fill="#fff"/><circle cx="38.500" cy="36.500" r="9.500" fill="#fff"/>' +
      '<circle cx="25.500" cy="34.500" r="2.600" fill="' + INK + '"/><circle cx="38.500" cy="34.500" r="2.600" fill="' + INK + '"/><path d="M28.500 40h7L32 45z" fill="#ffb020"/>'],
    robot: ["#ecdfc6", "Robot",
      '<path d="M32 18V10" stroke="#7a84a3" stroke-width="2.600" stroke-linecap="round"/><circle cx="32" cy="8.500" r="3.800" fill="#ffb020"/>' +
      '<rect x="8.500" y="29" width="6" height="11" rx="2.500" fill="#9aa6c6"/><rect x="49.500" y="29" width="6" height="11" rx="2.500" fill="#9aa6c6"/>' +
      '<rect x="12" y="17" width="40" height="36" rx="9" fill="#c7d0e6"/><circle cx="25" cy="32" r="4.200" fill="#2f7df6"/><circle cx="39" cy="32" r="4.200" fill="#2f7df6"/>' +
      '<rect x="24.500" y="41.500" width="15" height="4.200" rx="2.100" fill="#55607e"/>'],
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
