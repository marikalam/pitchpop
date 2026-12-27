import Melo from './Melo.jsx';
import Sticker from './Sticker.jsx';
import { STICKERS } from './stickers.js';
import { t } from './i18n.js';

// Melo's World: the one button on the home page for Melo's things, so the
// home page stays simple (like Pip's World in MathPop). One big card each:
// Melo's Closet (dress Melo with stickers) and the Sticker book.
export default function MeloWorld({ wear, toSpend, closetNew, stickerCount, waiting, onOpen }) {
  const star = STICKERS.findIndex(([n]) => n === 'Star');
  const cards = [
    {
      id: 'closet',
      name: t("Melo's Closet"),
      what: t('Dress Melo and pick where Melo lives.'),
      badge: `${toSpend} ${t(toSpend === 1 ? 'sticker' : 'stickers')}`,
      isNew: closetNew,
      art: <Melo size={52} wear={wear} />,
    },
    {
      id: 'stickers',
      name: t('Sticker book'),
      what: waiting > 0 ? t('You have stickers to pick!') : t('Every sticker you have won.'),
      badge: waiting > 0 ? `🎁 ${waiting}` : `${stickerCount}`,
      isNew: waiting > 0,
      art: star >= 0 ? <Sticker index={star} size={46} /> : null,
    },
  ];
  return (
    <div className="pw">
      {cards.map((c) => (
        <button key={c.id} type="button" className={`pw-card pw-${c.id}`} onClick={() => onOpen(c.id)}>
          <span className="pw-art">{c.art}</span>
          <span className="pw-text">
            <b>{c.name}</b>
            <span>{c.what}</span>
          </span>
          <span className="pw-badge">{c.badge}</span>
          {c.isNew && <span className="pw-new">{t('NEW')}</span>}
        </button>
      ))}
    </div>
  );
}
