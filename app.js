/* FEB Grants Dashboard: one file, no dependencies.
   Data comes from data.json next to this file.
   All text from the data is inserted with textContent (the h() helper), never as HTML. */
(function () {
  'use strict';

  var main = document.getElementById('main');
  var foot = document.getElementById('foot');
  var tip = document.getElementById('tooltip');

  var STORE_P = 'febgrants.department';
  var DATA = null;
  var T = 0; // today, as a UTC timestamp

  var state = {
    p: safeGet(localStorage, STORE_P) || '',
    stage: '',
    format: '',
    funder: '',
    q: '',
    show: 'all',
    win: 'all',
    view: window.matchMedia && window.matchMedia('(max-width: 760px)').matches ? 'list' : 'chart',
    sort: 'date',
    expView: 'scheme'
  };

  /* ---------- small helpers ---------- */

  function safeGet(store, key) { try { return store.getItem(key); } catch (e) { return null; } }
  function safeSet(store, key, val) { try { store.setItem(key, val); } catch (e) { /* private mode */ } }

  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === null || v === undefined || v === false) return;
        if (k === 'class') el.className = v;
        else if (k === 'style') el.setAttribute('style', v);
        else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
        else el.setAttribute(k, v === true ? '' : v);
      });
    }
    for (var i = 2; i < arguments.length; i++) append(el, arguments[i]);
    return el;
  }

  function append(el, kid) {
    if (kid === null || kid === undefined || kid === false || kid === '') return;
    if (Array.isArray(kid)) { kid.forEach(function (k) { append(el, k); }); return; }
    el.appendChild(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }

  function byName(a, b) { return a.name.localeCompare(b.name); }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }
  function joinAnd(list) {
    if (list.length < 2) return list.join('');
    if (list.length === 2) return list[0] + ' and ' + list[1];
    return list.slice(0, -1).join(', ') + ', and ' + list[list.length - 1];
  }
  function ext(url, text, cls) {
    return h('a', { href: url, target: '_blank', rel: 'noopener', class: cls || null }, text);
  }
  function host(url) { try { return new URL(url).hostname.replace(/^www\./, ''); } catch (e) { return url; } }
  function sourceLink(url) {
    if (!url) return null;
    return h('span', { class: 'src' }, ' ', h('a', { href: url, target: '_blank', rel: 'noopener', title: host(url) }, 'source'));
  }

  var SVGNS = 'http://www.w3.org/2000/svg';

  function brush(seed) {
    var svg = document.createElementNS(SVGNS, 'svg');
    svg.setAttribute('class', 'brush');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    svg.setAttribute('data-seed', seed);
    return svg;
  }

  /* ---------- dates ---------- */

  var DAY = 86400000;
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  function todayUTC() { var n = new Date(); return Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()); }
  function parse(iso) { var p = iso.split('-'); return Date.UTC(+p[0], +p[1] - 1, +(p[2] || 1)); }
  function dateObj(t) { return new Date(typeof t === 'number' ? t : parse(t)); }
  function longDate(iso) { var d = dateObj(iso); return d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()] + ' ' + d.getUTCFullYear(); }
  function shortDate(iso) { var d = dateObj(iso); return d.getUTCDate() + ' ' + MON[d.getUTCMonth()] + ' ' + d.getUTCFullYear(); }
  function dayMon(iso) { var d = dateObj(iso); return d.getUTCDate() + ' ' + MON[d.getUTCMonth()]; }
  function weekday(iso) { return WEEKDAYS[dateObj(iso).getUTCDay()]; }
  function monthKey(t) { var d = dateObj(t); return d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2); }
  function monthLabel(key) { var p = key.split('-'); return MONTHS[+p[1] - 1] + ' ' + p[0]; }
  function monthStart(key) { return parse(key + '-01'); }
  function monthEnd(key) { var p = key.split('-'); return Date.UTC(+p[0], +p[1], 1) - DAY; }
  function monthMid(key) { return monthStart(key) + 14 * DAY; }
  function daysLeft(iso) { return Math.round((parse(iso) - T) / DAY); }

  function relDays(n) {
    if (n < 0) return n === -1 ? 'yesterday' : Math.abs(n) + ' days ago';
    if (n === 0) return 'today';
    if (n === 1) return 'tomorrow';
    if (n < 14) return 'in ' + n + ' days';
    if (n < 63) return 'in ' + Math.round(n / 7) + ' weeks';
    var m = Math.round(n / 30.44);
    return 'in ' + m + ' month' + (m === 1 ? '' : 's');
  }

  /* ---------- labels ---------- */

  var FORMAT = {
    individual: 'Individual grant',
    consortium: 'Consortium',
    fellowship: 'Fellowship',
    network: 'Network or workshop',
    teaching: 'Teaching',
    prize: 'Prize'
  };

  var STAGE = { phd: 'PhD candidates', early: 'Early career', mid: 'Mid-career', senior: 'Senior', any: 'Any stage' };

  var FUNDER = {
    'dutch-public': 'Dutch public funders',
    european: 'European Union',
    foundation: 'Foundations and societies',
    international: 'Funders abroad',
    regional: 'Regional funders',
    sector: 'Sector funds',
    university: 'UG and FEB'
  };

  var GUIDE_SECTIONS = [
    { label: 'Dutch national funders', ids: ['nwo-talent', 'nwo-open-competition-ssh', 'nwo-rubicon', 'nwa', 'nwo-kic-sia', 'zonmw', 'knaw', 'open-science', 'dutch-foundations'] },
    { label: 'European funding', ids: ['erc', 'msca', 'horizon-europe', 'partnerships', 'cost', 'erasmus'] },
    { label: 'Groningen and the north', ids: ['ug-internal', 'regional'] },
    { label: 'Teaching', ids: ['teaching'] },
    { label: 'Societies, foundations and fellowships', ids: ['society-grants', 'visiting-fellowships'] }
  ];

  function dept(id) {
    for (var i = 0; i < DATA.programmes.length; i++) if (DATA.programmes[i].id === id) return DATA.programmes[i];
    return null;
  }

  function deptShort(id) { var p = dept(id); return p ? p.short : ''; }

  function themeLabel(id) {
    for (var i = 0; i < DATA.themes.length; i++) if (DATA.themes[i].id === id) return DATA.themes[i].label;
    return id;
  }

  function layer(id) {
    for (var i = 0; i < DATA.layers.length; i++) if (DATA.layers[i].id === id) return DATA.layers[i];
    return { id: id, label: id, note: '' };
  }

  function groupLabel(id) {
    for (var i = 0; i < DATA.groups.length; i++) if (DATA.groups[i].id === id) return DATA.groups[i].label;
    return id;
  }

  function fitIds(c) {
    if (c.layer === 'open') return DATA.programmes.map(function (p) { return p.id; });
    return (c.programmes || []).map(function (x) { return x.id; });
  }

  function fitText(c) {
    var ids = fitIds(c);
    if (c.layer === 'open' || ids.length >= DATA.programmes.length) return 'All departments';
    return DATA.programmes.filter(function (p) { return ids.indexOf(p.id) > -1; })
      .map(function (p) { return p.short; }).join(', ');
  }

  function fitPhrase(c) {
    var t = fitText(c);
    return t === 'All departments' ? 'Fits all departments' : 'Fits ' + t;
  }

  function stageText(c) {
    var st = c.stage || [];
    if (!st.length || st.indexOf('any') > -1) return 'Any career stage';
    return st.map(function (s) { return STAGE[s] || s; }).join(', ');
  }

  function linkify(text) {
    var frag = document.createDocumentFragment();
    String(text).split(/(https?:\/\/[^\s<>"')]+)/).forEach(function (part, i) {
      if (i % 2 === 1) {
        var url = part.replace(/[.,;:]+$/, '');
        frag.appendChild(h('a', { href: url, target: '_blank', rel: 'noopener' }, url.replace(/^https?:\/\/(www\.)?/, '')));
        if (part.length > url.length) frag.appendChild(document.createTextNode(part.slice(url.length)));
      } else if (part) {
        frag.appendChild(document.createTextNode(part));
      }
    });
    return frag;
  }

  function shortAmount(text) {
    var t = String(text || '').split(/;|\s\(/)[0].trim();
    if (t.length > 56) t = t.slice(0, 56).replace(/[\s,.]+\S*$/, '') + '\u2026';
    return t;
  }

  function shortFunder(text) {
    var t = String(text || '');
    var m = t.match(/^([^(]+?)\s*\(([A-Z][A-Za-z&]{1,9})\)/);
    if (m) return m[2];
    t = t.split(/\s\(|,\s/)[0];
    return t.length > 44 ? t.slice(0, 44).replace(/\s+\S*$/, '') + '\u2026' : t;
  }

  function isMainDeadline(label) { return /^(deadline|closing date|application|applications|submission)$/i.test(label || ''); }
  function stageLabel(label) { return isMainDeadline(label) ? 'Deadline' : label; }

  /* ---------- data preparation ---------- */

  var GUIDES = {};
  var AWARDS_BY_GUIDE = {};
  var CALLS_BY_GUIDE = {};

  function prepare(data) {
    T = todayUTC();
    data.groups = data.groups || [];
    data.guides = data.guides || [];
    data.apply = data.apply || {};
    GUIDES = {};
    data.guides.forEach(function (g) { GUIDES[g.id] = g; CALLS_BY_GUIDE[g.id] = []; AWARDS_BY_GUIDE[g.id] = []; });

    data.calls.forEach(function (c) {
      var dls = (c.deadlines || []).slice().sort(function (a, b) { return a.date.localeCompare(b.date); });
      var future = dls.filter(function (d) { return parse(d.date) >= T; });
      var upcoming = future.filter(function (d) { return d.label !== 'Opens'; });
      c._dls = dls;
      c._next = upcoming[0] || null;
      c._last = upcoming[upcoming.length - 1] || null;
      c._opens = future.filter(function (d) { return d.label === 'Opens'; })[0] || null;
      c._inv = (c.invited || []).filter(function (d) { return parse(d.date) >= T; });
      c._exp = (c.expected || []).filter(function (e) { return monthEnd(e.month) >= T; });
      if (c._next) c._kind = 'dated';
      else if (c.status === 'rolling') c._kind = 'rolling';
      else if (dls.some(function (d) { return d.label !== 'Opens'; }) && c.status !== 'expected') c._kind = 'closed';
      else c._kind = 'expected';
      c._guide = c.guide && GUIDES[c.guide] ? GUIDES[c.guide] : null;
      if (c._guide) CALLS_BY_GUIDE[c.guide].push(c);
      c._search = [
        c.name, c.funder, c.summary, c.eligibility, c.amount, c.notes,
        (c.themes || []).map(themeLabel).join(' '),
        (c.programmes || []).map(function (x) { return x.why; }).join(' ')
      ].join(' ').toLowerCase();
    });

    data.awards.forEach(function (a) {
      if (a.guide && AWARDS_BY_GUIDE[a.guide]) AWARDS_BY_GUIDE[a.guide].push(a);
      a._search = [a.title, a.funder, a.scheme, (a.people || []).map(function (p) { return p.name; }).join(' ')].join(' ').toLowerCase();
    });
    return data;
  }

  function matches(c) {
    if (state.p && c.layer !== 'open' && !(c.programmes || []).some(function (x) { return x.id === state.p; })) return false;
    if (state.stage) {
      var st = c.stage || [];
      if (st.length && st.indexOf(state.stage) < 0 && st.indexOf('any') < 0) return false;
    }
    if (state.format && c.format !== state.format) return false;
    if (state.funder && c.funderType !== state.funder) return false;
    if (state.q) {
      var words = state.q.toLowerCase().split(/\s+/).filter(Boolean);
      for (var i = 0; i < words.length; i++) if (c._search.indexOf(words[i]) < 0) return false;
    }
    return true;
  }

  function sortCalls(list) {
    var rank = { dated: 0, expected: 1, rolling: 2, closed: 3 };
    return list.slice().sort(function (a, b) {
      if (state.sort === 'name') return byName(a, b);
      if (state.sort === 'amount') return ((b.amountEur || 0) - (a.amountEur || 0)) || byName(a, b);
      if (rank[a._kind] !== rank[b._kind]) return rank[a._kind] - rank[b._kind];
      if (a._kind === 'dated') return a._next.date.localeCompare(b._next.date) || byName(a, b);
      if (a._kind === 'expected') return expKey(a).localeCompare(expKey(b)) || byName(a, b);
      return byName(a, b);
    });
  }

  function expKey(c) { return c._exp.length ? c._exp[0].month : '9999'; }

  /* ---------- events for the timeline ---------- */

  function eventsFor(c) {
    var ev = [];
    c._dls.forEach(function (d) {
      if (parse(d.date) < T) return;
      ev.push({ kind: d.label === 'Opens' ? 'opens' : 'deadline', date: d.date, t: parse(d.date), label: d.label, time: d.time, confirmed: d.confirmed !== false, call: c });
    });
    c._inv.forEach(function (d) {
      ev.push({ kind: 'invited', date: d.date, t: parse(d.date), label: d.label, time: d.time, confirmed: true, call: c });
    });
    c._exp.forEach(function (e) {
      ev.push({ kind: 'expected', month: e.month, t: monthMid(e.month), label: e.label, call: c });
    });
    if (state.show === 'deadlines') ev = ev.filter(function (e) { return e.kind === 'deadline' || e.kind === 'invited'; });
    if (state.win !== 'all') {
      var lim = T + Number(state.win) * DAY;
      ev = ev.filter(function (e) { return (e.kind === 'expected' ? monthStart(e.month) : e.t) <= lim; });
    }
    return ev.sort(function (a, b) { return a.t - b.t; });
  }

  function isDue(e) { return e.kind === 'deadline' || e.kind === 'invited'; }

  function eventWords(e) {
    var c = e.call;
    var parts = [];
    if (e.kind === 'expected') {
      parts.push('Expected round, ' + stageLabel(e.label).toLowerCase());
      parts.push('date not announced');
      return parts.join(' \u00b7 ');
    }
    if (e.kind === 'opens') return 'Call opens' + (e.confirmed ? '' : ' \u00b7 provisional date');
    parts.push(stageLabel(e.label));
    if (e.kind === 'invited') parts.push('invited applicants only');
    else if (c.status === 'open') parts.push('open now');
    else if (c._opens && parse(c._opens.date) <= e.t) parts.push('opens ' + dayMon(c._opens.date));
    else if (c.status === 'rolling') parts.push('rolling');
    if (e.time) parts.push(e.time);
    if (!e.confirmed) parts.push('provisional date');
    return parts.join(' \u00b7 ');
  }

  /* ---------- page pieces ---------- */

  function pageHead(title, lead, kicker) {
    return h('div', { class: 'page-head' },
      kicker ? h('p', { class: 'kicker' }, kicker) : null,
      h('h1', { tabindex: '-1' }, title),
      brush(title),
      lead ? h('p', { class: 'lead' }, lead) : null);
  }

  function selectField(label, key, options, onChange) {
    var id = 'f-' + key;
    var sel = h('select', { id: id });
    options.forEach(function (o) {
      var opt = h('option', { value: o[0] }, o[1]);
      if (state[key] === o[0]) opt.selected = true;
      sel.appendChild(opt);
    });
    sel.addEventListener('change', function () {
      state[key] = sel.value;
      if (key === 'p') safeSet(localStorage, STORE_P, sel.value);
      onChange();
    });
    return h('div', { class: 'field' }, h('label', { for: id }, label), sel);
  }

  function searchField(onChange, placeholder) {
    var input = h('input', { id: 'f-q', type: 'search', placeholder: placeholder || 'Funder, topic or keyword', value: state.q, autocomplete: 'off' });
    var timer = null;
    input.addEventListener('input', function () {
      clearTimeout(timer);
      timer = setTimeout(function () { state.q = input.value.trim(); onChange(); }, 160);
    });
    return h('div', { class: 'field field-search' }, h('label', { for: 'f-q' }, 'Search'), input);
  }

  function deptOptions(all) {
    return [['', all || 'All departments']].concat(DATA.programmes.map(function (p) { return [p.id, p.dept]; }));
  }

  function filterRow(opts, onChange) {
    var row = h('form', { class: 'filters', role: 'search', onsubmit: function (e) { e.preventDefault(); } });
    row.appendChild(selectField('Department', 'p', deptOptions(), onChange));
    if (opts.calls) {
      row.appendChild(selectField('Career stage', 'stage', [['', 'Any stage'], ['phd', 'PhD candidate'], ['early', 'Early career'], ['mid', 'Mid-career'], ['senior', 'Senior']], onChange));
      row.appendChild(selectField('Type', 'format', [['', 'Any type']].concat(Object.keys(FORMAT).map(function (k) { return [k, FORMAT[k]]; })), onChange));
      row.appendChild(selectField('Funder', 'funder', [['', 'Any funder']].concat(Object.keys(FUNDER).map(function (k) { return [k, FUNDER[k]]; })), onChange));
    }
    if (opts.timeline) {
      row.appendChild(selectField('Show', 'show', [['all', 'All dates'], ['deadlines', 'Deadlines only']], onChange));
      row.appendChild(selectField('Period', 'win', [['all', 'Everything ahead'], ['90', 'Next 3 months'], ['182', 'Next 6 months'], ['365', 'Next 12 months']], onChange));
    }
    if (opts.sort) {
      row.appendChild(selectField('Sort', 'sort', [['date', 'Next date'], ['name', 'Name'], ['amount', 'Largest amount']], onChange));
    }
    if (opts.calls) row.appendChild(searchField(onChange));
    if (opts.people) row.appendChild(searchField(onChange, 'Name, scheme or funder'));
    return row;
  }

  function viewSwitch(key, options, onChange, label) {
    var wrap = h('div', { class: 'switch', role: 'group', 'aria-label': label });
    options.forEach(function (o) {
      var b = h('button', { type: 'button', class: 'switch-btn', 'aria-pressed': state[key] === o[0] ? 'true' : 'false' }, o[1]);
      b.addEventListener('click', function () {
        if (state[key] === o[0]) return;
        state[key] = o[0];
        wrap.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        onChange();
      });
      wrap.appendChild(b);
    });
    return wrap;
  }

  function deptSuffix() {
    if (!state.p) return '';
    var p = dept(state.p);
    return p ? ' for ' + p.dept : '';
  }

  function callLink(c, cls) { return h('a', { class: cls || 'row-name', href: '#/call/' + encodeURIComponent(c.id) }, c.name); }

  function extrasLine(c) {
    var bits = [];
    if (c._guide) bits.push(h('a', { href: '#/guide/' + c._guide.id }, 'Tips: ' + c._guide.title));
    var n = c._guide ? colleagues(c._guide.id).length : 0;
    if (n) bits.push(h('a', { href: '#/guide/' + c._guide.id + '/experience' }, plural(n, 'FEB colleague', 'FEB colleagues') + ' with experience'));
    if (!bits.length) return null;
    var out = [];
    bits.forEach(function (b, i) { if (i) out.push(' \u00b7 '); out.push(b); });
    return out;
  }

  function colleagues(guideId) {
    var seen = {}, list = [];
    (AWARDS_BY_GUIDE[guideId] || []).forEach(function (a) {
      (a.people || []).forEach(function (p) {
        if (!seen[p.name]) { seen[p.name] = true; list.push(p.name); }
      });
    });
    return list;
  }

  /* ---------- Timeline ---------- */

  function viewTimeline() {
    var frag = document.createDocumentFragment();
    frag.appendChild(pageHead('Grant timeline',
      'Every deadline for FEB researchers in one timeline: when calls open and close, the stages in between, and rounds that are expected but not announced yet. Each date is checked on the funder\u2019s own page; last check ' + longDate(DATA.meta.checked) + '.'));
    var res = h('div', { class: 'results' });
    var bar = h('div', { class: 'view-bar' });
    frag.appendChild(filterRow({ calls: true, timeline: true }, function () { renderTimeline(res, bar); }));
    frag.appendChild(bar);
    frag.appendChild(res);
    renderTimeline(res, bar);
    return frag;
  }

  function scale() {
    var d = dateObj(T);
    var y = d.getUTCFullYear(), m = d.getUTCMonth();
    var start = Date.UTC(y, m, 1), end = Date.UTC(y, m + 13, 1);
    var months = [];
    for (var i = 0; i < 13; i++) months.push(monthKey(Date.UTC(y, m + i, 1)));
    return { start: start, end: end, months: months, x: function (t) { return (t - start) / (end - start) * 100; } };
  }

  function renderTimeline(res, bar) {
    res.replaceChildren();
    bar.replaceChildren();
    hideTip();
    var calls = DATA.calls.filter(matches);
    var rows = [];
    var events = [];
    calls.forEach(function (c) {
      var ev = eventsFor(c);
      if (!ev.length) return;
      var due = ev.filter(function (e) { return isDue(e) || e.kind === 'expected'; });
      rows.push({ call: c, events: ev, key: (due[0] || ev[0]).t });
      events = events.concat(ev);
    });
    rows.sort(function (a, b) { return a.key - b.key || byName(a.call, b.call); });

    var nDue = events.filter(isDue).length;
    var nExp = events.filter(function (e) { return e.kind === 'expected'; }).length;
    var nOpen = events.filter(function (e) { return e.kind === 'opens'; }).length;
    var soon = events.filter(function (e) { return isDue(e) && e.t <= T + 90 * DAY; }).length;
    var parts = [plural(nDue, 'deadline', 'deadlines')];
    if (nOpen) parts.push(plural(nOpen, 'opening date', 'opening dates'));
    if (nExp) parts.push(plural(nExp, 'expected round', 'expected rounds'));
    var count = joinAnd(parts) + ' from ' + plural(rows.length, 'call', 'calls') + deptSuffix() + '. ' +
      plural(soon, 'deadline falls', 'deadlines fall') + ' in the next three months.';

    bar.appendChild(h('p', { class: 'count', role: 'status' }, count));
    bar.appendChild(viewSwitch('view', [['chart', 'Timeline'], ['list', 'List by month']], function () { renderTimeline(res, bar); }, 'Show the dates as'));

    if (!rows.length) {
      res.appendChild(h('p', { class: 'empty' }, 'No dates match these filters.'));
      return;
    }
    if (state.view === 'chart') res.appendChild(timelineChart(rows, events));
    else res.appendChild(agenda(events));

    var rolling = calls.filter(function (c) { return c._kind === 'rolling' && !eventsFor(c).length; }).sort(byName);
    var unknown = calls.filter(function (c) { return c._kind === 'expected' && !eventsFor(c).length && !c._exp.length; }).sort(byName);
    if (rolling.length) res.appendChild(moreBlock('Apply any time', rolling, 'These schemes take applications all year.'));
    if (unknown.length && state.show === 'all') {
      res.appendChild(moreBlock('No date expected yet', unknown, 'Schemes whose next round has no published or usual date. The note is what the funder says, often about the last round.'));
    }
    res.appendChild(h('div', { class: 'downloads' },
      h('button', { class: 'linkish', type: 'button', onclick: function () { downloadICS(calls, 'feb-grant-deadlines.ics'); } }, 'Add these deadlines to your calendar (.ics)'),
      h('button', { class: 'linkish', type: 'button', onclick: function () { downloadCSV(calls); } }, 'Download these calls (CSV)')));
  }

  function monthCounts(events, sc) {
    var counts = {};
    sc.months.forEach(function (k) { counts[k] = { due: 0, exp: 0, opens: 0 }; });
    var later = 0;
    events.forEach(function (e) {
      var k = e.kind === 'expected' ? e.month : monthKey(e.t);
      if (!counts[k]) { if (isDue(e) || e.kind === 'expected') later++; return; }
      if (isDue(e)) counts[k].due++;
      else if (e.kind === 'expected') counts[k].exp++;
      else counts[k].opens++;
    });
    return { counts: counts, later: later };
  }

  function monthStrip(events, sc, onPick) {
    var mc = monthCounts(events, sc);
    var max = 1;
    sc.months.forEach(function (k) { max = Math.max(max, mc.counts[k].due + mc.counts[k].exp); });
    var strip = h('div', { class: 'ms' });
    sc.months.forEach(function (k, i) {
      var c = mc.counts[k];
      var left = sc.x(monthStart(k)), right = sc.x(monthEnd(k) + DAY);
      var p = k.split('-');
      var label = [MON[+p[1] - 1], i === 0 || p[1] === '01' ? h('span', { class: 'ms-y' }, ' ' + p[0]) : null];
      var aria = monthLabel(k) + ': ' + plural(c.due, 'deadline', 'deadlines') + (c.exp ? ', ' + plural(c.exp, 'expected round', 'expected rounds') : '') + '. Go to ' + monthLabel(k) + '.';
      var cell = h('button', { type: 'button', class: 'ms-cell', style: 'left:' + left + '%;width:' + (right - left) + '%', 'aria-label': aria },
        h('span', { class: 'ms-n', 'aria-hidden': 'true' }, String(c.due + c.exp)),
        h('span', { class: 'ms-bars', 'aria-hidden': 'true' },
          c.exp ? h('span', { class: 'ms-exp', style: 'height:' + Math.max(3, c.exp / max * 34).toFixed(1) + 'px' }) : null,
          h('span', { class: 'ms-due', style: 'height:' + (c.due / max * 34).toFixed(1) + 'px' })),
        h('span', { class: 'ms-m', 'aria-hidden': 'true' }, label));
      cell.addEventListener('click', function () { onPick(k); });
      cell.addEventListener('pointerenter', function (e) {
        showTip(e, monthLabel(k), [plural(c.due, 'deadline', 'deadlines'), c.exp ? plural(c.exp, 'expected round', 'expected rounds') : '', c.opens ? plural(c.opens, 'call opens', 'calls open') : ''].filter(Boolean));
      });
      cell.addEventListener('pointermove', moveTip);
      cell.addEventListener('pointerleave', hideTip);
      strip.appendChild(cell);
    });
    if (mc.later) strip.setAttribute('data-later', mc.later);
    return { el: strip, later: mc.later };
  }

  function scrollToMonth(prefix, k, sc) {
    var idx = sc.months.indexOf(k);
    for (var i = idx; i < sc.months.length; i++) {
      var el = document.getElementById(prefix + sc.months[i]);
      if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    }
    var later = document.getElementById(prefix + 'later');
    if (later) later.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function legend() {
    return h('ul', { class: 'tl-legend', 'aria-label': 'Legend' },
      h('li', null, h('span', { class: 'lg lg-dl', 'aria-hidden': 'true' }), 'Deadline'),
      h('li', null, h('span', { class: 'lg lg-prov', 'aria-hidden': 'true' }), 'Provisional date'),
      h('li', null, h('span', { class: 'lg lg-inv', 'aria-hidden': 'true' }), 'Invited applicants only'),
      h('li', null, h('span', { class: 'lg lg-open', 'aria-hidden': 'true' }), 'Open for applications'),
      h('li', null, h('span', { class: 'lg lg-opens', 'aria-hidden': 'true' }), 'Call opens'),
      h('li', null, h('span', { class: 'lg lg-exp', 'aria-hidden': 'true' }), 'Expected round, month only'),
      h('li', null, h('span', { class: 'lg lg-soon', 'aria-hidden': 'true' }), 'Within three weeks'),
      h('li', null, h('span', { class: 'lg lg-today', 'aria-hidden': 'true' }), 'Today, ' + longDate(monthKey(T) + '-' + ('0' + dateObj(T).getUTCDate()).slice(-2))));
  }

  function timelineChart(rows, events) {
    var sc = scale();
    var wrap = h('div', { class: 'tl' });
    wrap.appendChild(legend());
    var scroller = h('div', { class: 'tl-scroll' });
    var inner = h('div', { class: 'tl-inner' });
    scroller.appendChild(inner);
    wrap.appendChild(scroller);

    var strip = monthStrip(events, sc, function (k) { scrollToMonth('tl-m-', k, sc); });
    inner.appendChild(h('div', { class: 'tl-head' },
      h('div', { class: 'tl-label tl-head-label' },
        h('p', { class: 'small quiet' }, 'Dates per month. Choose a month to jump to it.'),
        strip.later ? h('p', { class: 'small quiet' }, plural(strip.later, 'date falls', 'dates fall') + ' after ' + monthLabel(sc.months[12]) + '.') : null),
      h('div', { class: 'tl-track tl-head-track' }, strip.el)));

    var body = h('div', { class: 'tl-body' });
    var overlay = h('div', { class: 'tl-overlay', 'aria-hidden': 'true' });
    sc.months.forEach(function (k, i) {
      if (i) overlay.appendChild(h('span', { class: 'tl-grid', style: 'left:' + sc.x(monthStart(k)) + '%' }));
    });
    overlay.appendChild(h('span', { class: 'tl-today', style: 'left:' + sc.x(T) + '%' }, h('span', null, 'Today')));
    body.appendChild(overlay);

    var current = null;
    rows.forEach(function (r) {
      var k = r.key >= sc.end ? 'later' : monthKey(r.key);
      if (k !== current) {
        current = k;
        var n = rows.filter(function (x) { return (x.key >= sc.end ? 'later' : monthKey(x.key)) === k; }).length;
        body.appendChild(h('div', { class: 'tl-group', id: 'tl-m-' + k },
          h('h2', { class: 'tl-group-label' }, k === 'later' ? 'After ' + monthLabel(sc.months[12]) : monthLabel(k)),
          h('span', { class: 'quiet small' }, plural(n, 'call', 'calls') + ' with their next date in this month')));
      }
      body.appendChild(timelineRow(r, sc));
    });
    inner.appendChild(body);
    return wrap;
  }

  function timelineRow(r, sc) {
    var c = r.call;
    var track = h('div', { class: 'tl-track' });

    // Open period
    var due = r.events.filter(isDue);
    var lastDue = due.length ? due[due.length - 1].t : null;
    var from = null;
    if (c.status === 'open' || c.status === 'rolling') from = T;
    else if (c._opens) from = parse(c._opens.date);
    if (from !== null && lastDue !== null && lastDue > from) {
      var x1 = Math.max(0, sc.x(from)), x2 = Math.min(100, sc.x(lastDue));
      if (x2 > x1) track.appendChild(h('span', { class: 'tl-bar', style: 'left:' + x1 + '%;width:' + (x2 - x1) + '%' }));
    }

    var labelled = false;
    r.events.forEach(function (e) {
      if (e.kind === 'expected') {
        var a = sc.x(monthStart(e.month)), b = sc.x(monthEnd(e.month) + DAY);
        if (a >= 100) { track.appendChild(laterMark(e, c)); return; }
        var box = h('a', { class: 'tl-exp', href: '#/call/' + encodeURIComponent(c.id), style: 'left:' + a + '%;width:' + (Math.min(100, b) - a) + '%',
          'aria-label': c.name + ': ' + eventWords(e) + ', ' + monthLabel(e.month) });
        bindTip(box, c.name, [eventWords(e), 'Expected in ' + monthLabel(e.month), c.timing]);
        track.appendChild(box);
        if (!labelled) {
          labelled = true;
          var flip = b > 86;
          track.appendChild(h('span', { class: 'tl-date tl-date-exp' + (flip ? ' is-flip' : ''), style: 'left:' + (flip ? a : Math.min(100, b)) + '%', 'aria-hidden': 'true' }, 'expected'));
        }
        return;
      }
      if (e.t >= sc.end) { track.appendChild(laterMark(e, c)); return; }
      var x = sc.x(e.t);
      var n = daysLeft(e.date);
      var cls = 'tl-mark tl-' + e.kind + (e.confirmed ? '' : ' is-prov') + (isDue(e) && n <= 21 ? ' is-soon' : '');
      var mark = h('a', { class: cls, href: '#/call/' + encodeURIComponent(c.id), style: 'left:' + x + '%',
        'aria-label': c.name + ': ' + eventWords(e) + ', ' + weekday(e.date) + ' ' + longDate(e.date) });
      bindTip(mark, c.name, [eventWords(e), weekday(e.date) + ' ' + longDate(e.date) + ' (' + relDays(n) + ')']);
      track.appendChild(mark);
      if (!labelled && isDue(e)) {
        labelled = true;
        track.appendChild(h('span', { class: 'tl-date' + (x > 86 ? ' is-flip' : '') + (n <= 21 ? ' is-soon' : ''), style: 'left:' + x + '%', 'aria-hidden': 'true' }, dayMon(e.date)));
      }
    });

    var sub = [shortFunder(c.funder), shortAmount(c.amount)].filter(Boolean).join(' \u00b7 ');
    return h('div', { class: 'tl-row' },
      h('div', { class: 'tl-label' },
        h('a', { class: 'tl-name', href: '#/call/' + encodeURIComponent(c.id), title: c.name }, c.name),
        h('span', { class: 'tl-sub' }, sub)),
      track);
  }

  function laterMark(e, c) {
    var when = e.kind === 'expected' ? monthLabel(e.month) : shortDate(e.date);
    var a = h('a', { class: 'tl-later', href: '#/call/' + encodeURIComponent(c.id), 'aria-label': c.name + ': ' + eventWords(e) + ', ' + when }, '\u2192 ' + when);
    bindTip(a, c.name, [eventWords(e), when]);
    return a;
  }

  function agenda(events) {
    var sc = scale();
    var wrap = h('div', { class: 'ag' });
    var strip = monthStrip(events, sc, function (k) { scrollToMonth('ag-m-', k, sc); });
    wrap.appendChild(h('div', { class: 'ag-strip' }, strip.el));
    var sorted = events.slice().sort(function (a, b) {
      var ka = a.kind === 'expected' ? a.month : monthKey(a.t);
      var kb = b.kind === 'expected' ? b.month : monthKey(b.t);
      if (ka !== kb) return ka < kb ? -1 : 1;
      var ea = a.kind === 'expected' ? 1 : 0, eb = b.kind === 'expected' ? 1 : 0;
      return (ea - eb) || (a.t - b.t) || byName(a.call, b.call);
    });
    var key = null, ol = null, laterSet = false;
    sorted.forEach(function (e) {
      var k = e.kind === 'expected' ? e.month : monthKey(e.t);
      if (k !== key) {
        key = k;
        var inMonth = sorted.filter(function (x) { return (x.kind === 'expected' ? x.month : monthKey(x.t)) === k; });
        var bits = [plural(inMonth.filter(isDue).length, 'deadline', 'deadlines')];
        var o = inMonth.filter(function (x) { return x.kind === 'opens'; }).length;
        var ex = inMonth.filter(function (x) { return x.kind === 'expected'; }).length;
        if (o) bits.push(plural(o, 'opening', 'openings'));
        if (ex) bits.push(plural(ex, 'expected round', 'expected rounds'));
        var id = null;
        if (sc.months.indexOf(k) > -1) id = 'ag-m-' + k;
        else if (k > sc.months[12] && !laterSet) { id = 'ag-m-later'; laterSet = true; }
        wrap.appendChild(h('div', { class: 'month-head', id: id },
          h('h2', { class: 'month' }, monthLabel(k)),
          h('span', { class: 'quiet small' }, joinAnd(bits))));
        ol = h('ol', { class: 'ag-list' });
        wrap.appendChild(ol);
      }
      ol.appendChild(agendaRow(e));
    });
    return wrap;
  }

  function agendaRow(e) {
    var c = e.call;
    var expected = e.kind === 'expected';
    var n = expected ? null : daysLeft(e.date);
    var dateBlock = expected
      ? h('div', { class: 'ag-date' }, h('span', { class: 'ag-day ag-approx' }, MON[+e.month.split('-')[1] - 1]), h('span', { class: 'ag-wd' }, 'expected'))
      : h('div', { class: 'ag-date' },
          h('span', { class: 'ag-day' }, String(dateObj(e.date).getUTCDate())), ' ',
          h('span', { class: 'ag-mon' }, MON[dateObj(e.date).getUTCMonth()]),
          h('span', { class: 'ag-wd' }, weekday(e.date).slice(0, 3)));

    var meta = [c.funder, shortAmount(c.amount), FORMAT[c.format], stageText(c)].filter(Boolean).join(' \u00b7 ');
    var more = [];
    more.push(fitPhrase(c));
    var others = c._dls.filter(function (d) { return parse(d.date) >= T && d.date !== e.date && d.label !== 'Opens'; });
    if (e.kind === 'opens' && c._next) more.push(stageLabel(c._next.label) + ' ' + shortDate(c._next.date));
    else if (others.length && isDue(e)) more.push('Then: ' + others.map(function (d) { return stageLabel(d.label).toLowerCase() + ' ' + dayMon(d.date); }).join(', '));
    var extra = extrasLine(c);

    return h('li', { class: 'ag-row' + (expected ? ' is-expected' : '') + (e.kind === 'opens' ? ' is-opens' : '') },
      dateBlock,
      h('div', { class: 'ag-main' },
        h('p', { class: 'ag-kicker' + (e.kind === 'invited' ? ' is-invited' : '') }, eventWords(e)),
        callLink(c, 'ag-name'),
        h('p', { class: 'ag-meta' }, meta),
        h('p', { class: 'ag-meta' }, more.join(' \u00b7 ')),
        expected && c.timing ? h('p', { class: 'ag-meta' }, c.timing) : null,
        extra ? h('p', { class: 'ag-meta ag-links' }, extra) : null),
      h('p', { class: 'ag-left' + (n !== null && isDue(e) && n <= 21 ? ' is-soon' : '') }, expected ? 'around ' + MON[+e.month.split('-')[1] - 1] : relDays(n)));
  }

  function moreBlock(title, items, note) {
    var det = h('details', { class: 'more' },
      h('summary', null, title + ' ', h('span', { class: 'quiet' }, '(' + items.length + ')')));
    if (note) det.appendChild(h('p', { class: 'quiet small' }, note));
    var ul = h('ul', { class: 'compact' });
    items.forEach(function (c) {
      ul.appendChild(h('li', null,
        h('div', null,
          callLink(c),
          h('p', { class: 'sub' }, [c.funder, fitText(c)].join(' \u00b7 '))),
        h('p', { class: 'sub' }, c.timing || '')));
    });
    det.appendChild(ul);
    return det;
  }

  /* ---------- Calls ---------- */

  function viewCalls() {
    var frag = document.createDocumentFragment();
    frag.appendChild(pageHead('All calls',
      'Every call in three groups: schemes open to all disciplines, thematic calls that fit several departments, and funders that serve one field. Field-specific funders are listed per department.'));
    var res = h('div', { class: 'results' });
    frag.appendChild(filterRow({ calls: true, sort: true }, function () { renderCalls(res); }));
    frag.appendChild(res);
    renderCalls(res);
    return frag;
  }

  function renderCalls(res) {
    res.replaceChildren();
    var list = DATA.calls.filter(function (c) { return c._kind !== 'closed' && matches(c); });
    res.appendChild(h('p', { class: 'count', role: 'status' }, plural(list.length, 'call', 'calls') + deptSuffix() + '.'));

    var nav = h('ul', { class: 'layer-nav' });
    DATA.layers.forEach(function (L) {
      var n = list.filter(function (c) { return c.layer === L.id; }).length;
      nav.appendChild(h('li', null, h('a', { href: '#layer-' + L.id, onclick: jumpTo('layer-' + L.id) }, L.label), ' ', h('span', { class: 'quiet' }, '(' + n + ')')));
    });
    res.appendChild(nav);

    DATA.layers.forEach(function (L) {
      var items = sortCalls(list.filter(function (c) { return c.layer === L.id; }));
      res.appendChild(h('h2', { id: 'layer-' + L.id }, L.label));
      res.appendChild(h('p', { class: 'layer-note' }, L.note));
      if (!items.length) { res.appendChild(h('p', { class: 'empty' }, 'None match these filters.')); return; }
      if (L.id !== 'field') { res.appendChild(callsTable(items, L.label)); return; }
      var depts = state.p ? DATA.programmes.filter(function (p) { return p.id === state.p; }) : DATA.programmes;
      var sub = h('ul', { class: 'dept-nav' });
      depts.forEach(function (p) {
        var n = items.filter(function (c) { return (c.programmes || []).some(function (x) { return x.id === p.id; }); }).length;
        if (depts.length > 1) sub.appendChild(h('li', null, h('a', { href: '#dept-' + p.id, onclick: jumpTo('dept-' + p.id) }, p.dept), ' ', h('span', { class: 'quiet' }, '(' + n + ')')));
      });
      if (depts.length > 1) res.appendChild(sub);
      depts.forEach(function (p) {
        var mine = items.filter(function (c) { return (c.programmes || []).some(function (x) { return x.id === p.id; }); });
        res.appendChild(h('h3', { id: 'dept-' + p.id, class: 'dept-head' }, p.dept, h('span', { class: 'quiet' }, ' \u00b7 ' + plural(mine.length, 'funder call', 'funder calls'))));
        if (!mine.length) { res.appendChild(h('p', { class: 'empty' }, 'None match these filters.')); return; }
        res.appendChild(callsTable(mine, 'Field-specific funders for ' + p.dept));
      });
    });

    res.appendChild(h('div', { class: 'downloads' },
      h('button', { class: 'linkish', type: 'button', onclick: function () { downloadCSV(list); } }, 'Download these calls (CSV)'),
      h('button', { class: 'linkish', type: 'button', onclick: function () { downloadICS(list, 'feb-grant-deadlines.ics'); } }, 'Add these deadlines to your calendar (.ics)')));
  }

  function jumpTo(id) {
    return function (e) {
      e.preventDefault();
      var el = document.getElementById(id);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
  }

  function nextCell(c) {
    if (c._kind === 'dated') {
      var n = daysLeft(c._next.date);
      return [h('span', { class: n <= 21 ? 'is-soon' : null }, shortDate(c._next.date)),
        h('span', { class: 'row-sub' }, [stageLabel(c._next.label), c._next.confirmed === false ? 'provisional' : '', c.status === 'open' ? 'open now' : (c._opens ? 'opens ' + dayMon(c._opens.date) : '')].filter(Boolean).join(', '))];
    }
    if (c._kind === 'rolling') return 'Any time';
    if (c._kind === 'closed') return 'Closed';
    if (c._exp.length) return [h('span', null, 'Expected ' + MON[+c._exp[0].month.split('-')[1] - 1] + ' ' + c._exp[0].month.slice(0, 4)), h('span', { class: 'row-sub' }, stageLabel(c._exp[0].label) + ', not announced')];
    if (c._opens) return [h('span', null, 'Opens ' + shortDate(c._opens.date)), h('span', { class: 'row-sub' }, 'closing date not announced')];
    return 'Not announced';
  }

  function callsTable(items, caption, opts) {
    opts = opts || {};
    var table = h('table', { class: 'data calls' },
      h('caption', { class: 'sr-only' }, caption),
      h('thead', null, h('tr', null,
        h('th', { scope: 'col' }, 'Call'),
        h('th', { scope: 'col' }, 'Amount'),
        h('th', { scope: 'col' }, 'Type and stage'),
        h('th', { scope: 'col' }, 'Next date'),
        h('th', { scope: 'col' }, 'Fits'))));
    var tb = h('tbody');
    items.forEach(function (c) {
      var extra = opts.noExtras ? null : extrasLine(c);
      tb.appendChild(h('tr', null,
        h('td', null,
          callLink(c),
          h('span', { class: 'row-sub' }, c.funder),
          extra ? h('span', { class: 'row-sub row-links' }, extra) : null),
        h('td', { 'data-label': 'Amount' }, shortAmount(c.amount) || 'Not stated'),
        h('td', { 'data-label': 'Type' }, FORMAT[c.format] || '', h('span', { class: 'row-sub' }, stageText(c))),
        h('td', { 'data-label': 'Next date' }, nextCell(c)),
        h('td', { 'data-label': 'Fits' }, fitText(c))));
    });
    table.appendChild(tb);
    return table;
  }

  /* ---------- One call ---------- */

  function viewCall(id) {
    var c = DATA.calls.filter(function (x) { return x.id === id; })[0];
    var frag = document.createDocumentFragment();
    frag.appendChild(h('a', { class: 'back', href: '#/calls' }, 'All calls'));
    if (!c) {
      frag.appendChild(pageHead('Call not found', 'This call is no longer listed. It may have closed or been replaced by a newer round.'));
      return frag;
    }
    frag.appendChild(pageHead(c.name, null, c.funder + ' \u00b7 ' + layer(c.layer).label));
    frag.appendChild(h('p', { class: 'status-line' }, statusSentence(c)));

    frag.appendChild(h('dl', { class: 'keyfacts' },
      kf('Amount', c.amount || 'Not stated'),
      kf('Duration', c.duration && c.duration !== 'Not stated' ? c.duration : 'Not stated'),
      kf('Type', FORMAT[c.format] || ''),
      kf('Career stage', stageText(c)),
      kf('Fits', fitText(c)),
      kf('Funder', FUNDER[c.funderType] || '')));

    frag.appendChild(h('h2', null, 'Dates'));
    frag.appendChild(rail(c));
    if (c._dls.some(function (d) { return parse(d.date) >= T && d.label !== 'Opens'; }) || c._inv.length) {
      frag.appendChild(h('div', { class: 'downloads tight' },
        h('button', { class: 'linkish', type: 'button', onclick: function () { downloadICS([c], c.id + '.ics'); } }, 'Add these dates to your calendar (.ics)')));
    }

    frag.appendChild(h('div', { class: 'two-col' },
      h('section', null, h('h2', null, 'What it funds'), h('p', null, c.summary)),
      h('section', null, h('h2', null, 'Who can apply'), h('p', null, c.eligibility))));

    frag.appendChild(h('h2', null, c.layer === 'open' ? 'Fits all departments' : 'Fits these departments'));
    if (c.layer === 'open') frag.appendChild(h('p', null, 'This scheme is open to every discipline, so it fits every FEB department.'));
    else {
      var ul = h('ul', { class: 'fit-list' });
      DATA.programmes.forEach(function (p) {
        var x = (c.programmes || []).filter(function (y) { return y.id === p.id; })[0];
        if (x) ul.appendChild(h('li', null, h('strong', null, p.dept), x.why ? '. ' + x.why : ''));
      });
      frag.appendChild(ul);
    }
    if ((c.themes || []).length) frag.appendChild(h('p', { class: 'quiet small' }, 'Themes: ' + c.themes.map(themeLabel).join(', ') + '.'));

    if (c.notes || c.successRate) {
      frag.appendChild(h('h2', null, 'Good to know'));
      if (c.successRate) frag.appendChild(h('p', null, 'Success rate: ' + c.successRate));
      if (c.notes) frag.appendChild(h('p', null, linkify(c.notes)));
    }

    if (c._guide) frag.appendChild(guideDigest(c._guide));

    frag.appendChild(atFeb(c));

    if (c._guide) {
      var aw = AWARDS_BY_GUIDE[c._guide.id] || [];
      if (aw.length) {
        frag.appendChild(h('h2', null, 'FEB colleagues with experience'));
        frag.appendChild(h('p', { class: 'quiet' }, 'Colleagues who received a grant in this family since 2023, from public FEB and UG announcements. Ask them about their application.'));
        frag.appendChild(peopleList(aw));
      }
    }

    frag.appendChild(h('h2', null, 'Source'));
    frag.appendChild(h('p', null, ext(c.sourceUrl, c.sourceLabel || 'Funder\u2019s page'), ', checked ' + longDate(c.checked) + '. Check the funder\u2019s page before you plan: dates and rules can change between rounds.'));
    return frag;
  }

  function kf(label, value) {
    return h('div', { class: 'kf' }, h('dt', null, label), h('dd', null, value));
  }

  function statusSentence(c) {
    var d = c._next;
    if (c._kind === 'dated') {
      var lead = c.status === 'open' ? 'Open now. ' : (c.status === 'forthcoming' ? 'Announced, not open yet. ' : '');
      if (c._opens && c.status !== 'open') lead += 'Opens ' + weekday(c._opens.date) + ' ' + longDate(c._opens.date) + '. ';
      var what = isMainDeadline(d.label) ? 'The deadline is' : 'The next date is the ' + d.label.toLowerCase() + ',';
      return lead + what + ' ' + weekday(d.date) + ' ' + longDate(d.date) + (d.time ? ' at ' + d.time : '') +
        ' (' + relDays(daysLeft(d.date)) + ')' + (d.confirmed === false ? '. The funder marks this date as provisional.' : '.');
    }
    if (c._kind === 'rolling') return 'Rolling. You can apply at any time.';
    if (c._kind === 'closed') return 'Closed. No next round has been announced yet.';
    var s = '';
    if (c._opens) s = 'The next round opens on ' + weekday(c._opens.date) + ' ' + longDate(c._opens.date) + '. No closing date has been published.';
    else if (c._exp.length) s = 'The next round has no published date yet. Based on the last round, expect the ' + stageLabel(c._exp[0].label).toLowerCase() + ' around ' + monthLabel(c._exp[0].month) + '.';
    else s = 'The next round has no published date yet.';
    if (c._inv.length) s += ' For invited applicants: ' + c._inv.map(function (d) { return d.label.charAt(0).toLowerCase() + d.label.slice(1) + ', due ' + weekday(d.date) + ' ' + longDate(d.date) + (d.time ? ' at ' + d.time : ''); }).join('; ') + '.';
    return s;
  }

  function rail(c) {
    var items = [];
    c._dls.forEach(function (d) { items.push({ t: parse(d.date), date: d.date, label: d.label === 'Opens' ? 'Call opens' : stageLabel(d.label), time: d.time, prov: d.confirmed === false, kind: d.label === 'Opens' ? 'opens' : 'deadline' }); });
    (c.invited || []).forEach(function (d) { items.push({ t: parse(d.date), date: d.date, label: d.label + ' (invited applicants only)', time: d.time, kind: 'invited' }); });
    c._exp.forEach(function (e) { items.push({ t: monthMid(e.month), month: e.month, label: stageLabel(e.label) + ', expected', kind: 'expected' }); });
    items.push({ t: T, label: 'Today', kind: 'today', date: monthKey(T) + '-' + ('0' + dateObj(T).getUTCDate()).slice(-2) });
    items.sort(function (a, b) { return a.t - b.t || (a.kind === 'today' ? -1 : 1); });
    var ol = h('ol', { class: 'rail' });
    items.forEach(function (it) {
      var past = it.kind !== 'today' && it.t < T && it.kind !== 'expected';
      var when = it.kind === 'expected' ? 'Around ' + monthLabel(it.month) : weekday(it.date) + ' ' + longDate(it.date);
      var n = it.kind === 'expected' || it.kind === 'today' ? null : daysLeft(it.date);
      ol.appendChild(h('li', { class: 'rail-item rail-' + it.kind + (past ? ' is-past' : '') + (it.prov ? ' is-prov' : '') + (n !== null && n >= 0 && n <= 21 && it.kind !== 'opens' ? ' is-soon' : '') },
        h('span', { class: 'rail-dot', 'aria-hidden': 'true' }),
        h('span', { class: 'rail-label' }, it.label),
        h('span', { class: 'rail-when' }, when, it.time ? ', ' + it.time : '', it.prov ? ' (provisional)' : ''),
        h('span', { class: 'rail-left' }, n === null ? '' : (past ? 'passed' : relDays(n)))));
    });
    if (items.length === 1) ol.appendChild(h('li', { class: 'rail-item rail-none' }, h('span', { class: 'rail-dot', 'aria-hidden': 'true' }), h('span', { class: 'rail-label' }, 'No dates published'), h('span', { class: 'rail-when' }, c.timing || '')));
    var wrap = h('div', { class: 'rail-wrap' }, ol);
    if (c.timing) wrap.appendChild(h('p', { class: 'quiet small' }, c.timing));
    return wrap;
  }

  function guideDigest(g) {
    var sec = h('section', { class: 'digest' });
    sec.appendChild(h('h2', null, 'Tips for this scheme'));
    sec.appendChild(h('p', { class: 'quiet' }, 'From the guide ', h('a', { href: '#/guide/' + g.id }, g.title), ', based on the funder\u2019s own rules and published advice.'));
    if ((g.assessment || []).length) {
      sec.appendChild(h('h3', null, 'How proposals are assessed'));
      sec.appendChild(h('ul', { class: 'plain' }, g.assessment.slice(0, 4).map(function (x) { return h('li', null, x.text, sourceLink(x.url)); })));
    }
    if ((g.successRates || []).length) {
      sec.appendChild(h('h3', null, 'Success rates'));
      sec.appendChild(h('ul', { class: 'plain' }, g.successRates.slice(0, 3).map(function (x) { return h('li', null, x.text, sourceLink(x.url)); })));
    }
    if ((g.tips || []).length) {
      sec.appendChild(h('h3', null, 'Tips'));
      sec.appendChild(h('ol', { class: 'tips' }, g.tips.slice(0, 6).map(function (x) { return h('li', null, x.text, sourceLink(x.url)); })));
    }
    sec.appendChild(h('p', null, h('a', { href: '#/guide/' + g.id }, 'Full guide: procedure, planning, pitfalls and support')));
    return sec;
  }

  function lars() {
    var contacts = (DATA.apply.contacts || []);
    for (var i = 0; i < contacts.length; i++) if (/van den Brink/.test(contacts[i].name)) return contacts[i];
    return { name: 'Lars van den Brink', role: 'FEB funding officer' };
  }

  function contactLinks(p) {
    var bits = [];
    if (p.email) bits.push(h('a', { href: 'mailto:' + p.email }, p.email));
    if (p.phone) bits.push(h('a', { href: 'tel:' + p.phone.replace(/[^+\d]/g, '') }, p.phone));
    if (p.url) bits.push(ext(p.url, 'Staff page'));
    var out = [];
    bits.forEach(function (b, i) { if (i) out.push(' \u00b7 '); out.push(b); });
    return out;
  }

  function atFeb(c) {
    var L = lars();
    var sec = h('section', { class: 'atfeb' });
    sec.appendChild(h('h2', null, 'Applying from FEB'));
    sec.appendChild(h('ol', { class: 'steps compact-steps' },
      h('li', null, h('strong', null, 'Contact the funding officer first. '), L.name + (L.role ? ', ' + L.role : '') + '. ', contactLinks(L)),
      h('li', null, h('strong', null, 'Then talk to your department head and research director '), 'about your plan, your time, and how the project fits the department.'),
      h('li', null, h('a', { href: '#/apply' }, 'All steps, internal deadlines and support at FEB'), '.')));
    var internal = internalFor(c);
    if (c.internalSteps || internal.length) {
      sec.appendChild(h('h3', null, 'Internal UG and FEB steps for this scheme'));
      if (c.internalSteps) sec.appendChild(h('p', null, linkify(c.internalSteps)));
      internal.forEach(function (s) { sec.appendChild(h('p', null, s.text, sourceLink(s.url))); });
    }
    return sec;
  }

  function internalFor(c) {
    var list = (DATA.apply.internal && DATA.apply.internal.length ? DATA.apply.internal : DATA.meta.internal) || [];
    return list.filter(function (s) {
      return (s.match || []).some(function (prefix) { return c.id.indexOf(prefix) === 0; });
    });
  }

  function peopleList(awards) {
    var ul = h('ul', { class: 'people' });
    awards.slice().sort(function (a, b) { return b.announced.localeCompare(a.announced); }).forEach(function (a) {
      ul.appendChild(h('li', null,
        h('span', { class: 'people-names' }, namesText(a.people)),
        h('span', { class: 'people-meta' }, [schemeName(a), String(a.year)].join(', ') + ': ', ext(a.sourceUrl, a.title))));
    });
    return ul;
  }

  function schemeName(a) {
    var s = a.scheme && a.scheme !== 'Not stated' ? a.scheme : '';
    var f = a.funder || '';
    if (!s) return f;
    if (s.indexOf(f) > -1) return s;
    if (f.indexOf(s) > -1) return f;
    if (f.length < 16) return f + ' ' + s;
    return s.length <= 5 ? f : s;
  }

  function namesText(people) {
    var groups = {}, order = [];
    (people || []).forEach(function (p) {
      var k = p.programme && p.programme !== 'unknown' ? p.programme : '';
      if (!groups[k]) { groups[k] = []; order.push(k); }
      groups[k].push(p.name);
    });
    return order.map(function (k) { return joinAnd(groups[k]) + (k ? ' (' + deptShort(k) + ')' : ''); }).join('; ');
  }

  /* ---------- Guides ---------- */

  function viewGuides() {
    var frag = document.createDocumentFragment();
    frag.appendChild(pageHead('Tips by scheme',
      'Guides to the main funding schemes: how selection works, how proposals are scored, success rates, what to prepare when, common reasons for rejection, and where to get help. Every point links to the funder\u2019s or the UG\u2019s own page.'));
    if (!DATA.guides.length) { frag.appendChild(h('p', { class: 'empty' }, 'The guides are being written.')); return frag; }
    var listed = {};
    GUIDE_SECTIONS.concat([{ label: 'Other guides', ids: DATA.guides.map(function (g) { return g.id; }) }]).forEach(function (s) {
      var gs = s.ids.map(function (id) { return GUIDES[id]; }).filter(function (g) { return g && !listed[g.id]; });
      if (!gs.length) return;
      frag.appendChild(h('h2', null, s.label));
      var ul = h('ul', { class: 'guide-list' });
      gs.forEach(function (g) {
        listed[g.id] = true;
        var nCalls = (CALLS_BY_GUIDE[g.id] || []).filter(function (c) { return c._kind !== 'closed'; }).length;
        var nPeople = colleagues(g.id).length;
        var facts = [];
        if (nCalls) facts.push(plural(nCalls, 'call', 'calls') + ' on this dashboard');
        if (nPeople) facts.push(plural(nPeople, 'FEB colleague', 'FEB colleagues') + ' with experience');
        ul.appendChild(h('li', null,
          h('a', { class: 'row-name', href: '#/guide/' + g.id }, g.title),
          h('p', { class: 'sub' }, g.summary),
          facts.length ? h('p', { class: 'sub quiet' }, facts.join(' \u00b7 ')) : null));
      });
      frag.appendChild(ul);
    });
    return frag;
  }

  function viewGuide(id, part) {
    var g = GUIDES[id];
    var frag = document.createDocumentFragment();
    frag.appendChild(h('a', { class: 'back', href: '#/guides' }, 'Tips by scheme'));
    if (!g) { frag.appendChild(pageHead('Guide not found', null)); return frag; }
    frag.appendChild(pageHead(g.title, g.summary, g.funder));

    var toc = [];
    function section(title, id2, build) {
      var content = build();
      if (!content) return;
      toc.push([title, id2]);
      body.appendChild(h('h2', { id: 'g-' + id2 }, title));
      append(body, content);
    }
    var body = h('div', { class: 'guide-body' });

    section('Schemes at a glance', 'schemes', function () {
      if (!(g.schemes || []).length) return null;
      var t = h('table', { class: 'data guide-schemes' },
        h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Scheme'), h('th', { scope: 'col' }, 'Amount and duration'), h('th', { scope: 'col' }, 'Who can apply'), h('th', { scope: 'col' }, 'Rounds'))));
      var tb = h('tbody');
      g.schemes.forEach(function (s) {
        tb.appendChild(h('tr', null,
          h('td', null, h('strong', null, s.name), sourceLink(s.url)),
          h('td', { 'data-label': 'Amount' }, s.amount || '', s.duration ? h('span', { class: 'row-sub' }, s.duration) : null),
          h('td', { 'data-label': 'Who' }, s.who || ''),
          h('td', { 'data-label': 'Rounds' }, s.rounds || '')));
      });
      t.appendChild(tb);
      return t;
    });
    section('How selection works', 'procedure', function () {
      if (!(g.procedure || []).length) return null;
      return h('ol', { class: 'steps' }, g.procedure.map(function (s) { return h('li', null, h('strong', null, s.step + '. '), s.text, sourceLink(s.url)); }));
    });
    section('How proposals are assessed', 'assessment', function () {
      if (!(g.assessment || []).length) return null;
      return h('ul', { class: 'plain' }, g.assessment.map(function (x) { return h('li', null, x.text, sourceLink(x.url)); }));
    });
    section('Success rates', 'rates', function () {
      if (!(g.successRates || []).length) return null;
      return [h('ul', { class: 'plain' }, g.successRates.map(function (x) { return h('li', null, x.text, sourceLink(x.url)); })),
        h('p', { class: 'quiet small' }, 'As published by the funder. Rates differ by round, domain and panel.')];
    });
    section('What to do when', 'planning', function () {
      if (!(g.planning || []).length) return null;
      return h('ol', { class: 'plan' }, g.planning.map(function (x) {
        return h('li', null, h('span', { class: 'plan-when' }, x.when), h('span', { class: 'plan-what' }, x.text, sourceLink(x.url)));
      }));
    });
    section('Tips', 'tips', function () {
      if (!(g.tips || []).length) return null;
      return h('ol', { class: 'tips' }, g.tips.map(function (x) { return h('li', null, x.text, sourceLink(x.url)); }));
    });
    section('Common pitfalls', 'pitfalls', function () {
      if (!(g.pitfalls || []).length) return null;
      return h('ul', { class: 'plain' }, g.pitfalls.map(function (x) { return h('li', null, x.text, sourceLink(x.url)); }));
    });
    section('Support', 'support', function () {
      var L = lars();
      var items = [h('li', null, 'At FEB, start with the funding officer, ' + L.name + ': ', contactLinks(L), '.')];
      (g.support || []).forEach(function (x) { items.push(h('li', null, x.text, sourceLink(x.url))); });
      return h('ul', { class: 'plain' }, items);
    });
    section('Calls on this dashboard', 'calls', function () {
      var cs = sortCalls((CALLS_BY_GUIDE[g.id] || []).filter(function (c) { return c._kind !== 'closed'; }));
      if (!cs.length) return null;
      return callsTable(cs, 'Calls covered by this guide', { noExtras: true });
    });
    section('FEB colleagues with experience', 'experience', function () {
      var aw = AWARDS_BY_GUIDE[g.id] || [];
      if (!aw.length) return null;
      return [h('p', { class: 'quiet' }, 'Grants in this family that FEB and UG news announced since 2023. Ask these colleagues about their application.'), peopleList(aw)];
    });
    section('Official links', 'links', function () {
      if (!(g.links || []).length) return null;
      return h('ul', { class: 'plain' }, g.links.map(function (x) { return h('li', null, ext(x.url, x.label), h('span', { class: 'quiet small' }, ' ' + host(x.url))); }));
    });

    var nav = h('nav', { class: 'toc', 'aria-label': 'On this page' }, h('p', { class: 'label' }, 'On this page'),
      h('ul', null, toc.map(function (t) { return h('li', null, h('a', { href: '#g-' + t[1], onclick: jumpTo('g-' + t[1]) }, t[0])); })));
    frag.appendChild(h('div', { class: 'guide-grid' }, nav, body));
    frag.appendChild(h('p', { class: 'quiet small checked' }, 'Checked on the official pages on ' + longDate(g.checked) + '.'));
    if (part) setTimeout(function () { var el = document.getElementById('g-' + part); if (el) el.scrollIntoView({ block: 'start' }); }, 0);
    return frag;
  }

  /* ---------- Experience at FEB ---------- */

  function viewExperience() {
    var frag = document.createDocumentFragment();
    frag.appendChild(pageHead('Experience at FEB',
      'Which grants FEB colleagues have received since 2023, and who to ask about them. The list comes from public FEB and UG announcements; not every grant gets a news item.'));
    var res = h('div', { class: 'results' });
    var bar = h('div', { class: 'view-bar' });
    frag.appendChild(filterRow({ people: true }, function () { renderExperience(res, bar); }));
    frag.appendChild(bar);
    frag.appendChild(res);
    renderExperience(res, bar);
    return frag;
  }

  function awardMatches(a) {
    if (state.p && !(a.people || []).some(function (p) { return p.programme === state.p; })) return false;
    if (state.q) {
      var words = state.q.toLowerCase().split(/\s+/).filter(Boolean);
      for (var i = 0; i < words.length; i++) if (a._search.indexOf(words[i]) < 0) return false;
    }
    return true;
  }

  function renderExperience(res, bar) {
    res.replaceChildren();
    bar.replaceChildren();
    var list = DATA.awards.filter(awardMatches);
    var names = {};
    list.forEach(function (a) { (a.people || []).forEach(function (p) { if (!state.p || p.programme === state.p) names[p.name] = true; }); });
    bar.appendChild(h('p', { class: 'count', role: 'status' }, plural(Object.keys(names).length, 'colleague', 'colleagues') + deptSuffix() + ' with experience of ' + plural(schemeKeys(list).length, 'scheme', 'schemes') + '.'));
    bar.appendChild(viewSwitch('expView', [['scheme', 'By scheme'], ['person', 'By colleague']], function () { renderExperience(res, bar); }, 'Arrange by'));
    if (!list.length) { res.appendChild(h('p', { class: 'empty' }, 'No grants match these filters.')); return; }
    if (state.expView === 'person') { res.appendChild(byPerson(list)); return; }

    DATA.groups.forEach(function (g) {
      var inGroup = list.filter(function (a) { return a.group === g.id; });
      if (!inGroup.length) return;
      res.appendChild(h('h2', { class: 'exp-group' }, g.label));
      var schemes = {};
      inGroup.forEach(function (a) { var k = schemeName(a); (schemes[k] = schemes[k] || []).push(a); });
      var dl = h('dl', { class: 'exp' });
      Object.keys(schemes).sort().forEach(function (k) {
        var aw = schemes[k];
        var guide = aw[0].guide && GUIDES[aw[0].guide] ? GUIDES[aw[0].guide] : null;
        dl.appendChild(h('dt', null, k, guide ? h('span', { class: 'exp-guide' }, h('a', { href: '#/guide/' + guide.id }, 'Tips')) : null));
        var dd = h('dd', null);
        aw.sort(function (a, b) { return b.announced.localeCompare(a.announced); }).forEach(function (a) {
          dd.appendChild(h('p', { class: 'exp-item' },
            h('span', { class: 'exp-names' }, namesText(a.people)), ' ',
            h('span', { class: 'quiet' }, String(a.year)), ' \u00b7 ',
            ext(a.sourceUrl, a.title)));
        });
        dl.appendChild(dd);
      });
      res.appendChild(dl);
    });
  }

  function schemeKeys(list) {
    var k = {};
    list.forEach(function (a) { k[schemeName(a)] = true; });
    return Object.keys(k);
  }

  function byPerson(list) {
    var people = {};
    list.forEach(function (a) {
      (a.people || []).forEach(function (p) {
        if (state.p && p.programme !== state.p) return;
        var x = people[p.name] = people[p.name] || { name: p.name, programme: p.programme, awards: [] };
        x.awards.push(a);
      });
    });
    var names = Object.keys(people).sort(function (a, b) { return surname(a).localeCompare(surname(b)); });
    var dl = h('dl', { class: 'exp exp-people' });
    names.forEach(function (n) {
      var p = people[n];
      dl.appendChild(h('dt', null, n, p.programme && p.programme !== 'unknown' ? h('span', { class: 'quiet' }, ' \u00b7 ' + deptShort(p.programme)) : null));
      var dd = h('dd', null);
      p.awards.sort(function (a, b) { return b.announced.localeCompare(a.announced); }).forEach(function (a) {
        dd.appendChild(h('p', { class: 'exp-item' }, h('span', { class: 'exp-names' }, schemeName(a)), ' ', h('span', { class: 'quiet' }, String(a.year)), ' \u00b7 ', ext(a.sourceUrl, a.title)));
      });
      dl.appendChild(dd);
    });
    return dl;
  }

  function surname(n) {
    var parts = n.split(' ');
    var i = 1;
    while (i < parts.length - 1 && /^(van|de|der|den|te|ten|la|le|von|du|da|di)$/i.test(parts[i])) i++;
    return parts.slice(Math.min(i, parts.length - 1)).join(' ').replace(/^(van|de|der|den|te|ten)\s+/i, '');
  }

  /* ---------- How to apply ---------- */

  function viewApply() {
    var A = DATA.apply;
    var L = lars();
    var frag = document.createDocumentFragment();
    frag.appendChild(pageHead('How to apply at FEB',
      'Talk to the faculty\u2019s funding officer before you write. The funding officer knows the internal deadlines, the support on offer, and what the faculty and the university must sign. Then discuss your plan with your department head and research director.'));

    frag.appendChild(h('section', { class: 'contact' },
      h('p', { class: 'label' }, 'Start here'),
      h('p', { class: 'contact-name' }, L.name),
      h('p', { class: 'contact-role' }, L.role || 'Funding officer, Faculty of Economics and Business'),
      h('p', null, contactLinks(L)),
      L.what ? h('p', { class: 'contact-what' }, L.what) : null));

    frag.appendChild(h('h2', null, 'Steps'));
    var steps = (A.steps || []);
    if (steps.length) {
      frag.appendChild(h('ol', { class: 'steps' }, steps.map(function (s) {
        return h('li', null, h('strong', null, s.title + '. '), linkify(s.text), sourceLink(s.url));
      })));
    } else {
      frag.appendChild(h('ol', { class: 'steps' },
        h('li', null, h('strong', null, 'Contact the funding officer. '), L.name + ' helps with the choice of scheme, internal deadlines, and support.'),
        h('li', null, h('strong', null, 'Discuss your plan with your department head and research director. '), 'They look at your time, the department\u2019s staffing, and the fit with the research programme.'),
        h('li', null, h('strong', null, 'Prepare the budget with FEB project control. ')),
        h('li', null, h('strong', null, 'Arrange the signatures the funder asks for. '))));
    }

    var internal = (A.internal && A.internal.length ? A.internal : DATA.meta.internal) || [];
    if (internal.length) {
      frag.appendChild(h('h2', null, 'Internal deadlines and selections'));
      frag.appendChild(h('p', { class: 'quiet' }, 'Some schemes have a UG or FEB step before the funder\u2019s deadline. Plan for it.'));
      var t = h('table', { class: 'data internal' },
        h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Scheme'), h('th', { scope: 'col' }, 'What the UG or FEB asks'), h('th', { scope: 'col' }, 'Internal date'))));
      var tb = h('tbody');
      internal.forEach(function (s) {
        tb.appendChild(h('tr', null,
          h('td', null, h('strong', null, s.scheme)),
          h('td', { 'data-label': 'What' }, linkify(s.text), sourceLink(s.url)),
          h('td', { 'data-label': 'Date' }, s.deadline ? shortDate(s.deadline) : 'Set per round')));
      });
      t.appendChild(tb);
      frag.appendChild(t);
    }

    var services = A.services || [];
    if (services.length) {
      frag.appendChild(h('h2', null, 'Support at the UG'));
      var dl = h('dl', { class: 'facts' });
      services.forEach(function (s) {
        dl.appendChild(h('dt', null, s.name));
        dl.appendChild(h('dd', null, h('p', null, linkify(s.text), sourceLink(s.url)), s.contact ? h('p', { class: 'quiet small' }, linkify(s.contact)) : null));
      });
      frag.appendChild(dl);
    }

    var others = (A.contacts || []).filter(function (p) { return p !== L; });
    if (others.length) {
      frag.appendChild(h('h2', null, 'Other contacts'));
      var ul = h('ul', { class: 'plain' });
      others.forEach(function (p) { ul.appendChild(h('li', null, h('strong', null, p.name), p.role ? ', ' + p.role : '', '. ', p.what ? p.what + ' ' : '', contactLinks(p))); });
      frag.appendChild(ul);
    }

    frag.appendChild(h('h2', null, 'Scheme by scheme'));
    frag.appendChild(h('p', null, 'The ', h('a', { href: '#/guides' }, 'tips by scheme'), ' cover the rules, scoring, success rates and planning of each major scheme. ',
      h('a', { href: '#/experience' }, 'Experience at FEB'), ' shows which colleagues have received a scheme, so you can ask them about it.'));
    return frag;
  }

  /* ---------- About ---------- */

  function viewAbout() {
    var m = DATA.meta;
    var frag = document.createDocumentFragment();
    frag.appendChild(pageHead('About this dashboard', null));
    frag.appendChild(h('p', null, 'This dashboard brings together the funding calls that matter to researchers at the Faculty of Economics and Business: ' +
      plural(DATA.calls.length, 'call', 'calls') + ', ' + plural(DATA.guides.length, 'scheme guide', 'scheme guides') + ', and ' + plural(DATA.awards.length, 'grant', 'grants') + ' that FEB colleagues received since 2023.'));
    frag.appendChild(h('h2', null, 'Seven departments, treated alike'));
    frag.appendChild(h('p', null, 'Every call is tagged with the departments it fits, each with a one-line reason. Each department hosts one FEBRI research programme:'));
    frag.appendChild(h('ul', null, DATA.programmes.map(function (p) { return h('li', null, h('strong', null, p.dept), p.programme && p.programme !== p.dept ? ' (programme ' + p.programme + ')' : ''); })));
    frag.appendChild(h('p', null, 'Choosing a department shows the schemes open to all disciplines, the thematic calls tagged for that department, and its own field-specific funders.'));
    frag.appendChild(h('h2', null, 'How the calls are checked'));
    frag.appendChild(h('p', null, 'Every call links to the funder\u2019s own page and shows the date it was last checked. The list is checked every week: dates and amounts are compared with the funder\u2019s page, closed calls move to their next round, and new calls are added. The last check was on ' + longDate(m.checked) + '.'));
    frag.appendChild(h('p', null, 'A date marked provisional is one the funder calls provisional. An expected round is a recurring scheme whose next dates are not announced; the timeline places it in the month of the last round, and the call page says what the funder wrote. Invited-only dates are the later stages of a round that already closed for new applicants.'));
    frag.appendChild(h('h2', null, 'Three groups'));
    frag.appendChild(h('ul', null, DATA.layers.map(function (L) { return h('li', null, h('strong', null, L.label + '. '), L.note); })));
    frag.appendChild(h('h2', null, 'Tips by scheme'));
    frag.appendChild(h('p', null, 'The guides summarise each funder\u2019s own rules, guides for applicants, statistics and published advice, and the UG\u2019s support pages. Each point links to its source.'));
    frag.appendChild(h('h2', null, 'Experience at FEB'));
    frag.appendChild(h('p', null, 'The grants come from public announcements in FEB Research News and other UG news pages from 2023 onwards. Not every grant gets a news item. The page shows who has experience with a scheme; it is not a ranking.'));
    frag.appendChild(h('h2', null, 'Who maintains it'));
    frag.appendChild(h('p', null, 'This is not an official FEB page. It is maintained by H.J. van de Brake. Suggestions and corrections are welcome at ',
      h('a', { href: 'mailto:h.j.van.de.brake@rug.nl?subject=FEB%20Grants%20Dashboard' }, 'h.j.van.de.brake@rug.nl'), '.'));
    return frag;
  }

  /* ---------- Tooltip ---------- */

  function bindTip(el, title, lines) {
    el.addEventListener('pointerenter', function (e) { showTip(e, title, lines); });
    el.addEventListener('pointermove', moveTip);
    el.addEventListener('pointerleave', hideTip);
    el.addEventListener('focus', function () { showTip({ target: el }, title, lines); });
    el.addEventListener('blur', hideTip);
  }

  function showTip(e, title, lines) {
    tip.replaceChildren(h('strong', null, title));
    (lines || []).filter(Boolean).forEach(function (l) { tip.appendChild(h('span', null, l)); });
    tip.hidden = false;
    if (e.clientX !== undefined) moveTip(e);
    else {
      var r = e.target.getBoundingClientRect();
      place(r.left + r.width / 2, r.top);
    }
  }

  function moveTip(e) { place(e.clientX, e.clientY); }

  function place(x, y) {
    var w = tip.offsetWidth, ht = tip.offsetHeight;
    var left = Math.min(Math.max(8, x - w / 2), window.innerWidth - w - 8);
    var top = y - ht - 14;
    if (top < 8) top = y + 18;
    tip.style.left = left + 'px';
    tip.style.top = top + 'px';
  }

  function hideTip() { tip.hidden = true; }

  /* ---------- Downloads ---------- */

  function csvCell(v) {
    var s = v === null || v === undefined ? '' : String(v);
    return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function downloadCSV(list) {
    var head = ['Call', 'Funder', 'Group', 'Type', 'Career stage', 'Amount', 'Next deadline', 'All dates', 'Expected', 'Fits', 'Themes', 'Who can apply', 'Source', 'Checked'];
    var lines = [head.join(',')];
    sortCalls(list).forEach(function (c) {
      lines.push([
        c.name, c.funder, layer(c.layer).label, FORMAT[c.format] || '', stageText(c), c.amount,
        c._next ? c._next.date : (c._kind === 'rolling' ? 'Any time' : 'Not announced'),
        c._dls.map(function (d) { return d.label + ' ' + d.date + (d.confirmed === false ? ' (provisional)' : ''); }).join('; '),
        (c.expected || []).map(function (e) { return e.label + ' around ' + e.month; }).join('; '),
        fitText(c), (c.themes || []).map(themeLabel).join('; '), c.eligibility, c.sourceUrl, c.checked
      ].map(csvCell).join(','));
    });
    save('\ufeff' + lines.join('\r\n'), 'feb-grant-calls.csv', 'text/csv;charset=utf-8');
  }

  function icsText(s) { return String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n'); }

  function fold(line) {
    var out = [], cur = '';
    for (var i = 0; i < line.length; i++) {
      cur += line[i];
      if (cur.length >= 73) { out.push(cur); cur = ' '; }
    }
    out.push(cur);
    return out.join('\r\n');
  }

  function downloadICS(list, filename) {
    var stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
    var lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//FEB Grants Dashboard//EN', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:FEB grant deadlines'];
    list.forEach(function (c) {
      var dates = (c._dls || []).filter(function (d) { return d.label !== 'Opens'; }).concat((c.invited || []).map(function (d) { return { label: d.label + ' (invited only)', date: d.date, time: d.time }; }));
      dates.forEach(function (d) {
        if (parse(d.date) < T) return;
        var start = d.date.replace(/-/g, '');
        var endDate = new Date(parse(d.date) + DAY).toISOString().slice(0, 10).replace(/-/g, '');
        lines.push('BEGIN:VEVENT');
        lines.push('UID:' + c.id + '-' + start + '-' + d.label.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '@feb-grants');
        lines.push('DTSTAMP:' + stamp);
        lines.push('DTSTART;VALUE=DATE:' + start);
        lines.push('DTEND;VALUE=DATE:' + endDate);
        lines.push(fold('SUMMARY:' + icsText(stageLabel(d.label) + ': ' + c.name)));
        lines.push(fold('DESCRIPTION:' + icsText([c.funder, d.time ? 'Time: ' + d.time : '', d.confirmed === false ? 'Provisional date' : '', c.sourceUrl].filter(Boolean).join('\n'))));
        lines.push(fold('URL:' + c.sourceUrl));
        lines.push('END:VEVENT');
      });
    });
    lines.push('END:VCALENDAR');
    save(lines.join('\r\n'), filename, 'text/calendar;charset=utf-8');
  }

  function save(text, filename, type) {
    var blob = new Blob([text], { type: type });
    var url = URL.createObjectURL(blob);
    var a = h('a', { href: url, download: filename });
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 500);
  }

  /* ---------- Heading stroke ---------- */

  function seedFrom(text) {
    var s = 7;
    for (var i = 0; i < text.length; i++) s = (s * 31 + text.charCodeAt(i)) % 2147483647;
    return s || 1;
  }

  function drawBrushes() {
    var svgs = main.querySelectorAll('svg.brush');
    for (var i = 0; i < svgs.length; i++) {
      var svg = svgs[i];
      var hd = svg.previousElementSibling;
      if (!hd) continue;
      var range = document.createRange();
      range.selectNodeContents(hd);
      var rects = range.getClientRects();
      var w = 0;
      for (var j = 0; j < rects.length; j++) w = Math.max(w, rects[j].width);
      w = Math.min(Math.max(w, 60), hd.clientWidth || w, 360);
      var seed = seedFrom(svg.getAttribute('data-seed') || 'x');
      var rnd = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      var n = 7, top = [], bot = [];
      for (var k = 0; k <= n; k++) {
        var x = (w * k) / n;
        var mid = 5.5 + (rnd() - 0.5) * 2.2;
        var th = (k === 0 || k === n) ? 0.35 : 1.0 + rnd() * 1.3;
        top.push([x, mid - th]);
        bot.push([x, mid + th]);
      }
      var pts = top.concat(bot.reverse());
      var d = 'M' + pts[0][0].toFixed(1) + ' ' + pts[0][1].toFixed(1);
      for (var m = 1; m < pts.length; m++) {
        var p0 = pts[m - 1], p1 = pts[m];
        var cx = ((p0[0] + p1[0]) / 2).toFixed(1), cy = ((p0[1] + p1[1]) / 2).toFixed(1);
        d += ' Q' + p0[0].toFixed(1) + ' ' + p0[1].toFixed(1) + ' ' + cx + ' ' + cy;
      }
      d += ' Z';
      svg.setAttribute('viewBox', '0 0 ' + w.toFixed(0) + ' 11');
      svg.setAttribute('width', w.toFixed(0));
      svg.replaceChildren();
      var path = document.createElementNS(SVGNS, 'path');
      path.setAttribute('d', d);
      path.setAttribute('fill', '#9e454b');
      path.setAttribute('fill-opacity', '0.9');
      svg.appendChild(path);
    }
  }

  /* ---------- Router ---------- */

  var routes = { '': viewTimeline, calls: viewCalls, call: viewCall, guides: viewGuides, guide: viewGuide, experience: viewExperience, apply: viewApply, about: viewAbout };
  var NAV = { '': 'timeline', call: 'calls', guide: 'guides' };
  var firstRender = true;

  function route() {
    hideTip();
    var hash = location.hash.replace(/^#\/?/, '');
    if (/^(g-|layer-|dept-|tl-m-|ag-m-)/.test(hash)) return; // in-page anchors
    var parts = hash.split('?');
    var path = parts[0].split('/');
    var name = path[0] || '';
    if (name === 'won') { location.replace('#/experience'); return; }
    if (name === 'deadlines') name = '';
    if (parts[1]) {
      var qp = new URLSearchParams(parts[1]);
      var p = qp.get('p');
      if (p !== null && (p === '' || dept(p))) { state.p = p; safeSet(localStorage, STORE_P, p); }
    }
    var view = routes[name] || viewTimeline;
    main.replaceChildren(view(path[1] ? decodeURIComponent(path[1]) : undefined, path[2]));
    var current = NAV[name] || name;
    var links = document.querySelectorAll('.nav a');
    for (var i = 0; i < links.length; i++) {
      if (links[i].getAttribute('data-route') === current) links[i].setAttribute('aria-current', 'page');
      else links[i].removeAttribute('aria-current');
    }
    var h1 = main.querySelector('h1');
    document.title = (h1 && name ? h1.textContent + ' \u00b7 ' : '') + 'FEB Grants Dashboard';
    drawBrushes();
    if (!firstRender) {
      if (!path[2]) window.scrollTo(0, 0);
      if (h1) h1.focus({ preventScroll: true });
    }
    firstRender = false;
  }

  function renderFoot() {
    foot.replaceChildren(
      h('p', null, 'Not an official FEB page. Maintained by H.J. van de Brake.'),
      h('p', null, 'Calls last checked ' + longDate(DATA.meta.checked) + '. ', h('a', { href: '#/about' }, 'About this dashboard'), '.'));
  }

  /* ---------- Loading ---------- */

  function load() {
    return fetch('data.json', { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error('No data file found.');
      return r.json();
    });
  }

  load().then(function (data) {
    DATA = data;
    prepare(DATA);
    if (state.p && !dept(state.p)) state.p = '';
    renderFoot();
    route();
    window.addEventListener('hashchange', route);
    var timer = null;
    window.addEventListener('resize', function () { clearTimeout(timer); timer = setTimeout(drawBrushes, 150); });
  }).catch(function (err) {
    main.replaceChildren(h('p', null, 'The dashboard could not load its data. ' + (err && err.message ? err.message : '')));
  });
})();
