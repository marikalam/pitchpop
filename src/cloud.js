import { Capacitor } from '@capacitor/core';
import { phoneArea } from './area.js';
import { phoneDevice } from './device.js';
import { createClient } from '@supabase/supabase-js';
import { viewAs, viewFetch } from './viewAs.js';

// Publishable (client-side) key - safe to ship in the browser. Row-level
// security on pitchpop_profiles limits each family account to its own rows.
const SUPABASE_URL = 'https://wtjhceycjiowvdpfwkjj.supabase.co';
const SUPABASE_KEY = 'sb_publishable_hcaechWMVkIchjiS_BGQjg_E8N1XHA1';

// Viewing the app as another family (viewAs.js): nothing is saved.
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, viewAs ? { global: { fetch: viewFetch } } : undefined);

// PitchPop works without internet (airplane mode, no Wi-Fi). A signed-in
// family stays signed in: the account last used on this device is
// remembered, its players are cached (App.jsx), and changes to players
// made offline wait here (PENDING_KEY) until the account can be reached
// again (flushPendingCloud, run before every load and when the internet
// comes back). Practice history catches up the same way (historySync.js).
const ACCOUNT_KEY = 'pitchpop-account-user-v1';
const PENDING_KEY = 'pitchpop-pending-cloud-v1';

// Whether an error (or the phone) means "no internet" rather than a real
// problem with the request.
export function isOffline(err) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  if (!err) return false;
  return (
    err.name === 'AuthRetryableFetchError' ||
    err.status === 0 ||
    err instanceof TypeError ||
    /failed to fetch|network|load failed|internet/i.test(err.message || '')
  );
}

const OFFLINE_MESSAGE = 'You’re offline. Connect to the internet and try again.';

function rememberUser(user) {
  try {
    localStorage.setItem(ACCOUNT_KEY, JSON.stringify({ id: user.id, email: user.email, created_at: user.created_at, user_metadata: { heard: user.user_metadata?.heard } }));
  } catch {
    /* ignore */
  }
}

function forgetUser() {
  try {
    localStorage.removeItem(ACCOUNT_KEY);
    localStorage.removeItem(PENDING_KEY);
  } catch {
    /* ignore */
  }
}

// The account last signed in on this device, shown right away when the
// app opens (it's checked with the server after).
export function rememberedAccount() {
  return rememberedUser();
}

function rememberedUser() {
  try {
    const saved = JSON.parse(localStorage.getItem(ACCOUNT_KEY));
    return saved?.id ? saved : null;
  } catch {
    return null;
  }
}

// The signed-in user from the session saved on this device (no network
// needed unless it has to be refreshed).
async function sessionUser() {
  try {
    const { data } = await supabase.auth.getSession();
    return data.session?.user || rememberedUser();
  } catch {
    return rememberedUser();
  }
}

// The signed-in user, checked with the server when online. Offline, the
// account last signed in on this device.
export async function getUser() {
  try {
    const { data, error } = await supabase.auth.getUser();
    if (data?.user) {
      rememberUser(data.user);
      return data.user;
    }
    return error && isOffline(error) ? rememberedUser() : null;
  } catch (err) {
    return isOffline(err) ? rememberedUser() : null;
  }
}

// Where links in PitchPop's emails (confirm sign-up, reset password) lead.
// Inside the iOS app the page's own origin (capacitor://localhost) can't be
// opened from an email, so the link goes to the website marked
// ?from=app, which hands the sign-in back to the app (appLink.js).
// Supabase only follows URLs on its Redirect URLs list (Authentication ->
// URL Configuration, which needs https://marikalam.github.io/apps/pitchpop/**);
// anything else falls back to the Site URL.
const WEB_APP_URL = 'https://marikalam.github.io/apps/pitchpop/';

function emailLinkUrl() {
  return Capacitor.isNativePlatform() ? `${WEB_APP_URL}?from=app` : `${window.location.origin}${import.meta.env.BASE_URL}`;
}

// Signs in with the details from an email link handed to the app (see
// appLink.js). Returns the user, or null if the link was used up or expired.
export async function signInFromLink(accessToken, refreshToken) {
  try {
    const { data, error } = await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
    if (error) throw error;
    rememberUser(data.user);
    return data.user;
  } catch (err) {
    console.error('Could not sign in from the email link', err);
    return null;
  }
}

