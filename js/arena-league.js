// Arena: the General tab (how the league is going and where you stand) and the table the scan reads.
/* global CONFIG, State, Analytics, League, nf0, nf1, plural, esc, seasonOf, deckInfo, isStoreNight, isIsoDate, OFF_SEASON, isOffSeason, TRASH_ICON, Arena */

Object.assign(Arena, {
  // The standings the scan read, held until the tournament is saved: [{ name, pts, wl, flags }], and what it noted about them.
  _scanned: [],
  _scanNotes: { missing: 0, places: [] },
  // Counts every time the scan is dropped or replaced, so a read that finishes late can tell it is out of date.
  _scanRun: 0,
  // Where the person sent the table in the list "¿De qué torneo es esta tabla?": a saved tournament, 'new', or nothing yet (then the
  // page makes it out, see scanTarget).
  _scanChoice: undefined,
  // Which picture is being read when there are several (" 1 de 2"), for the progress line.
  _ocrPart: '',

  // ─────────────────────────────────────────────────────────────
  // GENERAL TAB
  // ─────────────────────────────────────────────────────────────
  // The league is counted per season: with every season on screen, or the tournaments out of season (which have no league), it
  // shows today's.
  leagueSeason() {
    return this.currentFilterSeason === 'all' || this.currentFilterSeason === OFF_SEASON ? CONFIG.CURRENT_SEASON : this.currentFilterSeason;
  },

  // Building the table is the costliest thing the app does, so it is only built while the tab is on screen: switching to
  // the tab builds it, and every redraw after a change while the tab is open builds it again.
  renderLeague() {
    if (!document.getElementById("pg-league")?.classList.contains("is-active")) return;
    const season = this.leagueSeason();
    const entries = State.historic.filter(item => item.season === season);
    const table = League.standings(entries, State.topFor(season));
    const outlook = this.leagueOutlook(season, table);
    // Who is already decided goes on the players, so the summary, the card and the table all read the same marks.
    if (outlook.marks) table.players.forEach((player, i) => { player.mark = outlook.marks[i]; });
    this.renderLeagueSummary(season, entries, table);
    this.renderLeagueAsk(season);
    this.renderLeagueRisk(season, table, outlook);
    this.renderLeagueNeed(table, outlook);
    this.renderLeagueRivals(entries, table);
    this.renderLeagueProgress(season, entries, table);
    this.renderMonth();
    this.renderLeagueBoard(season, table);
  },

  // The sentence that answers "how am I doing", and the four numbers under it.
  renderLeagueSummary(season, entries, table) {
    const top = table.top;
    const { me } = table;
    const mine = Analytics.getAllDeckStats(entries).filter(d => d.count > 0);
    // What the store counts for the person is their nights and the retos (side quests) it gave them on those nights. A night that
    // exists only as the store's table (the person saved no tournament that day) brings its points through the table.
    const myRetos = me ? me.retoPts : 0;
    const myPts = mine.reduce((sum, d) => sum + d.totalPts, 0) + (me ? me.storePts : 0) + myRetos;
    const myCount = mine.reduce((sum, d) => sum + d.count, 0) + (me ? me.storeNights : 0);
    const inside = !!me && table.cutPts !== null && me.rank <= top;
    // Tied on the line with others for the last places: the table cannot say who gets them.
    const onLine = inside && table.tied && me.pts === table.cutPts;

    // Distance to the cut line: what is missing from outside it, or what is spare inside it.
    let cutLabel = `Para el top ${top}`, cutValue = '—', cutNote = 'Aún sin tu puesto en la tabla', cutClass = 'dash';
    if (me && table.cutPts === null) {
      cutNote = `Hacen falta ${top} jugadores en la tabla`;
    } else if (me && inside) {
      cutLabel = `Sobre el top ${top}`;
      if (onLine) {
        cutValue = '0 pts';
        cutNote = 'empatado en la línea: decide el desempate';
        cutClass = '';
      } else if (table.nextPts !== null) {
        cutValue = `+${nf0.format(me.pts - table.nextPts)} pts`;
        cutNote = `de ventaja sobre quien queda fuera (${nf0.format(table.nextPts)} pts)`;
        cutClass = 'win-rate-good';
      } else {
        cutNote = `Hay justo ${top} jugadores en la tabla`;
      }
    } else if (me) {
      cutValue = `${nf0.format(table.cutPts - me.pts)} pts`;
      cutNote = `te faltan · el ${top}° tiene ${nf0.format(table.cutPts)}`;
      cutClass = '';
    }

    const kpi = (label, value, note, cls, info) =>
      `<div class="kpi"><div class="kpi-label kpi-label-info">${label}${this.infoButton(info, label)}</div><div class="kpi-value ${cls || ''}">${value}</div><div class="kpi-note">${note}</div></div>`;
    const kpis = document.getElementById("league-kpis");
    if (kpis) {
      kpis.innerHTML =
        kpi('Tu puesto', me ? `${me.rank}°` : '—',
          me ? `de ${plural(table.players.length, 'jugador', 'jugadores')}` : (table.players.length ? 'No aparece tu nombre' : 'Sin tabla guardada'),
          me ? '' : 'dash', 'myRank') +
        kpi('Tus puntos', myCount ? nf0.format(myPts) : '—',
          myCount ? `${plural(myCount, 'torneo', 'torneos')} · ${nf1.format((myPts - myRetos) / myCount)} por torneo${myRetos ? ` · ${nf0.format(myRetos)} de retos` : ''}` : 'Sin torneos',
          myCount ? '' : 'dash', 'myPts') +
        kpi(cutLabel, cutValue, cutNote, cutClass, 'cut') +
        this.seasonCountdownCard();
    }

    const sub = document.getElementById("league-sub");
    if (!sub) return;
    let html;
    if (!table.players.length) {
      html = `Aún no hay una tabla de la liga en ${esc(season)}: por ahora ves solo tus números.`;
    } else if (!me) {
      html = `La tabla de ${esc(season)} tiene ${plural(table.players.length, 'jugador', 'jugadores')}, pero no encuentro tu nombre entre ellos. ${State.profile.name ? 'Revísalo' : 'Escríbelo'} en «Tu liga», dentro de Historial.`;
    } else if (table.cutPts === null) {
      html = `Vas <strong class="emphasis">${me.rank}°</strong> con <strong class="emphasis">${nf0.format(me.pts)} pts</strong> entre ${plural(table.players.length, 'jugador', 'jugadores')}. El top ${top} se marca cuando la tabla tenga ${top}.`;
    } else if (inside) {
      html = `Vas <strong class="emphasis">${me.rank}°</strong> con <strong class="emphasis">${nf0.format(me.pts)} pts</strong>: ${onLine ? 'empatado en la línea del' : 'dentro del'} top ${top} de ${esc(season)}.`;
    } else {
      html = `Vas <strong class="emphasis">${me.rank}°</strong> con <strong class="emphasis">${nf0.format(me.pts)} pts</strong>, a <strong class="emphasis">${nf0.format(table.cutPts - me.pts)} pts</strong> del top ${top} de ${esc(season)}.`;
    }
    if (me && me.mark === 'in') html += ` Ya estás asegurado: nadie puede dejarte fuera.`;
    if (me && me.mark === 'out') html += ` Ya no alcanzas el top ${top}, ni ganando todo lo que queda.`;
    if (this.currentFilterSeason === 'all') html += ` Con todas las temporadas a la vista, aquí se muestra la actual.`;
    if (this.currentFilterSeason === OFF_SEASON) html += ` Fuera de temporada no hay liga: esos torneos cuentan solo para tus mazos, así que aquí se muestra la temporada actual.`;
    sub.innerHTML = html;
  },

  renderLeagueBoard(season, table) {
    const el = document.getElementById("league-board");
    if (!el) return;
    this._board = { season, table };
    if (!table.players.length) {
      el.innerHTML = `<div class="card card-pad first-run"><h2 class="first-run-title">Aún no hay tabla en ${esc(season)}</h2><p class="first-run-text">En Registrar, abre «Opcional: escanear captura de standings» y sube la captura del torneo, o sube las capturas de la tabla del mes de la tienda en la tarjeta de arriba. La app guarda los puntos de todos los jugadores y los suma por temporada.</p><button class="btn btn-primary" type="button" onclick="Arena.switchTab('pg-logger')">Registrar un torneo</button></div>`;
      return;
    }

    const top = table.top;
    const row = (p) => {
      const sub = [plural(p.nights, 'torneo', 'torneos'), p.withRecord ? `${p.w}-${p.l}-${p.d}` : '', p.retoPts ? `${nf0.format(p.retoPts)} de retos` : ''].filter(Boolean).join(' · ');
      const decided = p.mark === 'in' ? '<span class="pill good">Clasificado</span>' : (p.mark === 'out' ? '<span class="pill bad">Eliminado</span>' : '');
      // A player seen on one night whose name looks like another's: the place to look for a name that was written wrong.
      // A name the screen cut short that the league could tie to nobody (no longer spelling starts with it, or two do): its points
      // sit apart from whoever it is, so the row says so. The card lists the players it could be.
      const cutOnly = p.members.every(m => League.isTruncated(m.name));
      const flag = (p.nights <= 1 && League.similar(table.players, p).length) || League.repeats(table.players, p).length
        ? '¿Repetido?' : (cutOnly ? 'Nombre cortado' : '');
      // The warning is a button of its own, beside the one that opens the card (a button cannot hold another): it opens the card on
      // "Nombres", where the repeated row is joined or the cut-off name is given to its player.
      const fix = flag
        ? `<button class="pill pill-action js-fix-name" type="button" data-key="${esc(p.members[0].key)}" onclick="Arena.openPlayer(this.dataset.key, this, 'names')" aria-haspopup="dialog" aria-label="${esc(flag)} Revisar el nombre de ${esc(p.name)}">${esc(flag)}</button>`
        : '';
      return `<li class="board-row js-board-row ${p.isMe ? 'is-me' : ''} ${p.mark === 'in' ? 'is-clinched' : (p.mark === 'out' ? 'is-out' : '')}"${p.isMe ? ' aria-current="true"' : ''}>`
        + `<span class="board-rank">${p.rank}°</span>`
        + `<div class="board-cell"><button class="board-main js-open-player" type="button" data-key="${esc(p.members[0].key)}" onclick="Arena.openPlayer(this.dataset.key, this)" aria-haspopup="dialog"><span class="board-name"><span class="title-text">${esc(p.name)}</span>${p.isMe ? '<span class="pill">Tú</span>' : ''}${decided}</span><span class="board-sub">${sub}</span><span class="visually-hidden">. Abre sus puntos y sus nombres.</span></button>${fix}</div>`
        + `<b class="board-pts">${nf0.format(p.pts)}<small class="board-unit"> pts</small></b></li>`;
    };
    const list = (players, cls = '') => `<ol class="board ${cls}">${players.map(row).join('')}</ol>`;
    const cut = table.cutPts !== null;
    // The line falls after the last place within the cut, so players tied on it are all above it, as the summary says.
    const above = table.players.filter(p => p.rank <= top);
    const below = table.players.filter(p => p.rank > top);
    // What the table adds up: the person's tournaments that have a table, and the nights made from the store's monthly table.
    const own = table.nights - table.stored;
    const sum = [own ? `${plural(own, 'torneo', 'torneos')} con tabla guardada` : '', table.stored ? `${plural(table.stored, 'noche creada', 'noches creadas')} con la tabla del mes de la tienda` : ''].filter(Boolean).join(' y ');
    const covered = table.captured >= table.played
      ? `Suma ${sum}.`
      : `Suma ${sum}, de ${table.played} que jugaste. Los demás no traen captura y no cuentan aquí.`;

    const anyDecided = table.players.some(p => p.mark);
    el.innerHTML = `<section class="card board-card" aria-labelledby="h-board">`
      + `<div class="card-head"><span class="title-info"><h2 id="h-board">Tabla de la liga</h2>${this.infoButton('board', 'Tabla de la liga')}</span><span class="sec-meta">${esc(season)} · ${plural(table.players.length, 'jugador', 'jugadores')} · clasifican ${top}</span></div>`
      + `<p class="board-note">${covered}</p>`
      + (table.dropped ? `<p class="board-note">${plural(table.dropped, 'fila no se sumó', 'filas no se sumaron')}: el mismo jugador sale dos veces en una misma noche y solo cuenta la primera. Corrige esa noche con el lápiz del torneo, en Historial.</p>` : '')
      + (table.players.some(p => p.members.every(m => League.isTruncated(m.name))) ? `<p class="board-note">«Nombre cortado»: la captura cortó ese nombre y no se pudo saber de quién es, así que sus puntos van aparte. Toca la fila y únelo con su jugador, o escribe su nombre completo.</p>` : '')
      + (anyDecided ? `<p class="board-note">Los que ya están decididos: en verde, «Clasificado», nadie puede dejarlo fuera; en rojo, «Eliminado», no entra ni ganando todo lo que queda.</p>` : '')
      + (cut
        ? list(above, 'in-top') + `<p class="board-cut"><span>Top ${top} · clasificados</span></p>` + (below.length ? list(below) : '')
        : list(table.players))
      + `</section>`;
  },

  // ─────────────────────────────────────────────────────────────
  // THE TABLE THE SCAN READ (held in the Registrar form until the tournament is saved)
  // ─────────────────────────────────────────────────────────────
  // The players the season's table already has, for the season of the tournament being logged: a scan is checked against them.
  knownPlayers() {
    const iso = (document.getElementById("log-date")?.value ?? '');
    const season = /^\d{4}-\d{2}/.test(iso) ? seasonOf(Number(iso.slice(0, 4)), Number(iso.slice(5, 7))) : CONFIG.CURRENT_SEASON;
    return League.standings(State.historic.filter(item => item.season === season)).players.map(player => player.name);
  },

  // What each warning on a scanned row tells the person who reads it.
  FLAG_TEXT: {
    noname: () => 'Escribe el nombre y los puntos de este jugador.',
    nopts: () => 'No se pudieron leer sus puntos. Escríbelos o quita la fila.',
    estimated: () => 'Sus puntos se deducen de las filas vecinas, que tienen los mismos. Compruébalos.',
    mismatch: (row) => `La captura dice ${row.pts} pts, pero con su récord serían ${row.calcPts}. Puede ser un evento con puntuación especial.`,
    order: () => 'Sus puntos no encajan con los de las filas vecinas: la lista va de más a menos.',
    rank: () => 'Su puesto baja respecto al de la fila de arriba: puede faltar un dígito.',
    record: () => 'Su récord suma más partidas que rondas tiene el torneo y se descartó.',
    short: () => 'Su récord suma menos partidas que las rondas del torneo (¿se retiró?) y sus puntos salen de ese récord. Compruébalos.',
    new: () => 'La liga no había visto este nombre: puede ser un jugador nuevo o un nombre mal leído.',
    conflict: (row) => `Otra captura da ${row.otherPts} pts a este jugador; se dejó lo que ya había. Revisa cuál es el correcto.`,
    place: () => 'Otro jugador aparece con este mismo puesto en otra captura: revisa que sean del mismo torneo.'
  },

  setScannedStandings(scan) {
    this._scanned = scan.rows.map(row => ({ ...row, flags: [...row.flags] }));
    this._scanNotes = { missing: scan.missing, places: scan.missingPlaces || [] };
    // Anything doubtful opens the list by itself: a table is never saved on trust.
    this.renderScanned(this._scanned.some(row => row.flags.length) || scan.missing > 0);
  },

  // A row that can be added up needs a name and points.
  scannedRowIsComplete(row) {
    return row.pts !== null && League.nameKey(row.name) !== '';
  },

  // What the save bar says about the table: how many players go with the tournament, and how many still need a look.
  scannedSummary() {
    if (!this._scanned.length) return '';
    const usable = this._scanned.filter(row => this.scannedRowIsComplete(row)).length;
    const doubtful = this._scanned.filter(row => row.flags.length).length;
    return `tabla de ${plural(usable, 'jugador', 'jugadores')}${doubtful ? `, ${doubtful} por revisar` : ''}`;
  },

  // A copy of the table read, to put it back.
  keepScanned() {
    return { rows: this._scanned.map(row => ({ ...row, flags: [...row.flags] })), notes: { ...this._scanNotes, places: [...(this._scanNotes.places || [])] }, pictures: [...this._scanPictures] };
  },

  // Puts a kept table back (Deshacer), and opens the list so the person sees it.
  restoreScanned(kept) {
    this._scanRun++;
    this._scanned = kept.rows.map(row => ({ ...row, flags: [...row.flags] }));
    this._scanNotes = { ...kept.notes };
    this._scanPictures = [...(kept.pictures || [])];
    this.renderScanned(true);
    this.renderLogPreview();
    this.notify('Tabla recuperada.');
  },

  // reason: why the table goes. true = the person pressed "Descartar la tabla" (so say what the tournament will carry instead);
  // 'file' = they chose another picture. Either way what they checked can be had back with Deshacer. With no reason the caller
  // keeps its own copy (saving the tournament, adding the table to a saved one).
  clearScannedStandings(reason) {
    this._scanRun++;
    this._scanChoice = undefined;
    this.toggleIdentify(false);
    if (!this._scanned.length) return;
    const kept = reason ? this.keepScanned() : null;
    this._scanned = [];
    this._scanNotes = { missing: 0, places: [] };
    this._scanPictures = [];
    this.renderScanned();
    this.renderLogPreview();
    if (reason === true) this.setStatus('Tabla descartada: el torneo se guardará solo con tu resultado.', 'var(--text-secondary)');
    if (kept) {
      const what = `la tabla leída de ${plural(kept.rows.length, 'jugador', 'jugadores')}`;
      this.notify(reason === 'file' ? `Elegiste otra captura: se descartó ${what}.` : `Se descartó ${what}.`, {
        action: { label: 'Deshacer', run: () => this.restoreScanned(kept) }
      });
    }
  },

  // button: where the row sat in the list on screen, so focus stays in the list afterwards.
  removeScannedPlayer(index, button) {
    const at = [...document.querySelectorAll("#ocr-found-list .js-remove-scanned")].indexOf(button);
    const kept = this.keepScanned();
    const name = this._scanned[index] ? this._scanned[index].name : '';
    this._scanned.splice(index, 1);
    this.renderScanned();
    this.renderLogPreview();
    const buttons = document.querySelectorAll("#ocr-found-list .js-remove-scanned");
    const next = buttons[at] || buttons[buttons.length - 1] || document.getElementById("ocr-trigger");
    if (next) next.focus({ preventScroll: true });
    this.notify(`Se quitó ${name ? `a ${name}` : 'una fila'} de la tabla leída.`, {
      action: { label: 'Deshacer', run: () => this.restoreScanned(kept) }
    });
  },

  // A name or a figure the person typed replaces what the scan read, and the row's warnings go: they have looked at it.
  // The only warning that stays is a missing figure, because a row without points cannot be saved.
  editScanned(index, field, input) {
    const row = this._scanned[index];
    const item = input.closest(".ocr-row");
    if (!row || !item) return;
    if (field === 'name') {
      const name = League.cleanName(input.value);
      if (!League.nameKey(name)) {
        input.value = row.name;
        return;
      }
      row.name = name;
      input.value = name;
      item.querySelector(".ocr-input-pts").setAttribute("aria-label", `Puntos de ${name}`);
      item.querySelector(".js-remove-scanned").setAttribute("aria-label", `Quitar a ${name} de la tabla leída`);
    } else {
      const text = input.value.trim();
      const n = Number(text);
      const valid = text !== '' && Number.isInteger(n) && n >= 0 && n <= League.MAX_PTS;
      row.pts = valid ? n : null;
      row.calculated = false;
      if (valid) input.removeAttribute("aria-invalid");
      else input.setAttribute("aria-invalid", "true");
    }
    row.flags = !League.nameKey(row.name) ? ['noname'] : (row.pts === null ? ['nopts'] : []);
    item.classList.toggle("is-flagged", row.flags.length > 0);
    // The warning is tied to both fields of the row, so a screen reader says why when it lands on either.
    const note = item.querySelector(".ocr-flag");
    const fields = item.querySelectorAll(".ocr-input");
    if (note) note.remove();
    if (!row.flags.length) {
      fields.forEach(field => field.removeAttribute("aria-describedby"));
    } else {
      item.insertAdjacentHTML('beforeend', this.scanFlagHtml(row, index));
      fields.forEach(field => field.setAttribute("aria-describedby", `ocr-flag-${index}`));
    }
    this.updateScanSummary();
    this.renderLogPreview();
  },

  // A warning the person can settle without editing: they looked at the row and the picture is right. A missing name or
  // missing points cannot be settled that way (the row could not be saved), so those stay until the figure is written.
  MUST_FIX_FLAGS: ['noname', 'nopts'],

  scanFlagHtml(row, i) {
    const why = row.flags.map(flag => this.FLAG_TEXT[flag](row)).join(' ');
    const canConfirm = row.flags.some(flag => !this.MUST_FIX_FLAGS.includes(flag));
    return `<p class="ocr-flag"><span id="ocr-flag-${i}">${why}</span>`
      + (canConfirm ? ` <button class="btn btn-secondary ocr-flag-ok js-confirm-scanned" type="button" onclick="Arena.confirmScanned(${i})">Está bien así<span class="visually-hidden">: ${esc(row.name) || `fila ${i + 1}`}</span></button>` : '')
      + `</p>`;
  },

  // "Está bien así": the row's warnings go, nothing it says changes, and the row stays where it is. Focus goes to its name.
  // Deshacer puts the warnings back, on that same row.
  confirmScanned(index) {
    const row = this._scanned[index];
    if (!row) return;
    const flags = [...row.flags];
    const run = this._scanRun;
    row.flags = row.flags.filter(flag => this.MUST_FIX_FLAGS.includes(flag));
    this.renderScanned();
    this.renderLogPreview();
    const focusRow = () => document.querySelector(`[name="ocr-name-${index}"]`)?.focus({ preventScroll: true });
    focusRow();
    this.notify(`Aviso quitado de ${row.name || 'la fila'}.`, {
      action: {
        label: 'Deshacer',
        run: () => {
          // Only while it is the same table: one read or discarded since then is not this row any more.
          if (run !== this._scanRun || this._scanned[index] !== row) return;
          row.flags = flags;
          this.renderScanned(true);
          this.renderLogPreview();
          focusRow();
          this.notify(`El aviso de ${row.name || 'la fila'} volvió.`);
        }
      }
    });
  },

  // ─────────────────────────────────────────────────────────────
  // THE PICTURES, NEXT TO WHAT WAS READ FROM THEM
  // ─────────────────────────────────────────────────────────────
  // The pictures read for the night's table, kept for this visit only (an address on the device, never stored), so the person can
  // check a warning against the picture without leaving the page. They go with the table (discarded, saved, read again).
  _scanPictures: [],

  picturesOf(files) {
    return files.map(file => ({ url: URL.createObjectURL(file), name: file.name || 'captura' }));
  },

  // A row of thumbnails; each opens its picture large (kind: 'scan' or 'month', where the list lives).
  pictureStripHtml(pictures, kind) {
    return pictures.map((pic, k) => `<button class="pic-thumb" type="button" onclick="Arena.showPicture('${kind}', ${k}, this)" aria-haspopup="dialog">`
      + `<img src="${esc(pic.url)}" width="56" height="96" alt="" loading="lazy"><span class="visually-hidden">Ver la captura ${pictures.length > 1 ? `${k + 1}, ` : ''}«${esc(pic.name)}»</span></button>`).join('');
  },

  renderScanPictures() {
    const host = document.getElementById("ocr-pictures");
    if (!host) return;
    const pictures = this._scanned.length ? this._scanPictures : [];
    host.hidden = !pictures.length;
    host.innerHTML = pictures.length
      ? `<span class="pic-strip-label">${pictures.length === 1 ? 'La captura' : 'Las capturas'} (tócala para verla grande):</span>${this.pictureStripHtml(pictures, 'scan')}`
      : '';
  },

  showPicture(kind, k, opener) {
    const list = kind === 'scan' ? this._scanPictures : ((this._month && this._month.images) || []);
    const pic = list[k];
    const dialog = document.getElementById("picture-dialog");
    if (!pic || !dialog || typeof dialog.showModal !== 'function') return;
    this._pictureOpener = opener || document.activeElement;
    document.getElementById("pic-title").textContent = list.length > 1 ? `Captura ${k + 1} de ${list.length}` : 'Captura';
    document.getElementById("pic-view").innerHTML = `<img src="${esc(pic.url)}" alt="La captura «${esc(pic.name)}», tal como la subiste">`;
    const zoom = document.getElementById("pic-zoom");
    zoom.setAttribute("aria-pressed", "false");
    zoom.textContent = 'Ampliar';
    document.getElementById("pic-view").classList.remove("is-zoomed");
    dialog.showModal();
  },

  // The picture fits the screen, or is shown twice as wide to read small figures (the box scrolls both ways).
  zoomPicture() {
    const view = document.getElementById("pic-view");
    const zoom = document.getElementById("pic-zoom");
    const on = !view.classList.contains("is-zoomed");
    view.classList.toggle("is-zoomed", on);
    zoom.setAttribute("aria-pressed", String(on));
    zoom.textContent = on ? 'Ajustar a la pantalla' : 'Ampliar';
  },

  pictureClosed() {
    document.getElementById("pic-view").innerHTML = '';
    const opener = this._pictureOpener;
    this._pictureOpener = null;
    if (opener && opener.isConnected) opener.focus();
  },

  // A player the scan could not find: the person adds the row by hand, with a name and points.
  addScannedRow() {
    if (this._scanned.length >= 100) return;
    this._scanned.push({ name: '', rank: null, pts: null, wl: '', flags: ['noname'] });
    this.renderScanned(true);
    this.renderLogPreview();
    const added = document.querySelector(`[name="ocr-name-${this._scanned.length - 1}"]`);
    if (added) {
      added.scrollIntoView({ block: 'center' });
      added.focus({ preventScroll: true });
    }
  },

  // ─────────────────────────────────────────────────────────────
  // THE PLAYER'S CARD: the names a player counts, joined or separated by the person
  // ─────────────────────────────────────────────────────────────
  playerOf(key) {
    const table = this._board && this._board.table;
    return table ? table.players.find(p => p.members.some(m => m.key === key)) || null : null;
  },

  // tab: which view the card opens on ('points', or 'names' from a row's name warning).
  openPlayer(key, opener, tab = 'points') {
    const dialog = document.getElementById("player-dialog");
    if (!dialog || typeof dialog.showModal !== 'function' || !this.playerOf(key)) return;
    this._playerOpener = opener || document.activeElement;
    this._playerKey = key;
    this.renderPlayer();
    // The card opens on the points: that is what a tap on a player asks first. The names are a tap away (or first, from a warning).
    this.showPlayerTab(tab === 'names' ? 'names' : 'points');
    dialog.showModal();
  },

  // The two views of the card: the player's points month by month, and the names the player counts.
  showPlayerTab(tab) {
    document.getElementById("pl-points-pane").hidden = tab !== 'points';
    document.getElementById("pl-names-pane").hidden = tab !== 'names';
    document.querySelectorAll("#player-dialog .js-player-tab").forEach(button => button.setAttribute("aria-pressed", String(button.dataset.tab === tab)));
  },

  // The player's points as the store's own summary lists them: each month with its sum and, under it, every night of that month
  // (the night's points and its reto), then the total, which is the figure the league table shows.
  playerPointsHtml(player, table) {
    const months = League.breakdown(player, table.nightDates);
    if (!months.length) return '<p class="empty">Este jugador aún no tiene noches en la tabla.</p>';
    const withRetos = player.retoPts > 0;
    const monthName = (key) => {
      if (!key) return 'Sin fecha';
      const name = new Intl.DateTimeFormat('es', { month: 'long' }).format(Analytics.parseDate(`${key}-01`));
      return name.charAt(0).toUpperCase() + name.slice(1);
    };
    const reto = (value) => (value ? `+${nf0.format(value)}` : '—');
    const cells = (item) => (withRetos ? `<td>${nf0.format(item.base)}</td><td>${reto(item.reto)}</td>` : '') + `<td>${nf0.format(item.total)}</td>`;
    const body = months.map(month => `<tbody><tr class="points-month"><th scope="rowgroup">${esc(monthName(month.key))} <small>· ${plural(month.nights.length, 'noche', 'noches')}</small></th>${cells(month)}</tr>`
      + month.nights.map(night => `<tr><th class="points-night" scope="row">${esc(night.iso ? this.dayLabel(night.iso) : 'Sin fecha')}</th>${cells(night)}</tr>`).join('')
      + `</tbody>`).join('');
    const sum = { base: player.pts - player.retoPts, reto: player.retoPts, total: player.pts };
    return `<div class="table-wrap" role="region" aria-label="Puntos de ${esc(player.name)} por mes" tabindex="0"><table class="month-grid points-grid">`
      + `<caption>Puntos de ${esc(player.name)} en ${esc(this._board.season)}, mes por mes y noche por noche</caption>`
      + `<thead><tr><th scope="col">Fecha</th>${withRetos ? '<th scope="col">Puntos</th><th scope="col">Reto</th>' : ''}<th scope="col">${withRetos ? 'Total' : 'Puntos'}</th></tr></thead>`
      + body
      + `<tfoot><tr><th scope="row">Total</th>${cells(sum)}</tr></tfoot></table></div>`;
  },

  // The card, drawn from the table as it is now.
  renderPlayer() {
    const table = this._board.table;
    const player = this.playerOf(this._playerKey);
    if (!player) { document.getElementById("player-dialog").close(); return; }
    document.getElementById("pl-title").textContent = player.name;
    document.getElementById("pl-body").textContent = `${player.rank}° · ${plural(player.nights, 'torneo', 'torneos')} · ${nf0.format(player.pts)} pts en ${this._board.season}.`;
    document.getElementById("pl-points").innerHTML = this.playerPointsHtml(player, table);
    const names = document.getElementById("pl-names");
    names.innerHTML = player.members.map(m => `<li><span>${esc(m.name)} <small>${plural(m.nights, 'noche', 'noches')}</small></span>`
      + (player.members.length > 1 ? `<button class="btn btn-secondary" type="button" data-key="${esc(m.key)}" onclick="Arena.separateName(this.dataset.key)" aria-label="Separar «${esc(m.name)}» de ${esc(player.name)}">Separar</button>` : '')
      + `</li>`).join('');
    const free = table.players.filter(p => p !== player && !p.nightIdx.some(i => player.nightIdx.includes(i)));
    const similar = League.similar(table.players, player, true);
    const li = (p) => `<li><span>${esc(p.name)} <small>${plural(p.nights, 'noche', 'noches')} · ${nf0.format(p.pts)} pts</small></span><button class="btn btn-secondary" type="button" data-key="${esc(p.members[0].key)}" onclick="Arena.joinPlayer(this.dataset.key)" aria-label="Unir a ${esc(p.name)} con ${esc(player.name)}">Unir</button></li>`;
    const repeats = League.repeats(table.players, player);
    document.getElementById("pl-repeats-box").hidden = repeats.length === 0;
    document.getElementById("pl-repeats").innerHTML = repeats.map(p => `<li><span>${esc(p.name)} <small>${plural(p.nights, 'noche', 'noches')} · ${nf0.format(p.pts)} pts</small></span><button class="btn btn-secondary" type="button" data-key="${esc(p.members[0].key)}" onclick="Arena.mergeRepeatedRows(this.dataset.key)" aria-label="Juntar a ${esc(p.name)} con ${esc(player.name)} y quitar la fila repetida">Juntar</button></li>`).join('');
    document.getElementById("pl-similar-box").hidden = similar.length === 0;
    document.getElementById("pl-similar").innerHTML = similar.map(li).join('');
    const rest = free.slice().sort((a, b) => (similar.includes(b) - similar.includes(a)) || a.name.localeCompare(b.name, 'es'));
    const select = document.getElementById("pl-other");
    select.innerHTML = rest.map(p => `<option value="${esc(p.members[0].key)}">${esc(p.name)} · ${plural(p.nights, 'noche', 'noches')} · ${nf0.format(p.pts)} pts</option>`).join('');
    document.getElementById("pl-other-field").hidden = rest.length === 0;
    document.getElementById("pl-typed").value = '';
    this.showPlayerError('');
    this.showNotice('');
    const mine = new Set(player.members.map(m => m.key));
    const present = new Set(table.players.flatMap(p => p.members.map(m => m.key)));
    const pending = [...new Set(State.nameLinks.same.map(([x, y]) => (mine.has(x) && !present.has(y) ? y : (mine.has(y) && !present.has(x) ? x : null))).filter(Boolean))];
    document.getElementById("pl-pending-box").hidden = pending.length === 0;
    document.getElementById("pl-pending").innerHTML = pending.map(key => `<li><span>${esc(League.prettyName(key))} <small>aún no sale en ninguna tabla</small></span><button class="btn btn-secondary" type="button" data-key="${esc(key)}" onclick="Arena.removePending(this.dataset.key)" aria-label="Quitar el nombre ${esc(League.prettyName(key))} de ${esc(player.name)}">Quitar</button></li>`).join('');
  },

  showPlayerError(message) {
    const error = document.getElementById("pl-error");
    error.textContent = message;
    error.hidden = !message;
    const input = document.getElementById("pl-typed");
    if (message) { input.setAttribute("aria-invalid", "true"); input.focus(); } else input.removeAttribute("aria-invalid");
  },

  // Saves what the person decided, draws the table again with it and says what happened, with the way back.
  changeLinks(change, message) {
    const before = this.snapshot();
    change(State.nameLinks);
    State.saveNameLinks();
    document.getElementById("player-dialog").close();
    this.refreshAll();
    this.refocusPlayer();
    this.notify(message, {
      action: { label: 'Deshacer', run: () => { this.restoreSnapshot(before); this.refocusPlayer(); this.notify('Los nombres volvieron a como estaban.'); } }
    });
  },

  // The table is drawn again after a change: focus goes back to the button of the same player, or to the page heading.
  refocusPlayer() {
    const now = this.playerOf(this._playerKey);
    const target = now && [...document.querySelectorAll(".js-open-player")].find(button => button.dataset.key === now.members[0].key);
    const heading = document.getElementById("page-title");
    if (target || heading) (target || heading).focus({ preventScroll: true });
  },

  // The two names are one player: every table, saved or scanned, counts them together. A separation between them is lifted.
  linkNames(keyA, extraKeys, message) {
    const player = this.playerOf(this._playerKey);
    const keys = new Set([...player.members.map(m => m.key), ...extraKeys]);
    this.changeLinks(links => {
      links.apart = links.apart.filter(([x, y]) => !(keys.has(x) && keys.has(y)));
      extraKeys.forEach(key => {
        if (!links.same.some(([x, y]) => (x === keyA && y === key) || (x === key && y === keyA))) links.same.push([keyA, key]);
      });
    }, message);
  },

  joinPlayer(otherKey) {
    const player = this.playerOf(this._playerKey);
    const other = this.playerOf(otherKey);
    if (!player || !other) return;
    // Two names in the same night's table are two rows: they cannot be joined by name, only put together as rows, and only when it is
    // the same person written twice (the same points on every shared night). Saying "joined" for a link that does nothing was a lie.
    const shared = player.nightIdx.filter(i => other.nightIdx.includes(i));
    if (shared.length) {
      if (League.repeats(this._board.table.players, player).includes(other)) return this.mergeRepeatedRows(otherKey);
      const apart = shared.filter(i => player.nightBase[player.nightIdx.indexOf(i)] !== other.nightBase[other.nightIdx.indexOf(i)]).length;
      return this.showNotice(apart
        ? `${other.name} y ${player.name} salen en la misma noche con puntos distintos en ${plural(apart, 'noche', 'noches')}: en una misma tabla son dos jugadores. Si una fila está mal, corrígela con el lápiz del torneo.`
        : `${other.name} y ${player.name} salen en las mismas noches y sus nombres no se parecen lo bastante para juntarlos solos. Corrige el nombre en esas noches con el lápiz del torneo.`);
    }
    this.linkNames(player.members[0].key, other.members.map(m => m.key), `${other.name} se unió a ${player.name}: sus ${plural(other.nights, 'noche', 'noches')} ya guardadas y sus puntos se cuentan juntos.`);
  },

  showNotice(message) {
    const el = document.getElementById("pl-notice");
    el.textContent = message;
    el.hidden = !message;
  },

  // A name added by hand that no table holds yet: it waits, and the card says so (it used to vanish, and the person could not tell it was kept).
  removePending(key) {
    const player = this.playerOf(this._playerKey);
    if (!player) return;
    const keys = new Set(player.members.map(m => m.key));
    this.changeLinks(links => { links.same = links.same.filter(([x, y]) => !((keys.has(x) && y === key) || (keys.has(y) && x === key))); },
      `«${League.prettyName(key)}» ya no se cuenta con ${player.name}.`);
  },

  // The same player written two ways inside the same nights: the rows of `dropKey` go into this player's: its reto passes to his row
  // when his has none, a night where only the other spelling had a row takes his name, and the repeated row goes. Undoable.
  mergeRepeatedRows(dropKey) {
    const keep = this.playerOf(this._playerKey);
    const drop = this.playerOf(dropKey);
    if (!keep || !drop || keep === drop) return;
    const keepKeys = new Set(keep.members.map(m => m.key)), dropKeys = new Set(drop.members.map(m => m.key));
    const before = this.snapshot();
    let removed = 0;
    State.historic.forEach(entry => {
      const list = Array.isArray(entry.playerResults) ? entry.playerResults : null;
      if (!list) return;
      const mine = list.find(row => keepKeys.has(League.nameKey(row.name)));
      list.filter(row => dropKeys.has(League.nameKey(row.name))).forEach(row => {
        if (!mine) { row.name = keep.name; return; }
        if (row.reto && !mine.reto) mine.reto = row.reto;
        list.splice(list.indexOf(row), 1);
        removed++;
      });
    });
    State.save();
    document.getElementById("player-dialog").close();
    this.refreshAll();
    this.refocusPlayer();
    this.notify(`${drop.name} se juntó con ${keep.name}: ${plural(removed, 'fila repetida se quitó', 'filas repetidas se quitaron')} y sus retos pasaron a ${keep.name}.`, {
      action: { label: 'Deshacer', run: () => { this.restoreSnapshot(before); this.refocusPlayer(); this.notify('Las filas volvieron a como estaban.'); } }
    });
  },

  joinSelected() {
    const select = document.getElementById("pl-other");
    if (select.value) this.joinPlayer(select.value);
  },

  addTypedName() {
    const player = this.playerOf(this._playerKey);
    const key = League.nameKey(document.getElementById("pl-typed").value);
    if (!key) return this.showPlayerError("Escribe el nombre tal como la tienda lo escribe.");
    if (player.members.some(m => m.key === key)) return this.showPlayerError("Ese nombre ya está entre los suyos.");
    const owner = this.playerOf(key);
    if (owner) return this.joinPlayer(key);
    this.linkNames(player.members[0].key, [key], `Guardado: cuando salga «${document.getElementById("pl-typed").value.trim()}» en una tabla, se contará con ${player.name}. Lo ves en su ficha, en «Nombres que aún no han salido».`);
  },

  // Takes one name out of the player, and keeps the page from joining it back.
  separateName(key) {
    const player = this.playerOf(this._playerKey);
    const member = player && player.members.find(m => m.key === key);
    if (!member || player.members.length < 2) return;
    const others = player.members.filter(m => m.key !== key);
    this.changeLinks(links => {
      links.same = links.same.filter(([x, y]) => x !== key && y !== key);
      others.forEach(o => {
        if (!links.apart.some(([x, y]) => (x === key && y === o.key) || (x === o.key && y === key))) links.apart.push([key, o.key]);
      });
    }, `«${member.name}» se separó de ${player.name}: ahora cuenta como otro jugador.`);
  },

  // Takes the person to the table the scan read: the panel opens and focus lands on the first row that needs a look.
  openScanReview() {
    if (document.getElementById("ocr-trigger").getAttribute("aria-expanded") !== "true") this.toggleOcrAccordion();
    document.getElementById("ocr-review").open = true;
    const input = document.querySelector("#ocr-found-list .ocr-row.is-flagged .ocr-input") || document.querySelector("#ocr-found-list .ocr-input");
    if (input) {
      input.scrollIntoView({ block: 'center' });
      input.focus({ preventScroll: true });
    }
  },

  // "el puesto 5", "los puestos 1 a 17", "los puestos 4, 7 a 9 y 12": places in words, runs of places joined.
  describePlaces(places) {
    const runs = [];
    [...places].sort((a, b) => a - b).forEach(place => {
      const last = runs[runs.length - 1];
      if (last && place === last[1] + 1) last[1] = place;
      else runs.push([place, place]);
    });
    const parts = runs.map(([from, to]) => (from === to ? String(from) : (to === from + 1 ? `${from} y ${to}` : `${from} a ${to}`)));
    const text = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} y ${parts[parts.length - 1]}` : parts[0];
    return `${places.length === 1 ? 'el puesto' : 'los puestos'} ${text}`;
  },

  // The place a table starts at when it is plainly the second part of one: the places before it are all missing, and
  // there are three or more of them. Zero when it is not.
  startsAt(rows, places) {
    const ranks = rows.map(row => row.rank).filter(rank => rank !== null);
    if (!ranks.length) return 0;
    const lowest = Math.min(...ranks);
    const before = places.filter(place => place < lowest);
    return lowest > 3 && before.length === lowest - 1 ? lowest : 0;
  },

  // What to say about places the table lacks. A table that starts at place 18 is the second half of one: what it needs is the
  // other picture, not a player added by hand.
  missingNote(places) {
    const lowest = this.startsAt(this._scanned, places);
    const rest = lowest ? places.filter(place => place > lowest) : places;
    const restNote = rest.length ? ` ${rest.length === 1 ? 'Falta' : 'Faltan'} ${this.describePlaces(rest)}: agrégal${rest.length === 1 ? 'o' : 'os'} con «Agregar jugador» o con otra captura que ${rest.length === 1 ? 'lo' : 'los'} muestre.` : '';
    if (lowest) {
      return `Esta captura empieza en el puesto ${lowest}: parece la segunda parte de una tabla. Agrega la captura que trae ${this.describePlaces(places.filter(place => place < lowest))} con «Agregar otra captura»; si no, esos jugadores no cuentan en la tabla.${restNote}`;
    }
    return `${places.length === 1 ? 'Falta' : 'Faltan'} ${this.describePlaces(places)} en la captura. Agrega ${places.length === 1 ? 'a ese jugador' : 'a esos jugadores'} con «Agregar jugador», o con otra captura que ${places.length === 1 ? 'lo' : 'los'} muestre: si no, sus puntos no cuentan en la tabla.`;
  },

  // The tournament already saved for the day in the form, if there is one: a table that is the rest of it must go to it and
  // not be saved as another night. When more than one is saved for the day, the one that already has a table.
  sameDayTournament() {
    const iso = document.getElementById("log-date")?.value ?? '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
    const season = seasonOf(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)));
    // A tournament of that day saved out of season is that day's too: a table read for it must not become a second tournament.
    const same = State.historic.filter(item => item.isoDate === iso && (item.season === season || isOffSeason(item)) && item.deck && item.deck !== "No participó");
    return same.find(item => Array.isArray(item.playerResults) && item.playerResults.length) || same[0] || null;
  },

  // The tournaments of the person a table could belong to, newest first: the latest ones, and the one on the form's day.
  scanCandidates() {
    const own = State.historic
      .filter(item => item && item.deck && item.deck !== "No participó" && !isStoreNight(item))
      .sort((a, b) => String(b.isoDate || '').localeCompare(String(a.isoDate || '')))
      .slice(0, 10);
    const day = this.sameDayTournament();
    if (day && !own.includes(day)) own.push(day);
    return own;
  },

  // The saved tournament the table read most likely belongs to, or null when it is a new one. First the tournament of the form's
  // day. Failing that, the one tournament of the last two weeks that has no table yet and that the person's own row in the picture
  // matches (the same points, and the same place when both say one): the picture is often shared days after the tournament, when the
  // form's date is no longer its day.
  defaultScanTarget() {
    const day = this.sameDayTournament();
    if (day) return day;
    const me = this._scanned.find(row => League.isMyName(row.name));
    const iso = document.getElementById("log-date")?.value ?? '';
    if (!me || me.pts === null || !isIsoDate(iso)) return null;
    const at = (value) => Date.parse(`${value}T12:00:00Z`);
    const alike = State.historic.filter(item => item && item.deck && item.deck !== "No participó" && !isStoreNight(item)
      && !(Array.isArray(item.playerResults) && item.playerResults.length)
      && isIsoDate(item.isoDate) && item.isoDate <= iso && at(iso) - at(item.isoDate) <= 14 * 86400000
      && Number(item.pts) === me.pts
      && (!me.rank || !/^\d/.test(String(item.rank)) || parseInt(item.rank, 10) === me.rank));
    return alike.length === 1 ? alike[0] : null;
  },

  // Where the table goes: the tournament the person chose in the list, or else the one the page makes out. Null is a new
  // tournament, saved with the result in the form. A table read for a tournament that is already saved must not become a second
  // copy of it: its stats are counted once, and the picture only brings the other players.
  scanTarget() {
    if (!this._scanned.length || this._scanChoice === 'new') return null;
    if (this._scanChoice && State.historic.includes(this._scanChoice)) return this._scanChoice;
    return this.defaultScanTarget();
  },

  scanOptionLabel(item) {
    const n = Array.isArray(item.playerResults) ? item.playerResults.length : 0;
    const place = /^\d/.test(String(item.rank)) ? ` · ${item.rank}` : '';
    return `${item.date} · ${deckInfo(item.deck).name}${place} · ${n ? `con tabla de ${plural(n, 'jugador', 'jugadores')}` : 'sin tabla'}`;
  },

  // The person picked a tournament (or "nuevo") in the list. A new tournament takes the person's row into the form; a saved one
  // keeps the form clear of it, because nothing of it is saved.
  chooseScanTarget(select) {
    const was = this.scanTarget();
    this._scanChoice = select.value === 'new' ? 'new' : State.historic[Number(select.value)];
    const target = this.scanTarget();
    this.syncPlayersFromScan();
    if (!target) this.fillFormFromScan();
    else {
      if (!was) this.clearFormScanFill();
      this.setStatus(`Esta tabla se suma a tu torneo del ${target.date}, que ya tienes guardado: tus números no cambian y no se agrega otro torneo.`, "var(--text-secondary)");
    }
    this.renderLogPreview();
  },

  // The form holds what the scan read for the person's own row; when the table goes to a saved tournament none of it is kept.
  clearFormScanFill() {
    const me = this._scanned.find(row => League.isMyName(row.name));
    if (!me) return;
    const record = Analytics.parseWLD(me.wl);
    const wipe = (id, value) => {
      const field = document.getElementById(id);
      if (field && field.value !== '' && String(field.value) === String(value)) field.value = '';
    };
    if (me.rank) wipe("log-rank", me.rank);
    if (record) { wipe("log-w", record.w); wipe("log-l", record.l); wipe("log-d", record.d); }
    if (me.pts !== null) wipe("log-pts", me.pts);
  },

  // Says which tournament the table goes to, and lets the person change it. The list is rebuilt only when it would change, so a
  // redraw while the person is choosing does not take the choice away.
  renderSameDay() {
    const box = document.getElementById("ocr-same");
    if (!box) return;
    const target = this.scanTarget();
    const candidates = this._scanned.length ? this.scanCandidates() : [];
    if (target && !candidates.includes(target)) candidates.push(target);
    box.hidden = candidates.length === 0;
    if (box.hidden) return;
    const select = document.getElementById("ocr-target");
    const options = candidates.map(item => ({ value: String(State.historic.indexOf(item)), label: this.scanOptionLabel(item) }))
      .concat({ value: 'new', label: 'Es un torneo nuevo: se guarda con tu resultado de arriba' });
    const key = JSON.stringify(options);
    if (select.dataset.key !== key) {
      select.innerHTML = options.map(option => `<option value="${esc(option.value)}">${esc(option.label)}</option>`).join('');
      select.dataset.key = key;
    }
    select.value = target ? String(State.historic.indexOf(target)) : 'new';
    const text = document.getElementById("ocr-same-text");
    if (target) {
      text.textContent = `Tu torneo del ${target.date} ya está guardado. La tabla se suma a él: tus números no cambian y no se agrega otro torneo.`;
    } else {
      const day = this.sameDayTournament();
      text.textContent = day
        ? `Ojo: ya guardaste un torneo el ${day.date}. Si esta tabla es de ese torneo, elígelo arriba; si no, se guardará como uno nuevo.`
        : 'Se guardará como un torneo nuevo, con tu resultado de arriba y esta tabla.';
    }
    document.getElementById("ocr-same-merge").hidden = !target;
  },

  // Adds the table read to a tournament already saved, as one night: a player who is already there is not added again, and
  // nothing is added up. Nothing of the person's own result changes (place, record, points, deck): the picture brings the others.
  async mergeIntoSaved(entry = this.scanTarget()) {
    if (!entry || !this._scanned.length) return;
    if (!(await this.confirmDoubtfulRows(Array.isArray(entry.playerResults) && entry.playerResults.length > 0))) return;
    const incoming = this._scanned.filter(row => this.scannedRowIsComplete(row)).map(row => (row.wl ? { name: row.name, pts: row.pts, wl: row.wl } : { name: row.name, pts: row.pts }));
    if (!incoming.length) {
      this.setStatus("No hay filas con nombre y puntos para sumar.", "var(--color-bad)");
      return;
    }
    const before = this.snapshot();
    const kept = { rows: this._scanned.map(row => ({ ...row, flags: [...row.flags] })), notes: { ...this._scanNotes }, pictures: [...this._scanPictures] };
    const merged = League.mergeStored(entry.playerResults || [], incoming);
    entry.playerResults = merged.rows;
    // How many played, from the screenshot: written on the tournament when the picture shows more than its table holds (a row the
    // reader missed still played), and never below a count already there. The table itself is counted anyway (Analytics.fieldSize).
    const shown = Analytics.tableField(this._scanned);
    const place = Analytics.parseRankNumber(entry.rank);
    const had = Analytics.fieldSize(entry);
    const counted = Math.max(shown || 0, merged.rows.length);
    const raise = counted >= 2 && counted <= CONFIG.LEAGUE.MAX_PLAYERS && (place === null || place <= counted)
      && (had ? counted > had.n : counted > merged.rows.length);
    if (raise) entry.players = counted;
    // A night made from the store's table for this day gives way to the tournament's own table, and brings what it lacks.
    // (Not for a tournament out of season: the store's night stays the league's.)
    const madeNight = isOffSeason(entry) ? null : State.historic.find(item => isStoreNight(item) && item.isoDate === entry.isoDate);
    if (madeNight) {
      const same = League.who(State.historic.filter(item => item.season === entry.season));
      entry.playerResults = League.absorb(entry.playerResults, madeNight.playerResults, same).rows;
      State.historic.splice(State.historic.indexOf(madeNight), 1);
    }
    State.save();
    this.clearScannedStandings();
    this.refreshAll();
    const moved = merged.added ? `Se sumaron ${plural(merged.added, 'jugador', 'jugadores')} al torneo del ${entry.date}` : `Esas filas ya estaban en el torneo del ${entry.date}`;
    const clash = merged.conflicts ? ` ${plural(merged.conflicts, 'jugador tenía', 'jugadores tenían')} otros puntos y se dejó lo guardado.` : '';
    // The person's own result is not touched, but if the picture says something else about it they should know.
    const mine = incoming.find(row => League.isMyName(row.name));
    const apart = mine && Number.isFinite(Number(entry.pts)) && mine.pts !== Number(entry.pts)
      ? ` La captura te da ${mine.pts} pts y tu torneo dice ${entry.pts}: tus números no cambiaron.` : '';
    const crowd = raise ? ` Según la captura jugaron ${counted}: así queda en el torneo.` : '';
    this.notify(`${moved}; su tabla ahora tiene ${plural(merged.rows.length, 'jugador', 'jugadores')}. Tu torneo no se duplicó.${crowd}${clash}${apart}`, {
      action: {
        label: 'Deshacer',
        run: () => {
          this.restoreSnapshot(before);
          this._scanned = kept.rows;
          this._scanNotes = kept.notes;
          this._scanPictures = kept.pictures || [];
          this.renderScanned();
          this.renderLogPreview();
          this.notify('Deshecho: la tabla volvió a la lista, sin sumarse.');
        }
      }
    });
  },

  updateScanSummary() {
    const rows = this._scanned;
    const doubtful = rows.filter(row => row.flags.length).length;
    document.getElementById("ocr-found-title").textContent = `Revisar la tabla leída: ${plural(rows.length, 'jugador', 'jugadores')}${doubtful ? ` · ${doubtful} por revisar` : ''}`;
    const notes = [];
    const { missing, places } = this._scanNotes;
    if (places.length) notes.push(this.missingNote(places));
    else if (missing) notes.push(`Parece que ${missing === 1 ? 'falta 1 fila' : `faltan ${missing} filas`}: el último puesto leído es mayor que las filas leídas. Lo que falte no cuenta en la tabla.`);
    const calculated = rows.filter(row => row.calculated).length;
    if (calculated) notes.push(`En ${plural(calculated, 'fila', 'filas')} la captura no trae los puntos y se calcularon con el récord: 3 por victoria, 1 por empate.`);
    const el = document.getElementById("ocr-found-notes");
    el.textContent = notes.join(' ');
    el.hidden = notes.length === 0;
  },

  // "Jugadores en el torneo" follows the screenshot: it takes how many the table read shows (Analytics.tableField) while the field
  // is empty or still holds what the last reading put there; a number the person typed is never overwritten. A table that goes to
  // a tournament already saved fills nothing (mergeIntoSaved gives that tournament its count).
  syncPlayersFromScan() {
    const field = document.getElementById("log-players");
    if (!field) return;
    const n = this._scanned.length && !this.scanTarget() ? Analytics.tableField(this._scanned) : null;
    const auto = this._playersAuto;
    if (field.value !== '' && (auto === null || auto === undefined || String(field.value) !== String(auto))) return;
    field.value = n === null ? '' : n;
    this._playersAuto = n;
    const hint = document.getElementById("log-players-hint");
    if (hint) hint.textContent = n === null
      ? 'Le da peso a tu puesto: quedar 5° de 30 vale más que 5° de 8. Si lo dejas vacío y subes la tabla de la noche, se cuentan sus jugadores.'
      : `Leído de la captura: ${n} jugadores (las filas leídas, o el último puesto si es mayor). Corrígelo si no es así.`;
  },

  renderScanned(open = false) {
    this.syncPlayersFromScan();
    const box = document.getElementById("ocr-found");
    if (!box) return;
    const rows = this._scanned;
    box.hidden = rows.length === 0;
    if (!rows.length) return;
    this.updateScanSummary();
    this.renderSameDay();
    this.renderScanPictures();
    // Every row stays where the screen has it (the user's wish: a warning shows on the player's own row, it never moves the
    // row to the top); the title says how many rows need a look.
    document.getElementById("ocr-found-list").innerHTML = rows.map((row, i) => {
      const flagged = row.flags.length > 0;
      return `<li class="ocr-row ${flagged ? 'is-flagged' : ''}">`
        + `<input class="input-ctrl ocr-input" name="ocr-name-${i}" type="text" value="${esc(row.name)}" placeholder="Nombre" maxlength="60" autocomplete="off" spellcheck="false" onchange="Arena.editScanned(${i}, 'name', this)" aria-label="Nombre del jugador ${i + 1}"${flagged ? ` aria-describedby="ocr-flag-${i}"` : ''}>`
        + `<input class="input-ctrl ocr-input ocr-input-pts" name="ocr-pts-${i}" type="number" value="${row.pts === null ? '' : row.pts}" min="0" max="${League.MAX_PTS}" inputmode="numeric" autocomplete="off" onchange="Arena.editScanned(${i}, 'pts', this)" aria-label="Puntos de ${esc(row.name) || 'este jugador'}"${row.pts === null ? ' aria-invalid="true"' : ''}${flagged ? ` aria-describedby="ocr-flag-${i}"` : ''}>`
        + `<button class="btn-icon-del js-remove-scanned" type="button" onclick="Arena.removeScannedPlayer(${i}, this)" aria-label="Quitar a ${esc(row.name) || 'este jugador'} de la tabla leída">${TRASH_ICON.replace('<svg ', '<svg class="row-delete-icon" ')}</button>`
        + (flagged ? this.scanFlagHtml(row, i) : '')
        + `</li>`;
    }).join('');
    if (open) document.getElementById("ocr-review").open = true;
  },
});
