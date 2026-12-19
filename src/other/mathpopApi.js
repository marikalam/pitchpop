// MathPop's stats, read from PitchPop (owner only; the server checks).
import { ownerRpc } from '../cloud.js';
export { loadAppleSales, loadMoneyProgress } from '../cloud.js';
export const loadStats = (days) => ownerRpc('mathpop_stats', { days });
export const loadStoreStats = (days) => ownerRpc('mathpop_store_stats', { days });
export const loadSignups = (days) => ownerRpc('mathpop_signups', { days });

// Readable names for MathPop's topics and grades (a short version of MathPop's own).
export const topicName = (t) =>
  t === 'daily-math'
    ? 'Daily Math'
    : String(t)
        .replace(/^game-/, '')
        .replace(/^section:/, '')
        .replace(/([a-z])([A-Z])/g, '$1 $2')
        .replace(/[-_]/g, ' ')
        .replace(/^./, (c) => c.toUpperCase());
export const gradeName = (g) => ({ t: 'Toddler', p: 'Pre-K', k: 'K' })[g] || (/^\d+$/.test(g) ? `Grade ${g}` : g);
export const loadFamilyStats = () => ownerRpc('mathpop_family_stats');
