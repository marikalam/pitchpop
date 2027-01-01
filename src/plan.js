import { Capacitor } from '@capacitor/core';
import { NativePurchases, PURCHASE_TYPE } from '@capgo/native-purchases';
import { loadMyGifts, loadMyPitchPopPlan, verifyPitchPopPurchase } from './cloud.js';

// PitchPop Family: the paid plan, sold in the iPhone app straight through
// Apple (StoreKit 2, the same way MathPop sells Plus; no RevenueCat): a
// monthly or yearly subscription (with Apple's free week) or a one-time
// lifetime unlock. Each purchase is checked with Apple by the
// verify-pitchpop edge function and saved to the family account
// (pitchpop_paid), so it covers every child on every phone signed in to it.
//
// Free for everyone: Pitch Practice with the first FREE_COLORS colors,
// Explore, Piano, Tiny Tots, Practice Mode, Music Theory and the sticker
// book. The plan adds the colors after those, NoteSpeller, Scales, Hanon,
// the Progress page and more than one player.
//
// Everyone who had PitchPop before it went paid keeps everything free:
// accounts made before PAID_SINCE, phones that were already using it then,
// and Apple IDs that first downloaded a build before FIRST_PAID_BUILD.
export const PLAN_PRODUCTS = { yearly: 'pitchpop_yearly', monthly: 'pitchpop_monthly', lifetime: 'pitchpop_lifetime' };
const PRODUCT_IDS = Object.values(PLAN_PRODUCTS);
// Payments on from this day: new families need PitchPop Family (with a
// free week). Every family account made before it, and every phone that
// was already using PitchPop, keeps everything free. (null = PitchPop
// completely free for everyone.)
export const PAID_SINCE = '2026-12-22'; // 'YYYY-MM-DD'
export const FIRST_PAID_BUILD = 211; // the first App Store build with payments
export const FREE_COLORS = 3;
export const TERMS_URL = 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';
export const PRIVACY_URL = 'https://marikalam.github.io/apps/pitchpop/privacy.html';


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
  // Start again, so the plan is checked (or not) from scratch.
  window.location.reload();
}

export const plansOn = () => Capacitor.isNativePlatform() && (!!PAID_SINCE || tryingPayments());

const today = () => new Date().toISOString().slice(0, 10);

// This phone was using PitchPop before it went paid: decided once, the
// first time this version runs.
function phoneGrandfathered() {
  try {
    const saved = localStorage.getItem(GRANDFATHER_KEY);
    if (saved !== null) return saved === '1';
    const before = !PAID_SINCE || today() < PAID_SINCE;
    const used = ['pitchpop-welcome-seen-v1', 'pitchpop-profiles-v1', 'pitchpop-practice-log-v1', 'pitchpop-streak-days-v1'].some(
      (k) => localStorage.getItem(k) !== null,
    );
    const yes = before || used;
    localStorage.setItem(GRANDFATHER_KEY, yes ? '1' : '0');
    return yes;
  } catch {
    return false;
  }
}

// Run at startup, so a new phone is judged before it's used.
export function notePhone() {
  phoneGrandfathered();
}

function accountGrandfathered(user) {
  return !!(user?.created_at && PAID_SINCE && user.created_at.slice(0, 10) < PAID_SINCE);
}

// The last known plan (kept so it works offline):
// { active, lifetime, expires, willRenew, trial, original, checkedAt }.
export function savedPlan() {
  try {
    return JSON.parse(localStorage.getItem(PLAN_KEY)) || {};
  } catch {
    return {};
  }
}

// Has PitchPop Family because they had PitchPop before it was paid.
// (Families who heard about it from a music teacher or studio get it as a
// gift, on the server: supabase/teacher_free_plan.sql.)
export function freeForever(user) {
  if (!plansOn() || tryingPayments()) return false;
  return freeForeverBefore(user);
}
export function freeForeverBefore(user) {
  if (!plansOn() || tryingPayments()) return false;
  return phoneGrandfathered() || accountGrandfathered(user);
}

// PitchPop Family given free by the owner to this family account
// (plus_gifts), as last checked (kept so it works offline).
const GIFT_KEY = 'pitchpop-gift-v1';
// The last answer for this account: true, false, or null (not checked yet).
function giftAnswer(user) {
  try {
    const g = JSON.parse(localStorage.getItem(GIFT_KEY));
    return user?.id && g?.id === user.id ? !!g.pitchpop : null;
  } catch {
    return null;
  }
}
// Families who heard about PitchPop from a music teacher or studio get it
// free (supabase/teacher_free_plan.sql). True from the moment they sign
// up, before the first check has answered.
export const TEACHER_HEARD = 'Music teacher or music studio';
const fromTeacher = (user) => [TEACHER_HEARD, 'Teacher or school'].includes(user?.user_metadata?.heard);
export function giftedPlan(user) {
  return giftAnswer(user) ?? fromTeacher(user);
}

