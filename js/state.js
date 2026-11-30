// What is saved on this device: history, deleted decks, season end dates, how many qualify in each season, and who the person is.
/* global CONFIG, Analytics, League, Demo, cleanSeasonEnds, cleanSeasonTop, cleanProfile, cleanNameLinks, cleanRounds, cleanMonthsLog, isIsoDate, isStoreNight, isOffSeason, OFF_SEASON */
/* exported State */

// ══════════════════════════════════════════════════════════════════
// STATE MANAGEMENT
// Nothing ships with the app: a person who opens it starts with nothing, and everything below is theirs.
// ══════════════════════════════════════════════════════════════════
const State = {
  historic: [],
  decksList: [],
  deletedDecks: [],
  // Closing date of each season that has one: { "2027-1": "2027-06-24" }.
  seasonEnds: {},
  // How many places qualify in each season that has said: { "2026-2": 10 }. It differs from one season to the next.
  seasonTop: {},
  // Who the person is: the name they appear under on the standings screens (several spellings may be separated by commas)
  // and the weekday their league plays, 0 (Sunday) to 6, or null while they have not said.
  // offSeason: the off-season mode is on (what is saved goes outside every season, see OFF_SEASON).
  profile: { name: '', leagueDay: null, offSeason: false },
  // What the person decided about names the page could not settle: { same: [[keyA, keyB]], apart: [[keyA, keyB]] }, name keys as
  // League.nameKey writes them. It lives under its own key, so the release before this one, which knows nothing of it, ignores it.
  nameLinks: { same: [], apart: [] },
  // The months of the store's table the person has read, and marked as published (see Arena.recordMonthRead): its own key, so the
  // release before this one, which knows nothing of it, ignores it.
  monthsLog: {},
  // True when the browser refused a write, so a change is never reported as saved when it was not.
  writeFailed: false,
  // Raw text of stored data that could not be read: kept aside so the next save does not wipe it.
  unreadable: null,

  historicKey() {
    return CONFIG.isTestMode ? 'pauper_test_arena_historic' : 'pauper_arena_historic';
  },

  // The nights made from the store's table are kept apart from the history (see save).
  storeNightsKey() {
    return CONFIG.isTestMode ? 'pauper_test_arena_store_nights' : 'pauper_arena_store_nights';
  },

  // The tournaments played out of season are kept apart from the history too (see save), for the same reason.
  offSeasonKey() {
    return CONFIG.isTestMode ? 'pauper_test_arena_offseason' : 'pauper_arena_offseason';
  },

  deletedKey() {
    return CONFIG.isTestMode ? 'pauper_test_arena_deleted_decks' : 'pauper_arena_deleted_decks';
  },

  seasonEndsKey() {
    return CONFIG.isTestMode ? 'pauper_test_arena_season_ends' : 'pauper_arena_season_ends';
  },

  seasonTopKey() {
    return CONFIG.isTestMode ? 'pauper_test_arena_season_top' : 'pauper_arena_season_top';
  },

  profileKey() {
    return CONFIG.isTestMode ? 'pauper_test_arena_profile' : 'pauper_arena_profile';
  },

  monthsLogKey() {
    return CONFIG.isTestMode ? 'pauper_test_arena_months_log' : 'pauper_arena_months_log';
  },

  saveMonthsLog() {
    try {
      localStorage.setItem(this.monthsLogKey(), JSON.stringify(this.monthsLog));
    } catch (e) {
      this.writeFailed = true;
      console.warn('Error guardando en localStorage:', e);
    }
  },

  loadMonthsLog() {
    let stored = null;
    try {
      stored = JSON.parse(localStorage.getItem(this.monthsLogKey()));
    } catch (e) {}
    this.monthsLog = cleanMonthsLog(stored) || {};
  },

  nameLinksKey() {
    return CONFIG.isTestMode ? 'pauper_test_arena_name_links' : 'pauper_arena_name_links';
  },

  // The night being played, round by round, before it is saved (see Arena.addRound): transient, so it is not in a backup or
  // the undo, but it is the person's, so a wipe and leaving the test mode take it.
  draftKey() {
    return CONFIG.isTestMode ? 'pauper_test_arena_draft' : 'pauper_arena_draft';
  },

  loadDraft() {
    try {
      const raw = JSON.parse(localStorage.getItem(this.draftKey()));
      if (!raw || typeof raw !== 'object') return null;
      const rounds = cleanRounds(raw.rounds);
      return { date: isIsoDate(raw.date) ? raw.date : null, deck: typeof raw.deck === 'string' ? raw.deck : '', rounds, done: raw.done === true };
    } catch (e) {
      return null;
    }
  },

  saveDraft(draft) {
    try {
      if (draft && draft.rounds.length) localStorage.setItem(this.draftKey(), JSON.stringify({ ...draft, at: Date.now() }));
      else localStorage.removeItem(this.draftKey());
    } catch (e) {
      this.writeFailed = true;
      console.warn('Error guardando en localStorage:', e);
    }
  },

  unreadableKey() {
    return `${this.historicKey()}_unreadable`;
  },

  saveSeasonTop() {
    try {
      localStorage.setItem(this.seasonTopKey(), JSON.stringify(this.seasonTop));
    } catch (e) {
      this.writeFailed = true;
      console.warn('Error guardando en localStorage:', e);
    }
  },

  loadSeasonTop() {
    let stored = null;
    try {
      stored = JSON.parse(localStorage.getItem(this.seasonTopKey()));
    } catch (e) {}
    this.seasonTop = cleanSeasonTop(stored) || {};
  },

  // The places that qualify in a season: what it said, or the usual number until it does.
  topFor(season) {
    return this.seasonTop[season] || CONFIG.LEAGUE.TOP_CUTOFF;
  },

  saveSeasonEnds() {
    try {
      localStorage.setItem(this.seasonEndsKey(), JSON.stringify(this.seasonEnds));
    } catch (e) {
      this.writeFailed = true;
      console.warn('Error guardando en localStorage:', e);
    }
  },

  // A season has a closing date only once the person has said so.
  loadSeasonEnds() {
    let stored = null;
    try {
      stored = JSON.parse(localStorage.getItem(this.seasonEndsKey()));
    } catch (e) {}
    this.seasonEnds = cleanSeasonEnds(stored) || {};
  },

  saveNameLinks() {
    League.setLinks(this.nameLinks);
    try {
      localStorage.setItem(this.nameLinksKey(), JSON.stringify(this.nameLinks));
    } catch (e) {
      this.writeFailed = true;
      console.warn('Error guardando en localStorage:', e);
    }
  },

  loadNameLinks() {
    let stored = null;
    try {
      stored = JSON.parse(localStorage.getItem(this.nameLinksKey()));
    } catch (e) {}
    this.nameLinks = cleanNameLinks(stored) || { same: [], apart: [] };
    League.setLinks(this.nameLinks);
  },

  saveProfile() {
    try {
      localStorage.setItem(this.profileKey(), JSON.stringify(this.profile));
    } catch (e) {
      this.writeFailed = true;
      console.warn('Error guardando en localStorage:', e);
    }
  },

  // Reads who the person is and tells the league, which cannot find "your row" without it.
  loadProfile() {
    let stored = null;
    try {
      stored = JSON.parse(localStorage.getItem(this.profileKey()));
    } catch (e) {}
    this.profile = cleanProfile(stored) || { name: '', leagueDay: null, offSeason: false };
    League.identify(this.profile.name);
  },

  // The weekday the league plays: the one the person chose, or else the one most of their tournaments fell on. Null until there
  // is either, because the nights left cannot be counted without it.
  leagueDay() {
    return Number.isInteger(this.profile.leagueDay) ? this.profile.leagueDay : this.inferredLeagueDay();
  },

  // The weekday most of the tournaments fell on (the latest wins a tie), or null when there are none.
  inferredLeagueDay() {
    const seen = Array.from({ length: 7 }, () => ({ count: 0, last: '' }));
    this.historic.forEach(item => {
      // Only the person's own tournaments say which day their league plays: a night made from the store's table could be on a proposed date.
      // Nor does a tournament out of season, which may be played on another day.
      if (!item || isStoreNight(item) || isOffSeason(item) || !isIsoDate(item.isoDate)) return;
      const [y, m, d] = item.isoDate.split('-').map(Number);
      const slot = seen[new Date(y, m - 1, d).getDay()];
      slot.count++;
      if (item.isoDate > slot.last) slot.last = item.isoDate;
    });
    let best = null;
    seen.forEach((slot, day) => {
      if (!slot.count) return;
      if (best === null || slot.count > seen[best].count || (slot.count === seen[best].count && slot.last > seen[best].last)) best = day;
    });
    return best;
  },

  // The history of a person who has just opened the app, or whose saved history cannot be read: none. Nothing is written.
  resetHistory() {
    this.historic = [];
    this.syncDecksList();
  },

  // Every trace of the person's data on this device: tournaments, deleted decks, season dates and places, name and league day.
  wipeAll() {
    this.historic = [];
    this.deletedDecks = [];
    this.seasonEnds = {};
    this.seasonTop = {};
    this.nameLinks = { same: [], apart: [] };
    this.saveNameLinks();
    this.monthsLog = {};
    this.saveMonthsLog();
    this.profile = { name: '', leagueDay: null, offSeason: false };
    League.identify('');
    this.saveDeletedDecks();
    this.saveSeasonEnds();
    this.saveSeasonTop();
    this.saveProfile();
    this.save();
    this.syncDecksList();
    this.saveDraft(null);
    // Nothing of the test mode stays behind either (a sample left under its own keys by a page closed in the middle of it).
    this.clearTestData();
  },

  // One season begun again: its tournaments, the nights made from the store's table and the record of its months go; everything
  // else stays (the other seasons, the name and league day, the closing dates and places, the names joined, the Gemini key). The
  // night being marked round by round goes too when it is of that season. Returns what went, for the person to be told.
  restartSeason(season) {
    const inSeason = (item) => item && item.season === season;
    const gone = { tournaments: this.historic.filter(item => inSeason(item) && !isStoreNight(item)).length, nights: this.historic.filter(item => inSeason(item) && isStoreNight(item)).length, months: 0 };
    this.historic = this.historic.filter(item => !inSeason(item));
    const [year, half] = season.split('-').map(Number);
    Object.keys(this.monthsLog).forEach(key => {
      const [y, m] = key.split('-').map(Number);
      if (y === year && (m <= 6 ? 1 : 2) === half) { delete this.monthsLog[key]; gone.months++; }
    });
    const draft = this.loadDraft();
    if (draft && draft.date && draft.date.startsWith(String(year)) && (Number(draft.date.slice(5, 7)) <= 6 ? 1 : 2) === half) this.saveDraft(null);
    this.saveMonthsLog();
    this.save();
    this.syncDecksList();
    return gone;
  },

  // The invented league the test mode shows. Every write goes under the test keys, so the person's own data is not touched.
  loadDemo() {
    const demo = Demo.build();
    this.historic = demo.historic;
    this.deletedDecks = [];
    this.seasonEnds = demo.seasonEnds;
    this.seasonTop = demo.seasonTop;
    this.nameLinks = { same: [], apart: [] };
    this.saveNameLinks();
    this.monthsLog = {};
    this.saveMonthsLog();
    this.profile = demo.profile;
    League.identify(this.profile.name);
    this.saveDeletedDecks();
    this.saveSeasonEnds();
    this.saveSeasonTop();
    this.saveProfile();
    this.save();
    this.syncDecksList();
  },

  // What the test mode left under its own keys.
  clearTestData() {
    ['historic', 'store_nights', 'offseason', 'deleted_decks', 'season_ends', 'season_top', 'profile', 'name_links', 'draft', 'months_log'].forEach(name => {
      try { localStorage.removeItem(`pauper_test_arena_${name}`); } catch (e) {}
    });
  },

  saveDeletedDecks() {
    try {
      localStorage.setItem(this.deletedKey(), JSON.stringify(this.deletedDecks));
    } catch (e) {
      this.writeFailed = true;
      console.warn('Error guardando en localStorage:', e);
    }
  },

  loadDeletedDecks() {
    try {
      const stored = localStorage.getItem(this.deletedKey());
      const list = stored ? JSON.parse(stored) : [];
      this.deletedDecks = Array.isArray(list) ? list.filter(name => typeof name === 'string') : [];
    } catch(e) {
      this.deletedDecks = [];
    }
  },

  // The raw text goes under its own key before the app starts over from an empty history.
  keepUnreadable(raw) {
    if (!raw) return;
    this.unreadable = raw;
    try {
      if (localStorage.getItem(this.unreadableKey()) !== raw) localStorage.setItem(this.unreadableKey(), raw);
    } catch (e) {
      console.warn('No se pudo conservar una copia de los datos ilegibles:', e);
    }
  },

  // The set-aside copy, from this session or an earlier one.
  unreadableCopy() {
    try {
      return this.unreadable || localStorage.getItem(this.unreadableKey());
    } catch (e) {
      return this.unreadable;
    }
  },

  discardUnreadable() {
    this.unreadable = null;
    try { localStorage.removeItem(this.unreadableKey()); } catch (e) {}
  },

  // A deck that has a tournament is not a deleted deck. Deleting a deck takes its tournaments with it, so one that has a
  // tournament again was played again (or came back with a backup): its name comes off the deleted list, or the tournament
  // would be left out of every figure and dropped by a release that still filters the history on that list.
  reviveDecks() {
    const played = new Set();
    this.historic.forEach(item => {
      if (item && typeof item.deck === 'string' && item.deck && item.deck !== "No participó") played.add(item.deck.trim().toLowerCase());
    });
    const kept = this.deletedDecks.filter(name => typeof name === 'string' && !played.has(name.trim().toLowerCase()));
    if (kept.length === this.deletedDecks.length) return;
    this.deletedDecks = kept;
    this.saveDeletedDecks();
  },

  // The decks are the ones the person has played. The same name written with other capitals is one deck: the first
  // spelling seen is the one listed.
  syncDecksList() {
    this.loadDeletedDecks();
    this.reviveDecks();
    const foundDecks = new Map();
    this.historic.forEach(item => {
      if (item && typeof item.deck === 'string' && item.deck && item.deck !== "No participó") {
        const key = item.deck.trim().toLowerCase();
        if (!foundDecks.has(key)) foundDecks.set(key, item.deck.trim());
      }
    });
    this.decksList = Array.from(foundDecks.values());
  },

  // A deck's name is written on every tournament played with it, so a new name is written on each (whatever the capitals of the
  // old one). Renaming it to a deck already there joins the two. The night being marked round by round follows. Returns how many
  // tournaments changed.
  renameDeck(from, to) {
    const key = String(from || '').trim().toLowerCase();
    const name = String(to || '').trim();
    if (!key || !name) return 0;
    let changed = 0;
    this.historic.forEach(item => {
      if (item && typeof item.deck === 'string' && item.deck.trim().toLowerCase() === key) { item.deck = name; changed++; }
    });
    const draft = this.loadDraft();
    if (draft && draft.deck && draft.deck.trim().toLowerCase() === key) this.saveDraft({ ...draft, deck: name });
    this.save();
    this.syncDecksList();
    return changed;
  },

  // An opponent's deck written wrong in the rounds ("Afinity"): every round against it, in every tournament of every deck and
  // season and in the night being marked, takes the new name (the old one whatever its capitals). A bye has no opponent and is
  // never touched. Giving it the name of another opponent joins the two, since rounds are grouped by name. Returns how many
  // saved rounds changed.
  renameOpponent(from, to) {
    const key = String(from || '').trim().toLowerCase();
    const name = String(to || '').replace(/\s+/g, ' ').trim().slice(0, 40);
    if (!key || !name) return 0;
    const fix = (rounds) => {
      let n = 0;
      if (Array.isArray(rounds)) rounds.forEach(round => {
        if (round && round.r !== 'B' && typeof round.vs === 'string' && round.vs.trim().toLowerCase() === key) { round.vs = name; n++; }
      });
      return n;
    };
    const changed = this.historic.reduce((sum, item) => sum + (item ? fix(item.rounds) : 0), 0);
    const draft = this.loadDraft();
    if (draft && fix(draft.rounds)) this.saveDraft(draft);
    this.save();
    return changed;
  },

  deleteDeck(deckName) {
    if (!deckName) return;
    const normalized = deckName.trim();
    if (!this.deletedDecks.includes(normalized)) {
      this.deletedDecks.push(normalized);
    }
    this.saveDeletedDecks();

    // Remove all tournaments with this deck from historic
    this.historic = this.historic.filter(item => {
      return typeof item.deck !== 'string' || !item.deck || item.deck.trim().toLowerCase() !== normalized.toLowerCase();
    });

    this.syncDecksList();
    this.save();
  },

  // The nights made from the store's table are not tournaments, so they are saved under a key of their own while the rest of the
  // app still sees them in `historic`. An older release of the app (the page rolled back to it) reads only the history key: it never
  // shows them as nights the person missed, and they are all still here when the page comes back.
  readStoreNights() {
    return this.readApart(this.storeNightsKey());
  },

  // The tournaments out of season, under their own key: a release before the off-season mode reads only the history key, so it never
  // counts them in a season. Whatever that key holds is out of season.
  readOffSeason() {
    return this.readApart(this.offSeasonKey()).map(item => ({ ...item, season: OFF_SEASON }));
  },

  readApart(key) {
    try {
      const stored = JSON.parse(localStorage.getItem(key));
      return Array.isArray(stored) ? this.fillIsoDates(stored.filter(item => item && typeof item === 'object' && typeof item.deck === 'string')) : [];
    } catch (e) {
      return [];
    }
  },

  save() {
    try {
      const nights = this.historic.filter(isStoreNight);
      const off = this.historic.filter(item => isOffSeason(item) && !isStoreNight(item));
      localStorage.setItem(this.historicKey(), JSON.stringify(this.historic.filter(item => !isStoreNight(item) && !isOffSeason(item))));
      if (nights.length) localStorage.setItem(this.storeNightsKey(), JSON.stringify(nights));
      else localStorage.removeItem(this.storeNightsKey());
      if (off.length) localStorage.setItem(this.offSeasonKey(), JSON.stringify(off));
      else localStorage.removeItem(this.offSeasonKey());
      localStorage.setItem('pauper_arena_version', CONFIG.DATA_VERSION);
      localStorage.setItem('pauper_arena_last_update', new Date().toISOString());
    } catch (e) {
      this.writeFailed = true;
      console.warn('Error guardando en localStorage:', e);
    }
  },

  // Gives every entry a real date: where it is missing, from the date as it was written and the season it belongs to. Entries come
  // from storage or from a backup, and a day is told apart by its date, so none may lack one.
  fillIsoDates(list) {
    list.forEach(item => {
      if (!item || isIsoDate(item.isoDate)) return;
      // Only a date that can really be read is turned into one (the parser falls back to today for the rest, and a made-up day
      // could hide or duplicate a real one).
      const written = typeof item.date === 'string' ? item.date.trim() : '';
      const named = written.match(/(\d{1,2})\s*(?:de\s*)?([a-záéíóúñ]{3})/i);
      const month = named ? CONFIG.MONTHS_MAP[named[2].toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').substring(0, 3)] : undefined;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(written) && month === undefined) return;
      const d = Analytics.parseDate(item.date, item.season);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      item.isoDate = `${y}-${m}-${day}`;
    });
    return list;
  },

  load() {
    let stored = null;
    // Read before the history, so a history that cannot be read does not take the nights made from the store's table with it.
    const nights = this.readStoreNights();
    const off = this.readOffSeason();
    try {
      this.loadDeletedDecks();
      this.loadSeasonEnds();
      this.loadSeasonTop();
      this.loadProfile();
      this.loadNameLinks();
      this.loadMonthsLog();
      stored = localStorage.getItem(this.historicKey());

      if (stored) {
        this.historic = JSON.parse(stored);
        this.fillIsoDates(this.historic);
      } else {
        // Also check legacy key if transitioning
        const legacyKey = localStorage.getItem('pauper_historic');
        if (legacyKey) {
          try {
            this.historic = JSON.parse(legacyKey);
          } catch(e) {
            this.resetHistory();
          }
        } else {
          this.resetHistory();
        }
      }

      // Nothing is dropped here for being of a deleted deck: deleting a deck already took its tournaments, so one that is
      // in the history was saved afterwards and is the person's (see reviveDecks, which syncDecksList runs).
      this.syncDecksList();
    } catch (e) {
      console.error('Error cargando datos:', e);
      this.keepUnreadable(stored);
      this.resetHistory();
    }
    // A night an earlier save left in the history itself is not taken twice.
    const held = new Set(this.historic.filter(isStoreNight).map(item => JSON.stringify(item)));
    this.historic = this.historic.concat(nights.filter(item => !held.has(JSON.stringify(item))), off);
    // Starting from an empty history writes nothing the person made, so a refused write here is not news.
    this.writeFailed = false;
  }
};
