// Arena: who the person is (name, league day, off-season mode), the welcome a first visit sees, the sample league, and the Gemini key.
/* global State, League, Gemini, CONFIG, weekdayName, cleanProfile, seasonOf, isIsoDate, longDate, Arena */

Object.assign(Arena, {
  // ─────────────────────────────────────────────────────────────
  // TU LIGA: the name the person appears under on the standings screens, and the weekday their league plays
  // ─────────────────────────────────────────────────────────────
  openLeagueDialog() {
    const dialog = document.getElementById("league-dialog");
    const select = document.getElementById("lg-day");
    if (!dialog || !select || typeof dialog.showModal !== 'function') return;
    this._leagueOpener = document.activeElement;
    if (!select.options.length) {
      // The week starts on Monday here. "Automático" lets the page take the day most of the person's tournaments fell on.
      select.append(new Option('Automático: el día de la mayoría de mis torneos', ''));
      [1, 2, 3, 4, 5, 6, 0].forEach(day => {
        const name = weekdayName(day);
        select.append(new Option(name.charAt(0).toUpperCase() + name.slice(1), String(day)));
      });
    }
    const input = document.getElementById("lg-name");
    input.value = State.profile.name;
    input.removeAttribute("aria-invalid");
    // Hidden is not empty: the field points at this text, so an error left from an earlier try would still be read out.
    const error = document.getElementById("lg-name-error");
    error.textContent = '';
    error.hidden = true;
    select.value = State.profile.leagueDay === null ? '' : String(State.profile.leagueDay);
    this.syncLeagueDayHint();
    dialog.showModal();
  },

  // What the day field means for what is chosen: a day is used as it is; "Automático" says which day that would be today.
  syncLeagueDayHint() {
    const hint = document.getElementById("lg-day-hint");
    if (!hint) return;
    if (document.getElementById("lg-day").value !== '') {
      hint.textContent = 'Con este día se cuentan las fechas que quedan de la temporada.';
      return;
    }
    const inferred = State.inferredLeagueDay();
    hint.textContent = inferred === null
      ? 'Todavía no hay torneos para deducirlo: elige un día para que se puedan contar las fechas que quedan.'
      : `Hoy sería el ${weekdayName(inferred)}, porque es el día en que más torneos has jugado.`;
  },

  saveLeague(event) {
    event.preventDefault();
    const input = document.getElementById("lg-name");
    const error = document.getElementById("lg-name-error");
    const name = input.value.replace(/\s+/g, ' ').trim();
    // Blank is allowed (no name, no "your row"); anything else has to be a name, so it needs letters.
    const problem = name && !/\p{L}/u.test(name) ? 'Escribe tu nombre con letras, por ejemplo «Ana Pérez».' : '';
    error.hidden = !problem;
    error.textContent = problem;
    if (problem) {
      input.setAttribute("aria-invalid", "true");
      input.focus();
      return;
    }
    input.removeAttribute("aria-invalid");
    const day = document.getElementById("lg-day").value;
    const before = this.snapshot();
    State.profile = cleanProfile({ name, leagueDay: day === '' ? null : Number(day), offSeason: State.profile.offSeason });
    State.saveProfile();
    League.identify(State.profile.name);
    document.getElementById("league-dialog").close();
    this.refreshAll();
    // A table already read may hold the person's row now that the page knows the name.
    const found = this.fillFormFromScan();
    const said = [State.profile.name || 'sin nombre', State.leagueDay() === null ? 'sin día de liga' : weekdayName(State.leagueDay())].join(' · ');
    this.notify(`Tu liga: ${said}.${found ? ' Encontré tu fila en la tabla leída.' : ''}`, {
      action: { label: 'Deshacer', run: () => { this.restoreSnapshot(before); this.notify('Valores anteriores restaurados.'); } }
    });
    // The redraw may have replaced the button that opened the dialog: focus goes back to it, or to the page heading.
    const opener = this._leagueOpener && document.contains(this._leagueOpener) ? this._leagueOpener : document.getElementById("page-title");
    if (opener) opener.focus({ preventScroll: true });
  },

  // What the page knows about the person, in "Tu liga y copia de seguridad".
  renderLeagueSettings() {
    const el = document.getElementById("league-summary");
    if (!el) return;
    const day = State.leagueDay();
    const automatic = !Number.isInteger(State.profile.leagueDay);
    const dayText = day === null ? 'sin elegir' : `${weekdayName(day)}${automatic ? ' (el día de la mayoría de tus torneos)' : ''}`;
    el.textContent = `Nombre: ${State.profile.name || 'sin escribir'}. Día de la liga: ${dayText}.`;
  },

  // ─────────────────────────────────────────────────────────────
  // FUERA DE TEMPORADA: while the league is in pause the person still plays, and those tournaments count for their decks but never
  // for a season (this one, closed, or the next, not begun). The mode is State.profile.offSeason; a tournament after its season's
  // closing date is out of season too, unless the person says it counts (a choice for that day only).
  // ─────────────────────────────────────────────────────────────
  // Whether a tournament of that day goes out of season, and why: 'mode', 'closed' (its season closed before it), or ''.
  offSeasonFor(iso) {
    if (this._offChoice && this._offChoice.iso === iso) return { on: this._offChoice.on, why: 'chosen' };
    if (State.profile.offSeason) return { on: true, why: 'mode' };
    if (isIsoDate(iso)) {
      const end = State.seasonEnds[seasonOf(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)))];
      if (end && iso > end) return { on: true, why: 'closed', end };
    }
    return { on: false, why: '' };
  },

  // The mode itself (Historial's switch and the banner's button). Undoable.
  setOffSeasonMode(on) {
    if (State.profile.offSeason === on) { this.renderOffSeason(); return; }
    const before = this.snapshot();
    State.profile = cleanProfile({ ...State.profile, offSeason: on });
    State.saveProfile();
    this._offChoice = null;
    this.refreshAll();
    this.notify(on
      ? 'Modo fuera de temporada: los torneos que registres cuentan para tus mazos, no para la liga ni para ninguna temporada.'
      : 'Volviste a la temporada: los torneos que registres cuentan para la liga.', {
      action: { label: 'Deshacer', run: () => { this.restoreSnapshot(before); this.notify(on ? 'El modo fuera de temporada se quitó.' : 'Sigues fuera de temporada.'); } }
    });
  },

  // The switch in Registrar, for the tournament being written. Turning it on turns the mode on (it stays for the next tournaments);
  // turning it off turns the mode off, and on a day after its season closed it says this one counts.
  toggleLogOffSeason(input) {
    const iso = document.getElementById("log-date")?.value ?? '';
    const on = input.checked;
    this._offChoice = null;
    if (State.profile.offSeason !== on) this.setOffSeasonMode(on);
    if (this.offSeasonFor(iso).on !== on) this._offChoice = { iso, on };
    this.renderOffSeason();
    this.renderLogPreview();
    input.focus({ preventScroll: true });
  },

  // The banner on every tab, the Historial switch and the Registrar switch with what it means for the date in the form.
  renderOffSeason() {
    const mode = State.profile.offSeason === true;
    const banner = document.getElementById("offseason-banner");
    if (banner) banner.hidden = !mode;
    const toggle = document.getElementById("offseason-toggle");
    if (toggle) toggle.checked = mode;
    const input = document.getElementById("log-offseason");
    const hint = document.getElementById("log-offseason-hint");
    if (!input || !hint) return;
    const iso = document.getElementById("log-date")?.value ?? '';
    const state = this.offSeasonFor(iso);
    input.checked = state.on;
    const season = isIsoDate(iso) ? seasonOf(Number(iso.slice(0, 4)), Number(iso.slice(5, 7))) : CONFIG.CURRENT_SEASON;
    if (state.why === 'closed') hint.textContent = `La temporada ${season} cerró el ${longDate(state.end)}: este torneo cuenta para tus mazos, no para la liga. Quítalo si sí cuenta.`;
    else if (state.on) hint.textContent = 'Cuenta para tus mazos, no para la liga ni para ninguna temporada. Sigue así en los próximos torneos hasta que lo quites.';
    else hint.textContent = `Cuenta para la temporada ${season}. Márcalo cuando la liga esté en pausa: el torneo cuenta para tus mazos y nada más.`;
  },

  // ─────────────────────────────────────────────────────────────
  // CLAVE DE GEMINI: the person's own key for reading screenshots (see js/gemini.js). It is a credential, not league data:
  // unlike the rest of this file, it is never part of a snapshot and never touched by wipeAll. Borrar la clave still offers
  // "Deshacer" (it is a destructive action: without it, losing the key by mistake means pasting it in again from scratch).
  // ─────────────────────────────────────────────────────────────
  openApiKeyDialog() {
    const dialog = document.getElementById("api-key-dialog");
    const input = document.getElementById("ak-key");
    if (!dialog || !input || typeof dialog.showModal !== 'function') return;
    this._apiKeyOpener = document.activeElement;
    input.value = Gemini.key();
    document.getElementById("ak-remove").hidden = !Gemini.key();
    dialog.showModal();
  },

  saveApiKey(event) {
    event.preventDefault();
    const key = Gemini.setKey(document.getElementById("ak-key").value);
    document.getElementById("api-key-dialog").close();
    this.renderApiKeySummary();
    this.notify(key ? 'Clave de Gemini guardada en este dispositivo.' : 'No se guardó ninguna clave.');
    this.refocusApiKeyOpener();
  },

  clearApiKey() {
    const before = Gemini.key();
    Gemini.clearKey();
    document.getElementById("ak-key").value = '';
    document.getElementById("ak-remove").hidden = true;
    document.getElementById("api-key-dialog").close();
    this.renderApiKeySummary();
    this.notify('Clave de Gemini borrada de este dispositivo.', {
      action: { label: 'Deshacer', run: () => { Gemini.setKey(before); this.renderApiKeySummary(); this.notify('Clave de Gemini restaurada.'); } }
    });
    this.refocusApiKeyOpener();
  },

  // The redraw may have replaced the button that opened the dialog: focus goes back to it, or to the page heading.
  refocusApiKeyOpener() {
    const opener = this._apiKeyOpener && document.contains(this._apiKeyOpener) ? this._apiKeyOpener : document.getElementById("page-title");
    if (opener) opener.focus({ preventScroll: true });
  },

  // Whether a key is saved, in "Tu liga y copia de seguridad": never the key itself.
  renderApiKeySummary() {
    const el = document.getElementById("gemini-key-summary");
    if (el) el.textContent = Gemini.key() ? 'Clave guardada en este dispositivo.' : 'Sin clave guardada: hace falta para leer capturas con Gemini.';
  },

  // ─────────────────────────────────────────────────────────────
  // FIRST VISIT AND THE SAMPLE LEAGUE
  // ─────────────────────────────────────────────────────────────
  // Nothing is saved yet, so the Comparador says where to start. It goes away by itself with the first tournament.
  renderWelcome() {
    const el = document.getElementById("welcome");
    if (el) el.hidden = State.historic.length > 0;
  },

  // The buttons that switch the test mode on and off sit where they are about to disappear, so focus goes to the page heading.
  startDemo() {
    const toggle = document.getElementById("test-mode-toggle");
    if (!toggle || toggle.checked) return;
    toggle.checked = true;
    this.toggleTestMode();
    document.getElementById("page-title")?.focus({ preventScroll: true });
  },

  stopDemo() {
    const toggle = document.getElementById("test-mode-toggle");
    if (!toggle || !toggle.checked) return;
    toggle.checked = false;
    this.toggleTestMode();
    document.getElementById("page-title")?.focus({ preventScroll: true });
  }
});
