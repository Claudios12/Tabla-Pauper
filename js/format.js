// Display helpers: number and date formats, deck names as mana pips, row and card pieces.
/* global CONFIG, Analytics */
/* exported nf0, nf1, pct, plural, esc, MANA_NAME, deckInfo, pipsHtml, stripeHtml, deckNameHtml,
         shortDate, TRASH_ICON, EDIT_ICON, logRowHtml, pickLead, deckExtremes, statusPillClass, deckPillHtml,
         deltaHtml, localIsoDate, seasonOf, SEASON_FORMAT, nextSeason, seasonEndBounds, isIsoDate,
         cleanSeasonEnds, cleanSeasonTop, longDate, deckNameWithColours, weekdayName, cleanProfile,
         PROFILE_NAME_MAX, isStoreNight, tournamentType, countEntries, cleanNameLinks, cleanRounds, cleanMonthsLog,
         pictureDayOff, OFF_SEASON, isOffSeason, seasonTitle, seasonWords */

// ══════════════════════════════════════════════════════════════════
// DISPLAY HELPERS (formatting, deck names as mana pips)
// Stored deck strings keep their emoji (they are user data and the
// matching key); the UI shows the name and its colours as pips.
// ══════════════════════════════════════════════════════════════════
const NBSP = String.fromCharCode(160);
const nf0 = new Intl.NumberFormat('es');
const nf1 = new Intl.NumberFormat('es', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const pct = (x) => `${nf1.format(x)}${NBSP}%`;
const plural = (n, one, many) => `${nf0.format(n)} ${n === 1 ? one : many}`;
const esc = (s) => Analytics.escHtml(s);

const EMOJI_RE = /[\p{Extended_Pictographic}️‍]/gu;
// Colour-identity circles used in deck names: white, blue, black, red, green.
const PIP_MAP = Object.fromEntries([[0x26AA, 'w'], [0x1F535, 'u'], [0x26AB, 'b'], [0x1F534, 'r'], [0x1F7E2, 'g']]
  .map(([cp, k]) => [String.fromCodePoint(cp), k]));
const PIP_NAMES = { w: 'Blanco', u: 'Azul', b: 'Negro', r: 'Rojo', g: 'Verde' };
// Class names for the colour keys (the keys themselves stay one letter in the data).
const MANA_NAME = { w: 'white', u: 'blue', b: 'black', r: 'red', g: 'green', n: 'none' };

function deckInfo(raw) {
  const pips = [];
  for (const ch of String(raw ?? '')) {
    const key = PIP_MAP[ch];
    if (key && !pips.includes(key)) pips.push(key);
  }
  const name = String(raw ?? '').replace(EMOJI_RE, '').replace(/\s{2,}/g, ' ').trim();
  return { name: name || String(raw ?? ''), pips };
}

const PIP_EMOJI = Object.fromEntries(Object.entries(PIP_MAP).map(([emoji, key]) => [key, emoji]));
const PIP_ORDER = ['w', 'u', 'b', 'r', 'g'];

// What is stored for a deck made from a name and the colours picked for it: the colour circles first, then the name, the same
// way every deck here is written. A name that already carries its colours (typed as emoji) is kept as it is.
function deckNameWithColours(name, colours) {
  const clean = String(name ?? '').trim();
  if (!clean || deckInfo(clean).pips.length) return clean;
  const circles = PIP_ORDER.filter((key) => colours.includes(key)).map((key) => PIP_EMOJI[key]).join('');
  return circles ? `${circles} ${clean}` : clean;
}

// The five symbols live in Imgs/mana/ (W, U, B, R, G). Each one sits on a colour dot that only shows if the image fails.
const MANA_DIR = './Imgs/mana/';
function pipsHtml(pips) {
  if (!pips.length) return '';
  const label = pips.map((k) => PIP_NAMES[k]).join(', ');
  return `<span class="pips" role="img" aria-label="${label}">${pips.map((k) => `<span class="pip mana-${MANA_NAME[k]}"><img class="pip-image" src="${MANA_DIR}${k.toUpperCase()}.png" width="32" height="32" decoding="async" alt=""></span>`).join('')}</span>`;
}

// A flat band in the deck's own Magic colours (white, blue, black, red, green).
function stripeHtml(raw) {
  const pips = deckInfo(raw).pips;
  const segs = pips.length ? pips : ['n'];
  return `<span class="stripe" aria-hidden="true">${segs.map((k) => `<i class="stripe-segment mana-${MANA_NAME[k]}"></i>`).join('')}</span>`;
}

function deckNameHtml(raw) {
  const info = deckInfo(raw);
  return `${pipsHtml(info.pips)}<span class="title-text">${esc(info.name)}</span>`;
}

// "6 Jun Paupergedón" -> "6 Jun"
const shortDate = (date) => (String(date).match(/^\d{1,2}\s+\S+/) || [String(date)])[0];

const EDIT_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4ZM13.5 6.5l4 4"/></svg>';
const TRASH_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12M10 11v5M14 11v5"/></svg>';

function rankClass(rankStr) {
  const n = Analytics.parseRankNumber(rankStr);
  if (n && n <= 4) return 'top4';
  if (n && n <= 8) return 'top8';
  return '';
}

// What the person decided about names, as it is saved and as a backup brings it: { same: [[keyA, keyB]], apart: [[keyA, keyB]] }, the
// keys being the names as League.nameKey writes them. Anything that is not a pair of short texts is dropped; null when it is no object.
const cleanNameLinks = (raw) => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const pairs = (list) => (Array.isArray(list) ? list : [])
    .filter(pair => Array.isArray(pair) && pair.length === 2 && pair.every(key => typeof key === 'string' && key.trim() !== '' && key.length <= 80) && pair[0] !== pair[1])
    .slice(0, 1000).map(([a, b]) => [a.trim(), b.trim()]);
  return { same: pairs(raw.same), apart: pairs(raw.apart) };
};

