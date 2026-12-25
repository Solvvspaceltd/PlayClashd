/* ==========================================================================
   Clashd on the web
   Home, Leagues, Aside, Analysis and Profile, read from the same endpoints
   the phone app uses. Real values only: anything the API does not return
   shows as a dash, never as a made-up number.
   ========================================================================== */
(function () {
  'use strict';

  var API = window.CLASHD_API || '';
  var TOKEN_KEY = 'clashd.token';
  var token = null;
  try { token = localStorage.getItem(TOKEN_KEY); } catch (e) { token = null; }

  var VIEWS = ['home', 'leagues', 'aside', 'analysis', 'news', 'profile', 'admin'];
  var state = { view: 'home', mode: 'back', loading: true, error: null, d: {} };

  var C = { green: '#0E7A3C', live: '#35CE78', gold: '#E8B22E', red: '#BE3229',
            grey: '#A9BAB1', mute: '#5C6D64', turf: '#0A1F16' };

  /* ── helpers ─────────────────────────────────────────────────── */
  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function has(v) { return v !== null && v !== undefined && v !== ''; }
  function n(v, dash) { return has(v) && isFinite(Number(v)) ? Number(v) : (dash === undefined ? '—' : dash); }
  function ordinal(v) {
    if (!has(v) || !isFinite(Number(v))) return '—';
    var i = Number(v), s = ['th', 'st', 'nd', 'rd'], k = i % 100;
    return i + (s[(k - 20) % 10] || s[k] || s[0]);
  }
  function lbl(t) { return '<div class="lbl">' + esc(t) + '</div>'; }

  function sec(label, inner, extra) {
    return '<section class="sec"><div class="sec-h">' + lbl(label) +
      (extra ? '<div class="x">' + extra + '</div>' : '') + '</div>' + inner + '</section>';
  }
  function figs(items) {
    return '<div class="figs">' + items.map(function (f) {
      return '<div><div class="v num' + (f.up ? ' up' : '') + '">' + esc(f.v) +
        (f.unit ? '<small>' + esc(f.unit) + '</small>' : '') + '</div>' +
        '<div class="k lbl">' + esc(f.k) + '</div>' +
        (f.note ? '<div class="note" style="margin-top:4px">' + esc(f.note) + '</div>' : '') + '</div>';
    }).join('') + '</div>';
  }
  function table(cols, rows) {
    if (!rows) return '';
    return '<table class="tbl"><thead><tr>' + cols.map(function (c) {
      return '<th' + (c.r ? ' class="r"' : '') + (c.w ? ' style="width:' + c.w + '"' : '') + '>' + esc(c.t) + '</th>';
    }).join('') + '</tr></thead><tbody>' + rows + '</tbody></table>';
  }
  function formStrip(arr) {
    if (!arr || !arr.length) return '';
    return '<div class="form-strip">' + arr.map(function (r) {
      var k = r === 'W' ? 'w' : r === 'L' ? 'l' : 'd';
      return '<i class="' + k + '">' + esc(r) + '</i>';
    }).join('') + '</div>';
  }
  /* A sidebar block.
     One device per kind of block, never shared, because a page where every
     block is a tinted box with a coloured edge has no hierarchy at all - the
     boxes cancel each other out, and that edge-on-a-rounded-box is the single
     most recognisable shape in generated templates.

       default        bare type. No box, no tint, no rule.
       kind 'hero'    turf panel, light type. One per screen, never two.
       kind 'kit:XXX' the club shirt marks it. Only for a block about a player.

     Nothing else in the app may use these three. Statements carry a short rule
     beneath them, system notices carry a flat tint, and scores carry the dark
     slab - see app.css. */
  function inset(label, head, body, meta, kind) {
    kind = kind || '';
    var team = kind.indexOf('kit:') === 0 ? kind.slice(4) : '';
    var cls = 'inset' + (kind === 'hero' ? ' hero' : '') + (team ? ' has-kit' : '');
    return '<div class="' + cls + '">' +
      (team ? kit(team, 32) : '') +
      '<div class="inset-t">' + lbl(label) +
        (head ? '<h4>' + esc(head) + '</h4>' : '') +
        (body ? '<p>' + esc(body) + '</p>' : '') +
        (meta ? '<div class="meta">' + esc(meta) + '</div>' : '') +
      '</div></div>';
  }

  function chart(items, avg) {
    if (!items.length) return '';
    var vals = items.map(function (x) { return Number(x.v) || 0; });
    var max = Math.max.apply(null, vals.concat([Number(avg) || 0, 1]));
    var cols = items.map(function (x) {
      var pc = (Number(x.v) || 0) / max * 86;
      var cls = x.hi ? ' hi' : x.lo ? ' lo' : '';
      return '<div class="c"><div class="v" style="bottom:calc(' + pc.toFixed(1) + '% + 5px)">' + n(x.v) + '</div>' +
        '<i class="' + cls.trim() + '" style="height:' + pc.toFixed(1) + '%"></i></div>';
    }).join('');
    // The average used to be labelled on the line itself at left:0, over the
    // top of the first column's value - so a bar sitting near the average had
    // its number half hidden behind the word AVERAGE. The line stays; its
    // reading moves to a key above the plot, where nothing can collide.
    var line = has(avg) ? '<div class="avg" style="bottom:' +
      ((Number(avg) / max) * 86).toFixed(1) + '%"></div>' : '';
    var key = has(avg) ? '<div class="chart-key"><i></i>Average ' + n(avg) + '</div>' : '';
    return key + '<div class="chart">' + line + '<div class="cols">' + cols + '</div></div>' +
      '<div class="xax">' + items.map(function (x) { return '<span>' + esc(x.k) + '</span>'; }).join('') + '</div>';
  }
  function bandFigs(items) {
    return '<div class="band-figs">' + items.map(function (f) {
      return '<div><div class="v">' + esc(f.v) + (f.unit ? '<small>' + esc(f.unit) + '</small>' : '') +
        '</div><div class="k">' + esc(f.k) + '</div></div>';
    }).join('') + '</div>';
  }
  // One source for the deadline, so the clock and the tick never disagree.
  // Order matters: the boot call first, the plan second (Analysis only), and
  // the page constant last - it is a build-time fallback and goes stale.
  function nextDeadline() {
    var raw = (state.d.summary || {}).deadline ||
              (state.d.plan || {}).deadline || window.CLASHD_DEADLINE;
    if (!raw) return null;
    var ms = new Date(raw).getTime();
    if (!isFinite(ms) || ms - Date.now() <= 0) return null;
    return ms;
  }
  function clock() {
    // No future deadline means no clock. A row of zeros reads as a broken app,
    // and that is the first thing a new user would see.
    if (nextDeadline() === null) return '';
    return '<div class="clock">' +
      '<div class="seg"><div class="k">Days</div><div class="v" id="cDays">—</div></div>' +
      '<div class="seg"><div class="k">Hrs</div><div class="v" id="cHrs">—</div></div>' +
      '<div class="seg"><div class="k">Min</div><div class="v" id="cMin">—</div></div>' +
      '<div class="until"><div class="k">Until</div><div class="v">Deadline</div></div></div>';
  }
  function bandTop(eyebrow, title, strap, withClock) {
    return '<div class="band-top"><div style="min-width:0">' + lbl(eyebrow) +
      (title ? '<h1>' + esc(title) + '</h1>' : '') +
      (strap ? '<div class="strap">' + esc(strap) + '</div>' : '') + '</div>' +
      (withClock ? clock() : '') + '</div>';
  }
  function empty(msg) { return sec('Nothing yet', '<p>' + esc(msg) + '</p>'); }

  /* ── what this account may see, and how that is shown ──────────────
     The server reports source PREVIEW while Analysis is free for everyone.
     That is not the same as having paid, so the padlock is shown either way
     — people learn what is paid before it costs anything, and on the day the
     preview ends nothing on screen changes. */
  function ent() { return state.d.billing || {}; }
  function paying() { var e = ent(); return !!e.pro && e.source !== 'PREVIEW'; }
  function preview() { return ent().source === 'PREVIEW'; }

  function lockBadge(text) {
    return '<span class="lock-badge"><i></i>' + esc(text || 'Clashd Analysis') + '</span>';
  }

  /** Blurred behind glass: the shape is visible, the numbers are not. */
  function veil(inner, head, body) {
    return '<div class="veil"><div class="veil-inner">' + inner + '</div>' +
      '<div class="veil-over">' + lockBadge('Clashd Analysis') +
      '<h4>' + esc(head) + '</h4>' +
      (body ? '<p>' + esc(body) + '</p>' : '') +
      '<p class="tiny">Subscribe in the Clashd app to unlock.</p></div></div>';
  }

  /** The strip at the top of Analysis. Nothing at all once somebody pays. */
  function sell() {
    if (paying()) return '';
    var e = ent();
    var plans = e.plans || [];
    var monthly = plans.filter(function (p) { return p.period === 'month'; })[0];
    var yearly = plans.filter(function (p) { return p.period === 'year'; })[0];

    if (preview()) {
      return '<div class="sell"><div class="row" style="margin-top:0">' +
        lockBadge('Clashd Analysis') +
        '<div class="note" style="margin:0">Everything below is paid from launch. ' +
        'It is open to everyone while Clashd is in preview, so have a proper look at it.</div>' +
        '</div></div>';
    }
    return '<div class="sell">' + lockBadge('Clashd Analysis') +
      '<h3>Every other tool ranks you against ten million strangers.</h3>' +
      '<p>Clashd holds your division\u2019s data, so it answers the only question that decides ' +
      'your week: what do they have that you do not?</p>' +
      '<div class="row">' +
      (monthly ? '<div class="price">' + esc(monthly.price) + '<small>/month</small></div>' : '') +
      (yearly ? '<div class="price">' + esc(yearly.price) + '<small>/year</small></div>' : '') +
      '<div class="note">Subscribe in the Clashd app. Your subscription follows your account here.</div>' +
      '</div></div>';
  }

  /** How many of a sample hold him, drawn rather than written. */
  function pips(on, total, warn) {
    var cap = Math.min(total, 30), lit = Math.round(on / Math.max(1, total) * cap);
    var out = '<span class="pips' + (warn ? ' warn' : '') + '">';
    for (var i = 0; i < cap; i++) out += '<i class="' + (i < lit ? 'on' : '') + '"></i>';
    return out + '</span>';
  }

  /* ── kits ────────────────────────────────────────────────────────
     Ported from the app so a shirt looks the same on both. Club colours are
     not licensable, which is what makes this the legal way to give a list of
     names some football in it. { c: primary, t: text on primary, r: stripe } */
  var CLUB_COLOURS = {
    ARS:{c:'#EF0107',t:'#fff',r:'#FFFFFF'}, AVL:{c:'#95BFE5',t:'#4A0E2E',r:'#670E36'},
    BOU:{c:'#DA291C',t:'#fff',r:'#000000'}, BRE:{c:'#E30613',t:'#fff',r:'#FFFFFF'},
    BHA:{c:'#0057B8',t:'#fff',r:'#FFFFFF'}, BUR:{c:'#6C1D45',t:'#fff',r:'#99D6EA'},
    CHE:{c:'#034694',t:'#fff',r:'#FFFFFF'}, CRY:{c:'#1B458F',t:'#fff',r:'#C4122E'},
    EVE:{c:'#003399',t:'#fff',r:'#FFFFFF'}, FUL:{c:'#000000',t:'#fff',r:'#FFFFFF'},
    IPS:{c:'#0000FF',t:'#fff',r:'#FFFFFF'}, LEE:{c:'#FFCD00',t:'#1D428A',r:'#1D428A'},
    LEI:{c:'#003090',t:'#fff',r:'#FDBE11'}, LIV:{c:'#C8102E',t:'#fff',r:'#FFFFFF'},
    MCI:{c:'#6CABDD',t:'#1C2C5B',r:'#FFFFFF'}, MUN:{c:'#DA291C',t:'#fff',r:'#FFFFFF'},
    NEW:{c:'#241F20',t:'#fff',r:'#FFFFFF'}, NFO:{c:'#DD0000',t:'#fff',r:'#FFFFFF'},
    SOU:{c:'#D71920',t:'#fff',r:'#FFFFFF'}, SUN:{c:'#EB172B',t:'#fff',r:'#FFFFFF'},
    TOT:{c:'#132257',t:'#fff',r:'#FFFFFF'}, WHU:{c:'#7A263A',t:'#fff',r:'#7ACFEC'},
    WOL:{c:'#FDB913',t:'#231F20',r:'#231F20'}
  };
  function kit(team, size) {
    var cc = CLUB_COLOURS[String(team || '').toUpperCase()] || { c: '#0A5F2E', t: '#fff', r: '#fff' };
    var w = size || 26, h = Math.round(w * 1.09);
    return '<svg class="kit" width="' + w + '" height="' + h + '" viewBox="0 0 44 48" aria-hidden="true">' +
      '<path d="M16 4 L9 7 L2 14 L8 21 L13 17 L13 45 L31 45 L31 17 L36 21 L42 14 L35 7 L28 4 C26 9 18 9 16 4 Z" fill="' + cc.c + '"/>' +
      '<path d="M18 8 L18 45 L26 45 L26 8 Z" fill="' + (cc.r || cc.t) + '"/></svg>';
  }

  /* A player, the way the app lists one: kit, name, then the small print.
     One helper so every list on the site identifies a player the same way. */
  function who(name, sub, team) {
    return '<span class="who">' + kit(team, 24) +
      '<span class="who-t"><span class="nm">' + esc(name) + '</span>' +
      (sub ? '<span class="sub">' + sub + '</span>' : '') + '</span></span>';
  }

  /* ── api ─────────────────────────────────────────────────────── */
  function api(path, opts) {
    opts = opts || {};
    if (!API) return Promise.reject(new Error('This site is not connected to the Clashd server yet.'));
    var headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    var ctl = new AbortController();
    var timer = setTimeout(function () { ctl.abort(); }, 20000);
    return fetch(API + path, {
      method: opts.method || 'GET', headers: headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined, signal: ctl.signal
    }).then(function (r) {
      clearTimeout(timer);
      return r.text().then(function (t) {
        var body = null;
        try { body = t ? JSON.parse(t) : null; } catch (e) { body = null; }
        if (!r.ok) {
          var err = new Error((body && (body.error || body.message)) || ('Request failed (' + r.status + ')'));
          err.status = r.status; throw err;
        }
        return body;
      });
    });
  }
  function soft(path) { return api(path).catch(function () { return null; }); }

  /* ── sign in ─────────────────────────────────────────────────── */
  function showError(msg) { var b = $('loginErr'); b.textContent = msg; b.classList.remove('hide'); }

  $('loginForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var btn = $('loginBtn'), email = $('email').value.trim(), password = $('password').value;
    $('loginErr').classList.add('hide');
    if (!email || !password) { showError('Enter your email and password.'); return; }
    btn.disabled = true; btn.textContent = 'Signing in';
    api('/api/auth/login', { method: 'POST', body: { email: email, password: password } })
      .then(function (res) {
        var t = res && (res.token || res.accessToken || (res.data && res.data.token));
        if (!t) throw new Error('Signed in, but no session was returned.');
        token = t;
        try { localStorage.setItem(TOKEN_KEY, t); } catch (err) {}
        start();
      })
      .catch(function (err) {
        btn.disabled = false; btn.textContent = 'Sign in';
        showError(err && err.status === 401 ? 'That email and password did not match.'
          : (err && err.message) || 'Could not sign in.');
      });
  });

  $('signout').addEventListener('click', function () {
    token = null;
    try { localStorage.removeItem(TOKEN_KEY); } catch (e) {}
    state.d = {};
    $('shell').classList.add('hide');
    $('signin').classList.remove('hide');
    document.title = 'Clashd — sign in';
    var b = $('loginBtn'); b.disabled = false; b.textContent = 'Sign in';
  });

  $('menuBtn').addEventListener('click', function () { $('shell').classList.toggle('open'); });
  $('scrim').addEventListener('click', function () { $('shell').classList.remove('open'); });

  /* ── load ────────────────────────────────────────────────────── */
  function start() {
    $('signin').classList.add('hide');
    $('shell').classList.remove('hide');
    document.title = 'Clashd';
    state.loading = true; state.error = null;
    render();
    Promise.all([
      api('/api/auth/me'),
      soft('/api/summary'), soft('/api/leagues'),
      soft('/api/analysis'), soft('/api/analysis/plan'), soft('/api/notifications'),
      soft('/api/analysis/differentials'), soft('/api/billing/me'), soft('/api/news')
    ]).then(function (r) {
      state.d = { me: r[0], summary: r[1], leagues: r[2], analysis: r[3], plan: r[4], notes: r[5],
                  pack: r[6], billing: r[7], news: r[8] };
      state.loading = false;
      if (state.view === 'analysis' && state.d.analysis && state.d.analysis.defaultMode === 'plan') state.mode = 'ahead';
      render();
      // Admin data is fetched after the first paint, and only for admins, so a
      // player's sign-in never waits on endpoints they cannot use anyway.
      loadDivision();
      if (isAdmin()) {
        soft('/api/admin/stats').then(function (st) {
          if (st) { state.d.adminStats = st; if (state.view === 'admin') render(); else render(); }
        });
        if (state.view === 'admin') loadAdminUsers();
      }
    }).catch(function (err) {
      if (err && err.status === 401) {
        token = null;
        try { localStorage.removeItem(TOKEN_KEY); } catch (e) {}
        $('shell').classList.add('hide'); $('signin').classList.remove('hide');
        showError('Your session has expired. Sign in again.');
        return;
      }
      state.loading = false;
      state.error = (err && err.message) || 'Could not reach the Clashd server.';
      render();
    });
  }

  /* ── first run ────────────────────────────── */
  /* Everybody who joins before the first deadline lands here: no fixture, no
     score, no form. The stats version of Home shows them a nought, a dash and
     "the best anyone managed this week was 0", which reads as a broken app.
     This is the screen instead, and at launch it is the one nearly everyone
     sees first, so it carries the explanation the app otherwise never gives. */

  /* The tiers are NOT fixed. Under ELITE_MIN_MEMBERS (20) the backend runs a
     league without an Elite tier and the names shift up, so a small league is
     Premier / Championship. New entries are placed in the LOWEST tier, and the
     number who move is a fifth of the division (at least one, at most a third)
     - not a fixed two. Everything here is read from the API where it exists,
     and stated as the rule where it does not, so this screen never promises a
     tier that will not appear or a cut line that does not apply. */
  function pyramid() {
    var d = state.d.division || {};
    var tables = d.tables || [];
    var elite = (d.division || {}).eliteMinMembers || 20;

    /* Live tiers if the division has been drawn; otherwise the shape a league
       of this size actually runs: Premier over Championship, Elite closed. */
    var tiers = tables.length
      ? tables.map(function (x) { return { name: x.name, mine: !!x.isMine, size: (x.standings || []).length }; })
      : [{ name: 'Premier', mine: false, size: 0 }, { name: 'Championship', mine: false, size: 0 }];

    var lowest = tiers.length - 1;
    var rows = tiers.map(function (x, i) {
      var here = tables.length ? x.mine : i === lowest;
      var note = i === 0 ? 'The top of the pyramid'
        : i === lowest ? 'New managers are placed here'
        : 'Up one way, down the other';
      return '<div class="pyr-row' + (here ? ' on' : '') + '">' +
        '<div class="pyr-bar" style="width:' + (46 + i * 27) + '%">' +
          '<b>' + esc(x.name) + '</b>' +
          (x.size ? '<u>' + x.size + ' managers</u>' : (here ? '<u>You start here</u>' : '')) +
        '</div><div class="pyr-note">' + esc(note) + '</div></div>';
    }).join('');

    return '<div class="pyr">' + rows +
      '<div class="pyr-legend">' +
        '<span class="up">A fifth of your division goes up</span>' +
        '<span class="dn">A fifth goes down</span>' +
        '<span class="ev">An Elite tier opens at ' + elite + ' managers</span>' +
      '</div></div>';
  }

  function steps() {
    var rows = [
      ['Your division is drawn',
       'At the deadline everyone entered is sorted into divisions of around ten. You are placed ' +
       'with managers who joined around the same time, not against the whole platform.'],
      ['One opponent a week',
       'Your FPL score for the gameweek is your score here. Beat your opponent and you take three ' +
       'points, draw and you take one. Hits come off, so a minus eight is a minus eight.'],
      ['A cycle ends, then you move',
       'A cycle runs until every division has played out its fixtures. The top of the table then ' +
       'goes up a division and the bottom goes down, the draw is made again, and it starts over.']
    ];
    return '<ol class="steps">' + rows.map(function (r) {
      return '<li><h4>' + esc(r[0]) + '</h4><p>' + esc(r[1]) + '</p></li>';
    }).join('') + '</ol>';
  }

  function viewFirstRun() {
    var s = state.d.summary || {}, me = state.d.me || {};
    var gw = n(s.currentGameweek, null);
    var band = bandTop('Clashd', s.team || me.displayName || 'Your team',
      gw ? 'Your first division is drawn at the Gameweek ' + gw + ' deadline.'
         : 'Your first division is drawn at the next deadline.', true);

    var body = sec('How a season runs',
      '<div class="fr">' +
        '<div class="fr-pyr">' + pyramid() + '</div>' +
        '<div class="fr-steps">' + steps() + '</div>' +
      '</div>');

    /* The one thing that can actually be wrong before kick-off, so it is the
       only call to action on the page. */
    if (s.linked === false) {
      body += sec('Before the deadline',
        inset('Link your FPL team', 'Your squad is not connected yet',
          'Clashd reads your score straight from FPL, so nothing happens until your team is linked. ' +
          'Open Profile and search for your team name.', '', 'hero'));
    }

    var all = state.d.leagues || [];
    if (all.length) body += sec('You are entered in', all.map(leagueRow).join(''));

    return { band: band, body: body, title: 'Home' };
  }

  /* ── home ────────────────────────────────────────────────────── */
  function viewHome() {
    var s = state.d.summary || {}, p = state.d.plan || {}, a = state.d.analysis || {};
    var f = s.nextFixture || {}, m = p.match || {};

    // Nothing has happened yet: no opponent, and not a single gameweek scored.
    // Showing the stats layout here means a nought and a dash, so send them to
    // the screen that explains the competition instead.
    if (!f.opponent && !(s.pointsSeries || []).length) return viewFirstRun();

    var hits = n(s.hits, 0);

    /* the band is the fixture */
    var band;
    if (f.opponent) {
      var live = f.live && (has(f.myScore) || has(f.opponentScore));
      var mine = live ? n(f.myScore) : n(m.me);
      var thrs = live ? n(f.opponentScore) : n(m.them);
      var unit = live ? 'Live' : (has(m.me) ? 'Forecast' : 'Not started');

      band = bandTop('Gameweek ' + n(f.gameweek) + (f.division ? ' · ' + f.division + ' division' : ''), '', '', true) +
        '<div class="md">' +
          '<div class="side"><div class="t">' + esc(s.team || 'Your team') + '</div>' +
            '<div class="sc">' + mine + '</div>' +
            '<div class="u">' + esc(unit) + '</div>' + formStrip(s.form) + '</div>' +
          '<div class="vs' + (live ? ' live' : '') + '">' + (live ? 'Live' : 'versus') + '</div>' +
          '<div class="side away"><div class="t">' + esc(f.opponent) + '</div>' +
            '<div class="sc">' + thrs + '</div>' +
            '<div class="u">' + esc(unit) + '</div>' + formStrip(f.opponentForm) + '</div>' +
        '</div>';

      if (has(m.winChance)) {
        var w = Math.max(0, Math.min(100, Number(m.winChance)));
        band += '<div class="odds"><div class="tr">' +
          '<i class="mine" style="width:' + w + '%"></i><i class="theirs" style="width:' + (100 - w) + '%"></i></div>' +
          '<div class="cap"><span><b>' + w + '%</b>you win</span>' +
          '<span><b>' + (100 - w) + '%</b>' + esc(f.opponent) + '</span></div></div>';
      }
    } else {
      band = bandTop('Clashd', s.team || 'Your team',
        'Your next fixture appears when the division is drawn.', true);
    }

    /* the sheet */
    /* Two figures, not four. Season total and the week's high are context, so
       they belong in the sentence underneath rather than competing for the eye. */
    var move = has(s.rankMove) && s.rankMove !== 0
      ? (s.rankMove > 0 ? 'up ' + s.rankMove + ' this week' : 'down ' + Math.abs(s.rankMove) + ' this week')
      : 'across every manager';
    var context = has(s.seasonPoints)
      ? n(s.seasonPoints) + ' points for the season' +
        (has(s.gameweekHigh)
          ? ', and the best anyone on Clashd managed this week was ' + n(s.gameweekHigh) + '.'
          : '.')
      : '';

    var body = sec('This week', figs([
      { v: n(s.gameweekPoints), k: 'Gameweek ' + n(s.currentGameweek),
        note: hits ? 'Net, after a ' + hits + ' point hit' : 'Net score' },
      { v: ordinal(s.platformRank), k: 'On Clashd',
        up: has(s.rankMove) && s.rankMove > 0, note: move }
    ]) + (context ? '<p class="note">' + esc(context) + '</p>' : ''));

    var series = s.pointsSeries || [];
    if (series.length) {
      var best = (s.bestGw || {}).gameweek, worst = (s.worstGw || {}).gameweek;
      var avg = Number(s.avgPoints) || 0;
      body += sec('Your season, gameweek by gameweek',
        chart(series.map(function (x) {
          return { v: x.points, k: 'GW' + x.gameweek, hi: x.gameweek === best, lo: x.points < avg };
        }), s.avgPoints),
        'Best ' + n((s.bestGw || {}).points) + ' in GW' + n(best) +
        ' · worst ' + n((s.worstGw || {}).points) + ' in GW' + n(worst));
    }

    if (p.ready && m.verdict) {
      var side = '';
      /* The captain is the first column of the strip below. Showing him as an
         inset here as well put the same player on the screen twice, with the
         same shirt, a few centimetres apart. The strip keeps him. */
      if (a.stakes && a.stakes.message) {
        side += '<div style="margin-top:14px">' +
          inset('What is at stake', a.stakes.division || '', a.stakes.message) + '</div>';
      }
      /* The duel leads, because it is the sentence. m.verdict says the same
         thing in words and is dropped here rather than printed beside its own
         picture; m.detail stays, because what happens to the match if the
         duel goes the wrong way is the one thing the shirts cannot show. */
      var du = duel(m);
      body += sec('Gameweek ' + n(p.gameweek) + ', what the forecast says',
        (du || '<h3>' + esc(m.verdict) + '</h3>') +
        '<div class="two" style="margin-top:22px"><div>' +
          (m.detail ? '<p class="du-d">' + esc(m.detail) + '</p>' : '') +
          (m.sharedCount ? '<p class="tiny" style="margin-top:12px">You both own ' + n(m.sharedCount) +
            ' players worth ' + n(m.sharedXp) + ' forecast points, which cancel out.</p>' : '') +
        '</div><div>' + side + '</div></div>' +
        gameweekStrip(p));
    }

    var mine2 = s.leagues || [];
    if (mine2.length) {
      body += sec('Your competitions', mine2.slice(0, 6).map(leagueRow).join(''),
        mine2.length > 6 ? '<a href="#/leagues">All ' + mine2.length + '</a>' : '');
    }

    return { band: band, body: body, title: 'Home' };
  }

  /* ── the gameweek, in shirts ──────────────────────────────────────
     A manager does not read "it comes down to the forwards: Evanilson
     against Calvert-Lewin" and picture anything. Two shirts facing each
     other with a v between them IS the sentence, and it reads in the time
     it takes to glance. The prose stays only where it says something the
     picture cannot - what happens to the match if the duel goes the wrong
     way. The server already pairs duels by position (see buildMatch), so
     the screen never invents a forward-against-defender match-up. */

  var POS_WORD = { 1: 'Goalkeepers', 2: 'Defenders', 3: 'Midfielders', 4: 'Forwards' };

  function duelSide(x, mine) {
    if (!x) {
      return '<div class="du-s' + (mine ? ' me' : '') + ' empty">' +
        '<div class="du-k"></div><div class="du-n">Nobody</div>' +
        '<div class="du-f">No player of their own here</div></div>';
    }
    return '<div class="du-s' + (mine ? ' me' : '') + '">' +
      '<div class="du-k">' + kit(x.team, 62) +
        (x.captain ? '<span class="du-c">C</span>' : '') + '</div>' +
      '<div class="du-n">' + esc(x.name) + '</div>' +
      '<div class="du-f">' + esc(x.fixture || '') + '</div>' +
      '<div class="du-x">' + n(x.xp) + '</div></div>';
  }

  function duel(m) {
    var d = (m.duels || [])[0];
    if (!d || (!d[0] && !d[1])) return '';
    var pos = (d[0] || d[1] || {}).pos;
    return '<div class="duel">' +
      '<div class="du-h">' + esc(POS_WORD[pos] || 'The duel') + '</div>' +
      '<div class="du-r">' + duelSide(d[0], true) +
        '<div class="du-v">v</div>' + duelSide(d[1], false) + '</div></div>';
  }

  /* One player, named by his shirt rather than by a sentence. Used for every
     small module on Home so they read as one family. */
  function pick(team, name, note, figure, tone) {
    return '<div class="pk">' + kit(team, 34) +
      '<div class="pk-t"><div class="pk-n">' + esc(name) + '</div>' +
      (note ? '<div class="pk-s">' + esc(note) + '</div>' : '') + '</div>' +
      (has(figure) ? '<div class="pk-x' + (tone ? ' ' + tone : '') + '">' + esc(figure) + '</div>' : '') +
      '</div>';
  }

  function gameweekStrip(p) {
    var cols = [];
    var c = p.captain || {};

    if (c.pick && c.pick.name) {
      cols.push(['Top pick', pick(c.pick.team, c.pick.name,
        c.pick.fixture || 'Captain', n(c.pick.xp), 'good') +
        ((c.pick.why || c.reason)
          ? '<p class="gs-w">' + esc(c.pick.why || c.reason) + '</p>' : '')]);
    }

    var mv = (p.transfers || {}).best;
    if (mv && mv.out && mv.in) {
      cols.push([(p.transfers.hitLabel || 'The move'),
        '<div class="swap">' +
          '<div class="sw-s out">' + kit(mv.out.team, 30) +
            '<div class="sw-n">' + esc(mv.out.name) + '</div></div>' +
          '<div class="sw-a"></div>' +
          '<div class="sw-s in">' + kit(mv.in.team, 30) +
            '<div class="sw-n">' + esc(mv.in.name) + '</div></div>' +
        '</div>']);
    }

    var run = ((p.squad || {}).fixtureRun || {}).hardest || [];
    if (run.length) {
      cols.push(['Hardest runs', run.slice(0, 3).map(function (x) {
        return pick(x.team, x.name, '', Number(x.avg).toFixed(1), 'hard');
      }).join('')]);
    }

    if (!cols.length) return '';
    return '<div class="gstrip">' + cols.map(function (col) {
      return '<div class="gs-c">' + lbl(col[0]) + col[1] + '</div>';
    }).join('') + '</div>';
  }

  /**
   * One competition. "1st of 9" is a single fact so it is a single object, and
   * the score carries the name of its own unit — captain points and green
   * arrows sharing a column headed "Points" is what made this page unreadable.
   */
  /* Twenty-three competitions in one flat list is a spreadsheet. Split by
     how the manager is actually doing, so the page answers "where am I
     winning" before it answers "what am I in". The runs are ordered best
     first, which is also the order somebody reads them in. */
  function standingGroups(rows) {
    var g = { lead: [], good: [], mid: [], bad: [] };
    rows.forEach(function (l) {
      var place = has(l.tablePosition) ? l.tablePosition : l.position;
      var of = has(l.tableTotal) ? l.tableTotal : l.total;
      if (!has(place) || !has(of) || Number(of) < 2) { g.mid.push(l); return; }
      var r = Number(place) / Number(of);
      if (Number(place) === 1) g.lead.push(l);
      else if (r <= 0.34) g.good.push(l);
      else if (r >= 0.75) g.bad.push(l);
      else g.mid.push(l);
    });
    var out = '';
    [['lead', 'Leading'], ['good', 'In the places'],
     ['mid', 'Mid table'], ['bad', 'Work to do']].forEach(function (pair) {
      var set = g[pair[0]];
      if (!set.length) return;
      out += '<div class="grp"><div class="grp-h">' + esc(pair[1]) +
        '<span>' + set.length + '</span></div>' +
        set.map(leagueRow).join('') + '</div>';
    });
    return out;
  }

  function leagueRow(l) {
    var place = has(l.tablePosition) ? l.tablePosition : l.position;
    var of = has(l.tableTotal) ? l.tableTotal : l.total;
    var delta = has(l.rankDelta) && l.rankDelta !== 0
      ? '<span class="dl ' + (l.rankDelta > 0 ? 'up' : 'dn') + '">' +
        (l.rankDelta > 0 ? '+' : '\u2212') + Math.abs(l.rankDelta) + '</span>' : '';
    var usesTable = has(l.tablePosition);
    var pts = usesTable ? l.leaguePoints : l.points;
    var unit = usesTable ? 'league points' : unitFor(l, pts);
    // This week's head-to-head in THIS competition. The backend works it out
    // per league in two bulk queries and sends it on every summary; the web
    // app has never drawn it, so the one thing a manager opens the page to see
    // was the one thing missing.
    var fx = l.fixture, board = '';
    if (fx && fx.opponent) {
      var live = fx.live && (has(fx.myScore) || has(fx.opponentScore));
      board = '<div class="board' + (live ? ' live' : '') + '">' +
        '<span class="t">' + esc(fx.opponent === 'Bye' ? 'Bye week' : fx.opponent) + '</span>' +
        (live
          ? '<span class="sc">' + n(fx.myScore, 0) + '</span>' +
            '<span class="v">v</span>' +
            '<span class="sc them">' + n(fx.opponentScore, 0) + '</span>'
          : '<span class="gw">GW' + n(fx.gameweek) + '</span>') +
      '</div>';
    }

    /* A rank rail, not just "3rd of 12".
       Third of twelve and third of three read almost identically in a list,
       and one of them is last. The rail is a track the width of the field
       with a marker at your place on it, so being last in a three-man
       competition looks like being last. */
    var rail = '';
    if (has(place) && has(of) && Number(of) > 1) {
      var pc = ((Number(place) - 1) / (Number(of) - 1)) * 100;
      var band = Number(place) === 1 ? 'gold'
        : (Number(place) / Number(of) <= 0.34 ? 'good'
        : (Number(place) / Number(of) >= 0.75 ? 'bad' : ''));
      rail = '<div class="rail-t ' + band + '"><i style="left:' + pc.toFixed(1) + '%"></i></div>';
    }

    return '<div class="lg' + (board ? ' has-board' : '') + '">' +
      '<div class="place' + (Number(place) === 1 ? ' lead' : '') + '">' + ordinal(place) +
      '<small>of ' + n(of) + '</small>' + delta + '</div>' +
      '<div class="nm">' + esc(l.name) +
      (l.division ? '<em>' + esc(l.division) + ' division</em>' : '') + rail + '</div>' +
      board +
      '<div class="score"><b>' + n(pts) + '</b><span>' + esc(unit) + '</span></div>' +
      '</div>';
  }

  /** What this competition actually counts. The API names it; fall back by format. */
  function unitFor(l, v) {
    if (l.scoreLabel) {
      var s = String(l.scoreLabel).toLowerCase();
      if (s === 'green arrows' && Math.abs(Number(v)) === 1) return 'green arrow';
      return s;
    }
    switch (l.format) {
      case 'CAPTAIN_POINTS': return 'captain points';
      case 'NO_HITS':        return 'after hits';
      case 'RANK_CLIMB':     return Math.abs(Number(v)) === 1 ? 'green arrow' : 'green arrows';
      case 'TRANSFER_NET':   return 'net on transfers';
      case 'SEVEN_ASIDE':
      case 'FIVE_ASIDE':     return 'aside points';
      case 'GOLDEN_GLOVE':   return 'keeper points';
      case 'PARKED_BUS':     return 'defender points';
      case 'MIDFIELD_MASTER':return 'midfield points';
      case 'ELECTRIC_ATTACKER': return 'forward points';
      default:               return 'season points';
    }
  }

  /**
   * How to report ownership across a list.
   *
   * Repeating the same fraction down eleven rows is texture. But one outlier
   * should not force it back onto every row either — so the common case is
   * stated once in words and only the exceptions are marked. Below that, the
   * numbers vary enough to be worth reading and they all go back on.
   */
  function ownRule(counts, of) {
    var tally = {};
    counts.forEach(function (c) { tally[c] = (tally[c] || 0) + 1; });
    var modal = Object.keys(tally).sort(function (a, b) { return tally[b] - tally[a]; })[0];
    var share = tally[modal] / counts.length;
    var m = Number(modal);
    if (share < 0.6) return { perRow: true, said: '' };
    return {
      perRow: false,
      modal: m,
      said: m === 0
        ? 'None of the ' + of + ' own any of these.'
        : m + ' of the ' + of + ' own each of these.',
    };
  }

  /** A shortlist drawn against its own best, so the spread is visible. */
  function shortlist(rows, val, label, meta, kind) {
    var top = Math.max.apply(null, rows.map(val).concat([1]));
    return rows.map(function (x, i) {
      var v = val(x);
      return '<div class="sl' + (i === 0 ? ' best' : '') + (kind === 'warn' ? ' warn' : '') + '">' +
        '<div class="r1">' + (x.team ? kit(x.team, 20) : '') +
        '<span class="nm">' + esc(x.name) + '</span>' +
        '<span class="meta">' + meta(x) + '</span>' +
        '<span class="val">' + (Math.round(v * 10) / 10) + '</span></div>' +
        '<div class="track"><i style="width:' + Math.max(3, v / top * 100).toFixed(0) + '%"></i></div>' +
        '</div>';
    }).join('') + (label ? '<div class="scale-note">' + esc(label) + '</div>' : '');
  }

  /* ── leagues ─────────────────────────────────────────────────── */
  /* ── the division table ──────────────────────────────────────────
     The one screen the web app was missing. A league row tells you where you
     finished; this tells you who you are playing and what the next result
     does to you, which is the only reason anyone opens a table at all. */
  function divisionTiers(d) {
    var tables = d.tables || [];
    if (tables.length < 2) return '';
    var sel = state.tier;
    var out = '<div class="tiers">';
    if (d.division && d.division.eliteMinMembers && !tables.some(function (x) { return /elite/i.test(x.name); })) {
      out += '<button class="tier locked" type="button" disabled>Elite' +
             '<em>Opens at ' + n(d.division.eliteMinMembers) + ' managers</em></button>';
    }
    tables.forEach(function (x) {
      var on = sel ? x.id === sel : x.isMine;
      out += '<button class="tier' + (on ? ' on' : '') + '" type="button" data-tier="' + esc(x.id) + '">' +
             esc(x.name) + '<em>' + n((x.standings || []).length) +
             (x.isMine ? ' \u00b7 you' : '') + '</em></button>';
    });
    return out + '</div>';
  }

  function divisionTable(d) {
    var tables = d.tables || [];
    var t = null;
    if (state.tier) t = tables.filter(function (x) { return x.id === state.tier; })[0];
    if (!t) t = tables.filter(function (x) { return x.isMine; })[0] || tables[0];
    if (!t) return '';

    var rows = t.standings || [];
    var tierNums = tables.map(function (x) { return x.tier; });
    var isTop = t.tier === Math.min.apply(null, tierNums);
    var isBottom = t.tier === Math.max.apply(null, tierNums);
    var up = has(t.promotionPlaces) ? Number(t.promotionPlaces) : 2;
    var down = has(t.relegationPlaces) ? Number(t.relegationPlaces) : 2;
    var upAt = isTop ? 0 : up;
    var downAt = isBottom ? -1 : rows.length - down;

    var head = '<div class="dt-head"><i>#</i><b>Manager</b>' +
      '<u>P</u><u>W</u><u>D</u><u>L</u><s>FPL</s><em>Pts</em></div>';

    var body = '';
    rows.forEach(function (r, i) {
      if (upAt && i === upAt) body += '<div class="cut up"><span>Promotion</span></div>';
      if (downAt > 0 && i === downAt) body += '<div class="cut dn"><span>Relegation</span></div>';
      var zone = (upAt && i < upAt) ? ' z-up' : (downAt > 0 && i >= downAt) ? ' z-dn' : '';
      var mine = (r.mine || r.entryId === d.myEntryId) ? ' me' : '';
      body += '<div class="dt-row' + zone + mine + '">' +
        '<i>' + n(r.position, i + 1) + '</i>' +
        '<b>' + esc(r.team || r.name) + (r.team && r.name ? '<em>' + esc(r.name) + '</em>' : '') + '</b>' +
        '<u>' + n(r.played, 0) + '</u><u>' + n(r.won, 0) + '</u>' +
        '<u>' + n(r.drawn, 0) + '</u><u>' + n(r.lost, 0) + '</u>' +
        '<s>' + n(r.totalPoints, 0) + '</s>' +
        '<em>' + n(r.leaguePoints, 0) + '</em></div>';
    });

    var note = 'Pts is league points, three for a win and one for a draw. ' +
      'Level on those is split by FPL points scored, which is the FPL column.';

    return divisionTiers(d) +
      '<div class="dt">' + head + body + '</div>' +
      '<p class="dt-note">' + note + '</p>';
  }

  function viewLeagues() {
    var s = state.d.summary || {}, all = state.d.leagues || [], a = state.d.analysis || {};
    var mine = s.leagues || [];
    if (!mine.length && !all.length) {
      return { band: bandTop('Leagues', 'No competitions yet', 'Join your first competition in the app.', true),
               body: '', title: 'Leagues' };
    }

    var st = a.stakes || {};
    var band = bandTop('Clashd Premier League', st.division ? st.division + ' division' : 'Your competitions',
      st.message || '', true);
    band += bandFigs([
      { v: ordinal(st.position), k: 'Your position' },
      { v: n(st.total), k: 'Managers in division' },
      { v: mine.length, k: 'Competitions entered' },
      { v: n(s.seasonPoints), k: 'Season points' }
    ]);

    var own = mine.filter(function (l) { return !l.imported; });
    var imported = mine.filter(function (l) { return l.imported; });
    var leading = mine.filter(function (l) {
      return Number(has(l.tablePosition) ? l.tablePosition : l.position) === 1;
    }).length;

    var body = '';
    var dv = state.d.division;
    if (dv && (dv.tables || []).length) {
      var mineT = (dv.tables || []).filter(function (x) { return x.isMine; })[0] || {};
      body += sec(esc(mineT.name || 'Your division'), divisionTable(dv),
        has(dv.division && dv.division.startGameweek)
          ? 'GW' + dv.division.startGameweek + ' to GW' + dv.division.endGameweek
          : 'One opponent a week');
    }
    if (own.length) {
      body += sec('Clashd competitions', standingGroups(own),
        leading ? 'Leading ' + leading + ' of ' + own.length : 'Free to play, always');
    }

    if (imported.length) {
      var covered = (ent().club || {});
      var note = covered.leagueName
        ? 'Club pass on ' + esc(covered.leagueName) + ' runs to ' +
          new Date(covered.activeUntil).toLocaleDateString('en-GB')
        : 'Kept running by a Club pass';
      body += sec('Leagues you brought over', imported.map(leagueRow).join(''), note);
    }

    if (!own.length && !imported.length) {
      body += sec('Your competitions', '<p>You are not in any competitions yet.</p>');
    }

    if (!imported.length) {
      body += sec('Bring your mini-league over',
        '<div class="two"><div>' +
        '<h3>Your lot already have a league. Give it a season.</h3>' +
        '<p>Import your FPL mini-league and everyone in it gets a table, fixtures, promotion, ' +
        'relegation and four other ways to take the mick \u2014 off one code, with nobody ' +
        're-entering anything.</p>' +
        '<p class="note">Importing opens in August 2027. Your group will get five of our ' +
        'fourteen competitions, scored privately among you.</p>' +
        '</div><div>' +
        inset('Club pass', 'One payment, the whole league',
          'Bought once by anyone in the league, not per person. Priced by how many managers ' +
          'actually joined, so nothing is wasted on people who never turned up.', '', 'gold') +
        '</div></div>');
    }

    if (a.h2h && a.h2h.length) {
      var won = a.h2h.filter(function (h) { return h.w; }).length;
      var lost = a.h2h.filter(function (h) { return h.l; }).length;
      body += sec('Head to head', table(
        [{ t: 'Opponent' }, { t: 'Score', r: true }, { t: 'Result', r: true }],
        a.h2h.map(function (h) {
          var res = h.w ? 'Won' : h.l ? 'Lost' : 'Drew';
          var kind = h.w ? 'good' : h.l ? 'warn' : 'flat';
          return '<tr><td><span class="nm">' + esc(h.opponent) + '</span></td>' +
            '<td class="r"><span class="v">' + n(h['for']) + ' – ' + n(h.against) + '</span></td>' +
            '<td class="r"><span class="tag-chip ' + kind + '">' + res + '</span></td></tr>';
        }).join('')),
        won + ' won · ' + lost + ' lost · ' + (a.h2h.length - won - lost) + ' drawn');
    }

    var meta = {};
    (all || []).forEach(function (l) { meta[l.id] = l; });
    var notJoined = (all || []).filter(function (l) { return !l.joined; });
    if (notJoined.length) {
      body += sec('Open to join', table(
        [{ t: 'Competition' }, { t: 'Entered', r: true }],
        notJoined.map(function (l) {
          return '<tr><td><span class="nm">' + esc(l.name) + '</span>' +
            (l.description ? '<span class="sub">' + esc(l.description) + '</span>' : '') + '</td>' +
            '<td class="r"><span class="v q">' + n(l.entryCount) + '</span></td></tr>';
        }).join('')) + '<p class="note">Joining happens in the app.</p>');
    }

    return { band: band, body: body, title: 'Leagues' };
  }

  /* ── aside ───────────────────────────────────────────────────── */
  function viewAside() {
    var p = state.d.plan || {}, sq = p.squad || {}, players = sq.players || [];
    if (!players.length) {
      return { band: bandTop('Aside', 'No squad yet',
        'Your squad appears here once the next gameweek is forecast.', true), body: '', title: 'Aside' };
    }
    var order = { GK: 0, DEF: 1, MID: 2, FWD: 3 };
    var starters = players.filter(function (x) { return x.starter; })
      .sort(function (x, y) { return (order[x.position] - order[y.position]) || (y.xp - x.xp); });
    var bench = players.filter(function (x) { return !x.starter; });
    var total = starters.reduce(function (t, x) { return t + (Number(x.xp) || 0); }, 0);

    var band = bandTop('Gameweek ' + n(p.gameweek), 'Your aside',
      'Seven from your eleven. Picks lock at the FPL deadline.', true);
    band += bandFigs([
      { v: total.toFixed(1), k: 'Eleven, forecast points' },
      { v: n(sq.score), unit: '/100', k: 'Squad strength' },
      { v: ordinal(sq.rank), k: 'Of ' + n(sq.of) + ' in your division' }
    ]);

    function playerRow(x) {
      var doubt = x.status && x.status !== 'a';
      // Position moves in under the name so the first column can carry the kit,
      // which is how the iOS app lists a squad. Same shape, same colours.
      var bits = [x.position, x.team, x.fixture].filter(function (y) { return has(y); })
        .map(esc).join(' · ');
      return '<tr><td>' + who(x.name, bits, x.team) + '</td>' +
        '<td class="r">' + (doubt ? '<span class="tag-chip warn">Doubt</span>' : '') + '</td>' +
        '<td class="r"><span class="v">' + (has(x.xp) ? Number(x.xp).toFixed(1) : '—') + '</span></td></tr>';
    }

    var body = sec('Your eleven', table(
      [{ t: 'Player' }, { t: '', r: true }, { t: 'Forecast', r: true }],
      starters.map(playerRow).join('')));

    if (bench.length) {
      body += sec('Your bench', table(
        [{ t: 'Player' }, { t: '', r: true }, { t: 'Forecast', r: true }],
        bench.map(playerRow).join('')));
    }

    var side = '';
    if (sq.weakest) {
      side += inset('Weakest link', sq.weakest.name,
        (sq.weakest.team || '') + ' · ' + n(sq.weakest.xp) + ' expected over the run, ' +
        n(sq.weakest.pct) + '% of the best in his position.', '', 'red');
    }
    body += sec('Squad strength',
      '<div class="two"><div>' +
        '<h3>' + n(sq.score) + ' out of 100, ' + ordinal(sq.rank) + ' of ' + n(sq.of) + '</h3>' +
        (sq.ahead && sq.ahead.length
          ? '<p>Ahead of you in the division: ' + esc(sq.ahead.join(', ')) + '.</p>' : '') +
        '<p class="note">Aside picks are made in the app for now. Picking from the web is the next thing we add.</p>' +
      '</div><div>' + side + '</div></div>');

    return { band: band, body: body, title: 'Aside' };
  }

  /* ── analysis ────────────────────────────────────────────────── */
  function toggle() {
    var opts = [['back', 'Look back'], ['ahead', 'Plan ahead'], ['pack', 'The pack']];
    return '<div class="seg-toggle">' + opts.map(function (o) {
      return '<button type="button" data-mode="' + o[0] + '" class="' +
        (state.mode === o[0] ? 'on' : '') + '">' + o[1] + '</button>';
    }).join('') + '</div>';
  }

  function viewAnalysisBack() {
    var a = state.d.analysis || {}, d = a.dashboard || {};
    if (!a.ready) {
      return { band: bandTop('Analysis', 'Not scored yet',
        'Your report appears once the gameweek has been scored.', true) + toggle(), body: '', title: 'Analysis' };
    }
    var f = d.field || {}, e = d.efficiency || {}, c = d.consistency || {}, b = a.benchmarks || {};

    var band = bandTop('Gameweek ' + n(a.reportGameweek) + ', look back',
      (d.decisiveCall && d.decisiveCall.message) || 'Your gameweek', '', true);
    band += bandFigs([
      { v: n(a.rating), unit: '/10', k: 'Gameweek rating' },
      { v: n(e.pct), unit: '%', k: 'Efficiency' },
      { v: ordinal(d.percentile), k: 'Percentile on Clashd' },
      { v: n(c.rate), k: 'Points per gameweek' }
    ]);
    band += toggle();

    var body = '';

    if (has(f.myScore)) {
      var lo = Math.min(f.lowest, f.myScore), hi = Math.max(f.highest, f.myScore);
      var span = Math.max(1, hi - lo);
      var marks = [
        { nm: 'Lowest ' + n(f.lowest), v: f.lowest, c: C.grey },
        { nm: 'Clashd average ' + n(f.average), v: f.average, c: C.mute },
        { nm: 'Your division ' + n(b.divisionAvg), v: b.divisionAvg, c: C.green },
        { nm: 'Top 30 ' + n(b.topAvg), v: b.topAvg, c: C.gold },
        { nm: 'You ' + n(f.myScore), v: f.myScore, c: C.turf, me: true },
        { nm: 'Highest ' + n(f.highest), v: f.highest, c: C.grey }
      ].filter(function (k) { return has(k.v); }).sort(function (x, y) { return x.v - y.v; });
      var h = '<div class="scale"><div class="track"></div>', low = 0;
      marks.forEach(function (k) {
        var at = (k.v - lo) / span * 100;
        h += '<div class="mark" style="left:' + at + '%;background:' + k.c + '"></div>' +
          '<div class="tag ' + (k.me ? 'me' : 'other' + (low++ % 2 ? ' low' : '')) + '" style="left:' + at + '%">' +
          esc(k.nm) + '</div>';
      });
      h += '</div>';
      body += sec('Where you sat in gameweek ' + n(a.reportGameweek), h,
        'Every Clashd manager, lowest to highest');
    }

    body += sec('What you left behind',
      '<div class="two"><div>' +
        '<h3>' + n(e.actual) + ' of a possible ' + n(e.possible) + ' points, ' + n(e.pct) + '% efficient</h3>' +
        (d.leftBehind
          ? '<p>' + n(d.leftBehind.bench) + ' points sat on your bench, the captain armband cost ' +
            n(d.leftBehind.captainMiss) + ', and hits cost ' + n(d.leftBehind.hits) + '.</p>' : '') +
      '</div><div>' +
        (a.lever ? inset('Your biggest lever', n(a.lever.benchTotal) + ' points on the bench',
          a.lever.message || '', ordinal(a.lever.rankInDivision) + ' of ' + n(a.lever.divisionSize) +
          ' in your division') : '') +
      '</div></div>');

    if (d.form && d.form.length) {
      var avg = d.form.reduce(function (t, x) { return t + (Number(x.average) || 0); }, 0) / d.form.length;
      body += sec('You against the Clashd average',
        chart(d.form.map(function (x) {
          return { v: x.points, k: 'GW' + x.gameweek, lo: !x.aboveAverage };
        }), Math.round(avg)),
        'Solid green is a week you beat the platform average');
    }

    if (d.attribution) {
      var cols = { GK: '#6F8A7C', DEF: '#2E7D55', MID: C.green, FWD: C.live };
      var keys = Object.keys(d.attribution);
      var tot = keys.reduce(function (t, k) { return t + d.attribution[k]; }, 0) || 1;
      body += sec('Where your points came from',
        '<div class="stack">' + keys.map(function (k) {
          return '<div style="width:' + (d.attribution[k] / tot * 100) + '%;background:' + (cols[k] || C.grey) + '"></div>';
        }).join('') + '</div>' +
        '<div class="legend">' + keys.map(function (k) {
          return '<span><i style="background:' + (cols[k] || C.grey) + '"></i>' + esc(k) + ' ' + d.attribution[k] + '</span>';
        }).join('') + '</div>');
    }

    var tail = '';
    if (c && has(c.swing)) {
      tail += '<div><h3>' + esc(c.label || '') + '</h3>' +
        '<p>Best ' + n(c.best) + ', worst ' + n(c.worst) + ', a swing of ' + n(c.swing) +
        ' points between your highest and lowest week.</p></div>';
    }
    if (a.chips && a.chips.rivalsHolding) {
      tail += '<div>' + lbl('Chips your rivals still hold') + table(
        [{ t: 'Chip' }, { t: 'Held by', r: true }],
        a.chips.rivalsHolding.map(function (ch) {
          return '<tr><td><span class="nm">' + esc(ch.label) + '</span></td>' +
            '<td class="r"><span class="v">' + n(ch.count) + '</span>' +
            '<span class="v q"> of ' + n(a.chips.rivalCount) + '</span></td></tr>';
        }).join('')) + '</div>';
    }
    if (tail) body += sec('Consistency and what is left in the locker', '<div class="even">' + tail + '</div>');

    return { band: band, body: body, title: 'Analysis' };
  }

  function viewAnalysisAhead() {
    var p = state.d.plan || {};
    if (!p.ready) {
      return { band: bandTop('Analysis', 'Not forecast yet',
        'The next gameweek has not been forecast yet.', true) + toggle(), body: '', title: 'Analysis' };
    }
    var m = p.match || {}, cap = p.captain || {}, tr = p.transfers || {}, ch = p.chips || {};

    var band = bandTop('Gameweek ' + n(p.gameweek) + (m.opponent ? ' against ' + m.opponent : '') + ', plan ahead',
      m.verdict || '', m.detail || '', true);
    if (has(m.winChance)) {
      var w = Math.max(0, Math.min(100, Number(m.winChance)));
      band += '<div class="odds"><div class="tr">' +
        '<i class="mine" style="width:' + w + '%"></i><i class="theirs" style="width:' + (100 - w) + '%"></i></div>' +
        '<div class="cap"><span><b>' + n(m.me) + '</b>you, forecast</span>' +
        '<span><b>' + w + '%</b>win chance</span>' +
        '<span><b>' + n(m.them) + '</b>' + esc(m.opponent || 'them') + '</span></div></div>';
    }
    band += toggle();

    var body = '';

    if (m.mine && m.mine.length) {
      function xpRow(x) {
        return '<tr><td>' + who(x.name, x.fixture ? esc(x.fixture) : '', x.team) + '</td>' +
          '<td class="r"><span class="v">' + n(x.xp) + '</span></td></tr>';
      }
      body += sec('What decides it',
        '<div class="even"><div>' + lbl('Yours alone') +
          table([{ t: 'Player' }, { t: 'Forecast', r: true }], m.mine.map(xpRow).join('')) +
        '</div><div>' + lbl('Theirs alone') +
          table([{ t: 'Player' }, { t: 'Forecast', r: true }], (m.theirs || []).map(xpRow).join('')) +
        '</div></div>',
        m.sharedCount ? n(m.sharedCount) + ' shared players worth ' + n(m.sharedXp) + ' cancel out' : '');
    }

    if (cap.list && cap.list.length) {
      body += sec('Captain', table(
        [{ t: 'Player' }, { t: '', r: true }, { t: 'Forecast', r: true }],
        cap.list.map(function (x) {
          var kind = x.tag === 'SAFE' ? 'good' : x.tag === 'GAIN' ? 'gain' : 'flat';
          return '<tr><td>' + who(x.name, x.fixture ? esc(x.fixture) : '', x.team) + '</td>' +
            '<td class="r">' + (x.tag ? '<span class="tag-chip ' + kind + '">' + esc(x.tag) + '</span>' : '') + '</td>' +
            '<td class="r"><span class="v">' + n(x.xp) + '</span></td></tr>';
        }).join('')), esc(cap.reason || ''));
    }

    var side = '';
    if (ch.mine && ch.mine.length) {
      side += lbl('Your chips') + table([{ t: 'Chip' }, { t: '', r: true }],
        ch.mine.map(function (x) {
          return '<tr><td><span class="nm">' + esc(x.label) + '</span></td>' +
            '<td class="r"><span class="tag-chip ' + (x.available ? 'good' : 'flat') + '">' +
            (x.available ? 'Held' : 'Used') + '</span></td></tr>';
        }).join(''));
      if (typeof ch.risk === 'string') side += '<p class="note">' + esc(ch.risk) + '</p>';
    }

    if (tr.best && tr.best.out && tr.best['in']) {
      body += sec('Transfers',
        '<div class="two"><div>' +
          /* "Mateta to Wood" was the last place a player was named in prose
             with no shirt. Same swap component Home uses, so a transfer looks
             the same wherever it appears. */
          '<div class="swap big">' +
            '<div class="sw-s out">' + kit(tr.best.out.team, 46) +
              '<div class="sw-n">' + esc(tr.best.out.name) + '</div></div>' +
            '<div class="sw-a"></div>' +
            '<div class="sw-s in">' + kit(tr.best['in'].team, 46) +
              '<div class="sw-n">' + esc(tr.best['in'].name) + '</div></div>' +
          '</div>' +
          '<p>Gains ' + n(tr.best.gain) + ' points over five gameweeks' +
          (has(tr.best.cost) ? ', costs ' + n(tr.best.cost) + 'm' : '') + '. ' +
          (has(tr.best.rivalsOwn) ? n(tr.best.rivalsOwn) + ' of your rivals already own him.' : '') + '</p>' +
          (tr.hitVerdict ? '<p class="note"><b>Worth a hit?</b> ' + esc(tr.hitVerdict) + '</p>' : '') +
          '<p class="tiny mt">Bank ' + n(tr.bank) + 'm · ' + n(tr.freeTransfers) + ' free transfer' +
          (Number(tr.freeTransfers) === 1 ? '' : 's') + '</p>' +
        '</div><div>' + side + '</div></div>');
    } else if (side) {
      body += sec('Chips', side);
    }

    if (p.squad) {
      body += sec('Squad outlook',
        '<h3>' + n(p.squad.score) + ' out of 100, ' + ordinal(p.squad.rank) + ' of ' + n(p.squad.of) + '</h3>' +
        '<p>Measured across your division on forecast points over the next five gameweeks.</p>');
    }

    return { band: band, body: body, title: 'Analysis' };
  }

  function viewAnalysis() {
    if (state.mode === 'pack') return viewPack();
    return state.mode === 'ahead' ? viewAnalysisAhead() : viewAnalysisBack();
  }

  /* ── the pack: thirty above you, thirty below ─────────────────────── */

  function packRow(x, kind) {
    var count = kind === 'above' ? x.ownedAbove : kind === 'below' ? x.ownedBelow : x.ownedPack;
    var of = kind === 'above' ? (state.d.pack.window.above || 1)
           : kind === 'below' ? (state.d.pack.window.below || 1)
           : ((state.d.pack.window.above || 0) + (state.d.pack.window.below || 0)) || 1;
    return '<tr><td>' + who(x.name,
        esc(x.pos) + ' &middot; ' + esc(x.team) + ' &middot; &pound;' + n(x.price) + 'm',
        x.team) + '</td>' +
      '<td class="own r">' + pips(count, of, kind === 'below') +
      '<span class="cnt">' + count + '/' + of + '</span></td>' +
      '<td class="r"><span class="v">' + n(x.xp) + '</span></td></tr>';
  }

  /**
   * A signal. Ownership only appears when it varies across the list — eleven
   * rows repeating the same fraction is texture, not information, so when it
   * is constant it is said once in words instead.
   */
  function signal(title, why, rows, kind) {
    if (!rows || !rows.length) {
      return '<div class="sig"><h4>' + esc(title) + '</h4><div class="why">' + esc(why) + '</div>' +
        '<p class="tiny">Nothing here this week.</p></div>';
    }
    var w = state.d.pack.window;
    var of = kind === 'below' ? (w.below || 1) : kind === 'above' ? (w.above || 1)
           : ((w.above || 0) + (w.below || 0)) || 1;
    var count = function (x) {
      return kind === 'below' ? x.ownedBelow : kind === 'above' ? x.ownedAbove : x.ownedPack;
    };
    var rule = ownRule(rows.map(count), of);

    return '<div class="sig"><h4>' + esc(title) + '</h4><div class="why">' + esc(why) + '</div>' +
      (rule.said ? '<p class="tiny" style="margin-bottom:8px">' + esc(rule.said) + '</p>' : '') +
      shortlist(rows, function (x) { return x.xp; }, '',
        function (x) {
          var c = count(x);
          var show = rule.perRow || c !== rule.modal;
          return (x.pos ? esc(x.pos) : '') + (show ? (x.pos ? ' \u00B7 ' : '') + c + ' of ' + of : '');
        },
        kind === 'below' ? 'warn' : '') + '</div>';
  }

  function viewPack() {
    var p = state.d.pack;
    var band = bandTop('Analysis', 'The pack',
      'The thirty managers above you on Clashd and the thirty below, and what they own that you do not.', true) + toggle();

    if (!p) {
      return { band: band, body: sell() + sec('The pack',
        '<p>This needs Clashd Analysis. Subscribe in the app and it appears here.</p>'), title: 'Analysis' };
    }
    if (p.ready === false) {
      return { band: band, body: sell() + sec('The pack', '<p>' + esc(p.reason || '') + '</p>'), title: 'Analysis' };
    }

    var above = p.window.above || 0, below = p.window.below || 0, pack = above + below;
    var thin = pack < 20;
    var body = sell();

    /* The headline. Held back while the sample is thin: a bold claim off five
       squads reads as authority the data has not earned. */
    /* The headline names a player, so it shows his shirt. The server sends the
       club on the headline for exactly this. */
    if (p.headline) {
      var hk = p.headline.team ? kit(p.headline.team, 40) : '';
      var hBig = thin
        ? esc(p.headline.player) + ' is the widest margin open to you.'
        : esc(p.headline.message);
      var hSub = thin
        ? '<div class="sub"><span class="tag-chip gold">Small pack</span> ' +
          above + ' above, ' + below + ' below. A pointer, not a verdict.</div>'
        : '';
      body += sec('What would separate you',
        '<div class="headline' + (hk ? ' with-kit' : '') + '">' + hk +
        '<div class="hl-t"><div class="big">' + hBig + '</div>' + hSub + '</div></div>',
        'Gameweek ' + n(p.gameweek));
    }

    /* the differential XI */
    var xi = p.xi || {};
    var flat = ['GK', 'DEF', 'MID', 'FWD'].reduce(function (a, k) { return a.concat(xi[k] || []); }, []);
    var xiRule = ownRule(flat.map(function (x) { return x.ownedAbove; }), above || 1);
    var xiTop = Math.max.apply(null, flat.map(function (x) { return x.xp; }).concat([1]));

    var cols = ['GK', 'DEF', 'MID', 'FWD'].map(function (pos) {
      var list = xi[pos] || [];
      return '<div class="col">' + lbl(pos) + (list.length ? list.map(function (x, i) {
        return '<div class="p' + (i === 0 ? ' top' : '') + '">' +
          '<span class="who">' + kit(x.team, 22) +
          '<span class="nm">' + esc(x.name) + '</span></span>' +
          '<span class="meta"><b>' + n(x.xp) + '</b>' +
            ((xiRule.perRow || x.ownedAbove !== xiRule.modal)
              ? '<span>' + x.ownedAbove + ' of ' + (above || 1) + '</span>' : '') + '</span>' +
          '<div class="track" style="height:4px;background:var(--rule-2);margin-top:5px">' +
          '<i style="display:block;height:4px;width:' +
          Math.max(4, x.xp / xiTop * 100).toFixed(0) + '%;background:' +
          (i === 0 ? 'var(--gold)' : 'var(--green)') + '"></i></div>' +
          '</div>';
      }).join('') : '<p class="tiny">Nothing rare enough.</p>') + '</div>';
    }).join('');

    /* The one fact worth stating, stated once rather than on every row. */
    var xiSaid = '';
    if (flat.length && xiRule.said) {
      xiSaid = '<div class="said"><div class="big">' +
        (xiRule.modal === 0
          ? 'None of the ' + above + ' managers above you own any of these.'
          : xiRule.modal + ' of the ' + above + ' above you own each of these.') +
        '</div></div>';
    }

    body += sec('The differential eleven', xiSaid + '<div class="xi">' + cols + '</div>',
      'Forecast over six gameweeks \u00b7 rare among those above you');

    body += sec('Read in both directions',
      '<div class="three">' +
      signal('Bleeding', 'They own him. You do not.', p.bleeding, 'pack') +
      signal('Exposure', 'The chasers own him. You do not.', p.exposure, 'below') +
      signal('Your ownership edge', 'Yours, rare, and performing.', p.edge, 'pack') +
      '</div>',
      above + ' above &middot; ' + below + ' below &middot; bars are forecast points');

    return { band: band, body: body, title: 'Analysis' };
  }

  /* ── news ─────────────────────────────────────────────────────────── */

  function viewNews() {
    var d = state.d.news || {};
    var items = d.items || [];
    var band = bandTop('Newsroom', 'What changed',
      'Clashd announcements and the Premier League fitness news that moves your squad.', true);

    if (!items.length) {
      return { band: band, body: sec('Newsroom', '<p>Nothing published yet.</p>'), title: 'News' };
    }

    var clashd = items.filter(function (x) { return x.kind === 'CLASHD'; });
    var fpl = items.filter(function (x) { return x.kind === 'FPL'; });

    var lead = clashd[0];
    var left = '';
    if (lead) {
      left += '<div class="lede-item"><div class="kick">' +
        '<span class="tag-chip good">' + esc(lead.category || 'Clashd') + '</span>' +
        (lead.pinned ? '<span class="tag-chip gain">Pinned</span>' : '') + '</div>' +
        '<h3>' + esc(lead.title) + '</h3>' +
        (lead.body ? '<p>' + esc(lead.body) + '</p>' : '') + '</div>';
    }
    left += '<div class="feed">' + clashd.slice(1).map(function (x) {
      return '<div class="item"><div>' +
        '<div class="t">' + esc(x.title) + '</div>' +
        (x.body ? '<div class="b">' + esc(x.body) + '</div>' : '') +
        (x.createdAt ? '<div class="w">' + new Date(x.createdAt).toLocaleDateString('en-GB') + '</div>' : '') +
        '</div></div>';
    }).join('') + '</div>';
    if (!clashd.length) left = '<p class="tiny">No Clashd posts yet.</p>';

    /* Fitness news, ordered by how much it hurts: a ruled-out player first. */
    var right = '<div class="feed">' + fpl.slice(0, 18).map(function (x) {
      var c = has(x.chance) ? Number(x.chance) : null;
      var tag = c === 0 ? 'Out' : c !== null && c < 100 ? c + '% chance' : '';
      var tone = c === 0 ? 'warn' : (c !== null && c < 100 ? 'gold' : '');
      var m = /^(.*?)\s*\(([A-Z]{3})\)\s*$/.exec(x.title || '');
      var who_ = m ? m[1] : (x.title || '');
      var team = m ? m[2] : '';
      return '<div class="item' + (team ? ' kitted' : '') + '">' +
        (team ? kit(team, 26) : '') + '<div>' +
        '<div class="t">' + esc(who_) + '</div>' +
        (x.body ? '<div class="b">' + esc(x.body) + '</div>' : '') +
        (tag ? '<div class="w"><span class="tag-chip ' + tone + '">' + esc(tag) + '</span></div>' : '') +
        '</div></div>';
    }).join('') + '</div>';

    var body = sec('From Clashd', '<div class="news"><div>' + left + '</div>' +
      '<div>' + lbl('Fitness and availability') +
      (d.fplAvailable === false ? '<p class="tiny">The Premier League feed is unavailable right now.</p>' : right) +
      '</div></div>');

    return { band: band, body: body, title: 'News' };
  }

  /* ── profile ─────────────────────────────────────────────────── */
  function viewProfile() {
    var me = state.d.me || {}, s = state.d.summary || {}, notes = state.d.notes || [];

    var band = bandTop('Your account', me.displayName || 'Your account',
      (s.team || me.fplTeamName || '') + (me.fplVerifiedAt ? ', linked to FPL' : ''), true);
    band += bandFigs([
      { v: n(me.totalPoints), k: 'Season points' },
      { v: ordinal(me.platformRank), k: 'Rank on Clashd' },
      { v: n((s.leagues || []).length), k: 'Competitions' }
    ]);

    function pair(k, v) {
      return '<div class="p"><b>' + esc(k) + '</b><span>' + esc(has(v) ? v : '—') + '</span></div>';
    }
    var body = sec('Account', '<div class="two"><div class="pairs">' +
      pair('Email', me.email) +
      pair('FPL team', me.fplTeamName) +
      pair('FPL team ID', me.fplTeamId) +
      pair('Linked', me.fplVerifiedAt ? new Date(me.fplVerifiedAt).toLocaleDateString('en-GB') : 'Not linked') +
      pair('Joined', me.createdAt ? new Date(me.createdAt).toLocaleDateString('en-GB') : '—') +
      (me.role === 'ADMIN' ? pair('Role', 'Admin') : '') +
      '</div><div>' +
      inset('On the web', 'Read only, for now',
        'Alert settings, your badge, joining competitions and account deletion live in the app. ' +
        'Picking your aside from the web is the next thing we add.') +
      '</div></div>');

    /* Where somebody actually goes to ask "what do I hold, and until when".
       The entitlement is already loaded for the Analysis tab; Profile never
       read it, so the one page about your account said nothing about the one
       thing on it you can pay for. Sources come from services/entitlements:
       PREVIEW while the free preview flag is on, TRIAL for the fortnight every
       new account gets, COMP for an admin grant, APPLE or GOOGLE once bought,
       CLUB when a league's pass covers you. */
    var e = ent();
    var SRC = {
      PREVIEW: ['Open to everyone', 'Analysis is free for all managers while Clashd is in preview.'],
      TRIAL:   ['Free trial', 'Every new account gets Analysis free for a fortnight.'],
      COMP:    ['On the house', 'Access granted by Clashd.'],
      APPLE:   ['Subscribed', 'Billed through the App Store. Manage it in your Apple account.'],
      GOOGLE:  ['Subscribed', 'Billed through Google Play. Manage it in your Play account.'],
      CLUB:    ['Club pass', 'Covered by a pass bought for one of your leagues.']
    };
    var src = SRC[e.source] || null;
    var until = e.until ? new Date(e.until).toLocaleDateString('en-GB',
      { day: 'numeric', month: 'long', year: 'numeric' }) : null;

    var state_ = e.pro
      ? inset('Clashd Analysis', (src ? src[0] : 'Active'),
          (src ? src[1] : '') +
          // Only a real subscription renews. Telling somebody on a free
          // fortnight that it "will not renew" reads like a cancellation.
          (until
            ? (e.source === 'APPLE' || e.source === 'GOOGLE'
                ? ' Runs to ' + until + (e.willRenew ? ', then renews.' : ', and will not renew.')
                : ' Runs to ' + until + '.')
            : ''),
          '', '')
      : inset('Clashd Analysis', 'Not active',
          'Subscribe in the Clashd app and it follows your account here.', '');

    body += sec('What you hold', '<div class="two"><div>' + state_ + '</div><div>' +
      ((s.leagues || []).length
        ? lbl('Your competitions') + (s.leagues || []).map(leagueRow).join('')
        : '') +
      '</div></div>');

    if (notes && notes.length) {
      body += sec('Recent alerts', table(
        [{ t: 'Alert' }, { t: 'When', r: true }],
        notes.slice(0, 8).map(function (x) {
          return '<tr><td><span class="nm">' + esc(x.title || '') + '</span>' +
            (x.body ? '<span class="sub">' + esc(x.body) + '</span>' : '') + '</td>' +
            '<td class="r"><span class="v q">' +
            (x.createdAt ? new Date(x.createdAt).toLocaleDateString('en-GB') : '') + '</span></td></tr>';
        }).join('')));
    }

    return { band: band, body: body, title: 'Profile' };
  }

  /* ── admin ───────────────────────────────────────────────────────
     Admin-only. Nothing here is reachable without an ADMIN role on the
     account, and the server enforces that independently — the nav link is
     hidden as a courtesy, not as a control.

     The interaction model is deliberately narrow. An admin's mistakes here
     are other people's problems, so every punitive action needs a typed
     reason, shows exactly what it will do before it does it, and is
     reversible apart from purge, which says so plainly.
     ─────────────────────────────────────────────────────────────── */

  var STATUS_LABEL = {
    ACTIVE: 'Active', SUSPENDED: 'Suspended', BLOCKED: 'Blocked', DELETED: 'Deleted'
  };
  var STATUS_KIND = {
    ACTIVE: 'ok', SUSPENDED: 'warn', BLOCKED: 'bad', DELETED: 'off'
  };

  function isAdmin() { return (state.d.me || {}).role === 'ADMIN'; }

  function adminState() {
    if (!state.admin) {
      state.admin = {
        sub: 'users',      // users | audit
        q: '',             // search text
        status: 'LIVE',    // LIVE | ACTIVE | SUSPENDED | BLOCKED | DELETED | ALL
        page: 1,
        list: null,        // the page of users
        sel: null,         // id of the open account
        detail: null,      // that account in full
        audit: null,
        act: null,         // the pending action: { status, needsReason }
        msg: null,         // a result line to show once
        err: null,
        busy: false,
        refocus: false     // put the caret back in search after a re-render
      };
    }
    return state.admin;
  }

  function adminQuery() {
    var a = adminState();
    var q = ['perPage=50', 'page=' + a.page];
    if (a.q) q.push('q=' + encodeURIComponent(a.q));
    if (a.status) q.push('status=' + encodeURIComponent(a.status));
    return '?' + q.join('&');
  }

  /* The division is the product. It is a second-stage fetch because the
     league id only exists once /api/leagues has landed, and a player should
     never wait on it to see the rest of their gameweek. */
  function loadDivision() {
    /* The host league has to come from the SUMMARY, not from /api/leagues.
       /api/leagues spreads the raw League row, and a division lives on the
       Entry rather than the League - so there is no `division` field there and
       this returned early every single time, which is why the table never
       appeared. The summary's league objects carry both `division` and
       `leagueId`, and /api/divisions takes a league id. */
    var all = (state.d.summary || {}).leagues || [];
    var host = null;
    for (var i = 0; i < all.length; i++) {
      if (all[i].division || has(all[i].tableTotal)) { host = all[i]; break; }
    }
    if (!host || !host.leagueId) return;
    soft('/api/divisions/' + encodeURIComponent(host.leagueId)).then(function (d) {
      if (d && d.available !== false) { state.d.division = d; render(); }
    });
  }

  function loadAdminUsers(keepFocus) {
    var a = adminState();
    a.busy = true; a.err = null;
    // The flag has to survive BOTH renders: the one that shows the loading
    // state and the one that paints the results. Setting it once means the
    // caret is restored, then lost again when the fetch lands.
    a.refocus = !!keepFocus;
    render();
    return api('/api/admin/users' + adminQuery())
      .then(function (r) {
        a.list = r; a.busy = false; a.refocus = !!keepFocus; render();
      })
      .catch(function (e) {
        a.busy = false; a.err = e.message; a.refocus = !!keepFocus; render();
      });
  }

  function loadAdminUser(id) {
    var a = adminState();
    a.sel = id; a.detail = null; a.act = null; a.reset = null; a.resetCode = null; a.busy = true; a.err = null;
    render();
    return api('/api/admin/users/' + encodeURIComponent(id))
      .then(function (r) { a.detail = r; a.busy = false; render(); })
      .catch(function (e) { a.busy = false; a.err = e.message; render(); });
  }

  function loadAudit() {
    var a = adminState();
    a.busy = true; a.err = null;
    render();
    return api('/api/admin/audit?perPage=60')
      .then(function (r) { a.audit = r; a.busy = false; render(); })
      .catch(function (e) { a.busy = false; a.err = e.message; render(); });
  }

  function issueResetCode(email) {
    var a = adminState();
    a.busy = true; a.err = null; a.msg = null;
    render();
    return api('/api/auth/reset/issue', { method: 'POST', body: { email: email } })
      .then(function (r) {
        a.busy = false; a.resetCode = r;
        render();
      }).catch(function (e) {
        a.busy = false; a.err = e.message; render();
      });
  }

  function applyStatus(id, status, reason, note, until) {
    var a = adminState();
    a.busy = true; a.err = null; a.msg = null;
    render();
    return api('/api/admin/users/' + encodeURIComponent(id) + '/status', {
      method: 'PATCH',
      body: { status: status, reason: reason || undefined, note: note || undefined, until: until || undefined }
    }).then(function (r) {
      a.busy = false; a.act = null; a.msg = r && r.message;
      return Promise.all([loadAdminUser(id), loadAdminUsers()]);
    }).catch(function (e) {
      a.busy = false; a.err = e.message; render();
    });
  }

  /* ── pieces ─────────────────────────────────────────────────── */

  function statusPill(s) {
    var k = STATUS_KIND[s] || 'off';
    return '<span class="pill ' + k + '">' + esc(STATUS_LABEL[s] || s || '—') + '</span>';
  }

  function dmy(v) {
    if (!has(v)) return '—';
    var d = new Date(v);
    return isFinite(d.getTime()) ? d.toLocaleDateString('en-GB') : '—';
  }
  function dmyTime(v) {
    if (!has(v)) return '—';
    var d = new Date(v);
    if (!isFinite(d.getTime())) return '—';
    return d.toLocaleDateString('en-GB') + ' ' +
      String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }

  function adminTabs() {
    var a = adminState();
    return '<div class="seg-toggle adm-seg">' +
      [['users', 'Users'], ['audit', 'Audit log']].map(function (t) {
        return '<button type="button" data-adm-sub="' + t[0] + '"' +
          (a.sub === t[0] ? ' class="on"' : '') + '>' + t[1] + '</button>';
      }).join('') + '</div>';
  }

  function adminFilters() {
    var a = adminState();
    var chips = [['LIVE', 'Live'], ['ACTIVE', 'Active'], ['SUSPENDED', 'Suspended'],
                 ['BLOCKED', 'Blocked'], ['DELETED', 'Deleted'], ['ALL', 'All']];
    return '<div class="adm-bar">' +
      '<input class="adm-search" id="admSearch" type="search" autocomplete="off" ' +
        'placeholder="Search name, email or FPL team" value="' + esc(a.q) + '">' +
      '<div class="adm-chips">' + chips.map(function (c) {
        return '<button type="button" data-adm-status="' + c[0] + '"' +
          (a.status === c[0] ? ' class="on"' : '') + '>' + c[1] + '</button>';
      }).join('') + '</div></div>';
  }

  function adminUserRows() {
    var a = adminState();
    var rows = (a.list && a.list.rows) || [];
    if (!rows.length) {
      return '<tr><td colspan="5"><span class="sub">' +
        (a.q ? 'Nobody matches "' + esc(a.q) + '".' : 'No accounts in this view.') +
        '</span></td></tr>';
    }
    return rows.map(function (u) {
      // A comp has no end date, so an expiry test alone reports every comped
      // tester as having nothing.
      var pro = u.comped || (u.proUntil && new Date(u.proUntil).getTime() > Date.now());
      return '<tr class="adm-row' + (a.sel === u.id ? ' on' : '') + '" data-adm-user="' + esc(u.id) + '">' +
        '<td><span class="nm">' + esc(u.displayName || '—') +
          (u.role === 'ADMIN' ? ' <span class="pill sm">Admin</span>' : '') + '</span>' +
          '<span class="sub">' + esc(u.email || '') + '</span></td>' +
        '<td>' + statusPill(u.status) + '</td>' +
        '<td><span class="nm">' + esc(u.fplTeamName || '—') + '</span>' +
          '<span class="sub">' + (has(u.fplTeamId) ? 'ID ' + esc(u.fplTeamId) : 'not linked') + '</span></td>' +
        '<td class="r"><span class="v num">' + n(u._count && u._count.entries, 0) + '</span></td>' +
        '<td class="r"><span class="v q">' + (pro ? 'Pro' : '—') + '</span></td>' +
        '</tr>';
    }).join('');
  }

  /* The action panel. Shown only once an admin has picked what they want to
     do, so the destructive buttons are never one stray click from happening. */
  function adminActionPanel() {
    var a = adminState();
    var d = a.detail && a.detail.user;
    if (!d || !a.act) return '';

    var verb = {
      SUSPENDED: 'Suspend', BLOCKED: 'Block', DELETED: 'Delete', ACTIVE: 'Reactivate'
    }[a.act.status];

    var says = {
      SUSPENDED: 'They cannot sign in until this is lifted. Their league results and standings are untouched.',
      BLOCKED: 'They cannot sign in, permanently, and that email cannot register again. Results are untouched.',
      DELETED: 'The account stops working and shows as "Former manager" everywhere. Results are untouched. ' +
               'Identifying details are removed after 30 days, and this can be undone until then.',
      ACTIVE: 'They can sign in again, and their name goes back to normal.'
    }[a.act.status];

    var needsReason = a.act.status !== 'ACTIVE';

    return '<div class="adm-act' + (a.act.status === 'ACTIVE' ? ' good' : ' danger') + '">' +
      lbl(verb + ' ' + (d.priorDisplayName || d.displayName)) +
      '<p>' + esc(says) + '</p>' +
      (needsReason
        ? '<label class="adm-f"><span>Reason, shown to them</span>' +
          '<input id="admReason" type="text" maxlength="200" placeholder="Why this is happening"></label>' +
          '<label class="adm-f"><span>Private note, never shown</span>' +
          '<input id="admNote" type="text" maxlength="400" placeholder="Optional"></label>'
        : '') +
      (a.act.status === 'SUSPENDED'
        ? '<label class="adm-f"><span>Lift automatically on</span>' +
          '<input id="admUntil" type="date"></label>'
        : '') +
      '<div class="adm-btns">' +
      '<button type="button" class="btn btn-main sm" data-adm-go="' + a.act.status + '"' +
        (a.busy ? ' disabled' : '') + '>' + esc(a.busy ? 'Working' : verb) + '</button>' +
      '<button type="button" class="btn btn-ghost sm" data-adm-cancel="1">Cancel</button>' +
      '</div></div>';
  }

  function adminResetPanel() {
    var a = adminState();
    var d = a.detail && a.detail.user;
    if (!d) return '';
    var who = d.priorDisplayName || d.displayName;

    if (a.resetCode) {
      return '<div class="adm-code">' +
        lbl('One-time code for ' + who) +
        '<b>' + esc(a.resetCode.code) + '</b>' +
        '<p>Send this to them. It works once, and it expires in ' +
        esc(String(a.resetCode.minutes)) + ' minutes. They open Clashd, tap ' +
        'Forgot password, and enter their email, this code and a new password.</p>' +
        '<div class="adm-btns">' +
        '<button type="button" class="btn btn-ghost sm" data-adm-cancel="1">Done</button>' +
        '</div></div>';
    }

    return '<div class="adm-act">' +
      lbl('Password reset for ' + who) +
      '<p>This gives you a one-time code to send them. It does not change their ' +
      'password, and it cancels any code already outstanding on this account.</p>' +
      '<div class="adm-btns">' +
      '<button type="button" class="btn btn-main sm" data-adm-reset-go="1"' +
      (a.busy ? ' disabled' : '') + '>' + esc(a.busy ? 'Working' : 'Issue a code') +
      '</button>' +
      '<button type="button" class="btn btn-ghost sm" data-adm-cancel="1">Cancel</button>' +
      '</div></div>';
  }

  function adminDetail() {
    var a = adminState();
    if (!a.sel) {
      return inset('Account', 'Pick an account',
        'Choose an account to see their competitions, their standing and their history.');
    }
    if (!a.detail) return '<div class="adm-detail"><span class="sub">Loading the account.</span></div>';

    var d = a.detail.user, by = a.detail.statusBy;
    var name = d.priorDisplayName || d.displayName;

    function pair(k, v) {
      return '<div class="p"><b>' + esc(k) + '</b><span>' + esc(has(v) ? v : '—') + '</span></div>';
    }

    var out = '<div class="adm-detail">';
    out += '<div class="adm-head"><div><h4>' + esc(name) + '</h4>' +
      '<span class="sub">' + esc(d.email || '') + '</span></div>' + statusPill(d.status) + '</div>';

    if (d.status !== 'ACTIVE') {
      out += '<div class="adm-why">' +
        '<b>' + esc(STATUS_LABEL[d.status]) + '</b>' +
        (d.statusReason ? '<span>' + esc(d.statusReason) + '</span>' : '') +
        '<span class="sub">' + esc(dmyTime(d.statusAt)) +
          (by ? ' by ' + esc(by.displayName) : '') +
          (d.suspendedUntil ? ', lifts ' + esc(dmy(d.suspendedUntil)) : '') + '</span>' +
        (d.statusNote ? '<span class="sub">Note: ' + esc(d.statusNote) + '</span>' : '') +
        (d.status === 'DELETED' && a.detail.purgeDueAt
          ? '<span class="sub">Details removed ' + esc(dmy(a.detail.purgeDueAt)) +
            (a.detail.purgeDue ? ' — due now' : '') + '</span>'
          : '') +
        '</div>';
    }

    out += '<div class="pairs">' +
      pair('Role', d.role === 'ADMIN' ? 'Admin' : 'Player') +
      pair('FPL team', d.fplTeamName) +
      pair('FPL team ID', d.fplTeamId) +
      pair('Season points', n(d.totalPoints, 0)) +
      pair('Rank on Clashd', ordinal(d.platformRank)) +
      pair('Analysis', d.proUntil && new Date(d.proUntil).getTime() > Date.now()
        ? (d.proSource === 'PREVIEW' ? 'Preview' : 'Paid, to ' + dmy(d.proUntil)) : 'No') +
      pair('Joined', dmy(d.createdAt)) +
      '</div>';

    /* actions */
    if (a.msg) out += '<div class="adm-msg">' + esc(a.msg) + '</div>';
    if (a.err) out += '<div class="adm-msg bad">' + esc(a.err) + '</div>';
    if (a.reset) out += adminResetPanel();

    if (a.act) {
      out += adminActionPanel();
    } else if (d.role === 'ADMIN') {
      out += '<div class="adm-msg">This account is an admin. Remove admin access before changing its standing.</div>';
    } else {
      var btns = [];
      if (d.status === 'ACTIVE') {
        btns.push(['SUSPENDED', 'Suspend']);
        btns.push(['BLOCKED', 'Block']);
        btns.push(['DELETED', 'Delete']);
      } else {
        btns.push(['ACTIVE', 'Reactivate']);
        if (d.status === 'SUSPENDED') btns.push(['BLOCKED', 'Block']);
        if (d.status !== 'DELETED') btns.push(['DELETED', 'Delete']);
      }
      out += '<div class="adm-btns">' + btns.map(function (b) {
        return '<button type="button" class="btn ' +
          (b[0] === 'ACTIVE' ? 'btn-main' : 'btn-ghost') + ' sm" data-adm-pick="' + b[0] + '">' +
          b[1] + '</button>';
      }).join('') + '</div>';
    }

    if (!a.act && !a.reset && d.status !== 'BLOCKED' && d.email) {
      out += '<div class="adm-btns">' +
        '<button type="button" class="btn btn-ghost sm" data-adm-reset="1">' +
        'Issue a password reset code</button></div>';
    }

    /* their competitions */
    var ents = d.entries || [];
    if (ents.length) {
      out += '<div class="adm-sub">' + lbl('Competitions') +
        table([{ t: 'League' }, { t: 'Points', r: true }, { t: 'Rank', r: true }],
          ents.map(function (e) {
            return '<tr><td><span class="nm">' + esc(e.league ? e.league.name : '—') + '</span>' +
              '<span class="sub">' + esc(e.league ? e.league.status : '') + '</span></td>' +
              '<td class="r"><span class="v num">' + n(e.totalPoints, 0) + '</span></td>' +
              '<td class="r"><span class="v q">' + ordinal(e.currentRank) + '</span></td></tr>';
          }).join('')) + '</div>';
    }

    /* what has been done to them */
    var hist = a.detail.history || [];
    if (hist.length) {
      out += '<div class="adm-sub">' + lbl('History') +
        '<ul class="adm-hist">' + hist.map(function (h) {
          return '<li><b>' + esc(h.action) + '</b>' +
            '<span>' + esc(dmyTime(h.createdAt)) + ', ' + esc(h.actorName || 'unknown') + '</span>' +
            (h.reason ? '<span class="sub">' + esc(h.reason) + '</span>' : '') + '</li>';
        }).join('') + '</ul></div>';
    }

    out += '</div>';
    return out;
  }

  function adminAuditBody() {
    var a = adminState();
    if (!a.audit) return '<div class="adm-detail"><span class="sub">Loading the log.</span></div>';
    var rows = a.audit.rows || [];
    if (!rows.length) return empty('Nothing has been done yet. Every admin action lands here.');
    return sec('Every admin action, newest first', table(
      [{ t: 'Action' }, { t: 'Who' }, { t: 'What' }, { t: 'When', r: true }],
      rows.map(function (h) {
        return '<tr><td><span class="nm">' + esc(h.action) + '</span>' +
          (h.reason ? '<span class="sub">' + esc(h.reason) + '</span>' : '') + '</td>' +
          '<td><span class="nm">' + esc(h.actorName || 'unknown') + '</span>' +
          '<span class="sub">' + esc(h.actorEmail || '') + '</span></td>' +
          '<td><span class="nm">' + esc(h.targetLabel || '—') + '</span>' +
          '<span class="sub">' + esc(h.targetType || '') + '</span></td>' +
          '<td class="r"><span class="v q">' + esc(dmyTime(h.createdAt)) + '</span></td></tr>';
      }).join('')), a.audit.total ? esc(a.audit.total) + ' recorded' : '');
  }

  function viewAdmin() {
    var a = adminState();
    var st = state.d.adminStats || {};

    var band = bandTop('Admin', 'Accounts and actions',
      'Everything on this page is recorded in the audit log.', false);
    band += bandFigs([
      { v: n(st.users), k: 'Accounts' },
      { v: n(st.status && st.status.SUSPENDED, 0), k: 'Suspended' },
      { v: n(st.status && st.status.BLOCKED, 0), k: 'Blocked' },
      { v: n(st.linked), k: 'FPL linked' }
    ]);

    var body = adminTabs();

    if (a.sub === 'audit') {
      body += adminAuditBody();
      return { band: band, body: body, title: 'Admin' };
    }

    body += adminFilters();
    if (a.err && !a.sel) body += '<div class="adm-msg bad">' + esc(a.err) + '</div>';

    var count = a.list ? (a.list.total + (a.list.pages > 1 ? ', page ' + a.list.page + ' of ' + a.list.pages : '')) : '';

    body += '<div class="adm-split">' +
      '<div class="adm-list">' +
        sec(a.busy && !a.list ? 'Loading accounts' : 'Accounts',
          table([{ t: 'Manager' }, { t: 'Standing', w: '110px' }, { t: 'FPL team' },
                 { t: 'Leagues', r: true, w: '78px' }, { t: 'Analysis', r: true, w: '84px' }],
                adminUserRows()),
          count) +
        (a.list && a.list.pages > 1
          ? '<div class="adm-btns">' +
            '<button type="button" class="btn btn-ghost sm" data-adm-page="' + (a.page - 1) + '"' +
              (a.page <= 1 ? ' disabled' : '') + '>Previous</button>' +
            '<button type="button" class="btn btn-ghost sm" data-adm-page="' + (a.page + 1) + '"' +
              (a.page >= a.list.pages ? ' disabled' : '') + '>Next</button></div>'
          : '') +
      '</div>' +
      '<div class="adm-pane">' + adminDetail() + '</div>' +
      '</div>';

    return { band: band, body: body, title: 'Admin' };
  }

  /* One delegated handler for the whole page, attached once. The views are
     re-rendered as innerHTML, so per-element listeners would be lost on every
     render and re-attaching them is how double-firing bugs start. */
  document.addEventListener('click', function (ev) {
    var t = ev.target;
    if (!t || !t.closest) return;

    var sub = t.closest('[data-adm-sub]');
    if (sub) {
      var a1 = adminState();
      a1.sub = sub.getAttribute('data-adm-sub');
      if (a1.sub === 'audit' && !a1.audit) loadAudit(); else render();
      return;
    }

    var chip = t.closest('[data-adm-status]');
    if (chip) {
      var a2 = adminState();
      a2.status = chip.getAttribute('data-adm-status');
      a2.page = 1; a2.sel = null; a2.detail = null;
      loadAdminUsers();
      return;
    }

    var pg = t.closest('[data-adm-page]');
    if (pg && !pg.disabled) {
      var a3 = adminState();
      a3.page = Math.max(1, parseInt(pg.getAttribute('data-adm-page'), 10) || 1);
      loadAdminUsers();
      return;
    }

    if (t.closest('[data-adm-reset-go]')) {
      var ag = adminState();
      var em = ag.detail && ag.detail.user && ag.detail.user.email;
      if (!em) { ag.err = 'There is no email on that account.'; render(); return; }
      issueResetCode(em);
      return;
    }

    if (t.closest('[data-adm-reset]')) {
      var ar = adminState();
      ar.reset = true; ar.resetCode = null; ar.act = null;
      ar.msg = null; ar.err = null;
      render();
      return;
    }

    var pick = t.closest('[data-adm-pick]');
    if (pick) {
      var a4 = adminState();
      a4.act = { status: pick.getAttribute('data-adm-pick') };
      a4.msg = null; a4.err = null;
      render();
      return;
    }

    if (t.closest('[data-adm-cancel]')) {
      var a5 = adminState();
      a5.act = null; a5.err = null; a5.reset = null; a5.resetCode = null;
      render();
      return;
    }

    var go = t.closest('[data-adm-go]');
    if (go && !go.disabled) {
      var a6 = adminState();
      var want = go.getAttribute('data-adm-go');
      var reason = $('admReason') ? $('admReason').value.trim() : '';
      var note = $('admNote') ? $('admNote').value.trim() : '';
      var until = $('admUntil') ? $('admUntil').value : '';
      if (want !== 'ACTIVE' && reason.length < 3) {
        a6.err = 'Give a reason. It is shown to them and recorded in the log.';
        render();
        return;
      }
      applyStatus(a6.sel, want, reason, note, until ? new Date(until).toISOString() : '');
      return;
    }

    var row = t.closest('[data-adm-user]');
    if (row) { loadAdminUser(row.getAttribute('data-adm-user')); return; }
  });

  /* Search, debounced. Typing must not fire a request per keystroke, and the
     caret has to survive the re-render that follows. */
  var admTimer = null;
  document.addEventListener('input', function (ev) {
    if (!ev.target || ev.target.id !== 'admSearch') return;
    var a = adminState();
    a.q = ev.target.value;
    a.page = 1;
    if (admTimer) clearTimeout(admTimer);
    admTimer = setTimeout(function () { loadAdminUsers(true); }, 350);
  });

  /* ── render ──────────────────────────────────────────────────── */
  function render() {
    var v;
    if (state.loading) {
      v = { band: bandTop('Clashd', 'Loading your gameweek', '', false), body: '', title: 'Clashd' };
    } else if (state.error) {
      v = { band: bandTop('Clashd', 'Could not load', state.error, false), body: '', title: 'Clashd' };
    } else if (state.view === 'leagues') v = viewLeagues();
    else if (state.view === 'aside') v = viewAside();
    else if (state.view === 'analysis') v = viewAnalysis();
    else if (state.view === 'news') v = viewNews();
    else if (state.view === 'profile') v = viewProfile();
    else if (state.view === 'admin') v = isAdmin() ? viewAdmin() : viewHome();
    else v = viewHome();

    document.title = state.loading ? 'Clashd' : 'Clashd — ' + v.title;

    var me = state.d.me || {}, s = state.d.summary || {};
    $('whoName').textContent = s.team || me.fplTeamName || 'Your team';
    $('whoSub').textContent = me.displayName || '';
    $('railGw').textContent = has(s.currentGameweek) ? 'GW' + s.currentGameweek : '';

    $('band').innerHTML = '<div class="band">' + v.band + '</div>';
    $('page').innerHTML = v.body || '';

    Array.prototype.forEach.call(document.querySelectorAll('.rail nav a'), function (a) {
      a.classList.toggle('on', a.getAttribute('data-view') === state.view);
    });

    var admLink = document.querySelector('.rail nav a[data-view="admin"]');
    if (admLink) admLink.classList.toggle('hide', !isAdmin());

    if (state.admin && state.admin.refocus) {
      state.admin.refocus = false;
      var sf = $('admSearch');
      if (sf) { sf.focus(); sf.setSelectionRange(sf.value.length, sf.value.length); }
    }
    Array.prototype.forEach.call(document.querySelectorAll('.seg-toggle button'), function (b) {
      b.addEventListener('click', function () { state.mode = b.getAttribute('data-mode'); render(); });
    });
    // Switching tier is how you see the division above and the one below -
    // the pyramid only reads as a pyramid when you can look up and down it.
    Array.prototype.forEach.call(document.querySelectorAll('[data-tier]'), function (b) {
      b.addEventListener('click', function () { state.tier = b.getAttribute('data-tier'); render(); });
    });
    tick();
  }

  function route() {
    var h = (location.hash || '').replace('#/', '');
    state.view = VIEWS.indexOf(h) >= 0 ? h : 'home';
    if (state.view === 'analysis' && state.d.analysis && state.d.analysis.defaultMode === 'plan') state.mode = 'ahead';
    $('shell').classList.remove('open');
    if (state.view === 'admin' && isAdmin() && state.admin && !state.admin.list && !state.admin.busy) {
      loadAdminUsers();
      return;
    }
    if (state.view === 'admin' && isAdmin() && !state.admin) { loadAdminUsers(); return; }
    if (!$('shell').classList.contains('hide')) render();
  }
  window.addEventListener('hashchange', route);

  /* ── countdown, from the deadline the backend gives us ───────── */
  function tick() {
    var at = nextDeadline();
    var dEl0 = $('cDays');
    if (at === null) { if (dEl0) dEl0.parentNode.parentNode.classList.add('hide'); return; }
    var ms = at - Date.now();
    if (ms < 0) ms = 0;
    var mins = Math.floor(ms / 60000);
    var dEl = $('cDays'), hEl = $('cHrs'), mEl = $('cMin');
    if (!dEl) return;
    dEl.textContent = Math.floor(mins / 1440);
    hEl.textContent = String(Math.floor(mins % 1440 / 60)).padStart(2, '0');
    mEl.textContent = String(mins % 60).padStart(2, '0');
  }
  setInterval(tick, 30000);

  route();
  if (token) start();
})();