function friendlyError(error) {
  return isOffline(error) ? new Error(OFFLINE_MESSAGE) : error;
}

export async function signIn(email, password) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password }).catch((err) => ({ error: err }));
  if (error) throw friendlyError(error);
  rememberUser(data.user);
  return data.user;
}

// The answer to "How did you hear about us?" for a family who signed up
// without one (HeardCard.jsx). True when saved.
export async function saveHeard(heard) {
  try {
    const { error } = await supabase.auth.updateUser({ data: { heard: String(heard).slice(0, 80) } });
    return !error;
  } catch {
    return false;
  }
}

export async function signUp(email, password, { firstName = '', lastName = '', heard = '' } = {}) {
  // Without emailRedirectTo, the confirmation link goes to the project's
  // Site URL setting instead of back to PitchPop.
  const { data, error } = await supabase.auth
    .signUp({
      email,
      password,
      // The grown-up's name, so the owner can see who each family is.
      options: { emailRedirectTo: emailLinkUrl(), data: { first_name: firstName, last_name: lastName, ...(heard ? { heard: heard.slice(0, 80) } : {}) } },
    })
    .catch((err) => ({ error: err }));
  if (error) throw friendlyError(error);
  if (data.session) rememberUser(data.user);
  // With email confirmation on, Supabase returns a user but no session -
  // both for a new email (until it's confirmed) and for one that already
  // has an account (so sign-up can't be used to find out which emails are
  // registered). Only a session means someone is actually signed in.
  return data.session ? data.user : null;
}

// Signs out on this device at once, even offline: the saved sign-in is
// cleared directly (the Supabase client can be busy retrying the server
// for a while without internet). Telling the server finishes in the
// background when it can.
const SESSION_STORAGE_KEY = `sb-${new URL(SUPABASE_URL).hostname.split('.')[0]}-auth-token`;

export async function signOut() {
  forgetUser();
  try {
    localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    /* ignore */
  }
  supabase.auth.signOut().catch(() => supabase.auth.signOut({ scope: 'local' }).catch(() => {}));
}

// Sends an email with a link back to this app; Supabase appends a recovery
// token to the URL, which onAuthEvent() below picks up as a
// PASSWORD_RECOVERY event so the app can show the "set a new password" form.
export async function requestPasswordReset(email) {
  const { error } = await supabase.auth
    .resetPasswordForEmail(email, { redirectTo: emailLinkUrl() })
    .catch((err) => ({ error: err }));
  // The email couldn't be sent (a problem on PitchPop's side, not theirs):
  // say so plainly instead of the server's "Error sending recovery email".
  if (error && /sending|smtp|email/i.test(error.message || '') && !isOffline(error)) {
    throw new Error("PitchPop couldn't send the reset email right now. Please try again later.");
  }
  if (error) throw friendlyError(error);
}

// Only works while the special recovery session from the emailed link (or
// an already-signed-in session) is active.
export async function updatePassword(newPassword) {
  const { error } = await supabase.auth.updateUser({ password: newPassword }).catch((err) => ({ error: err }));
  if (error) throw friendlyError(error);
}

// Permanently deletes the signed-in account and its saved players (the
// database side is supabase/delete_my_account.sql). Players saved on this
// device stay, so the family can keep playing signed out.
export async function deleteAccount() {
  // rpc() returns a query builder: awaitable, but with no .catch() of its own.
  let error;
  try {
    ({ error } = await supabase.rpc('delete_my_account'));
  } catch (err) {
    error = err;
  }
  if (error) throw friendlyError(error);
  forgetUser();
  // The account no longer exists, so only clear this device's session.
  await supabase.auth.signOut({ scope: 'local' });
}

export function onAuthEvent(callback) {
  const {
    data: { subscription },
  } = supabase.auth.onAuthStateChange((event, session) => callback(event, session));
  return () => subscription.unsubscribe();
}

// Players changed while offline, waiting to be sent: { upserts: {id:
// player}, deletes: [id] }.
function loadPending() {
  try {
    const saved = JSON.parse(localStorage.getItem(PENDING_KEY));
    return { upserts: saved?.upserts || {}, deletes: saved?.deletes || [] };
  } catch {
    return { upserts: {}, deletes: [] };
  }
}

