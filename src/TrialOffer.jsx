import { t } from './i18n.js';
import { dayKey } from './streak.js';
import Icon from './Icon.jsx';
import Melo from './Melo.jsx';

// The free week, offered to a grown-up on the home page after a player's
// first round of the day (like MathPop's): at most once a day on this
// phone, only when Apple would give them the free week, and never to
// families who have PitchPop Family or were given it (plan.js
// canOfferTrial). The plan page asks for a grown-up before anything is
// bought.
const SEEN_KEY = 'pitchpop-trial-offer-v1';
export function trialOfferSeenToday() {
  try {
    return localStorage.getItem(SEEN_KEY) === dayKey();
  } catch {
    return true;
  }
}
export function markTrialOfferSeen() {
  try {
    localStorage.setItem(SEEN_KEY, dayKey());
  } catch {
    /* ignore */
  }
}

// `island`: shown when a child leaves Melo's Island (the island itself is
// free; PitchPop Family adds more activities, and each one earns blocks).
const ISLAND_PIC = `${import.meta.env.BASE_URL}offer/island.jpg`;

export default function TrialOffer({ name, wear, onTrial, onLater, island = false }) {
  return (
    <div className="welcome-backdrop">
      <div className="welcome-card fv-giftcard" role="dialog" aria-labelledby="trial-title">
        {island ? <img className="trial-pic" src={ISLAND_PIC} alt="" /> : <Melo size={96} mood="cheer" wear={wear} />}
        <h2 id="trial-title">{island ? 'More blocks for Melo’s Island!' : t('Great round, {name}!', { name })}</h2>
        <p>
          {island
            ? 'For grown-ups: PitchPop Family adds more activities, and every one earns blocks to build with. Try it all free for 7 days.'
            : 'For grown-ups: try all of PitchPop free for 7 days.'}
        </p>
        <ul className="trial-perks">
          <li><Icon name="rainbow" /> Every color, not just the first three</li>
          <li><Icon name="scales" /> NoteSpeller, Scales and Hanon</li>
          <li><Icon name="chart" /> Progress for every child</li>
        </ul>
        <button className="fv-main" onClick={onTrial}>See the free week</button>
        <p className="trial-small">Then a yearly or monthly plan. Cancel any time.</p>
        <button className="fv-quiet" onClick={onLater}>Not now</button>
      </div>
    </div>
  );
}
