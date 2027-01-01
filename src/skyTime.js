// The sky follows the phone's own clock: sunrise in the morning, the sun
// high in the day, a sunset in the evening, and the moon and stars at
// night. Sets <html data-sky="dawn|day|dusk|night"> for App.css to paint
// the skies (the home card, the island), and keeps it up to date.
export function skyAt(d = new Date()) {
  const h = d.getHours() + d.getMinutes() / 60;
  if (h >= 5.5 && h < 8) return 'dawn';
  if (h >= 8 && h < 17) return 'day';
  if (h >= 17 && h < 20) return 'dusk';
  return 'night';
}

export function startSky() {
  if (typeof document === 'undefined') return;
  // For checking each sky while building the app: ?sky=night
  const test = import.meta.env.DEV ? new URLSearchParams(location.search).get('sky') : null;
  const set = () => {
    document.documentElement.dataset.sky = test || skyAt();
  };
  set();
  setInterval(set, 5 * 60 * 1000);
  document.addEventListener('visibilitychange', () => !document.hidden && set());
}

// A hello for the time of day: 'morning' (5 to noon), 'afternoon' (noon
// to 5), 'evening' (5 to 10 at night), or 'hi' late at night.
export function partOfDay(d = new Date()) {
  const h = d.getHours();
  if (h >= 5 && h < 12) return 'morning';
  if (h >= 12 && h < 17) return 'afternoon';
  if (h >= 17 && h < 22) return 'evening';
  return 'hi';
}
const HELLO = {
  en: { morning: 'Good morning, {name}!', afternoon: 'Good afternoon, {name}!', evening: 'Good evening, {name}!', hi: 'Hi, {name}!' },
  ja: { morning: 'おはよう、{name}！', afternoon: 'こんにちは、{name}！', evening: 'こんばんは、{name}！', hi: 'こんばんは、{name}！' },
};
export function hello(name, lang = 'en') {
  return (HELLO[lang] || HELLO.en)[partOfDay()].replace('{name}', name);
}