function savePending(pending) {
  try {
    if (!Object.keys(pending.upserts).length && !pending.deletes.length) localStorage.removeItem(PENDING_KEY);
    else localStorage.setItem(PENDING_KEY, JSON.stringify(pending));
  } catch {
    /* ignore */
  }
}

// Each returns false only when it couldn't reach the account (to try
// again later); other errors are logged and not retried.
async function upsertProfile(user, profile) {
  try {
    const { error } = await supabase
      .from('pitchpop_profiles')
      .upsert(
        { owner_id: user.id, profile_key: profile.id, name: profile.name, colors: profile.colors },
        { onConflict: 'owner_id,profile_key' },
      );
    if (error) {
      if (isOffline(error)) return false;
      console.error('Could not save PitchPop profile', error);
    }
    return true;
  } catch (err) {
    if (isOffline(err)) return false;
    console.error('Could not reach PitchPop storage', err);
    return true;
  }
}

async function removeProfile(user, profileId) {
  try {
    const { error } = await supabase
      .from('pitchpop_profiles')
      .delete()
      .eq('owner_id', user.id)
      .eq('profile_key', profileId);
    if (error) {
      if (isOffline(error)) return false;
      console.error('Could not delete PitchPop profile', error);
    }
    return true;
  } catch (err) {
    if (isOffline(err)) return false;
    console.error('Could not reach PitchPop storage', err);
    return true;
  }
}

// Sends the players changed while offline. Returns true when nothing is
// left waiting.
export async function flushPendingCloud() {
  const pending = loadPending();
  if (!Object.keys(pending.upserts).length && !pending.deletes.length) return true;
  const user = await sessionUser();
  if (!user) return false;
  for (const id of Object.keys(pending.upserts)) {
    if (await upsertProfile(user, pending.upserts[id])) delete pending.upserts[id];
  }
  const stillDeleting = [];
  for (const id of pending.deletes) {
    if (!(await removeProfile(user, id))) stillDeleting.push(id);
  }
  pending.deletes = stillDeleting;
  savePending(pending);
  return !Object.keys(pending.upserts).length && !pending.deletes.length;
}

// Returns null when signed out or unreachable, so callers keep the
// players cached on this device.
export async function loadCloudProfiles() {
  if (!(await sessionUser())) return null;
  // Changes made offline go up first, so they aren't overwritten.
  if (!(await flushPendingCloud())) return null;
  try {
    const { data, error } = await supabase
      .from('pitchpop_profiles')
      .select('profile_key, name, colors')
      .order('created_at');
    if (error) {
      if (!isOffline(error)) console.error('Could not load PitchPop profiles', error);
      return null;
    }
    return data
      .filter((row) => row.profile_key && row.name && Array.isArray(row.colors) && row.colors.length)
      .map((row) => ({ id: row.profile_key, name: row.name, colors: row.colors }));
  } catch (err) {
    if (!isOffline(err)) console.error('Could not reach PitchPop storage', err);
    return null;
  }
}

// Saved now if the account can be reached, otherwise when it can again.
export async function saveCloudProfile(profile) {
  const user = await sessionUser();
  if (!user) return;
  const done = await upsertProfile(user, profile);
  const pending = loadPending();
  if (done) delete pending.upserts[profile.id];
  else {
    pending.upserts[profile.id] = profile;
    pending.deletes = pending.deletes.filter((id) => id !== profile.id);
  }
  savePending(pending);
}

export async function deleteCloudProfile(profileId) {
  const user = await sessionUser();
  if (!user) return;
  const done = await removeProfile(user, profileId);
  const pending = loadPending();
  delete pending.upserts[profileId];
  if (!done && !pending.deletes.includes(profileId)) pending.deletes.push(profileId);
  savePending(pending);
}

// Sends one player's practice history and game streak days to the family
// account and gets back everything saved there, from every phone (the
// database side is supabase/player_history_sync.sql). Returns null when
// signed out or unreachable, or before that SQL has been run.
export async function mergeCloudHistory(profileId, practiceLog, streakDays) {
  try {
    const { data, error } = await supabase.rpc('merge_player_history', {
      p_profile_key: profileId,
      p_practice_log: practiceLog,
      p_streak_days: streakDays,
    });
    if (error) {
      console.error('Could not sync PitchPop history', error);
      return null;
    }
    return data;
  } catch (err) {
    console.error('Could not reach PitchPop storage', err);
    return null;
  }
}