// The rounds of a tournament as the person marked them on the night, whatever a backup put there: [{ r: 'W'|'L'|'D'|'B', vs }], at
// most nine (the record allows no more), the opponent's deck a short text or ''. 'B' is a bye: a win (3 points, as the standings
// count it) with no opponent, so its vs is always ''. Anything else is dropped; [] when there are none.
const ROUND_RESULTS = ['W', 'L', 'D', 'B'];
const cleanRounds = (raw) => (Array.isArray(raw) ? raw : [])
  .filter(round => round && typeof round === 'object' && ROUND_RESULTS.includes(round.r))
  .slice(0, 9)
  .map(round => ({ r: round.r, vs: round.r !== 'B' && typeof round.vs === 'string' ? round.vs.replace(/\s+/g, ' ').trim().slice(0, 40) : '' }));

// A night made from the store's monthly table: nobody's tournament, only a table (see Monthly.create). It is told apart by both marks
// (`source` alone is not enough: a backup edited by hand could put it on a real tournament, which must stay one).
// Which months of the store's table the person has read and marked as published: { 'YYYY-MM': { read, players, pictures, published } },
// `read` and `published` the moments as ISO texts (published null until the person marks it, and never before a read). Anything a
// backup puts there that is not that is dropped; null when there is no such object at all.
const cleanMonthsLog = (raw) => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const moment = (value) => (typeof value === 'string' && !isNaN(Date.parse(value)) ? value : null);
  const count = (value) => (Number.isInteger(value) && value >= 0 && value <= 999 ? value : 0);
  const clean = {};
  Object.entries(raw).forEach(([key, item]) => {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(key) || !item || typeof item !== 'object' || !moment(item.read)) return;
    clean[key] = { read: moment(item.read), players: count(item.players), pictures: count(item.pictures), published: moment(item.published) };
  });
  return clean;
};

const isStoreNight = (item) => !!item && item.source === 'store' && item.deck === 'No participó';

// A tournament played while the league is in pause (the "modo fuera de temporada"): it counts for the person's decks, never for a
// season, so its season is this word instead of one, and every screen that filters by season leaves it out by itself.
const OFF_SEASON = 'fuera';
const isOffSeason = (item) => !!item && item.season === OFF_SEASON;
// A season as a heading ("Temporada 2026-2", "Fuera de temporada") and inside a sentence ("en 2026-2", "en fuera de temporada").
const seasonTitle = (season) => (season === OFF_SEASON ? 'Fuera de temporada' : `Temporada ${season}`);
const seasonWords = (season) => (season === OFF_SEASON ? 'fuera de temporada' : season);

// How a tournament's points are called wherever one is saved or changed: good, bad or normal.
const tournamentType = (pts) => (pts >= CONFIG.BENCHMARKS.TYPE_GOOD_PTS ? 'good' : (pts <= CONFIG.BENCHMARKS.TYPE_BAD_PTS ? 'bad' : 'normal'));

// "5 torneos y 3 noches de la liga": the nights made from the store's table are not tournaments, so they are counted apart.
const countEntries = (entries) => {
  const made = entries.filter(isStoreNight).length;
  return plural(entries.length - made, 'torneo', 'torneos') + (made ? ` y ${plural(made, 'noche de la liga', 'noches de la liga')}` : '');
};

