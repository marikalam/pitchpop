import { Capacitor } from '@capacitor/core';
import { loadMyGifts, loadPaidSince } from './cloud.js';

// PitchPop Family: the paid plan, sold in the iPhone app through Apple and
// RevenueCat - a monthly or yearly subscription (with a free week) or a
// one-time lifetime unlock. Any of them turns on the RevenueCat
// entitlement ENTITLEMENT. It's tied to the family account (the RevenueCat
// app user id is the account's id), so it covers every child on every
// phone signed in to it.
//
// Free for everyone: Pitch Practice with the first FREE_COLORS colors,
// Explore, Piano, Tiny Tots, Practice Mode, Music Theory and the sticker
// book. The plan adds the colors after those, NoteSpeller, Scales, Hanon,
// the Progress page and more than one player.
//
// Everyone who had PitchPop before it went paid keeps everything free:
// accounts made before payments started (paidSince()), phones that were already using it then,
// and Apple IDs that first downloaded a build before FIRST_PAID_BUILD.
//
// RevenueCat keys (public SDK keys, safe in the app):
//  - REVENUECAT_IOS_KEY (appl_...): the real App Store. Used by TestFlight
//    and App Store builds. Until it is set and payments are on (Settings -> Owner), there's no plan
//    and everything stays open.
//  - REVENUECAT_TEST_KEY (test_...): RevenueCat's Test Store, for trying the
//    paywall without the App Store. RevenueCat makes release builds
//    (TestFlight, App Store) crash on purpose with this key, so it's only
//    used by a build made with VITE_RC_TEST_STORE=1 and run from Xcode in
//    Debug. That build also skips the "already had PitchPop" rule, so the
//    paywall shows.
export const REVENUECAT_IOS_KEY = 'appl_KHWfQWLfxPNyoCQgFffKQrZXCZK';
export const REVENUECAT_TEST_KEY = 'test_pULWpDLJNNYYTQuLJYChWdXNWnt';
// The day payments started, or null when they're off (PitchPop is then
// completely free for everyone, with no paywall and nothing locked). The
// owner turns payments on and off in Settings -> Owner -> Payments
// (plus_config.pitchpop_paid_since): the app asks the server each time it
// starts and keeps the answer on the phone, so it works offline.
// PAID_SINCE is only used until the server has answered once.
export const PAID_SINCE = null; // 'YYYY-MM-DD'
const PAID_KEY = 'pitchpop-paid-since-v2';
export function paidSince() {
  try {
    const saved = localStorage.getItem(PAID_KEY);
    if (saved !== null) return saved || null;
  } catch {
    /* ignore */
  }
  return PAID_SINCE;
}
async function checkPaidSince() {
  const since = await loadPaidSince();
  if (since === undefined) return; // offline: keep what we had
  const before = paidSince();
  try {
    localStorage.setItem(PAID_KEY, since || '');
  } catch {
    /* ignore */
  }
  if (before !== (since || null)) window.dispatchEvent(new Event('pitchpop-plan-changed'));
}
export const FIRST_PAID_BUILD = 211; // the first App Store build with payments
export const ENTITLEMENT = 'pitchpop_pro';
export const FREE_COLORS = 3;
export const TERMS_URL = 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';
export const PRIVACY_URL = 'https://marikalam.github.io/apps/pitchpop/privacy.html';

const TEST_STORE = import.meta.env.VITE_RC_TEST_STORE === '1';
const apiKey = () => (TEST_STORE ? REVENUECAT_TEST_KEY : REVENUECAT_IOS_KEY);

const GRANDFATHER_KEY = 'pitchpop-grandfathered-v1';
const PLAN_KEY = 'pitchpop-plan-v1';

// The owner's "Try payments" switch (on the PitchPop stats page, which
// only the owner sees): on this iPhone, payments are on even before
// PAID_SINCE, and the "already had PitchPop" rule is skipped, so the
// paywall shows. In TestFlight, purchases are Apple's free test ones.
const TRY_KEY = 'pitchpop-try-payments-v1';
export function tryingPayments() {
  try {
    return localStorage.getItem(TRY_KEY) === '1';
  } catch {
    return false;
  }
}
export function setTryingPayments(on) {
  try {
    if (on) localStorage.setItem(TRY_KEY, '1');
    else localStorage.removeItem(TRY_KEY);
  } catch {
    /* ignore */
  }
  // Start again, so RevenueCat connects (or not) from scratch.
  window.location.reload();
}

export const plansOn = () =>
  Capacitor.isNativePlatform() && !!apiKey() && (TEST_STORE || !!paidSince() || tryingPayments());

const today = () => new Date().toISOString().slice(0, 10);