// Sends a player's stickers, finished rounds and settings, and gets back
// the family account's combined data (supabase/sync_all.sql). null when
// it can't (offline, or before that SQL has been run): they stay on this
// phone until it can.
export async function mergeCloudExtras(profileId, stickers, rounds, settings) {
  try {
    const { data, error } = await supabase.rpc('merge_player_extras', {
      p_profile_key: profileId,
      p_stickers: stickers,
      p_round_history: rounds,
      p_settings: settings,
    });
    return error ? null : data;
  } catch {
    return null;
  }
}

// Everything else each player does (familySync.js): { [profileKey]: { store: { v, at } } }.
export async function loadCloudExtras() {
  if (!(await sessionUser())) return null;
  try {
    const { data, error } = await supabase.from('pitchpop_profiles').select('profile_key, extra');
    if (error) return null;
    return Object.fromEntries(data.map((r) => [r.profile_key, r.extra || {}]));
  } catch {
    return null;
  }
}
// Named apart from mergeCloudExtras (stickers, rounds, settings) above.
export async function mergeCloudStores(profileId, extra) {
  if (!(await sessionUser())) return false;
  try {
    const { error } = await supabase.rpc('merge_pitchpop_extra', { p_profile_key: profileId, p_extra: extra });
    return !error;
  } catch {
    return false;
  }
}

// The practice going on for a player, and which phone it's on (null when
// none; undefined when the account can't be reached). See livePractice.js.
export async function getLivePractice(profileId) {
  try {
    const { data, error } = await supabase
      .from('pitchpop_profiles')
      .select('live_practice')
      .eq('profile_key', profileId)
      .maybeSingle();
    return error ? undefined : (data?.live_practice ?? null);
  } catch {
    return undefined;
  }
}

export async function claimLivePractice(profileId, device, state, takeOver) {
  try {
    const { data, error } = await supabase.rpc('claim_live_practice', {
      p_profile_key: profileId,
      p_device: device,
      p_state: state,
      p_take_over: takeOver,
    });
    return error ? undefined : (data ?? null);
  } catch {
    return undefined;
  }
}

// PitchPop stats (supabase/pitchpop_stats.sql): anonymous events sent by
// stats.js, and for the accounts allowed to see them, the stats added up
// on the server (null if not allowed or offline).
// One anonymous tap on the home page (supabase home_taps): which game or
// tool, for the owner's "Most tapped" list. Nothing else is sent.
export async function sendHomeTap(tap) {
  try {
    await supabase.from('home_taps').insert(tap);
  } catch {
    /* not counted */
  }
}

export async function sendStatEvents(events) {
  try {
    const { error } = await supabase.from('pitchpop_events').insert(events);
    return !error;
  } catch {
    return false;
  }
}

// Free gifts from the owner (supabase/plus_gifts.sql).
export async function loadMyGifts() {
  try {
    const { data, error } = await supabase.rpc('my_gifts');
    return error ? null : data;
  } catch {
    return null;
  }
}
// For the owner (stats viewers): every family account with its gifts,
// and giving or taking one back.
export async function loadFamilyAccounts() {
  try {
    const { data, error } = await supabase.rpc('owner_family_accounts');
    return error ? null : data;
  } catch {
    return null;
  }
}
export async function setPlusGift(target, app, give) {
  try {
    const { error } = await supabase.rpc('owner_set_gift', { target, for_app: app, give });
    return !error;
  } catch {
    return false;
  }
}

// true or false; null when it couldn't be checked (no internet), so the
// last answer is kept.
export async function canViewStats() {
  try {
    const { data, error } = await supabase.rpc('pitchpop_can_view_stats');
    if (error) return isOffline(error) ? null : false;
    return data === true;
  } catch (err) {
    return isOffline(err) ? null : false;
  }
}

export async function loadStats(days) {
  try {
    const { data, error } = await supabase.rpc('pitchpop_stats', { days });
    return error ? null : data;
  } catch {
    return null;
  }
}

// Downloads and money progress for the owner (MoneyCard.jsx): both apps'
// downloads, free weeks and paying families (supabase/money_progress.sql
// in MathPop's repo). null if not allowed or offline.
export async function loadMoneyProgress() {
  try {
    const { data, error } = await supabase.rpc('money_progress');
    return error ? null : data;
  } catch {
    return null;
  }
}

