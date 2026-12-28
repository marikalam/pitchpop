import { useState } from 'react';
import { saveHeard } from './cloud.js';
import { viewAs } from './viewAs.js';

// Asked once on the home page of a signed-in family who hasn't said how
// they heard about PitchPop (they signed up before it was asked, or
// skipped it). Saved on the account; "Teacher or school" also turns on
// the free plans (supabase gift_teacher_school).
const HEARD = ['Friend or family', 'Teacher or school', 'App Store search', 'Instagram', 'Google search', 'Other'];
const LATER_KEY = 'pitchpop-heard-later-v1';
const LATER_DAYS = 3;

function askedLately() {
  try {
    return Date.now() - Number(localStorage.getItem(LATER_KEY) || 0) < LATER_DAYS * 86400000;
  } catch {
    return false;
  }
}

export default function HeardCard({ user }) {
  const [pick, setPick] = useState('');
  const [other, setOther] = useState('');
  const [state, setState] = useState(viewAs || askedLately() ? 'hidden' : 'ask');
  // Only once the account itself has loaded (the copy remembered on the
  // phone doesn't have the answer), and only if there's no answer yet.
  if (!user?.user_metadata || (user.user_metadata.heard && state !== 'thanks') || state === 'hidden') return null;
  if (state === 'thanks') {
    return (
      <section className="heard-card heard-card-thanks" role="status">
        Thank you!
      </section>
    );
  }
  async function save() {
    const value = pick === 'Other' ? (other.trim() ? `Other: ${other.trim()}` : 'Other') : pick;
    if (!value) return;
    setState('saving');
    const ok = await saveHeard(value);
    setState(ok ? 'thanks' : 'ask');
    if (ok) setTimeout(() => setState('hidden'), 2500);
  }
  function later() {
    try {
      localStorage.setItem(LATER_KEY, String(Date.now()));
    } catch {
      /* ignore */
    }
    setState('hidden');
  }
  return (
    <section className="heard-card">
      <b>How did you hear about PitchPop?</b>
      <div className="heard-row">
        <select className="heard-select" value={pick} onChange={(e) => setPick(e.target.value)} aria-label="How did you hear about PitchPop?">
          <option value="">Choose one</option>
          {HEARD.map((h) => (
            <option key={h} value={h}>
              {h}
            </option>
          ))}
        </select>
        <button type="button" className="heard-save" disabled={!pick || state === 'saving'} onClick={save}>
          Send
        </button>
      </div>
      {pick === 'Other' && <input className="heard-other" type="text" value={other} maxLength={60} onChange={(e) => setOther(e.target.value)} placeholder="Where?" aria-label="Where did you hear about us?" />}
      <button type="button" className="heard-later" onClick={later}>
        Not now
      </button>
    </section>
  );
}
