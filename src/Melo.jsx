// Melo, PitchPop's mascot: a music note come to life. The round, tilted
// note head is the body (with the face), the stem and flag stick up on
// the right. `mood` is 'wave' or 'cheer' (open mouth, sparkles). `wear`
// dresses Melo from Melo's Closet (meloCloset.js): { hat, glasses, ribbon },
// each an item id or empty. Ribbons tie onto the stem; a chord color's
// ribbon is that color.
const BODY = '#FF6B8B';
const SHINE = '#FFD2DC';
const INK = '#1d1830';
const STEM = '#3B2A80';

export const RIBBON_COLORS = {
  red: '#D6473C',
  yellow: '#E4C13B',
  blue: '#3B6FB0',
  black: '#232323',
  green: '#4C8858',
  orange: '#E98A2E',
  purple: '#7C4A9E',
  pink: '#F48FB1',
  brown: '#7A5238',
  'light green': '#9CCC65',
  beige: '#E4CFA6',
  lavender: '#B9A3E3',
  gold: '#FFC83D',
};

function Ribbon({ id }) {
  // A bow on the stem, with two tails.
  if (id === 'rainbow') {
    return (
      <g>
        <defs>
          <linearGradient id="melo-rainbow" x1="0" y1="0" x2="0" y2="1">
            {['#FF5E7E', '#FF9F43', '#FECA57', '#1DD1A1', '#54A0FF', '#8E6CFF'].map((c, i) => (
              <stop key={c} offset={`${(i / 5) * 100}%`} stopColor={c} />
            ))}
          </linearGradient>
        </defs>
        <path d="M93 25 86 46l6-3 3 6zM99 25l7 21-6-3-3 6z" fill="url(#melo-rainbow)" />
        <path d="M96 22 76 10v24zM96 22l20-12v24z" fill="url(#melo-rainbow)" />
        <circle cx="96" cy="22" r="5.5" fill="#FECA57" stroke="#fff" strokeWidth="2" />
      </g>
    );
  }
  if (id === 'galaxy') {
    return (
      <g>
        <defs>
          <linearGradient id="melo-galaxy" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#2B1E6B" />
            <stop offset="55%" stopColor="#6A3FD1" />
            <stop offset="100%" stopColor="#E35BC9" />
          </linearGradient>
        </defs>
        <path d="M93 25 86 46l6-3 3 6zM99 25l7 21-6-3-3 6z" fill="url(#melo-galaxy)" />
        <path d="M96 22 76 10v24zM96 22l20-12v24z" fill="url(#melo-galaxy)" />
        <circle cx="82" cy="18" r="1.3" fill="#fff" />
        <circle cx="110" cy="16" r="1.1" fill="#fff" />
        <circle cx="108" cy="27" r="0.9" fill="#fff" />
        <circle cx="96" cy="22" r="5.5" fill="#FFD23F" stroke="#fff" strokeWidth="2" />
      </g>
    );
  }
  const c = RIBBON_COLORS[id] || RIBBON_COLORS.red;
  return (
    <g>
      <path d="M93 25 86 46l6-3 3 6zM99 25l7 21-6-3-3 6z" fill={c} opacity=".85" />
      <path d="M96 22 76 10v24z" fill={c} />
      <path d="M96 22l20-12v24z" fill={c} />
      <circle cx="96" cy="22" r="5.5" fill={c} stroke="#fff" strokeWidth="2" />
    </g>
  );
}