// Apple's own numbers for the owner (supabase/apple_sales.sql): per app,
// downloads and money earned, from App Store Connect's daily reports.
// [] before the first report is in; null if not allowed or offline.
export async function loadAppleSales() {
  try {
    const { data, error } = await supabase.rpc('apple_sales_summary');
    return error ? null : data;
  } catch {
    return null;
  }
}

// PitchPop's App Store numbers for the stats page's range (7, 30 or 90
// days; supabase/apple_sales.sql). null if not allowed or offline.
export async function loadStoreStats(days) {
  try {
    const { data, error } = await supabase.rpc('pitchpop_store_stats', { days });
    return error ? null : data;
  } catch {
    return null;
  }
}

// The owner's stats for the other app (MathPop and PitchPop share one
// account and database): a server function by name, null if not allowed
// (the server lets only the stats viewers in) or offline.
// PitchPop Family bought from Apple: the purchase as Apple signed it,
// checked by the verify-pitchpop edge function and saved to the family
// account. Returns { active, lifetime, expires, trial }, or null (offline,
// or bought for another account).
export async function verifyPitchPopPurchase(jws) {
  try {
    const { data, error } = await supabase.functions.invoke('verify-pitchpop', { body: { jws } });
    return error ? null : data;
  } catch {
    return null;
  }
}

// The family account's PitchPop Family (bought on any phone), or null
// when offline.
export async function loadMyPitchPopPlan() {
  try {
    const { data, error } = await supabase.rpc('my_pitchpop_plan');
    return error ? null : data;
  } catch {
    return null;
  }
}

// Settings > Play times: when this family's players played, in both apps.
export function loadMyPlayTimes(days = 21) {
  return ownerRpc('my_play_times', { days });
}

export async function ownerRpc(name, args) {
  try {
    const { data, error } = await supabase.rpc(name, args);
    return error ? null : data;
  } catch {
    return null;
  }
}

// Sheet Music (the owner's account only; see SheetMusic.jsx and
// supabase/functions/pitchpop-sheet-scan). Saved pieces, newest first.
export async function listSheets() {
  const { data, error } = await supabase
    .from('pitchpop_sheets')
    .select('id, title, data, thumb, created_at')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data;
}

export async function saveSheet({ id, title, data, thumb }) {
  const row = { title: title || 'Untitled', data, ...(thumb !== undefined ? { thumb } : {}), updated_at: new Date().toISOString() };
  const query = id
    ? supabase.from('pitchpop_sheets').update(row).eq('id', id)
    : supabase.from('pitchpop_sheets').insert(row);
  const { data: saved, error } = await query.select('id, title, data, thumb, created_at').single();
  if (error) throw error;
  return saved;
}

export async function deleteSheet(id, imagePaths = []) {
  const { error } = await supabase.from('pitchpop_sheets').delete().eq('id', id);
  if (error) throw error;
  if (imagePaths.length) await supabase.storage.from('pitchpop-sheets').remove(imagePaths).catch(() => {});
}