// The day this phone first ran PitchPop, noted once. A phone that was
// already using PitchPop before this was added counts as from long ago.
const FIRST_SEEN_KEY = 'pitchpop-first-seen-v1';
function firstSeen() {
  try {
    let d = localStorage.getItem(FIRST_SEEN_KEY);
    if (!d) {
      const used = ['pitchpop-welcome-seen-v1', 'pitchpop-profiles-v1', 'pitchpop-practice-log-v1', 'pitchpop-streak-days-v1'].some(
        (k) => localStorage.getItem(k) !== null,
      );
      d = used ? '2000-01-01' : today();
      localStorage.setItem(FIRST_SEEN_KEY, d);
    }
    return d;
  } catch {
    return today();
  }
}

// This phone was using PitchPop before payments started. (Phones that an
// older version already marked as from before stay that way.)
function phoneGrandfathered() {
  try {
    if (localStorage.getItem(GRANDFATHER_KEY) === '1') return true;
  } catch {
    /* ignore */
  }
  const since = paidSince();
  return !since || firstSeen() < since;
}

// Run at startup, so a new phone is dated before it's used.
export function notePhone() {
  firstSeen();
}

function accountGrandfathered(user) {
  const since = paidSince();
  return !!(user?.created_at && since && user.created_at.slice(0, 10) < since);
}

// The last thing RevenueCat said (kept so it works offline):
// { active, lifetime, expires, willRenew, original, checkedAt }.
export function savedPlan() {
  try {
    return JSON.parse(localStorage.getItem(PLAN_KEY)) || {};
  } catch {
    return {};
  }
}

// Has PitchPop Family because they had PitchPop before it was paid.
export function freeForever(user) {
  if (!plansOn() || TEST_STORE || tryingPayments()) return false;
  return phoneGrandfathered() || accountGrandfathered(user);
}

// PitchPop Family given free to this family account, as last checked
// (kept so it works offline): a gift from the owner (plus_gifts), a studio
// family's email (pitchpop_studio_emails), or the owner's own account.
const GIFT_KEY = 'pitchpop-gift-v1';
export function giftedPlan(user) {
  if (!user?.id) return false;
  try {
    const g = JSON.parse(localStorage.getItem(GIFT_KEY));
    return !!(g && g.id === user.id && g.pitchpop);
  } catch {
    return false;
  }
}
async function checkGift(user) {
  if (!user?.id) return;
  const gifts = await loadMyGifts();
  if (!gifts) return;
  const before = giftedPlan(user);
  try {
    localStorage.setItem(GIFT_KEY, JSON.stringify({ id: user.id, pitchpop: !!gifts.pitchpop }));
  } catch {
    /* ignore */
  }
  if (before !== !!gifts.pitchpop) window.dispatchEvent(new Event('pitchpop-plan-changed'));
}

// When the App Store can't offer the plans at all (RevenueCat's
// configuration error 23, or an offering with nothing in it: the plans
// not approved by Apple yet, an agreement not signed), nobody could buy
// PitchPop Family, so nothing is locked until it can. Remembered on the
// phone; checked again every time RevenueCat connects. (Not for the
// owner's "Try payments" switch, which is for seeing the paywall.)
const STORE_CLOSED_KEY = 'pitchpop-store-closed-v1';
function storeClosed() {
  try {
    return localStorage.getItem(STORE_CLOSED_KEY) === '1';
  } catch {
    return false;
  }
}
function setStoreClosed(closed) {
  const before = storeClosed();
  try {
    if (closed) localStorage.setItem(STORE_CLOSED_KEY, '1');
    else localStorage.removeItem(STORE_CLOSED_KEY);
  } catch {
    /* ignore */
  }
  if (before !== closed) window.dispatchEvent(new Event('pitchpop-plan-changed'));
}
async function checkStore(Purchases) {
  try {
    const offerings = await Purchases.getOfferings();
    setStoreClosed(!(offerings?.current?.availablePackages || []).length);
  } catch (err) {
    // No internet: leave it as it was. A setup problem: open everything.
    const code = String(err?.code ?? '');
    if (code === '23' || code === '5' || /configuration/i.test(err?.message || '')) setStoreClosed(true);
  }
}

export function hasPlan(user) {
  if (!plansOn()) return true;
  if (!TEST_STORE && !tryingPayments() && storeClosed()) return true;
  if (freeForever(user)) return true;
  if (giftedPlan(user)) return true;
  const plan = savedPlan();
  if (plan.active) return true;
  if (!TEST_STORE && !tryingPayments() && FIRST_PAID_BUILD && plan.original && Number(plan.original) < FIRST_PAID_BUILD) return true;
  return false;
}

// The RevenueCat plugins, loaded when first needed. (Hands back the
// modules: awaiting a Capacitor plugin object itself trips its proxy.)
const sdk = () => import('@revenuecat/purchases-capacitor');
const ui = () => import('@revenuecat/purchases-capacitor-ui');