// Hats and glasses are drawn level, then tilted with the note head.
export function Hat({ id }) {
  switch (id) {
    case 'party':
      return (
        <g>
          <path d="M36 66 52 22 68 66z" fill="#8E6CFF" />
          <path d="M42 52h20M47 38h10" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="52" cy="21" r="6" fill="#FFD23F" />
        </g>
      );
    case 'bow':
      return (
        <g>
          <path d="M52 62 34 50v24zM52 62l18-12v24z" fill="#FF8FB1" stroke="#E0457A" strokeWidth="2.5" strokeLinejoin="round" />
          <circle cx="52" cy="62" r="6" fill="#E0457A" />
        </g>
      );
    case 'cap':
      return (
        <g>
          <path d="M22 70c0-22 14-30 30-30s30 8 30 30z" fill="#54A0FF" />
          <path d="M66 68h28c2 4 0 7-4 7H66z" fill="#2E7DD6" />
          <circle cx="52" cy="40" r="4" fill="#2E7DD6" />
        </g>
      );
    case 'crown':
      return <path d="M30 66 34 38 44 54 52 32 60 54 70 38 74 66z" fill="#FFD23F" stroke="#E0A100" strokeWidth="3" strokeLinejoin="round" />;
    case 'headphones':
      return (
        <g>
          <path d="M14 96c0-40 18-56 38-56s38 16 38 56" stroke={STEM} strokeWidth="7" fill="none" strokeLinecap="round" />
          <rect x="6" y="84" width="16" height="26" rx="7" fill="#FF5E7E" />
          <rect x="82" y="84" width="16" height="26" rx="7" fill="#FF5E7E" />
        </g>
      );
    case 'bunny':
      return (
        <g>
          <ellipse cx="40" cy="40" rx="9" ry="26" fill="#fff" stroke="#E4E0F5" strokeWidth="3" />
          <ellipse cx="64" cy="40" rx="9" ry="26" fill="#fff" stroke="#E4E0F5" strokeWidth="3" />
          <ellipse cx="40" cy="42" rx="4" ry="17" fill="#FFB3C7" />
          <ellipse cx="64" cy="42" rx="4" ry="17" fill="#FFB3C7" />
        </g>
      );
    case 'wizard':
      return (
        <g>
          <path d="M26 68 50 6 78 68z" fill="#3B2A80" />
          <path d="M20 68h64" stroke="#3B2A80" strokeWidth="7" strokeLinecap="round" />
          <path d="M50 30l2.5 5 5.5.5-4 4 1 5.5-5-2.8-5 2.8 1-5.5-4-4 5.5-.5z" fill="#FFD23F" />
        </g>
      );
    case 'lei':
      return (
        <g>
          {[30, 41, 52, 63, 74].map((x, i) => (
            <g key={x} transform={`translate(${x} ${66 - Math.abs(i - 2) * -2})`}>
              {[0, 72, 144, 216, 288].map((a) => (
                <ellipse key={a} cx="0" cy="-5" rx="3.6" ry="5.5" fill={['#FF6B9A', '#FFD23F', '#FF9F43', '#B388FF', '#FF6B9A'][i]} transform={`rotate(${a})`} />
              ))}
              <circle r="2.6" fill="#FFF3B0" />
            </g>
          ))}
          <path d="M36 62q-5-6 2-9M68 62q5-6-2-9" stroke="#4C8858" strokeWidth="3" fill="none" strokeLinecap="round" />
        </g>
      );
    case 'pirate':
      return (
        <g>
          <path d="M14 66q38-14 76 0q-6-30-38-30t-38 30z" fill="#2A2238" />
          <path d="M14 66q38-14 76 0" stroke="#FFD23F" strokeWidth="3" fill="none" />
          <circle cx="52" cy="48" r="6" fill="#fff" />
          <path d="M48 56l8 4M56 56l-8 4" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="50" cy="47" r="1.4" fill="#2A2238" />
          <circle cx="54" cy="47" r="1.4" fill="#2A2238" />
        </g>
      );
    case 'chef':
      return (
        <g>
          <path d="M32 66V52c-12-2-12-20 2-20 2-12 22-14 26-2 10-8 26 2 18 16-2 2-4 4-6 4v16z" fill="#fff" stroke="#E4E0F5" strokeWidth="3" strokeLinejoin="round" />
          <path d="M32 60h40" stroke="#E4E0F5" strokeWidth="3" />
        </g>
      );
    case 'tophat':
      return (
        <g>
          <rect x="34" y="20" width="36" height="42" rx="3" fill="#1d1830" />
          <rect x="34" y="48" width="36" height="7" fill="#D6473C" />
          <path d="M20 64h64" stroke="#1d1830" strokeWidth="8" strokeLinecap="round" />
          <path d="M60 28v14" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".3" />
        </g>
      );
    case 'unicorn':
      return (
        <g>
          <path d="M44 66 52 14 60 66z" fill="#FFF3B0" stroke="#F2C94C" strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M47 54l10-5M48 42l8-4M50 30l5-3" stroke="#F2C94C" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="36" cy="64" r="5" fill="#FF8FB1" />
          <circle cx="68" cy="64" r="5" fill="#B388FF" />
          <circle cx="28" cy="68" r="4" fill="#7FD6FF" />
          <circle cx="76" cy="68" r="4" fill="#FFD23F" />
        </g>
      );
    default:
      return null;
  }
}

function Glasses({ id }) {
  if (id === 'sun') {
    return (
      <g>
        <rect x="25" y="90" width="26" height="17" rx="7" fill={INK} />
        <rect x="55" y="90" width="26" height="17" rx="7" fill={INK} />
        <path d="M51 96h4" stroke={INK} strokeWidth="3" />
        <path d="M30 94h7" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" opacity=".6" />
      </g>
    );
  }
  if (id === 'stars' || id === 'hearts') {
    const star = (cx) => `M${cx} 85l4 9 10 1-7.5 7 2 10-8.5-5-8.5 5 2-10-7.5-7 10-1z`;
    const heart = (cx) => `M${cx} 113c-12-7-17-13-15-19 2-5 9-6 15 0 6-6 13-5 15 0 2 6-3 12-15 19z`;
    const d = id === 'stars' ? star : heart;
    return (
      <g
        fill={id === 'stars' ? '#FFD23F' : '#FF6B9A'}
        fillOpacity=".4"
        stroke={id === 'stars' ? '#E0A100' : '#C2185B'}
        strokeWidth="3.5"
        strokeLinejoin="round"
      >
        <path d={d(38)} />
        <path d={d(66)} />
      </g>
    );
  }
  if (id === 'goggles') {
    return (
      <g>
        <path d="M2 98h100" stroke="#2E7DD6" strokeWidth="5" />
        <rect x="24" y="86" width="28" height="22" rx="11" fill="#7FD6FF" fillOpacity=".55" stroke="#2E7DD6" strokeWidth="4" />
        <rect x="54" y="86" width="28" height="22" rx="11" fill="#7FD6FF" fillOpacity=".55" stroke="#2E7DD6" strokeWidth="4" />
        <path d="M31 92h7M61 92h7" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" />
      </g>
    );
  }
  if (id === 'monocle') {
    return (
      <g>
        <circle cx="66" cy="98" r="12" fill="#fff" fillOpacity=".2" stroke="#E0A100" strokeWidth="3.5" />
        <path d="M76 106q8 14 2 26" stroke="#E0A100" strokeWidth="2" fill="none" />
        <path d="M30 90q8-5 16 0" stroke={INK} strokeWidth="3.5" fill="none" strokeLinecap="round" />
      </g>
    );
  }
  if (id === 'round') {
    return (
      <g fill="none" stroke={INK} strokeWidth="3.5">
        <circle cx="38" cy="98" r="11" />
        <circle cx="66" cy="98" r="11" />
        <path d="M49 98h6" />
      </g>
    );
  }
  return null;
}

