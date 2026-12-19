// Captures the raw app screens for the App Store screenshots:
//   node scripts/store-captures.cjs <url> <outDir> [width height]
// <url> serves a build of PitchPop that's signed in as a test family (see
// scripts/store-screenshots.md). Then scripts/store-frames.cjs puts the
// captures in frames with captions.
const { chromium } = require('playwright');
const [url, out] = process.argv.slice(2);
const W = +(process.argv[4] || 440);
const H = +(process.argv[5] || 956);

const day = (n) => {
  const d = new Date(Date.now() - n * 86400000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

async function page(br) {
  const tablet = W >= 700;
  const pg = await br.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: tablet ? 2 : 3, isMobile: tablet, hasTouch: tablet, screen: { width: W, height: H } });
  await pg.addInitScript(() => {
    window.speechSynthesis = { speak() {}, cancel() {}, getVoices() { return []; }, pause() {}, resume() {}, speaking: false, addEventListener() {} };
    window.SpeechSynthesisUtterance = function (t) { this.text = t; };
    localStorage.setItem('pitchpop-welcome-seen-v1', '1');
  });
  await pg.goto(url);
  await pg.waitForTimeout(1500);
  // The first player becomes Maddie, with a few weeks of stickers, a
  // streak and practice minutes.
  const seeded = await pg.evaluate((days) => {
    if (localStorage.getItem('store-seeded')) return true;
    const key = localStorage.getItem('pitchpop-profiles-v1') ? 'pitchpop-profiles-v1' : 'pitchpop-guest-profiles-v1';
    const players = JSON.parse(localStorage.getItem(key) || '[]');
    if (!players.length) return false;
    players[0] = { ...players[0], name: 'Maddie' };
    localStorage.setItem(key, JSON.stringify(players));
    const id = players[0].id;
    const picks = [0, 2, 14, 17, 3, 25, 8, 21, 9, 13, 18, 22, 4, 30, 11, 15, 1, 19];
    localStorage.setItem('pitchpop-stickers-v1', JSON.stringify({ [id]: picks.map((index, i) => ({ index, at: `${days[18 - i] || days[0]}T18:00:00.000Z`, from: 'pitch' })) }));
    localStorage.setItem('pitchpop-streak-days-v1', JSON.stringify({ [id]: days.slice(0, 18) }));
    const mins = [22, 15, 31, 18, 26, 12, 20];
    localStorage.setItem('pitchpop-practice-log-v1', JSON.stringify({ [id]: days.slice(1, 8).reverse().map((d, i) => ({ day: d, endedAt: `${d}T19:00:00.000Z`, minutes: mins[i] })) }));
    localStorage.setItem('store-seeded', '1');
    return true;
  }, Array.from({ length: 20 }, (_, i) => day(i)));
  if (!seeded) throw new Error('no player to set up');
  await pg.reload();
  await pg.waitForTimeout(1800);
  const gotIt = pg.getByText('Got it');
  if (await gotIt.count()) await gotIt.first().click();
  await pg.waitForTimeout(300);
  return pg;
}
const shot = (pg, name) => pg.screenshot({ path: `${out}/${name}.png` });
const tile = (pg, title) => pg.locator('.home-tile', { has: pg.locator('.home-tile-title', { hasText: new RegExp(`^${title}$`) }) }).first().click();

(async () => {
  const br = await chromium.launch();
  // 1. Home: Maddie's stickers, Today's practice and the tools.
  let pg = await page(br);
  await pg.waitForTimeout(1200);
  await shot(pg, '1-home');
  // 2-3. A chord question, then the right answer.
  await pg.locator('.today-item').first().click();
  await pg.waitForTimeout(1200);
  await pg.locator('.rainbow-play-wrap').first().click();
  await pg.waitForTimeout(2500);
  await shot(pg, '2-question');
  for (let i = 0; i < 6; i++) {
    const options = pg.locator('.option-btn:not(.option-out)');
    if (!(await options.count())) break;
    await options.first().click();
    await pg.waitForTimeout(1500);
    if (!(await pg.locator('.option-btn').count())) break;
  }
  await pg.waitForTimeout(1500);
  await shot(pg, '3-correct');
  await pg.close();
  // 4. The sticker book.
  pg = await page(br);
  await pg.locator('.home-stickers').first().click();
  await pg.waitForTimeout(1500);
  await shot(pg, '4-stickers');
  await pg.close();
  // 5. Practice Mode's history.
  pg = await page(br);
  await tile(pg, 'Practice');
  await pg.waitForTimeout(1000);
  await pg.getByRole('tab', { name: /History/ }).click();
  await pg.waitForTimeout(1200);
  await shot(pg, '5-practice');
  await pg.close();
  // 6. Reading notes.
  pg = await page(br);
  await tile(pg, 'Notes');
  await pg.waitForTimeout(1500);
  await shot(pg, '6-notes');
  await pg.close();
  await br.close();
})();