function remember(customerInfo) {
  const ent = customerInfo?.entitlements?.active?.[ENTITLEMENT];
  const plan = {
    active: !!ent,
    lifetime: !!ent && !ent.expirationDate,
    expires: ent?.expirationDate || null,
    willRenew: !!ent?.willRenew,
    original: customerInfo?.originalApplicationVersion || null,
    checkedAt: Date.now(),
  };
  try {
    localStorage.setItem(PLAN_KEY, JSON.stringify(plan));
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new Event('pitchpop-plan-changed'));
  return plan.active;
}

let configured = false;
let currentUserId = null;

// Connects to RevenueCat as the family account (so the plan follows the
// account to every phone; signed out, RevenueCat uses an anonymous id),
// and keeps the plan up to date as RevenueCat reports changes (a renewal,
// a cancellation, a purchase on another phone).
export async function startPlans(user) {
  checkGift(user);
  await checkPaidSince();
  if (!plansOn()) return;
  try {
    const { Purchases } = await sdk();
    const userId = user?.id || null;
    if (!configured) {
      if (TEST_STORE) await Purchases.setLogLevel({ level: 'DEBUG' });
      await Purchases.configure({ apiKey: apiKey(), appUserID: userId });
      configured = true;
      currentUserId = userId;
      await Purchases.addCustomerInfoUpdateListener((info) => remember(info));
    } else if (userId && userId !== currentUserId) {
      const { customerInfo } = await Purchases.logIn({ appUserID: userId });
      currentUserId = userId;
      remember(customerInfo);
      return;
    } else if (!userId && currentUserId) {
      const { customerInfo } = await Purchases.logOut();
      currentUserId = null;
      remember(customerInfo);
      return;
    }
    const { customerInfo } = await Purchases.getCustomerInfo();
    remember(customerInfo);
    checkStore(Purchases);
  } catch (err) {
    console.error('Could not check PitchPop Family', err);
  }
}

// What went wrong, in words for a parent. null when there's nothing to
// say (they cancelled).
export function planErrorMessage(err) {
  const code = String(err?.code ?? '');
  if (err?.userCancelled || code === '1') return null;
  if (code === '20') return 'Waiting for a grown-up to approve the purchase (Ask to Buy). It turns on once approved.';
  if (code === '10' || code === '35') return "Couldn't reach the App Store. Check the internet and try again.";
  if (code === '2') return 'The App Store had a problem. Nothing was charged; try again in a moment.';
  if (code === '3') return 'Purchases are turned off on this iPhone (Screen Time settings).';
  if (code === '6') return 'This Apple ID already owns PitchPop Family. Tap Restore purchases.';
  return 'That didn’t go through. Nothing was charged; try again.';
}

// RevenueCat's paywall (designed in the RevenueCat dashboard, for the
// current offering: Lifetime, Yearly and Monthly). Returns 'PURCHASED',
// 'RESTORED', 'CANCELLED', 'NOT_PRESENTED' or 'ERROR'.
export async function showPaywall() {
  const { RevenueCatUI } = await ui();
  const { result } = await RevenueCatUI.presentPaywallIfNeeded({
    requiredEntitlementIdentifier: ENTITLEMENT,
    displayCloseButton: true,
  });
  if (result === 'PURCHASED' || result === 'RESTORED') await refreshPlan();
  return result;
}

// RevenueCat's Customer Center: the plan, changing it, cancelling,
// refunds and restore, for a family that has it. Falls back to Apple's
// subscriptions page.
export async function showCustomerCenter() {
  try {
    const { RevenueCatUI } = await ui();
    await RevenueCatUI.presentCustomerCenter();
    await refreshPlan();
  } catch {
    window.open('https://apps.apple.com/account/subscriptions', '_blank');
  }
}

export async function refreshPlan() {
  const { Purchases } = await sdk();
  const { customerInfo } = await Purchases.getCustomerInfo();
  return remember(customerInfo);
}

export async function restorePlan() {
  const { Purchases } = await sdk();
  const { customerInfo } = await Purchases.restorePurchases();
  return remember(customerInfo);
}

// The offering's packages, for our own buttons if RevenueCat's paywall
// can't be shown: [{ id: 'lifetime' | 'yearly' | 'monthly', price, pkg }].
export async function planOptions() {
  const { Purchases } = await sdk();
  const offerings = await Purchases.getOfferings();
  const ids = { LIFETIME: 'lifetime', ANNUAL: 'yearly', MONTHLY: 'monthly' };
  const order = ['yearly', 'monthly', 'lifetime'];
  return (offerings?.current?.availablePackages || [])
    .map((pkg) => ({ id: ids[pkg.packageType] || pkg.product?.identifier, price: pkg.product?.priceString, pkg }))
    .filter((o) => order.includes(o.id))
    .sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
}

// Returns true when the plan is on; false when they changed their mind.
// Other problems are thrown (see planErrorMessage).
export async function buyPlan(option) {
  const { Purchases } = await sdk();
  try {
    const { customerInfo } = await Purchases.purchasePackage({ aPackage: option.pkg });
    return remember(customerInfo);
  } catch (err) {
    if (planErrorMessage(err) === null) return false;
    throw err;
  }
}