// One tournament as a row. mode "deck": the deck leads (history, preview).
// mode "date": the date leads (the timeline inside a deck's dossier).
function logRowHtml(item, opts = {}) {
  // A night made from the store's monthly table is nobody's tournament: a night of the league, with its table.
  const store = isStoreNight(item);
  const skipped = item.type === 'none' || item.deck === 'No participó';
  const mode = opts.mode || 'deck';
  const date = esc(item.date);
  const notes = item.notes ? esc(item.notes) : '';
  // How many played, when known: it is what gives the place its weight ("5° de 30" is not "5° de 8").
  const field = store || skipped ? null : Analytics.fieldSize(item);
  const crowd = field ? `${nf0.format(field.n)} jugadores` : '';
  let title, sub;
  if (mode === 'date') {
    title = `<span class="title-text">${date}</span>`;
    sub = [crowd, notes || (opts.showSeason ? esc(seasonWords(item.season || '')) : '')].filter(Boolean).join(' · ');
  } else {
    title = deckNameHtml(item.deck);
    sub = [date, opts.showSeason ? esc(seasonWords(item.season || '')) : '', crowd, notes].filter(Boolean).join(' · ');
  }
  const pts = item.pts === '—' || item.pts === undefined || item.pts === null ? '—' : `${nf0.format(Number(item.pts))} pts`;
  const pencil = opts.delIdx !== undefined && !store
    ? `<button class="btn-icon-edit js-edit-tournament" type="button" onclick="Arena.editTournament(${opts.delIdx}, this)" aria-label="Editar el torneo del ${date} con ${esc(deckInfo(item.deck).name)}">${EDIT_ICON.replace('<svg ', '<svg class="row-delete-icon" ')}</button>`
    : '';
  const del = opts.delIdx !== undefined
    ? `<button class="btn-icon-del js-delete-tournament" type="button" onclick="Arena.deleteTournament(${opts.delIdx}, this)" aria-label="${store ? `Eliminar la noche del ${date} creada con la tabla de la tienda` : `Eliminar el torneo del ${date} con ${esc(deckInfo(item.deck).name)}`}">${TRASH_ICON.replace('<svg ', '<svg class="row-delete-icon" ')}</button>`
    : '';
  return `
    <li class="log-row js-log-row ${opts.delIdx !== undefined ? 'has-del' : ''} ${pencil ? 'has-edit' : ''} ${opts.preview ? 'preview' : ''} ${opts.fresh ? 'fresh' : ''}">
      <span class="tourney-rank ${rankClass(item.rank)}">${esc(item.rank || '—')}</span>
      <div class="log-main">
        <div class="log-title">${store ? '<span class="title-text">Noche de la liga</span>' : (skipped ? '<span class="title-text">No participó</span>' : title)}</div>
        <div class="log-sub">${sub}</div>
      </div>
      <div class="log-fig"><b class="log-fig-value ${item.type === 'good' ? 'good' : ''}">${pts}</b><small class="log-fig-detail">${esc(item.wl || '—')}</small></div>
      ${pencil}${del}
    </li>`;
}

// Colour-free-by-default pairing: the lead deck is the one thing in orange.
function pickLead(stats) {
  const qualified = stats.filter((d) => d.count >= 2);
  const pool = qualified.length > 0 ? qualified : stats;
  return [...pool].sort((a, b) => (b.winRate - a.winRate) || (b.totalMatches - a.totalMatches) || (b.ppg - a.ppg))[0] || null;
}

// The deck that leads and the one that struggles most, judged on decks with enough tournaments to mean something.
// The headline and the diagnosis both read this, so they never name different decks. A deck at 50 % or more is doing well
// (Detalle por mazo says "Buen rendimiento"), so it is never the one that struggles, even when it is the lowest.
function deckExtremes(stats) {
  const lead = pickLead(stats);
  const weak = !lead ? null : stats
    .filter((d) => d.deck !== lead.deck && d.count >= CONFIG.BENCHMARKS.MIN_SAMPLE_SIZE && d.winRate < lead.winRate
      && Analytics.roundPct(d.winRate) < CONFIG.BENCHMARKS.GOOD_WIN_RATE)
    .sort((a, b) => a.winRate - b.winRate)[0] || null;
  return { lead, weak };
}

// ══════════════════════════════════════════════════════════════════
// MORE DISPLAY HELPERS (status, deltas, dates)
// Rule for colour: green = above the 50% line or a good result; neutral
// ink = at or below it; red = only a loss, a drop or a destructive action.
// ══════════════════════════════════════════════════════════════════
const statusPillClass = (stat) => (stat.status.class === 'good' ? 'good' : 'insufficient');

// One badge on the leader that carries the whole message; every other deck gets its status.
function deckPillHtml(stat, isLead) {
  if (isLead) {
    const note = stat.status.class === 'good' ? '' : (stat.status.class === 'insufficient' ? ' · muestra pequeña' : ` · bajo 50${NBSP}%`);
    return `<span class="pill lead">Líder${note}</span>`;
  }
  return `<span class="pill ${statusPillClass(stat)}">${esc(stat.status.label)}</span>`;
}

