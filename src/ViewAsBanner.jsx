import { stopViewAs, viewAs } from './viewAs.js';

// While the owner views the app as another family (viewAs.js): a banner
// on every screen saying so, with the way back.
export default function ViewAsBanner() {
  if (!viewAs) return null;
  return (
    <div className="view-as-banner" role="status">
      <span>
        Viewing as <b>{viewAs.name}</b> · nothing is saved
      </span>
      <button type="button" onClick={stopViewAs}>
        Exit
      </button>
    </div>
  );
}
