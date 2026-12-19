import { useEffect, useState } from 'react';
import { ownerRpc } from './cloud.js';
import './ownerCards.css';

// PitchPop payments, only for the owner (the server checks:
// supabase/pitchpop_payments.sql in PitchPop's repo). The same card is in
// MathPop and PitchPop (Settings -> Owner).
//  - Payments on or off. Off: PitchPop is free for everyone. On: new
//    families on iPhone and iPad get the free week, then PitchPop Family.
//    Families who used PitchPop before payments started stay free. (The
//    website is always free.)
//  - Studio families: an account signed up with one of these emails has
//    PitchPop Family free, on every device. To give one family free
//    access by account instead, use "Give Plus free".
const DEFAULT_STUDIO = "Renee's Music Studio";

function day(iso) {
  if (!iso) return '–';
  return new Date(`${String(iso).slice(0, 10)}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

// Emails pasted as a list: one per line, or with commas or spaces.
function emailsIn(text) {
  return [...new Set((text.match(/[^\s,;<>()]+@[^\s,;<>()]+\.[^\s,;<>()]+/g) || []).map((e) => e.toLowerCase()))];
}

export default function PitchPopPlanCard() {
  const [data, setData] = useState(undefined);
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState('');
  const [studio, setStudio] = useState(DEFAULT_STUDIO);
  const [note, setNote] = useState('');
  const load = () => ownerRpc('owner_pitchpop_plan').then((d) => setData(d));
  useEffect(() => {
    load();
  }, []);

  async function togglePayments() {
    const on = !data?.paidSince;
    if (
      on &&
      !window.confirm(
        'Turn on PitchPop payments?\n\nNew families on iPhone and iPad get a free week, then need PitchPop Family. Families already using PitchPop, studio families and families you gave Plus to stay free.',
      )
    )
      return;
    setBusy(true);
    await ownerRpc('owner_set_pitchpop_payments', { turn_on: on });
    await load();
    setBusy(false);
  }

  async function addEmails() {
    const list = emailsIn(text);
    if (!list.length) {
      setNote('No email addresses found.');
      return;
    }
    setBusy(true);
    let added = 0;
    for (const email of list) {
      if ((await ownerRpc('owner_set_studio_email', { addr: email, add: true, studio_name: studio.trim() || DEFAULT_STUDIO })) !== null) added += 1;
    }
    setText('');
    setNote(added === list.length ? `Added ${added}.` : `Added ${added} of ${list.length}. Try the rest again.`);
    await load();
    setBusy(false);
  }

  async function remove(email) {
    setBusy(true);
    await ownerRpc('owner_set_studio_email', { addr: email, add: false, studio_name: null });
    await load();
    setBusy(false);
  }

  const on = !!data?.paidSince;
  const list = data?.studio || [];
  return (
    <section className="stats-card pay-card">
      <div className="pay-head">
        <h3 className="stats-card-title">PitchPop payments</h3>
        {data && (
          <button type="button" className={`plan-switch${on ? ' plan-switch-on' : ''}`} role="switch" aria-checked={on} disabled={busy} onClick={togglePayments}>
            <span aria-hidden="true" />
            {on ? 'On' : 'Off'}
          </button>
        )}
      </div>
      {data === undefined ? (
        <p className="pay-meta">Loading…</p>
      ) : data === null ? (
        <p className="pay-meta">Couldn’t load. Check the internet and try again.</p>
      ) : (
        <>
          <p className="pay-meta">
            {on
              ? `On since ${day(data.paidSince)}: new families on iPhone and iPad get a free week, then PitchPop Family. Everyone who used PitchPop before then stays free. The website is free.`
              : 'Off: PitchPop is free for everyone, with nothing locked.'}
          </p>

          <h4 className="plan-sub">Free for studio families</h4>
          <p className="pay-meta">
            Families who sign up with one of these emails get PitchPop Family free, on every device. Paste one or many.
          </p>
          <textarea
            className="plan-emails"
            rows={3}
            placeholder="parent@example.com, another@example.com"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setNote('');
            }}
            aria-label="Studio family emails"
          />
          <div className="plan-add">
            <input className="plan-studio" value={studio} onChange={(e) => setStudio(e.target.value)} aria-label="Studio name" maxLength={80} />
            <button type="button" className="pay-btn" disabled={busy || !text.trim()} onClick={addEmails}>
              Add
            </button>
          </div>
          {note && <p className="pay-meta">{note}</p>}
          {list.length > 0 ? (
            <ul className="pay-list">
              {list.map((s) => (
                <li key={s.email} className="pay-row">
                  <span className="pay-email">
                    {s.email}
                    <span className={`pay-plan ${s.signedUp ? 'pay-plan-on' : 'pay-plan-test'}`}>{s.signedUp ? 'Signed up' : 'Not yet'}</span>
                  </span>
                  <span className="plan-row-foot">
                    <span className="pay-meta">
                      {s.studio} · added {day(s.addedAt)}
                    </span>
                    <button type="button" className="pay-link" disabled={busy} onClick={() => remove(s.email)}>
                      Remove
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="pay-meta">No studio families yet.</p>
          )}
        </>
      )}
    </section>
  );
}