// Distance from the 50% line, in words: the only place red appears next to a win rate.
function deltaHtml(stat) {
  if (!stat.totalMatches) return '';
  const diff = stat.winRate - 50;
  const r = Analytics.roundPct(Math.abs(diff));
  if (r === 0) return '<span class="delta">justo en el 50 %</span>'.replace('50 %', `50${NBSP}%`);
  return `<span class="delta ${diff < 0 ? 'neg' : 'pos'}">${nf1.format(r)} ${diff < 0 ? 'bajo' : 'sobre'} el 50${NBSP}%</span>`;
}

// Local calendar date as YYYY-MM-DD (toISOString() would use UTC and shift the day at night).
function localIsoDate(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// The weekdays by their number (0 is Sunday), written the way the locale writes them: "domingo", "lunes"… (2023-01-01 was a Sunday).
const WEEKDAYS = Array.from({ length: 7 }, (_, day) => new Intl.DateTimeFormat('es', { weekday: 'long' }).format(new Date(2023, 0, 1 + day)));
// The weekday as it reads after a number: "1 jueves", "3 jueves", "2 sábados" (the ones that end in s do not change).
const weekdayName = (day, n = 1) => (n === 1 || WEEKDAYS[day].endsWith('s') ? WEEKDAYS[day] : `${WEEKDAYS[day]}s`);

// A year has two seasons: January to June is 1, July to December is 2. Month is 1 to 12.
function seasonOf(year, month) {
  return `${year}-${month <= 6 ? 1 : 2}`;
}
const SEASON_FORMAT = /^\d{4}-[12]$/;

function nextSeason(season) {
  const [year, half] = season.split('-').map(Number);
  return half === 1 ? `${year}-2` : `${year + 1}-1`;
}

// Where a closing date may fall: from the season's first day to a year after it begins.
function seasonEndBounds(season) {
  const [year, half] = season.split('-').map(Number);
  return half === 1 ? [`${year}-01-01`, `${year}-12-31`] : [`${year}-07-01`, `${year + 1}-06-30`];
}

// A real calendar date written YYYY-MM-DD ("2026-02-31" is not one).
// The day a picture was taken (the time its file carries, as the phone keeps it) against the day of the tournament. A picture of
// that day, or of the next one (the night ends after midnight: the user's rule), is of that night and gives ''. Any other day comes
// back as 'YYYY-MM-DD', so the page asks before reading it. A file with no time, or a tournament with no date, gives '' (no guess).
function pictureDayOff(lastModified, tournamentIso) {
  if (!Number.isFinite(lastModified) || lastModified <= 0 || !isIsoDate(tournamentIso)) return '';
  const [y, m, d] = tournamentIso.split('-').map(Number);
  const taken = localIsoDate(new Date(lastModified));
  return taken === tournamentIso || taken === localIsoDate(new Date(y, m - 1, d + 1)) ? '' : taken;
}

function isIsoDate(text) {
  if (typeof text !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const [y, m, d] = text.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
}

// Keeps only { "2027-1": "2027-06-24" } entries (a season and a real date); anything else a file or an old save carries is dropped.
// Returns null when there is no such object at all, so callers can tell "none" from "empty".
function cleanSeasonEnds(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const clean = {};
  Object.entries(raw).forEach(([season, date]) => {
    if (SEASON_FORMAT.test(season) && isIsoDate(date)) clean[season] = date;
  });
  return clean;
}

// Keeps only { "2026-2": 10 } entries (a whole number of places, from 1 up to the most there can be); anything else is dropped.
// Returns null when there is no such object at all, as cleanSeasonEnds does.
function cleanSeasonTop(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const clean = {};
  Object.entries(raw).forEach(([season, top]) => {
    if (SEASON_FORMAT.test(season) && Number.isInteger(top) && top >= 1 && top <= CONFIG.LEAGUE.MAX_TOP) clean[season] = top;
  });
  return clean;
}

const PROFILE_NAME_MAX = 120;

// What a person says about themselves, whatever a backup file put there: a name (as the standings screens show it; several
// spellings may be separated by commas) and the weekday the league plays, 0 (Sunday) to 6, or null while they have not said.
// Returns null when there is no such object at all, as cleanSeasonEnds does.
function cleanProfile(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const name = typeof raw.name === 'string' ? raw.name.replace(/\s+/g, ' ').trim().slice(0, PROFILE_NAME_MAX) : '';
  const day = Number.isInteger(raw.leagueDay) && raw.leagueDay >= 0 && raw.leagueDay <= 6 ? raw.leagueDay : null;
  // The off-season mode: while it is on, what the person saves goes outside every season (see OFF_SEASON).
  return { name, leagueDay: day, offSeason: raw.offSeason === true };
}

const longDate = (iso) => new Intl.DateTimeFormat('es', { day: 'numeric', month: 'long', year: 'numeric' }).format(Analytics.parseDate(iso));
