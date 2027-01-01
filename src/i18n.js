// The screens' language: English, or Japanese for a player whose family
// picked 日本語 in the header's language menu (a setting per player, like
// the voice: voiceLang.js). Kid-facing screens are translated; anything
// not in JA below stays in English. The text is the English itself, so
// t('Great job!') is 'すごいね！' in Japanese and 'Great job!' otherwise.
// Kids' Japanese: mostly hiragana, simple words.
import { touchSettings } from './settingsClock.js';
import { DO_RE_MI, doReMiOn, katakanaOn } from './noteNames.js';

const KEY = 'pitchpop-screen-lang-v1';
let current = 'en';

function load() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || {};
  } catch {
    return {};
  }
}

export function screenLang(profileId) {
  return load()[profileId] === 'ja' ? 'ja' : 'en';
}

export function setScreenLang(profileId, lang) {
  const next = { ...load() };
  if (lang === 'ja') next[profileId] = 'ja';
  else delete next[profileId];
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  setTimeout(() => touchSettings(profileId), 0);
}

// Set by App on every render, for whoever is playing.
export function setScreenLanguage(lang) {
  current = lang === 'ja' ? 'ja' : 'en';
  if (typeof document !== 'undefined') document.documentElement.lang = current;
}

export const screenLanguage = () => current;

const COLORS = {
  red: 'あか',
  yellow: 'きいろ',
  blue: 'あお',
  black: 'くろ',
  green: 'みどり',
  orange: 'オレンジ',
  purple: 'むらさき',
  pink: 'ピンク',
  brown: 'ちゃいろ',
  'light green': 'きみどり',
  beige: 'ベージュ',
  lavender: 'ラベンダー',
};
// Chords named by their notes, not a color word (lavender: E G♯ B).
const NOTE_NAMED = { lavender: ['E', 'G♯', 'B'] };
export const namedByNotes = (name) => name in NOTE_NAMED;
const SOLFEGE = { C: 'ド', D: 'レ', E: 'ミ', F: 'ファ', G: 'ソ', A: 'ラ', B: 'シ' };

// A color's name to show: "Red", or あか.
// The color's own name, even for a chord named by its notes (lavender):
// for players who type the notes, so the name doesn't give them away.
export function colorWord(name = '') {
  if (current === 'ja' && COLORS[name]) return COLORS[name];
  return name.charAt(0).toUpperCase() + name.slice(1);
}

export function colorLabel(name = '') {
  if (NOTE_NAMED[name]) return NOTE_NAMED[name].map((n) => noteText(n)).join(' ');
  if (current === 'ja' && COLORS[name]) return COLORS[name];
  return name.charAt(0).toUpperCase() + name.slice(1);
}

// A note's letter to show: "C", Do (Do Re Mi players), or ド (sharps and
// flats kept: ド♯).
export function noteText(letter = '') {
  if (current !== 'ja' && !katakanaOn()) return doReMiOn() ? (DO_RE_MI[letter.charAt(0)] || letter.charAt(0)) + letter.slice(1) : letter;
  return (SOLFEGE[letter.charAt(0)] || letter.charAt(0)) + letter.slice(1);
}

