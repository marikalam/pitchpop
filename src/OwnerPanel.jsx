import { UsersCard } from './StatsScreen.jsx';
import PayingCard from './PayingCard.jsx';
import TrialCard from './TrialCard.jsx';
import MoneyCard from './MoneyCard.jsx';
import ReviewsCard from './ReviewsCard.jsx';
import GiftsCard from './GiftsCard.jsx';
import './ownerCards.css';

// Settings -> Owner, only for the owner (the stats viewers). The same file
// in MathPop and PitchPop, so both apps show the same cards in the same
// order, each showing only that app: see the app as a free family, users,
// who's in a free trial (and, in PitchPop, who pays), who pays for MathPop
// Plus, money, reviews, gifts.
const NAMES = {
  mathpop: { app: 'MathPop', plan: 'Plus', free: 'one sheet and one game a day, the Plus offer' },
  pitchpop: { app: 'PitchPop', plan: 'PitchPop Family', free: 'the free colors and the PitchPop Family offer' },
};

export default function OwnerPanel({ app, viewingFree, onPreviewFree, onOpenStats }) {
  const n = NAMES[app];
  return (
    <div className="owner-panel">
      <p className="screen-sub">How {n.app} is doing. Only you see these.</p>
      <section className="preview-free-card">
        <div>
          <b>See {n.app} as a free family</b>
          <small>
            {viewingFree
              ? `On: this device shows ${n.app} without ${n.plan} (${n.free}). Your own ${n.plan} is unchanged.`
              : `Shows ${n.app} the way a family without ${n.plan} sees it, on this device only.`}
          </small>
        </div>
        <button type="button" className={`preview-free-btn${viewingFree ? ' preview-free-on' : ''}`} onClick={() => onPreviewFree(!viewingFree)}>
          {viewingFree ? `Back to ${n.plan === 'Plus' ? 'Plus' : 'Family'}` : 'View as free'}
        </button>
      </section>
      <UsersCard onOpenStats={onOpenStats} />
      <TrialCard app={app} />
      {app === 'mathpop' && <PayingCard />}
      <MoneyCard app={app} />
      <ReviewsCard app={app} />
      <GiftsCard app={app} />
    </div>
  );
}