// A scanned page's photo (a JPEG data URL), kept privately in the
// account's own folder. Returns its path, or null if it couldn't be saved
// (the piece still works, just without the page to look at).
export async function uploadSheetImage(dataUrl) {
  try {
    const user = await sessionUser();
    if (!user) return null;
    const blob = await (await fetch(dataUrl)).blob();
    const path = `${user.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
    const { error } = await supabase.storage.from('pitchpop-sheets').upload(path, blob, { contentType: 'image/jpeg' });
    return error ? null : path;
  } catch {
    return null;
  }
}

// A link to show a page's photo (good for an hour).
export async function sheetImageUrl(path) {
  const { data } = await supabase.storage.from('pitchpop-sheets').createSignedUrl(path, 3600);
  return data?.signedUrl || null;
}

// Reads one page (a JPEG, base64): { title, bpm, timeSignature, events, unsure }.
// Throws an Error whose message is a reason code (signin, owner_only,
// not_configured, limit, reader, image...).
export async function scanSheet(imageBase64) {
  const { data, error } = await supabase.functions.invoke('pitchpop-sheet-scan', {
    body: { image: imageBase64, mediaType: 'image/jpeg' },
  });
  if (error) {
    let code = 'reader';
    try {
      code = (await error.context.json()).error || code;
    } catch {
      /* keep reader */
    }
    throw new Error(code);
  }
  return data;
}

// Which device and app version a family uses, and its general area (the
// phone's time zone and region setting, never GPS), for the owner's lists. Saved for the signed-in family, at most once a day
// per phone.
const PLACE_KEY = 'pitchpop-family-place-v2';
export async function saveFamilyPlace(userId, platform, appVersion) {
  saveFamilyCity(userId);
  try {
    const { timeZone, region } = phoneArea();
    const { device, os } = await phoneDevice();
    const stamp = `${userId}|${platform}|${appVersion}|${timeZone}|${region}|${device}|${os}|${new Date().toDateString()}`;
    if (localStorage.getItem(PLACE_KEY) === stamp) return;
    const { error } = await supabase.from('pitchpop_family_places').upsert({
      owner_id: userId,
      platform,
      time_zone: timeZone,
      region,
      device,
      os,
      app_version: appVersion && String(appVersion).slice(0, 20),
      updated_at: new Date().toISOString(),
    });
    if (!error) localStorage.setItem(PLACE_KEY, stamp);
  } catch {
    /* next time */
  }
}

// The owner's per-family stats (players' rounds, practice, place).
export async function loadFamilyStats() {
  try {
    const { data, error } = await supabase.rpc('pitchpop_family_stats');
    return error ? null : data;
  } catch {
    return null;
  }
}

// The family's town, looked up by the server from the internet address
// (supabase/functions/family-city; the address isn't kept). Once a day.
const CITY_KEY = 'pitchpop-family-city-v1';
async function saveFamilyCity(userId) {
  try {
    const stamp = `${userId}|${new Date().toDateString()}`;
    if (localStorage.getItem(CITY_KEY) === stamp) return;
    const { error } = await supabase.functions.invoke('family-city', { body: { app: 'pitchpop' } });
    if (!error) localStorage.setItem(CITY_KEY, stamp);
  } catch {
    /* next time */
  }
}

// What a signed-in family does (finished rounds, screens opened), for the
// owner's timeline of each family (family_activity). Never gets in the
// way of playing.
let activityWho = { userId: null, profileKey: null };
export function setActivityWho(userId, profileKey) {
  activityWho = { userId: userId || null, profileKey: profileKey ? String(profileKey).slice(0, 80) : null };
}
const lastScreen = {};
export async function logActivity({ kind, what, correct = null, total = null }) {
  if (!activityWho.userId || !what) return;
  const name = String(what).slice(0, 40);
  if (kind === 'screen') {
    // The same screen again within 10 minutes isn't news.
    const key = `${activityWho.profileKey}|${name}`;
    if (lastScreen[key] && Date.now() - lastScreen[key] < 600000) return;
    lastScreen[key] = Date.now();
  }
  const num = (n) => (Number.isFinite(Number(n)) && n !== null ? Math.max(0, Math.min(1000, Math.round(Number(n)))) : null);
  try {
    await supabase.from('family_activity').insert({
      owner_id: activityWho.userId,
      app: 'pitchpop',
      profile_key: activityWho.profileKey,
      kind: kind === 'round' ? 'round' : 'screen',
      what: name,
      correct: num(correct),
      total: num(total),
    });
  } catch {
    /* ignore */
  }
}

// The player now, for screenTime.js (time is sent after they leave).
export function activityWhoNow() {
  return { ...activityWho };
}

// Seconds spent in a game or tool (screenTime.js).
export async function logTime(what, secs, who = activityWho) {
  if (!who.userId || !what) return;
  try {
    await supabase.from('family_activity').insert({
      owner_id: who.userId,
      app: 'pitchpop',
      profile_key: who.profileKey,
      kind: 'time',
      what: String(what).slice(0, 40),
      secs: Math.max(0, Math.min(86400, Math.round(secs))),
    });
  } catch {
    /* ignore */
  }
}

// For the owner: one family's minutes in each game or tool.
export function loadFamilyMinutes(email, app) {
  return ownerRpc('owner_family_minutes', { target_email: email, for_app: app });
}

// For the owner: one family's timeline in one app, newest first.
export function loadFamilyTimeLog(email, app) {
  return ownerRpc('owner_family_time_log', { target_email: email, for_app: app });
}

export function loadFamilyTimeline(email, app) {
  return ownerRpc('owner_family_timeline', { target_email: email, for_app: app });
}