// Places: a scene behind Melo (shown in Melo's Closet).
function Place({ id, square = false }) {
  const frame = { x: -18, y: -43, width: 146, height: 191, rx: square ? 0 : 22 };
  switch (id) {
    case 'stage':
      return (
        <g>
          <rect {...frame} fill="#2A1F4D" />
          <path d="M30 -43h44l34 191H-4z" fill="#FFF3B0" opacity=".28" />
          <rect x="-18" y="132" width="146" height="16" fill="#7A4A2A" />
          <path d="M-18 -43h30v120q-14-30-30-30zM128 -43H98v120q14-30 30-30z" fill="#C2185B" />
        </g>
      );
    case 'beach':
      return (
        <g>
          <rect {...frame} fill="#8FD3FF" />
          <circle cx="104" cy="-14" r="16" fill="#FFD23F" />
          <path d="M-18 88q40-10 146 0v60H-18z" fill="#2E9BD6" />
          <path d="M-18 120q60-14 146 4v24H-18z" fill="#F7DFA5" />
          <path d="M-6 120q2-46 10-62" stroke="#7A5238" strokeWidth="5" fill="none" strokeLinecap="round" />
          <path d="M4 58q-16-6-24 6M4 58q-2-14-16-16M4 58q12-10 24-4M4 58q14 0 18 12" stroke="#4C8858" strokeWidth="5" fill="none" strokeLinecap="round" />
        </g>
      );
    case 'space':
      return (
        <g>
          <rect {...frame} fill="#1B1440" />
          {[[-4, -30], [20, 4], [112, 20], [100, -36], [8, 60], [118, 96], [-8, 128], [60, -38], [86, 132]].map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r={i % 3 ? 1.6 : 2.4} fill="#fff" />
          ))}
          <circle cx="108" cy="-10" r="14" fill="#FF9F43" />
          <path d="M90 -6q18-10 38 6" stroke="#FFD23F" strokeWidth="3" fill="none" />
          <circle cx="-2" cy="36" r="8" fill="#7FD6FF" opacity=".9" />
        </g>
      );
    case 'concert':
      return (
        <g>
          <rect {...frame} fill="#5B2333" />
          {[-10, 14, 38, 62, 86, 110].map((x) => (
            <rect key={x} x={x} y="-43" width="6" height="150" fill="#7A2E44" />
          ))}
          <rect x="-18" y="120" width="146" height="28" fill="#3B1520" />
          <path d="M-18 -43h146v14q-73 18-146 0z" fill="#C9302C" />
          {[-6, 18, 42, 66, 90, 114].map((x) => (
            <circle key={x} cx={x} cy="134" r="7" fill="#1d1830" />
          ))}
        </g>
      );
    case 'sea':
      return (
        <g>
          <rect {...frame} fill="#1F7FB8" />
          <path d="M-18 128q30-8 60 0t86 0v20H-18z" fill="#F2D49B" />
          <path d="M-6 128q-8-20 2-38t-2-30M118 128q8-24-2-40t4-24" stroke="#3FBF8A" strokeWidth="5" fill="none" strokeLinecap="round" />
          {[[10, 20, 4], [118, 40, 3], [4, -20, 3], [110, -26, 5]].map(([x, y, rr], i) => (
            <circle key={i} cx={x} cy={y} r={rr} fill="none" stroke="#CDEFFF" strokeWidth="1.6" />
          ))}
          <path d="M100 74q10-8 20 0q-10 8-20 0zM120 74l6-5v10z" fill="#FF9F43" />
        </g>
      );
    default:
      return null;
  }
}

// A place filling a whole card (the home page's top card), stretched to
// fit it. DARK_PLACES need light text on top.
export const DARK_PLACES = ['stage', 'space', 'concert', 'sea'];
export function PlaceBackdrop({ id }) {
  if (id === 'beach') return <BeachBackdrop />;
  if (id === 'stage') return <StageBackdrop />;
  if (id === 'space') return <SpaceBackdrop />;
  if (id === 'concert') return <ConcertBackdrop />;
  if (id === 'sea') return <SeaBackdrop />;
  return (
    <svg className="place-backdrop" viewBox="-18 -43 146 191" preserveAspectRatio="none" aria-hidden="true">
      <Place id={id} square />
    </svg>
  );
}