const JA = {
  // Header, menu
  Home: 'ホーム',
  'PitchPop Family': 'PitchPop ファミリー',
  'Perfect Pitch': 'ぜったいおんかん',
  'Pitch Practice': 'おんかんれんしゅう',
  'Explore sounds': 'おとをきいてみよう',
  'Sticker book': 'シールちょう',
  Stickers: 'シール',
  Progress: 'きろく',
  'The Eguchi method': 'えぐちしきについて',
  'Piano tools': 'ピアノのどうぐ',
  Piano: 'ピアノ',
  Scales: 'スケール',
  Hanon: 'ハノン',
  'Note Rush': 'ノートラッシュ',
  "Melo's Island: tap to build": 'メロのしま：タップして つくろう',
  'Zoom out': 'もとに もどす',
  block: 'ブロック',
  blocks: 'ブロック',
  'Dress Melo': 'メロの ふく',
  'What to place': 'おくもの',
  Wood: 'もくざい',
  Stone: 'いし',
  Glass: 'ガラス',
  Roof: 'やね',
  Door: 'ドア',
  Window: 'まど',
  Fence: 'さく',
  'A door goes at the bottom, on the ground. Then build on top of it!': 'ドアは いちばん したに おいてね。その うえに つみあげよう！',
  Path: 'みち',
  Flowers: 'はな',
  Tree: 'き',
  Pond: 'いけ',
  'Take off': 'とる',
  'Take it off first to build there.': 'さきに とってから つくってね。',
  'Island time left': 'しまで あそべる じかん',
  'Melo is resting now': 'メロは いま ひとやすみ',
  'Finish a round of any game to get {min} more minutes on the island.': 'どれかの ゲームを 1かい おわらせると、しまで {min}ふん あそべるよ。',
  'Go play': 'あそびに いく',
  '{time} island time': 'しま {time}',
  'Finish a round for island time': 'ゲームを おわらせて しまへ',
  '{thing} goes on the ground.': '{thing}は じめんに おくよ。',
  "That's as high as it goes!": 'これより たかくは できないよ！',
  'You need more blocks! Finish a round of any game to win a sticker: 3 more blocks.': 'ブロックが たりないよ！ゲームを 1かい おわらせて シールを もらうと 3こ ふえるよ。',
  'Earn more blocks': 'ブロックを ふやそう',
  'Each sticker you win': 'シール 1まい',
  'Finish a round of any game to win a sticker. Tap a spot again to stack on top. Hold Melo to move them. Pinch the island to zoom in.': 'ゲームを 1かい おわらせると シールが もらえるよ。おなじ ばしょを もういちど タップすると うえに つめるよ。メロを ながおしすると うごかせるよ。2ほんの ゆびで ひろげると おおきく みえるよ。',
  'Back to building': 'つくるのに もどる',
  Done: 'できた',
  'Hear each color': 'いろを きこう',
  'Play the keys': 'けんばんを ひこう',
  'Timer & log': 'タイマーと きろく',
  Fingering: 'ゆびばんごう',
  'Music signs': 'がくふの きごう',
  'You unlocked a new note!': 'あたらしい おんぷが でたよ！',
  'Level {n} · it comes up a lot next round': 'レベル {n} · つぎの かいで たくさん でるよ',
  'Get 26 of 30 right to unlock a new note': '30こ中 26こ せいかいで あたらしい おんぷ',
  'Level {n}': 'レベル {n}',
  '{n} notes': 'おんぷ {n}こ',
  Newest: 'あたらしい',
  'treble clef': 'ト音記号',
  'bass clef': 'ヘ音記号',
  'Scales & Hanon': 'スケールとハノン',
  'Practice Mode': 'れんしゅうモード',
  Learn: 'まなぶ',
  NoteSpeller: 'おんぷよみ',
  'Music Theory': 'がくてん',
  // Home
  Explore: 'きいてみよう',
  Practice: 'れんしゅう',
  Notes: 'おんぷ',
  Theory: 'がくてん',
  'How it works': 'つかいかた',
  'Hi, {name}!': 'こんにちは、{name}！',
  'Every chord has a color': 'わおんには いろがある',
  'What would you like to play today?': 'きょうは なにを する？',
  'Start practice': 'れんしゅうを はじめる',
  'Finish a round to start a streak': '1かい やって れんぞくきろくを はじめよう',
  'Finish a round today to keep it going': 'きょうも 1かい やって つづけよう',
  "Today's practice": 'きょうの れんしゅう',
  'All done today!': 'きょうは ぜんぶ できた！',
  '{done} of {total} done today': 'きょう {done}/{total} できた',
  '{done} of {total} done · finish all {total} for a bonus sticker': '{done}/{total} できた · ぜんぶ できたら ボーナスシール',
  'You earned a bonus sticker': 'ボーナスシールを もらったよ',
  'Pitch': 'おんかん',
  'Tiny Tots': 'ちびっこ',
  'Theory quiz': 'がくてんクイズ',
  'Piano practice': 'ピアノれんしゅう',
  'Twin practice': 'ふたごれんしゅう',
  'Color Chords': 'いろの わおん',
  'Single Notes': 'ひとつの おと',
  'Part 2: Single Notes': 'パート2: ひとつの おと',
  'See my results': 'けっかを みる',
  '{count} of {target} today': 'きょう {count}/{target}',
  'Read 20 notes on the staff': 'ごせんの おんぷを 20こ よもう',
  '20 music signs': 'がくふの きごう 20こ',
  'Start the timer, then play': 'タイマーを スタートして ひこう',
  '{min} min today': 'きょう {min}ぷん',
  'Yesterday was {min} min': 'きのうは {min}ぷん',
  'Twin practice: {a} or {b}?': 'ふたごれんしゅう：{a}？ {b}？',
  'Mixed up {n} times this week · get 10 in a row, just these two': 'こんしゅう {n}かい まちがえたよ · この2つで 10れんぞく せいかいしよう',
  '{count} of {target} today · tap each color and listen': 'きょう {count}/{target} · いろを タップして きいてね',
  '{count} of {target} today · {colors}': 'きょう {count}/{target} · {colors}',
  '{count} of {target} today · 20 single notes, middle C to high C': 'きょう {count}/{target} · まんなかの ドから たかい ドまで 20こ',
  '{count} of {target} today · 20 single notes: {notes}': 'きょう {count}/{target} · {notes} の 20こ',
  'NoteSpeller: {notes}': 'おんぷよみ：{notes}',
  'Note Rush: {notes}': 'ノートラッシュ：{notes} に ちゅうい',
  'Missed {n} times last time · 30 notes': 'まえかい {n}かい まちがえた · 30こ',
  'All right last time! · 30 notes': 'まえかいは ぜんぶ せいかい！ · 30こ',
  'Read 30 falling notes': 'おちてくる おんぷを 30こ よもう',
  'Missed {n} times last time · 20 notes': 'まえかい {n}かい まちがえた · 20こ',
  'All right last time! · 20 notes': 'まえかいは ぜんぶ せいかい！ · 20こ',
  'Sign in': 'サインイン',
  'Part 1 · Pitch practice · then Part 2: Twin practice': 'パート1 · おんかんれんしゅう · つぎは パート2：ふたごれんしゅう',
  // Pitch Practice
  'Listen to the chord': 'わおんを きいてね',
  'Tap the rainbow to hear it': 'にじを タップして きこう',
  'Tap to listen': 'タップして きく',
  'Hear the colors': 'いろを きいてみる',
  'Listen to the chord again?': 'もういちど きく？',
  'Tap to hear again': 'タップして もういちど',
  'What chord did you hear?': 'なにいろの わおんだった？',
  'This is {color}! Remember it': 'これは {color}！ おぼえてね',
  '{a} or {b}?': '{a}？ それとも {b}？',
  'Almost!': 'おしい！',
  "That's {color}!": 'それは {color}！',
  'Great job!': 'すごいね！',
  'Listen to it once more.': 'もういちど きいてみよう。',
  "That's right!": 'せいかい！',
  Finish: 'おわり',
  'Next chord': 'つぎの わおん',
  'Missed last time': 'まえに まちがえた',
  'Mix-up check': 'まちがえチェック',
  "Today's focus:": 'きょうの めあて：',
  'Easy win': 'かんたん',
  'Every chord right!': 'ぜんぶ せいかい！',
  Correct: 'せいかい',
  Wrong: 'まちがい',
  'Day in a row': 'にち れんぞく',
  'Days in a row': 'にち れんぞく',
  'Each color': 'いろごとの せいせき',
  'this round · last time': 'こんかい · まえかい',
  'not this round': 'こんかいは なし',
  'first time': 'はじめて',
  'Recent rounds': 'さいきんの きろく',
  'Superstar!': 'スーパースター！',
  'Almost every chord right.': 'ほとんど ぜんぶ せいかい。',
  'Your ear is getting stronger.': 'みみが どんどん よくなってるよ。',
  'Nice work!': 'よく できたね！',
  'You’re growing, chord by chord.': 'わおん ひとつずつ、せいちょうしてるよ。',
  'Keep going!': 'そのちょうし！',
  'Slow and steady: every round helps.': 'ゆっくりで だいじょうぶ。まいかい ちからに なるよ。',
  '{right} of {total} right for {name}.': '{name}は {total}もん中 {right}もん せいかい。',
  'You earned a sticker! Tap one': 'シールを もらったよ！ ひとつ えらんでね',
  'You have {n} stickers! Tap one': 'シールが {n}まい あるよ！ ひとつ えらんでね',
  'Play again': 'もういちど',
  'All done!': 'おわり！',
  // Melo's Closet
  "Melo's Closet": 'メロの クローゼット',
  "Melo's World": 'メロの せかい',
  'Dress Melo and pick where Melo lives.': 'メロに ふくを きせて、すむ ばしょを えらぼう。',
  'You have stickers to pick!': 'えらべる シールが あるよ！',
  'Every sticker you have won.': 'もらった シールが ぜんぶ あるよ。',
  sticker: 'まい',
  stickers: 'まい',
  NEW: 'あたらしい',
  Hats: 'ぼうし',
  Glasses: 'メガネ',
  Ribbons: 'リボン',
  Places: 'ばしょ',
  'Buy the {item} for {n} stickers?': '{item}を シール {n}まいで かう？',
  '{n} more stickers to buy the {item}. Finish a round to get a sticker!': 'あと シール {n}まいで {item}が かえるよ。1かい おわると シールが もらえるよ！',
  '{n} stickers to spend': 'つかえる シール {n}まい',
  'to spend': 'つかえる',
  Buy: 'かう',
  'Not now': 'あとで',
  'On another phone': 'ほかの でんわで れんしゅう中',
  'Buy a color’s ribbon with stickers, or get it free by hearing that color right 9 times out of 10.': 'いろの リボンは シールで かえるよ。その いろを 10かいに 9かい あてると ただで もらえるよ。',
  Friends: 'ともだち',
  Magic: 'まほう',
  'Ta-da! My new {item}!': 'じゃーん！ あたらしい {item}！',
  'Do you like my {item}?': '{item}、にあう？',
  '{n} more stickers for the {item}. Finish a round to get a sticker!': 'あと {n}まいの シールで {item}！ 1かい やると シールが もらえるよ！',
  '{n} more stickers for the {item}. Every round you finish gets a sticker!': 'あと {n}まいの シールで {item}！ 1かい やるごとに シールが もらえるよ！',
  'Get {color} right 9 times out of 10 for its ribbon! Lately: {right} of {total}.': '{color}を 10かいちゅう 9かい あてると リボンが もらえるよ！ さいきん：{total}かいちゅう {right}かい',
  '{color} is a chord you haven’t learned yet. Its ribbon comes later!': '{color}は まだ ならっていない わおんだよ。リボンは もうすこし あとで！',
  'Each color’s ribbon unlocks when you hear that color right 9 times out of 10.': 'いろの リボンは、その いろを 10かいちゅう 9かい あてると もらえるよ。',
  // Explore
  Back: 'もどる',
  'Back to Pitch Practice': 'おんかんれんしゅうに もどる',
  'Tap a pad to play its chord': 'いろを タップすると わおんが なるよ',
  'Ready? Start Pitch Practice': 'じゅんびOK？ おんかんれんしゅうを はじめよう',
  // Tiny Tots
  'Tap a color and listen': 'いろを タップして きいてね',
  // Single Notes
  'What note did you hear?': 'なんの おとだった？',
  'Which color is this chord?': 'この わおんは なにいろ？',
  'Pick the color you hear': 'きこえた いろを えらんでね',
  'Tap the key you hear': 'きこえた けんばんを タップしてね',
  "Yes! That's {name}.": 'せいかい！ {name}だよ。',
  "That's {right}. You picked {picked}.": 'こたえは {right}。えらんだのは {picked}。',
  "That's {right}. You tapped {picked}.": 'こたえは {right}。タップしたのは {picked}。',
  'middle C': 'まんなかの ド',
  'high C': 'たかい ド',
  Next: 'つぎへ',
  '{part} complete!': '{part} おわり！',
  'You got {right} out of {total} right.': '{total}もん中 {right}もん せいかい。',
  // Twin practice
  'Listen to both, one after the other…': 'ふたつを じゅんばんに きいてね…',
  'These two get mixed up most this week. Tap each one to hear it again.': 'こんしゅう いちばん まちがえた 2つだよ。タップすると もういちど きけるよ。',
  'Hear both again': 'ふたつとも もういちど きく',
  'These get mixed up most this week. Tap each one to hear it again.': 'こんしゅう よく まちがえた いろだよ。タップすると もういちど きけるよ。',
  'Hear them all again': 'ぜんぶ もういちど きく',
  'Listen to each one, one after the other…': 'ひとつずつ じゅんばんに きいてね…',
  'Start: get {n} in a row': 'スタート：{n}れんぞく せいかいしよう',
  'Twin practice · get {n} in a row': 'ふたごれんしゅう · {n}れんぞく せいかいしよう',
  'Listen, count 1, 2, then pick': 'きいて、1、2 と かぞえてから えらんでね',
  "That's {right}. Now hear {other}…": 'こたえは {right}。つぎは {other}を きいてね…',
  '{n} in a row! That\'s {color}.': '{n}れんぞく！ {color}だよ。',
  '{n} in a row!': '{n}れんぞく！',
  'Twin practice done!': 'ふたごれんしゅう おわり！',
  '{a} and {b}: {right} of {total} right.': '{a}と {b}：{total}もん中 {right}もん せいかい。',
  'Best: {best} in a row. {a} and {b} again tomorrow!': 'さいこう {best}れんぞく。{a}と {b}は また あした！',
  // NoteSpeller
  'Tap the key': 'けんばんを タップしてね',
  // Notes on the piano (Type notes)
  'Yes! {notes}': 'せいかい！ {notes}',
  "Now play {color}'s notes": '{color}の おとを ひいてみよう',
  // NoteSpeller: Melo's Climb and the results.
  'What note is this?': 'これは なんの おと？',
  "Melo's Climb": 'メロの かいだん',
  '{n} more to the crown': 'おうかんまで あと{n}',
  '{n} in a row': '{n}れんぞく',
  '{n} right = crown': '{n}もん せいかいで おうかん',
  '{n} notes right!': '{n}もん せいかい！',
  '{n} notes right': '{n}もん せいかい',
  'Up Melo goes!': 'メロが のぼるよ！',
  'Melo got the crown': 'メロが おうかんを ゲット！',
  '+{n} bonus': 'ボーナス +{n}',
  'Keep climbing': 'まだまだ のぼろう',
  '{right} of {total} right!': '{total}もんちゅう {right}もん せいかい！',
  'Score {score}': 'スコア {score}',
  'New best!': 'さいこう きろく！',
  'Best: {best}': 'さいこう {best}',
  'Crown climber': 'おうかん クライマー',
  'Speedy Reader': 'はやよみ めいじん',
  '{n} notes read in under 3 seconds': '3びょういないで {n}こ よめたね',
  'Perfect round': 'ぜんもん せいかい',
  'Every note right!': 'ぜんぶ せいかい！',
  'Your notes': 'よんだ おんぷ',
  'Keep practicing: {notes}': 'つぎも れんしゅう: {notes}',
  'Notes slide down the rainbow road. Tap their letter before they reach the line!': 'おんぷが にじの みちを すべってくるよ。せんに つくまえに おとの なまえを タップしよう！',
  Chill: 'ゆっくり',
  Rock: 'ふつう',
  Shred: 'はやい',
  Speed: 'はやさ',
  Start: 'スタート',
  'Out of power!': 'パワーが なくなった！',
  'Round complete!': 'クリア！',
  notes: 'おんぷ',
  'best streak': 'さいこう れんぞく',
  'Next round goes a little faster!': 'つぎは すこし はやく なるよ！',
  '{n} streak': '{n}れんぞく',
  Power: 'パワー',
  Miss: 'ミス',
  'Perfect!': 'パーフェクト！',
  'Good!': 'グッド！',
  'It was {letter}': 'こたえは {letter}',
  'Keyboard octave': 'けんばんの たかさ',
  'In your sticker book!': 'シールちょうに はったよ！',
  'You have a new sticker!': 'あたらしい シールが あるよ！',
  'You have {n} new stickers!': 'あたらしい シールが {n}まい あるよ！',
  'Tap a wiggling sticker to stick it in your book.': 'うごいている シールを タップして はろう。',
  'Octave lower': '1オクターブ ひくく',
  'Octave higher': '1オクターブ たかく',
  'from middle C': 'まんなかの ドから',
  lower: 'ひくい',
  higher: 'たかい',
  'Practice first, then the island!': 'れんしゅうしてから しまへ！',
  'One more thing today, {name}, and Melo\u2019s Island and Closet open.': '{name}、あと ひとつで メロの しまと クローゼットが ひらくよ。',
  'Finish these today, {name}, and Melo\u2019s Island and Closet open.': '{name}、きょう これを おわらせたら メロの しまと クローゼットが ひらくよ。',
  'Piano practice': 'ピアノの れんしゅう',
  'Practice Mode, 5 minutes or more': 'れんしゅうモードで 5ふん いじょう',
  'A round of flags': 'はたあげ 1かい',
  'Pitch Practice': 'おんかんれんしゅう',
  'A round of Note Speller': 'おんぷよみ 1かい',
  'Name the notes': 'おんぷの なまえを こたえよう',
  'To do': 'これから',
};

// The text in the screens' language, with {name}-style blanks filled in.
export function t(en, vars) {
  let s = current === 'ja' && JA[en] != null ? JA[en] : en;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? vars[k] : m));
  return s;
}
