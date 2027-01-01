window.__pitchpopStep = 'code loaded';
import './viewAs.js';
import './oldPhones.js';
import './muteGuard.js';
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import { startSky } from './skyTime.js';
import ViewAsBanner from './ViewAsBanner.jsx';
import EmailHandoff from './EmailHandoff.jsx';
import SoundNotices from './SoundNotices.jsx';
import { keepPortrait } from './orientation.js';
import { playOpeningSound } from './openingSound.js';
// Fonts ship with the app (rather than loading from Google Fonts) so the
// iOS app looks right offline and doesn't contact a third party on launch.
import '@fontsource/fredoka/500.css';
import '@fontsource/fredoka/600.css';
import '@fontsource/fredoka/700.css';
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import '@fontsource/ibm-plex-sans/600.css';
import '@fontsource/ibm-plex-sans/700.css';
import '@fontsource/ibm-plex-mono/500.css';
import './App.css';
// Click sound disabled

// Never let the opening jingle or the rotation lock stop the app from
// showing.
try {
  keepPortrait();
  playOpeningSound();
} catch {
  /* the app opens without them */
}

// If something on screen fails to draw, show what went wrong (and a Try
// again button, from index.html) instead of a blank black screen.
class StartSafely extends React.Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error) {
    window.__pitchpopStarted = false;
    window.__pitchpopShowProblem?.(`${error?.message || error}\n${(error?.stack || '').split('\n').slice(0, 3).join('\n')}`);
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

window.__pitchpopStep = 'drawing the first screen';
startSky();
ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <StartSafely>
      <ViewAsBanner />
      <App />
      <EmailHandoff />
      <SoundNotices />
    </StartSafely>
  </React.StrictMode>
);
// On screen: the "can't start" note in index.html isn't needed.
requestAnimationFrame(() => {
  if (document.getElementById('root')?.childElementCount) window.__pitchpopStarted = true;
});
// Watched until it's on screen, however long the first screen takes.
const startWatch = setInterval(() => {
  if (document.getElementById('root')?.childElementCount) {
    window.__pitchpopStarted = true;
    clearInterval(startWatch);
  }
}, 500);