// The home card's Hawaii beach, drawn wide with light and shade for depth:
// a glowing sun, sky fading toward the sea, far-off island mountains,
// waves with foam, shaded sand and a palm with its shadow. It is cut to
// the card (not stretched), so the sun stays round.
function BeachBackdrop() {
  return (
    <svg className="place-backdrop" viewBox="0 0 400 360" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <defs>
        <linearGradient id="bb-sky" x1="0" y1="0" x2="0" y2="1">
          <stop className="bb-sky0" offset="0" stopColor="#4FB0F2" />
          <stop className="bb-sky1" offset="0.65" stopColor="#9FD8FF" />
          <stop className="bb-sky2" offset="1" stopColor="#D9F1FF" />
        </linearGradient>
        <radialGradient id="bb-glow" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#FFF6C4" stopOpacity="0.9" />
          <stop offset="1" stopColor="#FFF6C4" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="bb-sun" cx="0.38" cy="0.35" r="0.7">
          <stop offset="0" stopColor="#FFF7B8" />
          <stop offset="1" stopColor="#FFC531" />
        </radialGradient>
        <linearGradient id="bb-sea" x1="0" y1="0" x2="0" y2="1">
          <stop className="bb-sea0" offset="0" stopColor="#5CC0EC" />
          <stop className="bb-sea1" offset="1" stopColor="#1C6FB8" />
        </linearGradient>
        <linearGradient id="bb-sand" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FCEBC0" />
          <stop offset="1" stopColor="#E9C27C" />
        </linearGradient>
        <linearGradient id="bb-trunk" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#5E3A22" />
          <stop offset="0.45" stopColor="#9A6A45" />
          <stop offset="1" stopColor="#5E3A22" />
        </linearGradient>
        <linearGradient id="bb-leaf" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5FB86E" />
          <stop offset="1" stopColor="#2F7A45" />
        </linearGradient>
      </defs>
      <rect width="400" height="360" fill="url(#bb-sky)" />
      {/* The sun (or at night the moon and stars) follows the phone's
          clock: see skyTime.js and App.css. */}
      <g className="bb-stars" fill="#fff">
        {[[30, 30, 1.6], [90, 18, 1.2], [150, 44, 1.5], [210, 14, 1.2], [260, 52, 1.4], [372, 24, 1.6], [120, 90, 1.1], [300, 100, 1.2], [20, 110, 1.3]].map(([x, y, r]) => (
          <circle key={`${x}${y}`} cx={x} cy={y} r={r} />
        ))}
      </g>
      <g className="bb-sun">
        <circle cx="322" cy="62" r="78" fill="url(#bb-glow)" />
        <circle cx="322" cy="62" r="34" fill="url(#bb-sun)" />
      </g>
      <g className="bb-moon">
        <circle cx="322" cy="62" r="60" fill="#EEF2FF" opacity="0.18" />
        <circle cx="322" cy="62" r="24" fill="#FDFBEA" />
        <circle cx="314" cy="56" r="5" fill="#E8E2C4" />
        <circle cx="330" cy="70" r="3.5" fill="#E8E2C4" />
      </g>
      {/* Far clouds */}
      <g fill="#fff" opacity="0.75">
        <ellipse cx="70" cy="70" rx="34" ry="9" />
        <ellipse cx="92" cy="63" rx="20" ry="9" />
        <ellipse cx="356" cy="108" rx="26" ry="6" />
      </g>
      {/* Island mountains far away, hazy */}
      <path d="M0 152 L40 136 L70 142 L118 122 L160 142 L190 146 V154 H0Z" fill="#7FB4D6" opacity="0.75" />
      <path d="M250 152 L292 130 L322 138 L360 126 L400 140 V154 H250Z" fill="#8DBEDD" opacity="0.7" />
      {/* Sea, darker toward the front, with light on the waves. The
          horizon is high, so Melo's island on the home card sits in it. */}
      <rect y="150" width="400" height="210" fill="url(#bb-sea)" />
      <path d="M0 150H400" stroke="#E6F7FF" strokeWidth="2" opacity="0.8" />
      <g stroke="#fff" strokeWidth="1.6" strokeLinecap="round" fill="none" opacity="0.4">
        <path d="M24 164q8-3 16 0" />
        <path d="M120 170q10-3 20 0" />
        <path d="M268 162q8-3 16 0" />
        <path d="M352 174q10-3 20 0" />
      </g>
      <g stroke="#fff" strokeWidth="2.2" strokeLinecap="round" fill="none" opacity="0.55">
        <path d="M30 252q12-5 24 0" />
        <path d="M140 258q14-5 28 0" />
        <path d="M262 250q12-5 24 0" />
        <path d="M330 266q14-5 28 0" />
        <path d="M80 276q14-6 28 0" />
        <path d="M210 280q16-6 32 0" />
      </g>
      {/* Sand, with foam where the waves reach it */}
      <path d="M0 304 Q110 286 210 296 T400 292 V360 H0Z" fill="#F2F9FF" opacity="0.85" />
      <path d="M0 310 Q110 292 210 302 T400 298 V360 H0Z" fill="url(#bb-sand)" />
      <path d="M0 336 Q120 326 240 336 T400 334 V360 H0Z" fill="#E2B870" opacity="0.45" />
      <g fill="#D9A95E" opacity="0.6">
        <circle cx="150" cy="326" r="1.8" />
        <circle cx="290" cy="320" r="1.6" />
        <circle cx="350" cy="340" r="2" />
        <circle cx="230" cy="346" r="1.6" />
      </g>
      {/* Palm: its shadow on the sand, a rounded trunk, two-tone leaves */}
      <ellipse cx="74" cy="330" rx="46" ry="7" fill="#9C7442" opacity="0.35" />
      <path d="M36 330 C40 280 52 230 82 176 L94 182 C66 232 54 282 52 330Z" fill="url(#bb-trunk)" />
      <g stroke="#4A2C18" strokeWidth="1.6" opacity="0.45">
        <path d="M38 310h14M41 290h14M45 270h14M50 250h14M57 230h14M65 211h13M74 193h12" />
      </g>
      <g fill="url(#bb-leaf)">
        <path d="M88 178 C60 160 30 164 8 186 C34 176 62 176 88 182Z" />
        <path d="M88 178 C70 150 44 138 18 142 C44 152 66 164 86 184Z" />
        <path d="M88 178 C96 146 120 130 150 132 C126 142 104 160 92 184Z" />
        <path d="M88 178 C116 166 148 172 168 196 C142 184 116 182 90 184Z" />
        <path d="M88 178 C84 150 92 126 110 110 C100 132 96 156 92 182Z" />
      </g>
      <g fill="none" stroke="#24603A" strokeWidth="1.4" opacity="0.6">
        <path d="M86 181 C62 172 36 174 14 184" />
        <path d="M90 181 C114 172 140 176 162 192" />
      </g>
      <circle cx="84" cy="184" r="5.5" fill="#6B4226" />
      <circle cx="93" cy="186" r="5" fill="#7D5030" />
      {/* Evening and night light over the land and sea. */}
      <rect className="bb-veil" y="146" width="400" height="214" />
    </svg>
  );
}

