/* Crosshair Forge — curated crosshair library. Every code is canonical (tests/codec.test.js checks it). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.VPresets = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const CATEGORIES = [
    { id: "all", label: "All" },
    { id: "original", label: "Original set" },
    { id: "dot", label: "Dots" },
    { id: "cross", label: "Crosses" },
    { id: "shape", label: "Shapes & Boxes" },
    { id: "dynamic", label: "Dynamic" },
    { id: "custom", label: "Custom Colours" },
    { id: "split", label: "ADS / Sniper" },
  ];
  const PRESETS = [
    {"name":"Micro Offset","cat":"original","desc":"Tiny cyan cross with a slightly taller vertical and a 1px dot.","code":"0;P;c;8;u;00E5FFFF;h;0;d;1;b;1;z;1;f;0;0l;2;0v;3;0g;1;0o;1;0a;1;0f;0;1b;0"},
    {"name":"Tick Cross","cat":"original","desc":"Gapless cyan ticks — wider than tall — around a 1px dot.","code":"0;P;c;8;u;00E5FFFF;h;0;d;1;b;1;z;1;f;0;0l;3;0v;2;0g;1;0o;0;0a;1;0f;0;1b;0"},
    {"name":"Small Dot","cat":"original","desc":"A clean 2px white dot.","code":"0;P;h;0;d;1;f;0;0b;0;1b;0"},
    {"name":"Classic Cross","cat":"original","desc":"Neon green 4px arms with a 2px gap.","code":"0;P;c;8;u;39FF14FF;h;0;b;1;f;0;0l;4;0o;2;0a;1;0f;0;1b;0"},
    {"name":"Wide Cross","cat":"original","desc":"Red long arms, 3px gap and a 1px dot.","code":"0;P;c;8;u;FF4655FF;h;0;d;1;b;1;z;1;f;0;0a;1;0f;0;1b;0"},
    {"name":"Framed Box","cat":"original","desc":"Thick inner frame with a smaller square frame nested inside.","code":"0;s;1;P;h;0;0t;10;0l;2;0v;2;0o;4;0a;1;0f;0;1t;6;1l;1;1v;1;1o;3;1m;0;1f;0;S;c;0"},
    {"name":"Micro Box","cat":"original","desc":"Tiny green hollow box with a centre dot.","code":"0;P;c;1;h;0;d;1;f;0;0t;6;0l;1;0o;1;0a;1;0f;0;1b;0"},
    {"name":"Box Bracket","cat":"original","desc":"Cross with an outer frame bracketing it.","code":"0;P;h;0;f;0;m;1;0l;3;0o;2;0a;1;0f;0;1t;8;1l;1;1o;2;1a;1;1m;0;1f;0"},
    {"name":"Nested Box","cat":"original","desc":"Box inside a box.","code":"0;P;h;0;f;0;0t;9;0l;1;0o;1;0a;1;0f;0;1t;3;1l;1;1o;4;1a;1;1m;0;1f;0"},
    {"name":"Solid Box","cat":"original","desc":"Big solid square frame.","code":"0;P;h;0;f;0;0t;10;0l;1;0o;2;0a;1;0f;0;1b;0"},
    {"name":"Factory Default","cat":"cross","desc":"VALORANT's out-of-the-box crosshair: white, outlined, dynamic outer lines.","code":"0"},
    {"name":"Pin Dot","cat":"dot","desc":"A single crisp cyan dot. Nothing else on screen.","code":"0;P;c;5;h;0;d;1;0b;0;1b;0"},
    {"name":"Outlined Dot","cat":"dot","desc":"White dot with a solid outline — readable on every map.","code":"0;P;o;1;d;1;z;3;0b;0;1b;0"},
    {"name":"Micro Dot","cat":"dot","desc":"One-pixel yellow dot for minimalists.","code":"0;P;c;4;h;0;d;1;z;1;0b;0;1b;0"},
    {"name":"Block Dot","cat":"dot","desc":"Big 6px square dot with a soft outline.","code":"0;P;c;1;o;0.8;d;1;z;6;0b;0;1b;0"},
    {"name":"Tight Plus","cat":"cross","desc":"Gapless white plus — static, no outlines.","code":"0;P;h;0;f;0;0l;3;0o;0;0a;1;0f;0;1b;0"},
    {"name":"Cyan Compact","cat":"cross","desc":"The classic small cyan cross with a 2px gap.","code":"0;P;c;5;h;0;f;0;0l;4;0o;2;0a;1;0f;0;1b;0"},
    {"name":"Gapless Green","cat":"cross","desc":"Short green plus with a dot welded into the middle.","code":"0;P;c;1;h;0;d;1;f;0;0l;2;0o;0;0a;1;0f;0;1b;0"},
    {"name":"Pink Precision","cat":"cross","desc":"Thin 1px pink lines with a 1px dot.","code":"0;P;c;6;h;0;d;1;z;1;f;0;0t;1;0l;3;0o;2;0a;1;0f;0;1b;0"},
    {"name":"Classic Outline","cat":"cross","desc":"White cross with a full-opacity outline.","code":"0;P;o;1;f;0;0l;4;0o;2;0a;1;0f;0;1b;0"},
    {"name":"Wide Sight","cat":"cross","desc":"Long red arms with a big gap and a centre dot.","code":"0;P;c;7;h;0;d;1;f;0;0o;4;0a;1;0f;0;1b;0"},
    {"name":"Tall Cross","cat":"cross","desc":"Vertical arms longer than horizontal — helps with head-height lineups.","code":"0;P;c;5;h;0;f;0;0l;3;0v;7;0g;1;0o;2;0a;1;0f;0;1b;0"},
    {"name":"Needle","cat":"shape","desc":"Vertical bar only (\"|\").","code":"0;P;h;0;f;0;0l;0;0g;1;0o;0;0a;1;0f;0;1b;0"},
    {"name":"Horizon","cat":"shape","desc":"Horizontal bar only (\"—\").","code":"0;P;c;4;h;0;f;0;0l;7;0v;0;0g;1;0o;0;0a;1;0f;0;1b;0"},
    {"name":"Hollow Box","cat":"shape","desc":"Short, thick lines close into a hollow square.","code":"0;P;c;1;h;0;f;0;0t;6;0l;1;0o;2;0a;1;0f;0;1b;0"},
    {"name":"Tiny Ring","cat":"shape","desc":"A small ring made of four 4px-thick stubs.","code":"0;P;c;4;h;0;f;0;0t;4;0l;1;0o;2;0a;1;0f;0;1b;0"},
    {"name":"Framed Dot","cat":"shape","desc":"Hollow cyan box with a dot in the centre.","code":"0;P;c;5;h;0;d;1;f;0;0t;8;0l;1;0a;1;0f;0;1b;0"},
    {"name":"Four Squares","cat":"shape","desc":"Four 3×3 squares around an empty centre.","code":"0;P;h;0;f;0;0t;3;0l;3;0a;1;0f;0;1b;0"},
    {"name":"Big Frame","cat":"shape","desc":"Outer lines form a large frame around a dot.","code":"0;P;c;5;h;0;d;1;f;0;0b;0;1t;10;1l;1;1o;4;1a;1;1m;0;1f;0"},
    {"name":"Bold Plus","cat":"shape","desc":"Thick, gapless red plus — impossible to lose.","code":"0;P;c;7;f;0;0t;4;0l;3;0o;0;0a;1;0f;0;1b;0"},
    {"name":"Dynamic Classic","cat":"dynamic","desc":"Static inner cross + outer lines that spread when you move or shoot.","code":"0;P;c;5;h;0;0l;4;0o;2;0a;1;0f;0;1o;8;1a;0.6"},
    {"name":"Movement Coach","cat":"dynamic","desc":"Outer lines react only to movement (×2) — learn to stop before you shoot.","code":"0;P;h;0;0l;3;0o;2;0a;1;0f;0;1l;3;1o;6;1a;0.8;1s;2;1f;0"},
    {"name":"Spray Feedback","cat":"dynamic","desc":"Inner lines show firing error at 1.5× — see your spray bloom.","code":"0;P;c;1;h;0;d;1;0l;3;0a;1;0e;1.5;1b;0"},
    {"name":"Night Contrast","cat":"custom","desc":"Custom hot pink with a thick black outline — pops on bright maps.","code":"0;P;c;8;u;FF5CF0FF;t;2;o;1;b;1;f;0;0l;4;0o;2;0a;1;0f;0;1b;0"},
    {"name":"Mint Dot Cross","cat":"custom","desc":"Custom mint green, thin cross with a 1px dot.","code":"0;P;c;8;u;7CFFC4FF;h;0;d;1;b;1;z;1;f;0;0l;3;0o;1;0a;1;0f;0;1b;0"},
    {"name":"Amber Classic","cat":"custom","desc":"Custom amber cross with a light outline.","code":"0;P;c;8;u;FFB000FF;o;0.7;b;1;f;0;0l;4;0o;2;0a;1;0f;0;1b;0"},
    {"name":"Cross + ADS Dot","cat":"split","desc":"Advanced: cyan cross from the hip, white dot when aiming down sights, white sniper dot.","code":"0;p;0;s;1;P;c;5;h;0;f;0;0l;4;0o;2;0a;1;0f;0;1b;0;A;o;1;d;1;0b;0;1b;0;S;c;0;s;0.75;o;1"},
    {"name":"Pink Sniper Dot","cat":"split","desc":"Advanced: small green cross, plus a bigger opaque pink dot in sniper scopes.","code":"0;s;1;P;c;1;h;0;f;0;0l;3;0o;2;0a;1;0f;0;1b;0;S;c;6;s;1.5;o;1"}
  ];
  return { CATEGORIES, PRESETS };
});
