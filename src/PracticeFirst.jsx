import Melo from './Melo.jsx';
import Icon from './Icon.jsx';
import { doneToday, gateTasks } from './practiceGate.js';
import { t } from './i18n.js';

// "Practice first" (Settings > Melo's Island): shown instead of Melo's
// Island and Melo's Closet until today's list is done. Each item opens
// its activity; a check shows what's already done.
const TASKS = {
  practice: { icon: 'keys', title: 'Piano practice', sub: 'Practice Mode, 5 minutes or more' },
  flags: { icon: 'rainbow', title: 'A round of flags', sub: 'Pitch Practice' },
  speller: { icon: 'staff', title: 'A round of Note Speller', sub: 'Name the notes' },
};

export default function PracticeFirst({ playerId, name, wear, withSpeller, onBack, onGo }) {
  const done = doneToday(playerId);
  const tasks = gateTasks(withSpeller);
  const left = tasks.filter((k) => !done[k]).length;
  return (
    <div className="page">
      <div className="app pfirst">
        <button className="pfirst-back" onClick={onBack}>
          {'← '}
          {t('Back')}
        </button>
        <div className="pfirst-melo">
          <Melo size={110} mood="wave" wear={{ ...(wear || {}), place: undefined }} />
        </div>
        <h2 className="pfirst-title">{t('Practice first, then the island!')}</h2>
        <p className="pfirst-sub">
          {left === 1
            ? t('One more thing today, {name}, and Melo\u2019s Island and Closet open.', { name })
            : t('Finish these today, {name}, and Melo\u2019s Island and Closet open.', { name })}
        </p>
        <ul className="pfirst-list">
          {tasks.map((k) => (
            <li key={k}>
              <button className={`pfirst-item${done[k] ? ' pfirst-done' : ''}`} onClick={() => !done[k] && onGo(k)} disabled={!!done[k]}>
                <span className="pfirst-icon" aria-hidden="true">
                  <Icon name={TASKS[k].icon} />
                </span>
                <span className="pfirst-text">
                  <b>{t(TASKS[k].title)}</b>
                  <span>{t(TASKS[k].sub)}</span>
                </span>
                <span className="pfirst-check" aria-label={done[k] ? t('Done') : t('To do')}>
                  {done[k] ? '\u2713\uFE0E' : '\u203A'}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