// The spotlight stage: velvet curtains with folds, a light beam, a wooden
// floor in perspective with a pool of light and glowing footlights.
function StageBackdrop() {
  return (
    <svg className="place-backdrop" viewBox="0 0 400 360" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <defs>
        <linearGradient id="st-back" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1A1236" />
          <stop offset="1" stopColor="#3A2766" />
        </linearGradient>
        <linearGradient id="st-beam" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFF6CC" stopOpacity="0.55" />
          <stop offset="1" stopColor="#FFF6CC" stopOpacity="0.08" />
        </linearGradient>
        <linearGradient id="st-fold" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#7A0E36" />
          <stop offset="0.5" stopColor="#D2265E" />
          <stop offset="1" stopColor="#7A0E36" />
        </linearGradient>
        <linearGradient id="st-floor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5A3520" />
          <stop offset="1" stopColor="#9A6338" />
        </linearGradient>
        <radialGradient id="st-pool" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#FFF3B8" stopOpacity="0.75" />
          <stop offset="1" stopColor="#FFF3B8" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="400" height="360" fill="url(#st-back)" />
      <path d="M170 -10h60l90 300H80z" fill="url(#st-beam)" />
      {/* Floor */}
      <path d="M0 262H400V360H0Z" fill="url(#st-floor)" />
      <g stroke="#4A2A18" strokeWidth="1.5" opacity="0.5">
        {[-160, -90, -30, 30, 90, 160].map((d) => (
          <path key={d} d={`M${200 + d * 0.45} 262L${200 + d * 1.6} 360`} />
        ))}
        <path d="M0 290H400M0 324H400" />
      </g>
      <path d="M0 262H400" stroke="#C88A52" strokeWidth="3" />
      <ellipse cx="200" cy="292" rx="130" ry="26" fill="url(#st-pool)" />
      {/* Curtains, each made of folds */}
      {[0, 22, 44, 66].map((x) => (
        <path key={`l${x}`} d={`M${x} -10h26v${250 - x * 1.2}q-13 ${10 + x * 0.2} -26 0z`} fill="url(#st-fold)" />
      ))}
      {[0, 22, 44, 66].map((x) => (
        <path key={`r${x}`} d={`M${400 - x} -10h-26v${250 - x * 1.2}q13 ${10 + x * 0.2} 26 0z`} fill="url(#st-fold)" />
      ))}
      <path d="M0 -10H400V26Q300 46 200 30T0 26Z" fill="url(#st-fold)" />
      <path d="M0 26Q100 40 200 30T400 26" stroke="#F3C64B" strokeWidth="3" fill="none" />
      {/* Footlights */}
      {[70, 130, 200, 270, 330].map((x) => (
        <g key={x}>
          <circle cx={x} cy="266" r="9" fill="#FFE58A" opacity="0.25" />
          <circle cx={x} cy="266" r="3.4" fill="#FFF3B8" />
        </g>
      ))}
    </svg>
  );
}

// Outer space: a deep sky with soft nebula clouds, stars of every size, a
// ringed planet in the light, a small moon, and moon ground in front.
function SpaceBackdrop() {
  const stars = [[30, 40, 1.6], [80, 110, 1], [130, 30, 1.3], [180, 160, 0.9], [240, 18, 1.2], [270, 140, 1], [370, 190, 1.4], [20, 200, 1.1], [110, 220, 0.8], [340, 120, 0.9], [300, 230, 1], [60, 160, 1.3], [205, 95, 0.8], [390, 60, 1]];
  return (
    <svg className="place-backdrop" viewBox="0 0 400 360" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <defs>
        <linearGradient id="sp-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#090722" />
          <stop offset="1" stopColor="#2B1A5C" />
        </linearGradient>
        <radialGradient id="sp-neb1" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#B04DD9" stopOpacity="0.45" />
          <stop offset="1" stopColor="#B04DD9" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="sp-neb2" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#3C8DFF" stopOpacity="0.35" />
          <stop offset="1" stopColor="#3C8DFF" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="sp-planet" cx="0.32" cy="0.3" r="0.8">
          <stop offset="0" stopColor="#FFD08A" />
          <stop offset="0.6" stopColor="#F0884A" />
          <stop offset="1" stopColor="#8A3A2A" />
        </radialGradient>
        <radialGradient id="sp-moon" cx="0.35" cy="0.3" r="0.8">
          <stop offset="0" stopColor="#E4F6FF" />
          <stop offset="1" stopColor="#6FA6C8" />
        </radialGradient>
        <linearGradient id="sp-ground" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8E8AB0" />
          <stop offset="1" stopColor="#4B4673" />
        </linearGradient>
        <clipPath id="sp-front">
          <rect x="250" y="78" width="140" height="30" />
        </clipPath>
        <radialGradient id="sp-star" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#fff" stopOpacity="0.9" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="400" height="360" fill="url(#sp-sky)" />
      <ellipse cx="110" cy="120" rx="150" ry="80" fill="url(#sp-neb1)" />
      <ellipse cx="300" cy="200" rx="140" ry="70" fill="url(#sp-neb2)" />
      {stars.map(([x, y, r], i) => (
        <circle key={i} cx={x} cy={y} r={r} fill="#fff" opacity={0.6 + (i % 3) * 0.15} />
      ))}
      {[[60, 70], [350, 30], [160, 200]].map(([x, y]) => (
        <g key={x}>
          <circle cx={x} cy={y} r="9" fill="url(#sp-star)" />
          <path d={`M${x - 8} ${y}h16M${x} ${y - 8}v16`} stroke="#fff" strokeWidth="1" opacity="0.8" />
        </g>
      ))}
      {/* Ringed planet: the back of the ring, the planet, the front of the ring */}
      <ellipse cx="318" cy="78" rx="62" ry="14" fill="none" stroke="#E8B47E" strokeWidth="5" transform="rotate(-14 318 78)" />
      <circle cx="318" cy="78" r="36" fill="url(#sp-planet)" />
      <path d="M288 66q30 8 60 0M286 86q32 8 64 0" stroke="#C9673A" strokeWidth="3" fill="none" opacity="0.5" />
      <g transform="rotate(-14 318 78)">
        <ellipse cx="318" cy="78" rx="62" ry="14" fill="none" stroke="#FBD9A8" strokeWidth="5" clipPath="url(#sp-front)" />
      </g>
      <circle cx="46" cy="232" r="14" fill="url(#sp-moon)" />
      <circle cx="42" cy="228" r="3" fill="#8DB8D4" opacity="0.6" />
      {/* Moon ground in front */}
      <path d="M0 300Q120 270 220 288T400 280V360H0Z" fill="url(#sp-ground)" />
      <g fill="#3C3862" opacity="0.55">
        <ellipse cx="80" cy="318" rx="22" ry="5" />
        <ellipse cx="300" cy="306" rx="16" ry="4" />
        <ellipse cx="200" cy="340" rx="28" ry="6" />
      </g>
      <path d="M0 300Q120 270 220 288T400 280" stroke="#C3C0E0" strokeWidth="2" fill="none" opacity="0.7" />
    </svg>
  );
}

