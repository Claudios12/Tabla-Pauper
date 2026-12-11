// Win rates, points, streaks and the other numbers shown on screen.
/* global CONFIG, State, cleanRounds */
/* exported Analytics */

// ══════════════════════════════════════════════════════════════════
// MATHEMATICAL & ANALYTICAL ENGINE (AUDITED & ACCURATE)
// ══════════════════════════════════════════════════════════════════
const Analytics = {
  parseWLD(wldStr) {
    if (!wldStr || typeof wldStr !== 'string') return null;
    const match = wldStr.match(/(\d+)\s*[-–—:/]\s*(\d+)\s*[-–—:/]\s*(\d+)/);
    if (!match) return null;
    return {
      w: parseInt(match[1], 10),
      l: parseInt(match[2], 10),
      d: parseInt(match[3], 10)
    };
  },

  calculatePoints(w, d) {
    const wn = Math.max(0, Number(w) || 0);
    const dn = Math.max(0, Number(d) || 0);
    return wn * 3 + dn;
  },

  // Rounds a percentage to 1 decimal place, used for display AND comparisons
  // so the displayed "50.0%" and the status threshold check always agree.
  roundPct(x) {
    return Math.round(x * 10) / 10;
  },

  // Escapes HTML special characters so user-provided strings are safe in innerHTML
  escHtml(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  },

  parseRankNumber(rankStr) {
    if (!rankStr) return null;
    const num = Number(String(rankStr).replace(/[^\d]/g, ''));
    return (!isNaN(num) && num > 0) ? num : null;
  },

  // The league nights after today (or baseDate) up to and including endIso, a YYYY-MM-DD date. weekday is the day the league
  // plays, 0 (Sunday) to 6. Null when the weekday is not known: the nights cannot be counted without it.
  getRemainingDates(endIso, baseDate = new Date(), weekday = null) {
    if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6) return null;
    const endDate = this.parseDate(endIso);
    let nextNight = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
    nextNight.setDate(nextNight.getDate() + 1);
    let safety = 0;
    while (nextNight.getDay() !== weekday && safety < 7) {
      nextNight.setDate(nextNight.getDate() + 1);
      safety++;
    }
    let count = 0;
    while (nextNight <= endDate && count < 52) {
      count++;
      nextNight.setDate(nextNight.getDate() + 7);
    }
    return Math.max(0, count);
  },

  parseDate(dateStr, seasonStr, item) {
    if (item && item.isoDate) {
      const d = new Date(item.isoDate);
      if (!isNaN(d.getTime())) return d;
    }
    if (!dateStr || typeof dateStr !== 'string') return new Date();
    const trimmed = dateStr.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      const [y, m, d] = trimmed.split('-').map(Number);
      return new Date(y, m - 1, d);
    }

    const match = trimmed.match(/(\d{1,2})\s*(?:de\s*)?([a-záéíóúñ]{3})/i);
    if (match) {
      const day = parseInt(match[1], 10);
      const monthKey = match[2].toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").substring(0, 3);
      const month = CONFIG.MONTHS_MAP[monthKey] !== undefined ? CONFIG.MONTHS_MAP[monthKey] : 0;
      
      let year = new Date().getFullYear();
      if (seasonStr) {
        const seasonYearMatch = String(seasonStr).match(/^(\d{4})/);
        if (seasonYearMatch) year = parseInt(seasonYearMatch[1], 10);
      }
      return new Date(year, month, day);
    }

    const d = new Date(trimmed);
    return isNaN(d.getTime()) ? new Date() : d;
  },

  // How many played the tournament: the number the person typed (`players`, optional), else the rows of that night's saved table
  // (everyone on the standings screen, the person included). A count smaller than the person's own place, or under 2, cannot be
  // that night's, so it is not believed. { n, from: 'typed' | 'table' }, or null when it is not known.
  fieldSize(entry) {
    if (!entry || typeof entry !== 'object') return null;
    const rank = this.parseRankNumber(entry.rank);
    const fits = (n) => Number.isInteger(n) && n >= 2 && n <= CONFIG.LEAGUE.MAX_PLAYERS && (rank === null || rank <= n);
    const typed = entry.players === null || entry.players === undefined || entry.players === '' ? NaN : Number(entry.players);
    if (fits(typed)) return { n: typed, from: 'typed' };
    const rows = Array.isArray(entry.playerResults)
      ? entry.playerResults.filter(row => row && typeof row === 'object' && typeof row.name === 'string' && row.name.trim()).length
      : 0;
    return fits(rows) ? { n: rows, from: 'table' } : null;
  },

  // How many played, as a screenshot shows it: the rows read with a name, or the last place printed when it is bigger (a row the
  // reader missed still played). Null under 2 or past the most a tournament can have.
  tableField(rows) {
    const list = (Array.isArray(rows) ? rows : []).filter(row => row && typeof row === 'object');
    const named = list.filter(row => typeof row.name === 'string' && row.name.trim()).length;
    const last = list.reduce((top, row) => (Number.isInteger(row.rank) && row.rank > top ? row.rank : top), 0);
    const n = Math.max(named, last);
    return n >= 2 && n <= CONFIG.LEAGUE.MAX_PLAYERS ? n : null;
  },

  // A place weighed by how many played: of the other players that night (field − 1), how many finished below the person
  // (field − place). 1st is always all of them and last none, so the same place is worth more in a bigger tournament ("5° de 30"
  // beats 25 of 29 rivals, 86 %; "5° de 8" beats 3 of 7, 43 %). Null without a place or a field size.
  placeShare(rank, field) {
    if (!Number.isInteger(rank) || !Number.isInteger(field) || field < 2 || rank < 1 || rank > field) return null;
    return { beaten: field - rank, rivals: field - 1, rate: ((field - rank) / (field - 1)) * 100 };
  },

  // Comprehensive Deck Statistics Calculation
  // Where the figures of computeDeckStats come from, tournament by tournament ("¿De dónde sale?"): the same tournaments (a deck's,
  // or every deck's with deckName null; never a night of "No participó"), read the same way, so the sums always give the figure on
  // screen. Each row says how its points were got: typed (or read from the picture), worked out from the record, or none at all
  // (it still counts as a tournament, with 0). Most recent first.
  explainRows(entries, deckName = null) {
    const key = deckName ? deckName.trim().toLowerCase() : null;
    return (entries || [])
      .filter(e => typeof e.deck === 'string' && e.deck && e.deck !== 'No participó' && (!key || e.deck.trim().toLowerCase() === key))
      .map(e => {
        const parsed = this.parseWLD(e.wl);
        const typed = e.pts !== null && e.pts !== undefined && e.pts !== '' && !isNaN(Number(e.pts));
        const rank = this.parseRankNumber(e.rank);
        const field = this.fieldSize(e);
        return {
          entry: e,
          w: parsed ? parsed.w : null,
          l: parsed ? parsed.l : null,
          d: parsed ? parsed.d : null,
          pts: typed ? Number(e.pts) : (parsed ? this.calculatePoints(parsed.w, parsed.d) : 0),
          ptsFrom: typed ? 'typed' : (parsed ? 'record' : 'none'),
          rank,
          field,
          share: field ? this.placeShare(rank, field.n) : null
        };
      })
      .sort((a, b) => this.parseDate(b.entry.date, b.entry.season, b.entry) - this.parseDate(a.entry.date, a.entry.season, a.entry));
  },

  // The sums of those rows: what every figure is made of.
  explainTotals(rows) {
    const t = { count: rows.length, w: 0, l: 0, d: 0, pts: 0, ranks: [], beaten: 0, rivals: 0, shares: 0 };
    rows.forEach(row => {
      if (row.w !== null) { t.w += row.w; t.l += row.l; t.d += row.d; }
      t.pts += row.pts;
      if (row.rank !== null) t.ranks.push(row.rank);
      if (row.share) { t.beaten += row.share.beaten; t.rivals += row.share.rivals; t.shares++; }
    });
    t.matches = t.w + t.l + t.d;
    return t;
  },

  computeDeckStats(deckName, entries) {
    const deckEntries = entries.filter(e => {
      if (typeof e.deck !== 'string' || !e.deck || e.deck === "No participó") return false;
      return e.deck.trim().toLowerCase() === deckName.trim().toLowerCase();
    });

    const count = deckEntries.length;
    let totalWins = 0;
    let totalLosses = 0;
    let totalDraws = 0;
    let totalPts = 0;
    const rankList = [];
    let top4Count = 0;
    let top8Count = 0;
    // Rivals beaten and rivals faced, over the tournaments that have both a place and a field size.
    let beaten = 0;
    let rivals = 0;
    let sharedCount = 0;

    deckEntries.forEach(item => {
      // Points: Use recorded pts when genuinely set; fall back to WLD calc
      // Note: Number("") === 0 and Number(null) === 0 (both pass !isNaN) — guard explicitly
      const hasExplicitPts = item.pts !== null && item.pts !== undefined && item.pts !== "" && !isNaN(Number(item.pts));
      const parsed = this.parseWLD(item.wl);

      if (hasExplicitPts) {
        totalPts += Number(item.pts);
      } else if (parsed) {
        totalPts += this.calculatePoints(parsed.w, parsed.d);
      }
      if (parsed) {
        totalWins += parsed.w;
        totalLosses += parsed.l;
        totalDraws += parsed.d;
      }

      // Ranks
      const r = this.parseRankNumber(item.rank);
      if (r !== null) {
        rankList.push(r);
        if (r <= 4) top4Count++;
        if (r <= 8) top8Count++;
      }
      const field = this.fieldSize(item);
      const share = field ? this.placeShare(r, field.n) : null;
      if (share) {
        beaten += share.beaten;
        rivals += share.rivals;
        sharedCount++;
      }
    });

    const totalMatches = totalWins + totalLosses + totalDraws;
    
    // Exact Match Win Rate %: W / Total Matches
    const winRate = totalMatches > 0 ? (totalWins / totalMatches) * 100 : 0;
    
    // Match Point Percentage: (3*W + 1*D) / (3*Total Matches)
    const matchPointRate = totalMatches > 0 ? (((totalWins * 3) + (totalDraws * 1)) / (totalMatches * 3)) * 100 : 0;
    
    // Points Per Tournament (PPG)
    const ppg = count > 0 ? (totalPts / count) : 0;
    
    // Average and Best Rank
    const avgRank = rankList.length > 0 ? (rankList.reduce((a, b) => a + b, 0) / rankList.length) : null;
    const bestRank = rankList.length > 0 ? Math.min(...rankList) : null;

    // Rivals beaten: every rival of every tournament counts once, so a big night weighs more than a small one.
    const beatRate = rivals > 0 ? (beaten / rivals) * 100 : null;

    // Form (Recent 5 tourneys chronologically)
    const sortedDeckEntries = [...deckEntries].sort((a, b) => {
      return Analytics.parseDate(a.date, a.season, a) - Analytics.parseDate(b.date, b.season, b);
    });
    const recentForm = sortedDeckEntries.slice(-5);

    // Benchmark Classification — compare rounded value so display and badge always agree
    const winRateRounded = this.roundPct(winRate);
    let status = { label: 'Muestra insuficiente', class: 'insufficient', desc: 'Menos de 3 torneos: todavía no hay muestra suficiente' };
    if (count >= CONFIG.BENCHMARKS.MIN_SAMPLE_SIZE) {
      if (winRateRounded >= CONFIG.BENCHMARKS.GOOD_WIN_RATE) {
        status = { label: 'Buen rendimiento', class: 'good', desc: 'Gana al menos la mitad de sus partidas (50 % o más)' };
      } else if (winRateRounded >= CONFIG.BENCHMARKS.AVG_WIN_RATE) {
        status = { label: 'Promedio / viable', class: 'average', desc: 'Cerca del 50 %: competitivo (de 45 % a 49,9 %)' };
      } else {
        status = { label: 'Bajo rendimiento', class: 'bad', desc: 'Pierde más partidas de las que gana (menos de 45 %)' };
      }
    }

    return {
      deck: deckName,
      count,
      totalWins,
      totalLosses,
      totalDraws,
      totalMatches,
      winRate,
      matchPointRate,
      totalPts,
      ppg,
      avgRank,
      bestRank,
      beaten,
      rivals,
      sharedCount,
      beatRate,
      top4Count,
      top8Count,
      recentForm,
      status,
      entries: sortedDeckEntries
    };
  },

  // How a deck did against each opponent deck, from the rounds the person marked: [{ vs, w, l, d, played, winRate }], the
  // most played first. Opponent names are one deck whatever their capitals (the first spelling is shown); a round with no
  // opponent written counts under vs ''. Only rounds read through cleanRounds count.
  matchups(entries, deckName) {
    const key = String(deckName || '').trim().toLowerCase();
    const byDeck = new Map();
    (entries || []).forEach(entry => {
      if (typeof entry.deck !== 'string' || entry.deck.trim().toLowerCase() !== key) return;
      cleanRounds(entry.rounds).forEach(round => {
        // A bye has no opponent: it is in the record, never in a matchup.
        if (round.r === 'B') return;
        const vsKey = round.vs.toLowerCase();
        if (!byDeck.has(vsKey)) byDeck.set(vsKey, { vs: round.vs, w: 0, l: 0, d: 0 });
        const row = byDeck.get(vsKey);
        if (round.r === 'W') row.w++; else if (round.r === 'L') row.l++; else row.d++;
      });
    });
    return [...byDeck.values()]
      .map(row => ({ ...row, played: row.w + row.l + row.d, winRate: (row.w / (row.w + row.l + row.d)) * 100 }))
      .sort((a, b) => (b.played - a.played) || (b.winRate - a.winRate) || a.vs.localeCompare(b.vs, 'es'));
  },

  getAllDeckStats(entries) {
    // Every deck once: the ones in State.decksList and the ones these entries were played with. computeDeckStats matches a
    // deck whatever its capitals, so two spellings of one name must be one deck here, or its tournaments are counted twice.
    const deckNames = new Map();
    const add = (name) => {
      const key = name.trim().toLowerCase();
      if (!deckNames.has(key)) deckNames.set(key, name.trim());
    };
    State.decksList.forEach(add);
    entries.forEach(e => {
      if (typeof e.deck === 'string' && e.deck && e.deck !== "No participó") add(e.deck);
    });

    const results = [];
    deckNames.forEach(name => {
      const stats = this.computeDeckStats(name, entries);
      results.push(stats);
    });

    return results;
  }
};
