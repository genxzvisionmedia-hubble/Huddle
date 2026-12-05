/* Huddle characters: the avatars people pick for themselves.
   Every character is the same squishy blob with its own colour, eyes and accessory.
   window.HuddleCharacters.svg(key) returns static SVG markup (no user data inside).
   The face parts are grouped (ch-all, ch-gaze, ch-eyes, ch-mouth) so app.css can animate them. */
(() => {
  'use strict';
  const INK = '#160804';

  const BODY = (c) => `<path d="M58 150c0-44 28-78 62-78s62 34 62 78c0 34-24 52-62 52s-62-18-62-52z" fill="${c}"/>`;
  const CHEEKS = '<ellipse cx="94" cy="162" rx="8" ry="5" fill="#ff9a80" opacity=".8"/><ellipse cx="146" cy="162" rx="8" ry="5" fill="#ff9a80" opacity=".8"/>';

  const EYES = {
    happy: `<path d="M98 146q8 -8 16 0M126 146q8 -8 16 0" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>`,
    open: `<circle cx="104" cy="142" r="8" fill="${INK}"/><circle cx="136" cy="142" r="8" fill="${INK}"/><circle cx="107" cy="139" r="2.6" fill="#fff"/><circle cx="139" cy="139" r="2.6" fill="#fff"/>`,
    wink: `<circle cx="104" cy="142" r="8" fill="${INK}"/><circle cx="107" cy="139" r="2.6" fill="#fff"/><path d="M128 143q8 -7 16 0" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>`,
    sleepy: `<path d="M97 144h18M125 144h18" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>`,
  };
  const MOUTH = {
    smile: `<path d="M106 166q14 14 28 0" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>`,
    grin: `<path d="M104 160q16 18 32 0z" fill="${INK}"/><path d="M112 166q8 6 16 0" fill="#ff8fb1"/>`,
    oh: `<ellipse cx="120" cy="168" rx="7" ry="8" fill="${INK}"/>`,
    cat: `<path d="M108 164q6 8 12 0q6 8 12 0" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>`,
  };

  const headphones = (pad) => `<path d="M76 120c0-34 20-62 44-62s44 28 44 62" fill="none" stroke="${INK}" stroke-width="12" stroke-linecap="round"/>
    <rect x="56" y="112" width="30" height="46" rx="14" fill="${INK}"/><rect x="154" y="112" width="30" height="46" rx="14" fill="${INK}"/>
    <rect x="62" y="120" width="10" height="30" rx="5" fill="${pad}"/><rect x="168" y="120" width="10" height="30" rx="5" fill="${pad}"/>`;

  const ACC = {
    headphones: headphones('#ffc46b'),
    beanie: `<path d="M68 104c4-30 24-44 52-44s48 14 52 44c-32-10-72-10-104 0z" fill="#3ddc97"/><rect x="64" y="98" width="112" height="16" rx="8" fill="#22a56d"/><circle cx="120" cy="54" r="10" fill="#3ddc97"/>`,
    cap: `<path d="M70 108c2-28 22-42 50-42s48 14 50 42z" fill="#ff5e3a"/><path d="M150 104c18 0 34 4 40 12h-44z" fill="#d94a2a"/><circle cx="120" cy="66" r="5" fill="#d94a2a"/>`,
    bow: `<path d="M120 86l-26-14v28zM120 86l26-14v28z" fill="#ff8fb1"/><circle cx="120" cy="86" r="8" fill="#e5658f"/>`,
    glasses: headphones('#c9a7ff') + `<circle cx="104" cy="142" r="15" fill="none" stroke="${INK}" stroke-width="5"/><circle cx="136" cy="142" r="15" fill="none" stroke="${INK}" stroke-width="5"/><path d="M119 142h2" stroke="${INK}" stroke-width="5"/>`,
    crown: `<path d="M86 96l8-30 14 18 12-24 12 24 14-18 8 30z" fill="#ffc46b" stroke="#d99a2b" stroke-width="3" stroke-linejoin="round"/><circle cx="120" cy="60" r="4" fill="#ff5e3a"/>`,
    sprout: `<path d="M120 76v-20" stroke="#22a56d" stroke-width="5" stroke-linecap="round"/><path d="M120 60c-4-14-20-16-24-10 6 10 16 12 24 10zM120 56c4-14 20-16 24-10-6 10-16 12-24 10z" fill="#3ddc97"/>`,
    earbuds: `<circle cx="62" cy="138" r="9" fill="#fff" stroke="${INK}" stroke-width="4"/><circle cx="178" cy="138" r="9" fill="#fff" stroke="${INK}" stroke-width="4"/><path d="M62 147q0 40 58 52q58 -12 58 -52" fill="none" stroke="#fff" stroke-width="3"/>`,
  };

  const LIST = [
    { key: 'huddy', name: 'Huddy', body: '#ff5e3a', eyes: 'happy', mouth: 'smile', acc: 'headphones', bg: '#3a1d16' },
    { key: 'bubs', name: 'Bubs', body: '#8ab4ff', eyes: 'open', mouth: 'grin', acc: 'beanie', bg: '#1c2640' },
    { key: 'pip', name: 'Pip', body: '#ffc46b', eyes: 'wink', mouth: 'grin', acc: 'cap', bg: '#3a2c12' },
    { key: 'mo', name: 'Mo', body: '#3ddc97', eyes: 'open', mouth: 'cat', acc: 'bow', bg: '#123326' },
    { key: 'zee', name: 'Zee', body: '#c9a7ff', eyes: 'open', mouth: 'smile', acc: 'glasses', bg: '#2a1f40' },
    { key: 'kiki', name: 'Kiki', body: '#ff8fb1', eyes: 'happy', mouth: 'oh', acc: 'crown', bg: '#3d1a28' },
    { key: 'sprout', name: 'Sprout', body: '#9be15d', eyes: 'sleepy', mouth: 'smile', acc: 'sprout', bg: '#1f3312' },
    { key: 'dot', name: 'Dot', body: '#e8e6f0', eyes: 'open', mouth: 'oh', acc: 'earbuds', bg: '#26262f' },
  ];
  const BY_KEY = Object.fromEntries(LIST.map((c) => [c.key, c]));

  // Face only, cropped to the head, for round avatar circles.
  function svg(key) {
    const c = BY_KEY[key];
    if (!c) return '';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="36 44 168 168" width="100%" height="100%" aria-hidden="true">
      <rect x="36" y="44" width="168" height="168" fill="${c.bg}"/><g class="ch-all">${BODY(c.body)}${CHEEKS}<g class="ch-gaze"><g class="ch-eyes">${EYES[c.eyes]}</g></g><g class="ch-mouth">${MOUTH[c.mouth]}</g>${ACC[c.acc]}</g></svg>`;
  }

  window.HuddleCharacters = { list: LIST, svg, has: (k) => !!BY_KEY[k] };
})();