// The concert hall: warm wooden walls lit from above, gold-rimmed balcony
// arches, a glowing chandelier, the stage's edge and rows of red seats.
function ConcertBackdrop() {
  return (
    <svg className="place-backdrop" viewBox="0 0 400 360" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <defs>
        <linearGradient id="ch-wall" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3A1420" />
          <stop offset="1" stopColor="#7A3A2A" />
        </linearGradient>
        <radialGradient id="ch-glow" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#FFE3A3" stopOpacity="0.55" />
          <stop offset="1" stopColor="#FFE3A3" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="ch-arch" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1E0910" />
          <stop offset="1" stopColor="#4A1A22" />
        </linearGradient>
        <linearGradient id="ch-stage" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#B87A45" />
          <stop offset="1" stopColor="#6A4022" />
        </linearGradient>
        <linearGradient id="ch-seat" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#D3324A" />
          <stop offset="1" stopColor="#7A1426" />
        </linearGradient>
      </defs>
      <rect width="400" height="360" fill="url(#ch-wall)" />
      {/* Balcony arches with gold rims */}
      {[20, 110, 230, 320].map((x) => (
        <g key={x}>
          <path d={`M${x} 200V120a30 30 0 0 1 60 0V200z`} fill="url(#ch-arch)" />
          <path d={`M${x} 200V120a30 30 0 0 1 60 0V200`} fill="none" stroke="#E0B24F" strokeWidth="3" />
          <path d={`M${x - 6} 200h72`} stroke="#E0B24F" strokeWidth="5" />
          {[0, 1, 2, 3].map((k) => (
            <circle key={k} cx={x + 12 + k * 12} cy="194" r="4" fill="#2A0E14" />
          ))}
        </g>
      ))}
      <path d="M0 0H400V22Q200 50 0 22Z" fill="#5A1E2A" />
      <path d="M0 22Q200 50 400 22" stroke="#E0B24F" strokeWidth="3" fill="none" />
      {/* Chandelier and its light */}
      <circle cx="200" cy="40" r="110" fill="url(#ch-glow)" />
      <path d="M200 0V30" stroke="#E0B24F" strokeWidth="2" />
      <path d="M172 40q28 18 56 0" stroke="#E0B24F" strokeWidth="3" fill="none" />
      {[172, 186, 200, 214, 228].map((x, i) => (
        <circle key={x} cx={x} cy={i === 2 ? 50 : 40 + Math.abs(2 - i) * -2 + 6} r="3.4" fill="#FFF1C2" />
      ))}
      {/* The stage's edge, then the seats, darker toward the front */}
      <path d="M0 236H400V258H0Z" fill="url(#ch-stage)" />
      <path d="M0 236H400" stroke="#E8B67A" strokeWidth="2" />
      {[0, 1, 2].map((row) => (
        <g key={row} opacity={1 - row * 0.12}>
          {Array.from({ length: 9 + row }, (_, i) => {
            const w = 400 / (9 + row);
            return <rect key={i} x={i * w + 3} y={266 + row * 30} width={w - 6} height="26" rx="8" fill="url(#ch-seat)" />;
          })}
        </g>
      ))}
    </svg>
  );
}

