import { useState } from 'react';

// Delete account, kept far from Sign out and behind several steps so it
// can't be tapped by accident: open the section, tick "I understand", type
// DELETE, tap the red button, then confirm once more on a last-chance card
// where the big button keeps the account.
export default function DeleteAccount({ email, lost, busy, onDelete }) {
  const [open, setOpen] = useState(false);
  const [understood, setUnderstood] = useState(false);
  const [typed, setTyped] = useState('');
  const [lastChance, setLastChance] = useState(false);
  const ready = understood && typed.trim().toUpperCase() === 'DELETE' && !busy;

  function close() {
    setOpen(false);
    setUnderstood(false);
    setTyped('');
    setLastChance(false);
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
        <button className="del-go" disabled={!ready} onClick={() => setLastChance(true)}>
          Delete my account
        </button>
        <button className="del-keep" onClick={close}>
          Cancel
        </button>
      </div>

      {lastChance && (
        <div className="del-backdrop" role="dialog" aria-modal="true">
          <div className="del-modal">
            <h3 className="del-title">Last chance</h3>
            <p className="del-text">
              Delete <b>{email}</b> and everything in it forever?
            </p>
            <button className="del-modal-keep" onClick={close} autoFocus>
              Keep my account
            </button>
            <button
              className="del-modal-go"
              disabled={busy}
              onClick={async () => {
                setLastChance(false);
                await onDelete();
              }}
            >
              {busy ? 'Deleting…' : 'Yes, delete forever'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
