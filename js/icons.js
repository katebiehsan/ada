/* Icons: SF Symbols (Apple). Das Sprite steht in index.html (id="sf-<name>", Punkte im Namen werden zu Bindestrichen).
   SFI("chevron.right", { b: 3, size: 20, cls: "x" }) liefert ein <svg>; b = Strichzugabe (Gewicht), Standard 2. */
window.SFI = function (name, o) {
  o = o || {};
  var a = ' aria-hidden="true"';
  if (o.cls) a = ' class="' + o.cls + '"' + a;
  if (o.size) a = ' width="' + o.size + '" height="' + o.size + '"' + a;
  if (o.b) a = ' style="--ic-b:' + o.b + '"' + a;
  return '<svg' + a + '><use href="#sf-' + name.replace(/\./g, "-") + '"/></svg>';
};