// Under the sea: light from the surface fading into deep blue, sun rays,
// far-off rocks, bubbles with a shine, seaweed, coral, a fish and sand.
function SeaBackdrop() {
  return (
    <svg className="place-backdrop" viewBox="0 0 400 360" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <defs>
        <linearGradient id="se-water" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#56C6F0" />
          <stop offset="0.55" stopColor="#1E86C4" />
          <stop offset="1" stopColor="#0D4F8A" />
        </linearGradient>
        <linearGradient id="se-ray" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.35" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="se-sand" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#F3D9A0" />
          <stop offset="1" stopColor="#C9A062" />
        </linearGradient>
        <linearGradient id="se-weed" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#2E9E6A" />
          <stop offset="1" stopColor="#6FD39A" />
        </linearGradient>
      </defs>
      <rect width="400" height="360" fill="url(#se-water)" />
      <g fill="url(#se-ray)">
        <path d="M60 -10h30L170 260h-40z" />
        <path d="M180 -10h24L260 240h-30z" />
        <path d="M290 -10h34L340 260h-50z" />
      </g>
      <path d="M0 290Q50 240 100 262T210 250T320 236T400 250V300H0Z" fill="#14608F" opacity="0.7" />
      {[[40, 200, 6], [52, 170, 4], [46, 146, 3], [350, 150, 7], [362, 116, 4], [340, 90, 3], [300, 210, 3]].map(([x, y, r], i) => (
        <g key={i}>
          <circle cx={x} cy={y} r={r} fill="#CFF0FF" fillOpacity="0.15" stroke="#E6F8FF" strokeWidth="1.4" />
          <circle cx={x - r * 0.35} cy={y - r * 0.35} r={r * 0.25} fill="#fff" opacity="0.8" />
        </g>
      ))}
      {/* A fish */}
      <g transform="translate(300 176)">
        <ellipse cx="0" cy="0" rx="16" ry="10" fill="#FF9F43" />
        <path d="M14 0l12-9v18z" fill="#F07A1F" />
        <path d="M-4 -9v18" stroke="#fff" strokeWidth="3" opacity="0.8" />
        <circle cx="-9" cy="-2" r="2.2" fill="#1d2140" />
      </g>
      {/* Sand */}
      <path d="M0 304Q100 288 200 300T400 296V360H0Z" fill="url(#se-sand)" />
      <g stroke="#D9B577" strokeWidth="2" fill="none" opacity="0.8" strokeLinecap="round">
        <path d="M60 326q20-6 40 0M220 334q24-6 48 0M310 318q16-5 32 0" />
      </g>
      {/* Seaweed and coral */}
      <g fill="url(#se-weed)">
        <path d="M14 312C2 280 26 262 12 232C4 214 20 196 16 180C30 200 18 216 26 234C40 264 20 284 28 312Z" />
        <path d="M30 312C26 288 44 276 38 252C50 270 44 290 42 312Z" />
        <path d="M374 310C362 276 388 260 376 228C370 210 384 196 382 184C396 204 384 220 390 238C400 266 382 286 388 310Z" />
      </g>
      <g stroke="#FF7FA8" strokeWidth="6" strokeLinecap="round" fill="none">
        <path d="M334 312V284M334 292l-12-14M334 288l12-16M322 278v-8M346 272v-8" />
      </g>
      <g stroke="#FFB067" strokeWidth="5" strokeLinecap="round" fill="none">
        <path d="M70 314V294M70 300l-9-10M70 298l9-12" />
      </g>
    </svg>
  );
}

// Friends: a little buddy beside Melo, bottom left.
function Friend({ id }) {
  const at = 'translate(-14 104)';
  switch (id) {
    case 'birdie':
      return (
        <g transform={at}>
          <g className="melo-friend">
          <ellipse cx="14" cy="26" rx="14" ry="12" fill="#54A0FF" />
          <path d="M8 26q6 8 14 0" fill="#9CCBFF" />
          <circle cx="18" cy="20" r="2.4" fill={INK} />
          <path d="M26 22l8 2-8 3z" fill="#FF9F43" />
          <path d="M2 18q-6-6 2-8" stroke="#54A0FF" strokeWidth="4" fill="none" strokeLinecap="round" />
        </g>
        </g>
      );
    case 'kitty':
      return (
        <g transform={at}>
          <g className="melo-friend">
          <path d="M2 14 4 0l9 8M30 14 28 0l-9 8" fill="#FFB347" />
          <ellipse cx="16" cy="22" rx="15" ry="13" fill="#FFB347" />
          <circle cx="11" cy="20" r="2.2" fill={INK} />
          <circle cx="21" cy="20" r="2.2" fill={INK} />
          <path d="M14 26q2 2 4 0" stroke={INK} strokeWidth="1.8" fill="none" strokeLinecap="round" />
          <path d="M2 24h-6M2 28h-6M30 24h6M30 28h6" stroke={INK} strokeWidth="1.2" />
        </g>
        </g>
      );
    case 'puppy':
      return (
        <g transform={at}>
          <g className="melo-friend">
          <ellipse cx="16" cy="22" rx="15" ry="13" fill="#C8996A" />
          <ellipse cx="3" cy="16" rx="5" ry="10" fill="#7A5238" />
          <ellipse cx="29" cy="16" rx="5" ry="10" fill="#7A5238" />
          <circle cx="11" cy="19" r="2.2" fill={INK} />
          <circle cx="21" cy="19" r="2.2" fill={INK} />
          <ellipse cx="16" cy="25" rx="3" ry="2.2" fill={INK} />
          <path d="M16 28v3" stroke="#FF6B9A" strokeWidth="2.5" strokeLinecap="round" />
        </g>
        </g>
      );
    case 'baby':
      return (
        <g transform={at}>
          <g className="melo-friend">
          <path d="M28 24V-2q8 4 10 12" stroke={STEM} strokeWidth="3.5" fill="none" strokeLinecap="round" />
          <ellipse cx="16" cy="26" rx="15" ry="11" fill={BODY} transform="rotate(-18 16 26)" />
          <circle cx="11" cy="25" r="2" fill={INK} />
          <circle cx="20" cy="22" r="2" fill={INK} />
          <path d="M13 30q4 3 7-1" stroke={INK} strokeWidth="1.6" fill="none" strokeLinecap="round" />
        </g>
        </g>
      );
    case 'dragon':
      return (
        <g transform="translate(-18 96)">
          <g className="melo-friend">
          <path d="M6 18 0 4l12 8M18 12l4-12 6 12" fill="#3FBF8A" />
          <path d="M30 30q14 4 10 16" stroke="#3FBF8A" strokeWidth="5" fill="none" strokeLinecap="round" />
          <ellipse cx="18" cy="30" rx="16" ry="14" fill="#3FBF8A" />
          <path d="M30 18q12-10 14 4-6-2-10 4" fill="#9CE6C2" />
          <circle cx="12" cy="26" r="2.4" fill={INK} />
          <circle cx="22" cy="26" r="2.4" fill={INK} />
          <path d="M14 34q3 3 6 0" stroke={INK} strokeWidth="1.8" fill="none" strokeLinecap="round" />
          <path d="M8 36q10 6 20 0" stroke="#9CE6C2" strokeWidth="3" fill="none" strokeLinecap="round" />
        </g>
        </g>
      );
    default:
      return null;
  }
}

