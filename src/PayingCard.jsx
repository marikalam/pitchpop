import { useEffect, useState } from 'react';
import { ownerRpc } from './cloud.js';
import './ownerCards.css';

// Who pays for MathPop Plus, only for the owner (the stats viewers; the
// server checks: supabase/mathpop_paying.sql in MathPop's repo). The same
// card is in MathPop (Stats and Settings -> Owner) and PitchPop
// (Settings -> Owner): the paying families by email with their plan, when
// they first paid and when it renews, and how much their kids use
// MathPop; then the numbers around them (plans, lapsed, renewals, money
// from Apple, free week -> paying).
const PLAN = { monthly: 'Monthly', yearly: 'Yearly', lifetime: 'Lifetime' };
const GRADE = { t: 'Toddler', p: 'Pre-K', k: 'K' };

function day(iso) {
  if (!iso) return '–';
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function ago(iso) {
  if (!iso) return 'never';
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  return days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`;
}

function money(obj) {
  const list = Object.entries(obj || {});
  if (!list.length) return '$0';
  return list
    .map(([cur, n]) => {
      try {
        return Number(n).toLocaleString(undefined, { style: 'currency', currency: cur });
      } catch {
        return `${n} ${cur}`;
      }
    })
    .join(' + ');
}

function Tile({ value, label, strong = false }) {
  return (
    <div className={strong ? 'stats-tile money-tile-strong' : 'stats-tile'}>
      <span className="stats-tile-value">{value}</span>
      <span className="stats-tile-label">{label}</span>
    </div>
  );
}

function Family({ f }) {
  const grades = (f.grades || []).map((g) => GRADE[g] || `Grade ${g}`).join(', ');
  const status = f.test
    ? 'Test purchase (sandbox)'
    : f.trial
      ? `Free week, not paid yet · ends ${day(f.expiresAt)}, then ${PLAN[f.plan] || f.plan}`
      : f.active
      ? f.plan === 'lifetime'
        ? 'Paid for good'
        : `Renews ${day(f.expiresAt)}`
      : `Ran out ${day(f.expiresAt)}`;
  return (
    <li className={`pay-row${(f.active || f.trial) && !f.test ? '' : ' pay-row-off'}${f.trial ? ' pay-row-trial' : ''}`}>
      <span className="pay-email">
        {f.email}
        <span className={`pay-plan pay-plan-${f.test ? 'test' : f.trial ? 'trial' : f.active ? 'on' : 'off'}`}>{f.trial ? 'Trial' : PLAN[f.plan] || f.plan}</span>
      </span>
      <span className="pay-meta">
        {status}
        {!f.trial && ` · first paid ${day(f.firstPaid)}`}
        {f.purchases > 1 && ` · ${f.purchases - 1} ${f.purchases === 2 ? 'renewal' : 'renewals'}`}
      </span>
      <span className="pay-meta">
        Joined {day(f.joined)} · {f.players} {f.players === 1 ? 'player' : 'players'}
        {grades && ` (${grades})`}
      </span>
      <span className="pay-meta">
        {f.sheets} {f.sheets === 1 ? 'sheet' : 'sheets'} · {f.rounds} rounds · last played {ago(f.lastPlayed)}
      </span>
    </li>
  );
}

export default function PayingCard() {
  const [data, setData] = useState(undefined);
  const [showTests, setShowTests] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    let live = true;
    ownerRpc('mathpop_paying').then((d) => live && setData(d));
    return () => {
      live = false;
    };
  }, []);
  if (data === null) return null;
  const s = data?.summary || {};
  const dash = data === undefined ? '…' : '–';
  const families = (data?.families || []).filter((f) => showTests || !f.test);
  const tests = (data?.families || []).filter((f) => f.test).length;
  const rate = s.freeWeekOver ? `${Math.round(((s.everPaid || 0) / s.freeWeekOver) * 100)}%` : '–';
  async function copy() {
    try {
      await navigator.clipboard.writeText(families.filter((f) => f.active && !f.test).map((f) => f.email).join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* no clipboard */
    }
  }
  return (
    <section className="stats-card pay-card">
      <div className="pay-head">
        <h3 className="stats-card-title">Who’s paying for MathPop Plus</h3>
        {s.paying > 0 && (
          <button type="button" className="pay-btn" onClick={copy}>
            {copied ? 'Copied!' : 'Copy emails'}
          </button>
        )}
      </div>
      <div className="stats-tiles">
        <Tile value={data ? s.paying : dash} label="paying now" strong />
        <Tile value={data ? money(s.proceedsAllTime) : dash} label="earned, all time (after Apple’s cut)" strong />
        <Tile value={data ? `${s.monthly} / ${s.yearly} / ${s.lifetime}` : dash} label="monthly / yearly / lifetime" />
        <Tile value={data ? money(s.proceeds30) : dash} label="earned, last 30 days" />
        <Tile value={data ? s.newThisMonth : dash} label="new payers, last 30 days" />
        <Tile value={data ? s.renewals : dash} label="renewals so far" />
        <Tile value={data ? s.lapsed : dash} label="stopped paying" />
        <Tile value={data ? (s.avgDaysToPay == null ? '–' : s.avgDaysToPay < 1 ? '<1' : s.avgDaysToPay) : dash} label="days from sign-up to paying (average)" />
        <Tile value={data ? s.inTrial ?? 0 : dash} label="in Apple’s free week now (not paying yet)" strong />
        <Tile value={rate} label={`free week → paying (${s.everPaid ?? 0} of ${s.freeWeekOver ?? 0})`} />
      </div>
      {data && (
        <p className="stats-note">
          {s.accountsSincePlus} MathPop family accounts since Plus started ({day(data.plusStarts)}) · {s.gifts} given Plus free
          {s.salesThrough && ` · Apple’s money numbers up to ${day(`${s.salesThrough}T12:00:00`)}`}
        </p>
      )}
      {data && (
        <>
          {families.length === 0 ? (
            <p className="stats-empty">No paying families yet</p>
          ) : (
            <ul className="pay-list">
              {families.map((f) => (
                <Family key={`${f.email}:${f.test}`} f={f} />
              ))}
            </ul>
          )}
          {tests > 0 && (
            <button type="button" className="pay-link" onClick={() => setShowTests(!showTests)}>
              {showTests ? 'Hide test purchases' : `Show ${tests} test ${tests === 1 ? 'purchase' : 'purchases'} (TestFlight / sandbox)`}
            </button>
          )}
        </>
      )}
    </section>
  );
}
