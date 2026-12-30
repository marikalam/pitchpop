import { useEffect, useState } from 'react';

// Delete account: a small grey link at the very bottom of the Account page,
// far from Sign out, behind several steps so it can't happen by accident:
//   1. open it: what will be deleted (and that a subscription isn't
//      cancelled by this), tick "I understand", type DELETE;
//   2. "Are you sure?" - the big button keeps the account;
//   3. "Really delete forever?" - the delete button only wakes up after a
//      few seconds, and the big button still keeps the account.
const WAIT = 5;
export default function DeleteAccount({ email, lost, busy, onDelete }) {
  const [open, setOpen] = useState(false);
  const [understood, setUnderstood] = useState(false);
  const [typed, setTyped] = useState('');
  // 0: the form; 1: are you sure; 2: really delete.
  const [step, setStep] = useState(0);
  const [wait, setWait] = useState(WAIT);
  const ready = understood && typed.trim().toUpperCase() === 'DELETE' && !busy;

  useEffect(() => {
    if (step !== 2) return undefined;
    setWait(WAIT);
    const id = setInterval(() => setWait((w) => (w > 0 ? w - 1 : 0)), 1000);
    return () => clearInterval(id);
  }, [step]);

  function close() {
    setOpen(false);
    setUnderstood(false);
    setTyped('');
    setStep(0);
  }

  if (!open) {
    return (
      <div className="del-zone">
        <button className="account-delete" onClick={() => setOpen(true)} disabled={busy}>
          Delete account…
        </button>
      </div>
    );
  }

  return (
    <div className="del-zone">
      <div className="del-card">
        <h3 className="del-title">Delete this account?</h3>
        <p className="del-text">
          This permanently deletes the account for <b>{email}</b>. {lost} This can’t be undone.
        </p>
        <ul className="del-list">
          <li>Every player and their progress, stickers and practice, in PitchPop and in MathPop (they share this account)</li>
          <li>On every phone and tablet signed in to this account</li>
          <li>
            A PitchPop Family or MathPop Plus subscription is <b>not</b> cancelled by this. Cancel it first in the iPhone’s Settings › your name ›
            Subscriptions.
          </li>
        </ul>
        <label className="del-check">
          <input type="checkbox" checked={understood} onChange={(e) => setUnderstood(e.target.checked)} />
          <span>I understand everything will be deleted forever</span>
        </label>
        <label className="del-type">
          <span>
            Type <b>DELETE</b> to continue
          </span>
          <input
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoCapitalize="characters"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            placeholder="DELETE"
          />
        </label>
        <button className="del-go" disabled={!ready} onClick={() => setStep(1)}>
          Delete my account
        </button>
        <button className="del-keep" onClick={close}>
          Cancel
        </button>
      </div>

      {step === 1 && (
        <div className="del-backdrop" role="dialog" aria-modal="true">
          <div className="del-modal">
            <h3 className="del-title">Are you sure?</h3>
            <p className="del-text">
              Everything in <b>{email}</b> will be gone, and it can’t be brought back.
            </p>
            <button className="del-modal-keep" onClick={close} autoFocus>
              No, keep my account
            </button>
            <button className="del-modal-go" onClick={() => setStep(2)}>
              Yes, I’m sure
            </button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="del-backdrop" role="dialog" aria-modal="true">
          <div className="del-modal">
            <h3 className="del-title">Last chance</h3>
            <p className="del-text">
              Really delete <b>{email}</b> and everything in it forever?
            </p>
            <button className="del-modal-keep" onClick={close} autoFocus>
              Keep my account
            </button>
            <button
              className="del-modal-go"
              disabled={busy || wait > 0}
              onClick={async () => {
                setStep(0);
                await onDelete();
              }}
            >
              {busy ? 'Deleting…' : wait > 0 ? `Yes, delete forever (${wait})` : 'Yes, delete forever'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