// Families given PitchPop free never see that it's sold: no plan page, no
// menu item, no offers. (Unless they're paying already, so they can still
// manage that; and the owner's own test switches.)
export function hidePlans(user) {
  return giftedPlan(user) && !savedPlan().active && !previewFree() && !tryingPayments();
}

// Whether to offer the free week (TrialOffer.jsx): a family known not to
// have the plan or a gift, whose Apple ID can still have it.
export async function canOfferTrial(user) {
  if (!plansOn() || giftAnswer(user) !== false || hasPlan(user)) return false;
  try {
    return (await planOptions()).some((o) => o.trial) && !hasPlan(user);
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

// When the App Store can't offer the plans at all (the plans not approved
// by Apple yet, an agreement not signed), nobody could buy PitchPop
// Family, so nothing is locked until it can. Remembered on the phone;
// checked again every time the plan is checked. (Not for the owner's "Try
// payments" switch, which is for seeing the paywall.)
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
async function checkStore() {
  try {
    setStoreClosed(!(await storeProducts()).length);
  } catch {
    // No internet: leave it as it was.
  }
}

// The owner can see PitchPop the way a free family does, on this device
// only (Settings -> Owner -> View as free). Their own plan is unchanged.
const PREVIEW_FREE_KEY = 'pitchpop-preview-free-v1';
export function previewFree() {
  try {
    return localStorage.getItem(PREVIEW_FREE_KEY) === '1';
  } catch {
    return false;
  }
}
export function setPreviewFree(on) {
  try {
    if (on) localStorage.setItem(PREVIEW_FREE_KEY, '1');
    else localStorage.removeItem(PREVIEW_FREE_KEY);
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new Event('pitchpop-plan-changed'));
}

export function hasPlan(user) {
  if (previewFree() && user?.id) return false;
  if (!plansOn()) return true;
  if (!tryingPayments() && storeClosed()) return true;
  if (freeForever(user)) return true;
  if (giftedPlan(user)) return true;
  const plan = savedPlan();
  if (plan.active) return true;
  if (!tryingPayments() && FIRST_PAID_BUILD && plan.original && Number(plan.original) < FIRST_PAID_BUILD) return true;
  return false;
}

// The plans as the App Store sells them here (localized prices).
async function storeProducts() {
  const { products } = await NativePurchases.getProducts({ productIdentifiers: PRODUCT_IDS, productType: PURCHASE_TYPE.SUBS });
  return products || [];
}

function remember(plan) {
  const saved = { ...plan, checkedAt: Date.now() };
  const before = JSON.stringify({ ...savedPlan(), checkedAt: 0 });
  try {
    localStorage.setItem(PLAN_KEY, JSON.stringify(saved));
  } catch {
    /* ignore */
  }
  if (before !== JSON.stringify({ ...saved, checkedAt: 0 })) window.dispatchEvent(new Event('pitchpop-plan-changed'));
  return saved.active;
}

let appTransactionPromise = null;
function appTransaction() {
  if (!appTransactionPromise) {
    appTransactionPromise = NativePurchases.getAppTransaction()
      .then((r) => r.appTransaction)
      .catch(() => null);
  }
  return appTransactionPromise;
}

// This Apple ID's PitchPop Family on this phone, if any: lifetime first,
// else the subscription that runs longest. undefined: couldn't check.
async function devicePurchase() {
  try {
    const { purchases } = await NativePurchases.getPurchases({ onlyCurrentEntitlements: true });
    const mine = (purchases || []).filter((p) => PRODUCT_IDS.includes(p.productIdentifier) && p.isActive !== false);
    return (
      mine.find((p) => p.productIdentifier === PLAN_PRODUCTS.lifetime) ||
      mine.sort((x, y) => new Date(y.expirationDate || 0) - new Date(x.expirationDate || 0))[0] ||
      null
    );
  } catch {
    return undefined;
  }
}

// Works out the plan: this phone's purchase (sent to the family account,
// renewals included) and the family account's (bought on another phone).
async function checkPlan(user) {
  const [app, mine] = await Promise.all([appTransaction(), devicePurchase()]);
  let family = null;
  if (user?.id) {
    if (mine?.jwsRepresentation) family = await verifyPitchPopPurchase(mine.jwsRepresentation);
    if (!family || family.error) family = await loadMyPitchPopPlan();
  }
  // Offline and nothing known: keep what it was, while that still holds.
  const previous = savedPlan();
  const original = app?.environment === 'Production' ? app.originalAppVersion || null : null;
  if (mine === undefined && !family) {
    const holds = previous.active && (previous.lifetime || (previous.expires && new Date(previous.expires) > new Date()));
    return remember({ ...previous, active: !!holds, original: original ?? previous.original ?? null });
  }
  const lifetime = !!(family?.active && family.lifetime) || mine?.productIdentifier === PLAN_PRODUCTS.lifetime;
  return remember({
    active: !!family?.active || !!mine,
    lifetime,
    expires: lifetime ? null : family?.active ? family.expires : mine?.expirationDate || null,
    willRenew: mine ? mine.willCancel !== true : !!family?.active,
    trial: !!family?.trial || !!mine?.isTrialPeriod,
    original,
  });
}

let currentUser = null;
let listening = false;

// Checks the plan for the family account (signed out: this Apple ID only),
// and keeps it up to date when the App Store reports a change (a renewal,
// an Ask to Buy approved, a purchase on another phone).
export async function startPlans(user) {
  checkGift(user);
  if (!plansOn()) return;
  currentUser = user || null;
  try {
    if (!listening) {
      listening = true;
      await NativePurchases.addListener('transactionUpdated', () => checkPlan(currentUser));
    }
    await checkPlan(currentUser);
    checkStore();
  } catch (err) {
    console.error('Could not check PitchPop Family', err);
  }
}

// What went wrong, in words for a parent. null when there's nothing to
// say (they cancelled).
export function planErrorMessage(err) {
  const text = `${err?.code ?? ''} ${err?.message ?? err ?? ''}`;
  if (err?.userCancelled || /cancel/i.test(text)) return null;
  if (/pending|deferred|ask to buy/i.test(text)) return 'Waiting for a grown-up to approve the purchase (Ask to Buy). It turns on once approved.';
  if (/network|internet|offline|connection/i.test(text)) return "Couldn't reach the App Store. Check the internet and try again.";
  if (/not allowed|disabled|restricted/i.test(text)) return 'Purchases are turned off on this iPhone (Screen Time settings).';
  return 'That didn’t go through. Nothing was charged; try again.';
}

// Manage the plan: Apple's subscriptions page (cancel, change plan).
export async function showCustomerCenter() {
  try {
    await NativePurchases.manageSubscriptions();
  } catch {
    window.open('https://apps.apple.com/account/subscriptions', '_blank');
  }
  await checkPlan(currentUser);
}

export async function restorePlan(user = currentUser) {
  try {
    await NativePurchases.restorePurchases();
  } catch {
    /* nothing to restore */
  }
  return checkPlan(user);
}

// Apple's free week on a subscription, if this Apple ID can still have it.
function freeWeek(product) {
  return !!product?.introductoryPrice && product.introEligibility !== 1;
}

// The plans for our buttons: [{ id: 'yearly' | 'monthly' | 'lifetime',
// price, trial }], yearly first.
export async function planOptions() {
  const products = await storeProducts();
  setStoreClosed(!products.length);
  const order = ['yearly', 'monthly', 'lifetime'];
  return order
    .map((id) => {
      const product = products.find((p) => p.identifier === PLAN_PRODUCTS[id]);
      return product && { id, price: product.priceString, trial: id !== 'lifetime' && freeWeek(product) };
    })
    .filter(Boolean);
}

// Buys a plan, tagged with the family account (so it reaches every phone),
// then checked with Apple and saved to the account. Returns true when the
// plan is on; false when they changed their mind. Other problems are
// thrown (see planErrorMessage).
export async function buyPlan(option, user = currentUser) {
  try {
    const purchase = await NativePurchases.purchaseProduct({
      productIdentifier: PLAN_PRODUCTS[option.id],
      productType: option.id === 'lifetime' ? PURCHASE_TYPE.INAPP : PURCHASE_TYPE.SUBS,
      quantity: 1,
      ...(user?.id ? { appAccountToken: user.id } : {}),
    });
    if (user?.id && purchase?.jwsRepresentation) await verifyPitchPopPurchase(purchase.jwsRepresentation);
    return checkPlan(user);
  } catch (err) {
    if (planErrorMessage(err) === null) return false;
    throw err;
  }
}