// Magic: things floating around Melo (Golden and Rainbow Melo change Melo
// itself, in the main drawing).
function Magic({ id }) {
  if (id === 'notes') {
    return (
      <g className="melo-magic">
        {[[-10, 10, '#8E6CFF'], [118, 40, '#FF6B9A'], [110, -24, '#54A0FF'], [-6, 66, '#1DD1A1']].map(([x, y, c], i) => (
          <g key={i} transform={`translate(${x} ${y})`}>
            <g className={`melo-float melo-float-${i}`}>
            <path d="M6 -14v14" stroke={c} strokeWidth="2.6" />
            <ellipse cx="2" cy="0" rx="5" ry="4" fill={c} transform="rotate(-20 2 0)" />
            <path d="M6 -14q6 2 6 8" stroke={c} strokeWidth="2.6" fill="none" />
            </g>
          </g>
        ))}
      </g>
    );
  }
  if (id === 'bubbles') {
    return (
      <g className="melo-magic" fill="#CDEFFF" fillOpacity=".35" stroke="#7FC8F0" strokeWidth="1.8">
        {[[-8, 30, 7], [118, 60, 9], [112, -10, 6], [0, -20, 5], [124, 100, 5]].map(([x, y, rr], i) => (
          <circle key={i} cx={x} cy={y} r={rr} className={`melo-float melo-float-${i % 4}`} />
        ))}
      </g>
    );
  }
  if (id === 'sparkles' || id === 'golden' || id === 'rainbowmelo') {
    const star = (x, y, k) => `M${x} ${y - k}l${k * 0.3} ${k * 0.7} ${k * 0.7} ${k * 0.3}-${k * 0.7} ${k * 0.3}-${k * 0.3} ${k * 0.7}-${k * 0.3}-${k * 0.7}-${k * 0.7}-${k * 0.3} ${k * 0.7}-${k * 0.3}z`;
    const colors = id === 'golden' ? ['#FFD23F', '#FFE680', '#FFC107'] : ['#FFD23F', '#FF6B9A', '#54A0FF'];
    return (
      <g className="melo-magic">
        {[[-10, 20, 8], [120, 50, 7], [108, -30, 6], [2, -24, 5], [122, 120, 5], [-14, 96, 6]].map(([x, y, k], i) => (
          <path key={i} d={star(x, y, k)} fill={colors[i % 3]} className={`melo-twinkle melo-twinkle-${i % 3}`} />
        ))}
      </g>
    );
  }
  return null;
}

export default function Melo({ size = 120, mood = 'wave', wear = {}, scene = false }) {
  const cheer = mood === 'cheer';
  const golden = wear.magic === 'golden';
  const rainbow = wear.magic === 'rainbowmelo';
  const body = golden ? 'url(#melo-gold-body)' : rainbow ? 'url(#melo-rainbow-body)' : BODY;
  return (
    <svg
      className={`melo${cheer ? ' melo-cheer' : ''}`}
      width={size}
      height={size * 1.3}
      viewBox="-20 -45 150 195"
      role="img"
      aria-label="Melo"
    >
      <defs>
        {golden && (
          <radialGradient id="melo-gold-body" cx="35%" cy="30%" r="80%">
            <stop offset="0%" stopColor="#FFF3B0" />
            <stop offset="55%" stopColor="#FFC83D" />
            <stop offset="100%" stopColor="#D99A00" />
          </radialGradient>
        )}
        {rainbow && (
          <linearGradient id="melo-rainbow-body" x1="0" y1="0" x2="1" y2="1">
            {['#FF5E7E', '#FF9F43', '#FECA57', '#1DD1A1', '#54A0FF', '#8E6CFF'].map((c, i) => (
              <stop key={c} offset={`${(i / 5) * 100}%`} stopColor={c} />
            ))}
          </linearGradient>
        )}
      </defs>
      {scene && wear.place && <Place id={wear.place} />}
      <ellipse cx="52" cy="146" rx="40" ry="6" fill="#000" opacity=".08" />
      {wear.magic && <Magic id={wear.magic} />}
      {/* Stem and flag. */}
      <path d="M96 100V-20q22 10 28 34" stroke={STEM} strokeWidth="9" fill="none" strokeLinecap="round" />
      {wear.ribbon && <Ribbon id={wear.ribbon} />}
      <g transform="rotate(-18 52 102)">
        {wear.hat === 'headphones' && <Hat id="headphones" />}
        <ellipse cx="52" cy="102" rx="52" ry="40" fill={body} />
        <ellipse cx="30" cy="80" rx="12" ry="7" fill="#fff" opacity=".5" transform="rotate(-20 30 80)" />
        {/* The face. */}
        <circle cx="38" cy="98" r="7" fill={INK} />
        <circle cx="66" cy="98" r="7" fill={INK} />
        <circle cx="40" cy="95" r="2.4" fill="#fff" />
        <circle cx="68" cy="95" r="2.4" fill="#fff" />
        <circle cx="26" cy="110" r="7" fill={SHINE} />
        <circle cx="78" cy="110" r="7" fill={SHINE} />
        {cheer ? (
          <path d="M43 109q9 14 18 0z" fill={INK} />
        ) : (
          <path d="M44 110q8 8 16 0" stroke={INK} strokeWidth="4" fill="none" strokeLinecap="round" />
        )}
        {wear.glasses && <Glasses id={wear.glasses} />}
        {wear.hat && wear.hat !== 'headphones' && <Hat id={wear.hat} />}
      </g>
      {wear.friend && <Friend id={wear.friend} />}
      {cheer && (
        <g fill="#FFD23F">
          <path d="M-6 40l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" />
          <path d="M126 70l2.5 6 6 2.5-6 2.5-2.5 6-2.5-6-6-2.5 6-2.5z" fill="#54A0FF" />
          <path d="M8 4l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#FF6B8B" />
        </g>
      )}
    </svg>
  );
}
