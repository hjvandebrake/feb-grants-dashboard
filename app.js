/* FEB Grants Dashboard: one file, no dependencies.
   Data comes from data.json (local preview) or data.enc (published, password-protected).
   All text from the data is inserted with textContent, never as HTML. */
(function () {
  'use strict';

  var main = document.getElementById('main');
  var foot = document.getElementById('foot');
  var tip = document.getElementById('tooltip');

  var STORE_P = 'febgrants.programme';
  var STORE_KEY = 'febgrants.key';
  var DATA = null;

  var state = {
    p: safeGet(localStorage, STORE_P) || '',
    stage: '',
    format: '',
    q: '',
    win: '90',
    years: 'recent'
  };

  /* ---------- small helpers ---------- */

  function safeGet(store, key) { try { return store.getItem(key); } catch (e) { return null; } }
  function safeSet(store, key, val) { try { store.setItem(key, val); } catch (e) { /* private mode */ } }
  function safeDel(store, key) { try { store.removeItem(key); } catch (e) { /* ignore */ } }

  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === null || v === undefined || v === false) return;
        if (k === 'class') el.className = v;
        else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
        else el.setAttribute(k, v === true ? '' : v);
      });
    }
    for (var i = 2; i < arguments.length; i++) append(el, arguments[i]);
    return el;
  }

  function append(el, kid) {
    if (kid === null || kid === undefined || kid === false) return;
    if (Array.isArray(kid)) { kid.forEach(function (k) { append(el, k); }); return; }
    el.appendChild(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }

  function byName(a, b) { return a.name.localeCompare(b.name); }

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

  function today() { var n = new Date(); return Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()); }
  function parse(iso) { var p = iso.split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]); }
  function dateObj(iso) { return new Date(parse(iso)); }
  function longDate(iso) { var d = dateObj(iso); return d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()] + ' ' + d.getUTCFullYear(); }
  function shortDate(iso) { var d = dateObj(iso); return d.getUTCDate() + ' ' + MON[d.getUTCMonth()] + ' ' + d.getUTCFullYear(); }
  function dayMonth(iso) { var d = dateObj(iso); return d.getUTCDate() + ' ' + MON[d.getUTCMonth()]; }
  function weekday(iso) { return WEEKDAYS[dateObj(iso).getUTCDay()]; }
  function monthLabel(key) { var p = key.split('-'); return MONTHS[+p[1] - 1] + ' ' + p[0]; }
  function daysLeft(iso) { return Math.round((parse(iso) - today()) / DAY); }

  function relDays(n) {
    if (n === 0) return 'today';
    if (n === 1) return 'tomorrow';
    if (n < 14) return 'in ' + n + ' days';
    if (n < 63) return 'in ' + Math.round(n / 7) + ' weeks';
    var m = Math.round(n / 30.44);
    return 'in ' + m + ' month' + (m === 1 ? '' : 's');
  }

  /* ---------- labels ---------- */

  var FORMAT = {
    individual: 'Individual',
    consortium: 'Consortium',
    fellowship: 'Fellowship',
    network: 'Network or workshop',
    teaching: 'Teaching',
    prize: 'Prize'
  };

  var STAGE = { phd: 'PhD candidates', early: 'Early career', mid: 'Mid-career', senior: 'Senior', any: 'Any stage' };

  function programme(id) {
    for (var i = 0; i < DATA.programmes.length; i++) if (DATA.programmes[i].id === id) return DATA.programmes[i];
    return null;
  }

  function themeLabel(id) {
    for (var i = 0; i < DATA.themes.length; i++) if (DATA.themes[i].id === id) return DATA.themes[i].label;
    return id;
  }

  function layer(id) {
    for (var i = 0; i < DATA.layers.length; i++) if (DATA.layers[i].id === id) return DATA.layers[i];
    return { id: id, label: id, note: '' };
  }

  function fitText(c) {
    if (c.layer === 'open') return 'All programmes';
    var ids = (c.programmes || []).map(function (x) { return x.id; });
    if (ids.length >= DATA.programmes.length) return 'All programmes';
    return DATA.programmes.filter(function (p) { return ids.indexOf(p.id) > -1; })
      .map(function (p) { return p.short; }).join(', ');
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
    if (t.length > 60) t = t.slice(0, 60).replace(/[\s,.]+\S*$/, '') + '\u2026';
    return t;
  }

  function isMainDeadline(label) { return /^(deadline|closing date|full proposal|proposal|proposals|application|applications|submission)$/i.test(label || ''); }

  /* ---------- data preparation ---------- */

  function prepare(data) {
    var t = today();
    data.calls.forEach(function (c) {
      var dls = (c.deadlines || []).slice().sort(function (a, b) { return a.date.localeCompare(b.date); });
      var upcoming = dls.filter(function (d) { return d.label !== 'Opens' && parse(d.date) >= t; });
      c._dls = dls;
      c._next = upcoming[0] || null;
      c._opens = dls.filter(function (d) { return d.label === 'Opens' && parse(d.date) >= t; })[0] || null;
      if (c._next) c._kind = 'dated';
      else if (c.status === 'rolling') c._kind = 'rolling';
      else if (dls.some(function (d) { return d.label !== 'Opens'; }) && c.status !== 'expected') c._kind = 'closed';
      else c._kind = 'expected';
      c._search = [
        c.name, c.funder, c.summary, c.eligibility, c.amount,
        (c.themes || []).map(themeLabel).join(' '),
        (c.programmes || []).map(function (x) { return x.why; }).join(' ')
      ].join(' ').toLowerCase();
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
    if (state.q) {
      var words = state.q.toLowerCase().split(/\s+/).filter(Boolean);
      for (var i = 0; i < words.length; i++) if (c._search.indexOf(words[i]) < 0) return false;
    }
    return true;
  }

  function sortCalls(list) {
    var rank = { dated: 0, expected: 1, rolling: 2, closed: 3 };
    return list.slice().sort(function (a, b) {
      if (rank[a._kind] !== rank[b._kind]) return rank[a._kind] - rank[b._kind];
      if (a._kind === 'dated') return a._next.date.localeCompare(b._next.date) || byName(a, b);
      return byName(a, b);
    });
  }

  /* ---------- page pieces ---------- */

  function pageHead(title, lead) {
    return h('div', { class: 'page-head' },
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

  function searchField(onChange) {
    var input = h('input', { id: 'f-q', type: 'search', placeholder: 'Funder, topic or keyword', value: state.q, autocomplete: 'off' });
    var timer = null;
    input.addEventListener('input', function () {
      clearTimeout(timer);
      timer = setTimeout(function () { state.q = input.value.trim(); onChange(); }, 160);
    });
    return h('div', { class: 'field' }, h('label', { for: 'f-q' }, 'Search'), input);
  }

  function programmeOptions() {
    return [['', 'All programmes']].concat(DATA.programmes.map(function (p) { return [p.id, p.short]; }));
  }

  function filterRow(opts, onChange) {
    var row = h('form', { class: 'filters', role: 'search', onsubmit: function (e) { e.preventDefault(); } });
    row.appendChild(selectField('Programme', 'p', programmeOptions(), onChange));
    if (opts.calls) {
      row.appendChild(selectField('Career stage', 'stage', [['', 'Any stage'], ['phd', 'PhD candidate'], ['early', 'Early career'], ['mid', 'Mid-career'], ['senior', 'Senior']], onChange));
      row.appendChild(selectField('Type', 'format', [['', 'Any type']].concat(Object.keys(FORMAT).map(function (k) { return [k, FORMAT[k]]; })), onChange));
    }
    if (opts.window) {
      row.appendChild(selectField('Period', 'win', [['90', 'Next 3 months'], ['182', 'Next 6 months'], ['365', 'Next 12 months'], ['all', 'All dates']], onChange));
    }
    if (opts.years) {
      row.appendChild(selectField('Years', 'years', [['recent', '2025 and 2026'], ['all', '2023 to 2026'], ['2026', '2026'], ['2025', '2025'], ['2024', '2024'], ['2023', '2023']], onChange));
    }
    if (opts.calls) row.appendChild(searchField(onChange));
    return row;
  }

  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }

  function programmeSuffix() {
    if (!state.p) return '';
    var p = programme(state.p);
    return p ? ' for ' + p.short : '';
  }

  /* ---------- Deadlines ---------- */

  function viewDeadlines() {
    var frag = document.createDocumentFragment();
    frag.appendChild(pageHead('Grant deadlines',
      'Funding calls for researchers at the Faculty of Economics and Business, each checked on the funder\u2019s own page. Checked weekly; last check ' + longDate(DATA.meta.checked) + '.'));
    var res = h('div', { class: 'results' });
    frag.appendChild(filterRow({ calls: true, window: true }, function () { renderDeadlines(res); }));
    frag.appendChild(res);
    renderDeadlines(res);
    return frag;
  }

  function renderDeadlines(res) {
    res.replaceChildren();
    var list = DATA.calls.filter(matches);
    var limit = state.win === 'all' ? Infinity : today() + Number(state.win) * DAY;
    var dated = sortCalls(list.filter(function (c) { return c._kind === 'dated' && parse(c._next.date) <= limit; }));
    var later = list.filter(function (c) { return c._kind === 'dated' && parse(c._next.date) > limit; }).length;

    var period = state.win === 'all' ? '' : (' in the ' + { '90': 'next 3 months', '182': 'next 6 months', '365': 'next 12 months' }[state.win]);
    var countText = plural(dated.length, 'deadline', 'deadlines') + period + programmeSuffix() + '.';
    if (later) countText += ' ' + plural(later, 'more falls', 'more fall') + ' later.';
    res.appendChild(h('p', { class: 'count', role: 'status' }, countText));

    var key = null, ol = null;
    dated.forEach(function (c) {
      var k = c._next.date.slice(0, 7);
      if (k !== key) {
        key = k;
        res.appendChild(h('h2', { class: 'month' }, monthLabel(k)));
        ol = h('ol', { class: 'dl-list' });
        res.appendChild(ol);
      }
      ol.appendChild(deadlineRow(c));
    });
    if (!dated.length) res.appendChild(h('p', { class: 'empty' }, 'No deadlines match these filters in this period.'));

    var expected = list.filter(function (c) { return c._kind === 'expected'; }).sort(byName);
    var rolling = list.filter(function (c) { return c._kind === 'rolling'; }).sort(byName);
    if (expected.length) {
      res.appendChild(moreBlock('Dates not announced yet', expected,
        'Recurring schemes without a published date for the next round. The timing below is what the funder says, often about the last round.'));
    }
    if (rolling.length) res.appendChild(moreBlock('Apply any time', rolling, ''));
  }

  function deadlineRow(c) {
    var d = c._next;
    var n = daysLeft(d.date);
    var when = [isMainDeadline(d.label) ? '' : d.label, d.time, d.confirmed === false ? 'provisional date' : '']
      .filter(Boolean).join(', ');
    var meta = [when, c.funder, shortAmount(c.amount), FORMAT[c.format]];
    return h('li', { class: 'dl-row' },
      h('div', { class: 'dl-date' },
        h('span', { class: 'dl-day' }, String(dateObj(d.date).getUTCDate())), ' ',
        h('span', { class: 'dl-mon' }, MON[dateObj(d.date).getUTCMonth()]),
        h('span', { class: 'dl-wd' }, weekday(d.date).slice(0, 3))),
      h('div', { class: 'dl-main' },
        h('a', { class: 'dl-name', href: '#/call/' + encodeURIComponent(c.id) }, c.name),
        h('p', { class: 'dl-meta' }, meta.filter(Boolean).join(' \u00b7 '))),
      h('p', { class: 'dl-fit' }, fitText(c)),
      h('p', { class: 'dl-left' + (n <= 21 ? ' is-soon' : '') }, relDays(n)));
  }

  function moreBlock(title, items, note) {
    var det = h('details', { class: 'more' },
      h('summary', null, title + ' ', h('span', { class: 'quiet' }, '(' + items.length + ')')));
    if (note) det.appendChild(h('p', { class: 'quiet small' }, note));
    var ul = h('ul', { class: 'compact' });
    items.forEach(function (c) {
      ul.appendChild(h('li', null,
        h('div', null,
          h('a', { class: 'row-name', href: '#/call/' + encodeURIComponent(c.id) }, c.name),
          h('p', { class: 'sub' }, [c.funder, fitText(c)].join(' \u00b7 '))),
        h('p', { class: 'sub' }, c.timing || '')));
    });
    det.appendChild(ul);
    return det;
  }

  /* ---------- All calls ---------- */

  function viewCalls() {
    var frag = document.createDocumentFragment();
    frag.appendChild(pageHead('All calls',
      'Every call in three groups: schemes open to all disciplines, thematic calls that fit several programmes, and funders that serve one field. Choose your programme to see what fits you.'));
    var res = h('div', { class: 'results' });
    frag.appendChild(filterRow({ calls: true }, function () { renderCalls(res); }));
    frag.appendChild(res);
    renderCalls(res);
    return frag;
  }

  function renderCalls(res) {
    res.replaceChildren();
    var list = DATA.calls.filter(function (c) { return c._kind !== 'closed' && matches(c); });
    res.appendChild(h('p', { class: 'count', role: 'status' }, plural(list.length, 'call', 'calls') + programmeSuffix() + '.'));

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
      res.appendChild(callsTable(items, L.label));
    });

    res.appendChild(h('div', { class: 'downloads' },
      h('button', { class: 'linkish', type: 'button', onclick: function () { downloadCSV(list); } }, 'Download these calls (CSV)'),
      h('button', { class: 'linkish', type: 'button', onclick: function () { downloadICS(list, 'feb-grant-deadlines.ics'); } }, 'Add these deadlines to your calendar (.ics)')));
  }

  function jumpTo(id) {
    return function (e) {
      e.preventDefault();
      var el = document.getElementById(id);
      if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    };
  }

  function nextText(c) {
    if (c._kind === 'dated') return shortDate(c._next.date) + (c._next.confirmed === false ? ' (provisional)' : '');
    if (c._kind === 'rolling') return 'Any time';
    if (c._kind === 'closed') return 'Closed';
    return 'Not announced';
  }

  function callsTable(items, caption) {
    var table = h('table', { class: 'data calls' },
      h('caption', { class: 'sr-only' }, caption),
      h('thead', null, h('tr', null,
        h('th', { scope: 'col' }, 'Call'),
        h('th', { scope: 'col' }, 'Type'),
        h('th', { scope: 'col' }, 'Amount'),
        h('th', { scope: 'col', class: 'num' }, 'Next deadline'),
        h('th', { scope: 'col' }, 'Fits'))));
    var tb = h('tbody');
    items.forEach(function (c) {
      tb.appendChild(h('tr', null,
        h('td', null,
          h('a', { class: 'row-name', href: '#/call/' + encodeURIComponent(c.id) }, c.name),
          h('span', { class: 'row-sub' }, c.funder)),
        h('td', { 'data-label': 'Type' }, FORMAT[c.format] || ''),
        h('td', { 'data-label': 'Amount' }, shortAmount(c.amount) || 'Not stated'),
        h('td', { class: 'num', 'data-label': 'Next deadline' }, nextText(c)),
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
    frag.appendChild(h('div', { class: 'page-head' },
      h('h1', { tabindex: '-1' }, c.name),
      brush(c.name),
      h('p', { class: 'quiet' }, c.funder + ' \u00b7 ' + layer(c.layer).label)));
    frag.appendChild(h('p', { class: 'status-line' }, statusSentence(c)));

    var dl = h('dl', { class: 'facts' });
    function row(label, value) {
      if (value === null || value === undefined || value === '') return;
      dl.appendChild(h('dt', null, label));
      dl.appendChild(h('dd', null, value));
    }
    row('What it funds', c.summary);
    row('Who can apply', c.eligibility);
    row('Amount', c.amount);
    row('Duration', c.duration);
    if (c._dls.length) {
      var t = h('table', { class: 'dates' });
      c._dls.forEach(function (d) {
        t.appendChild(h('tr', null,
          h('td', null, d.label),
          h('td', null, weekday(d.date) + ' ' + longDate(d.date)),
          h('td', null, [d.time, d.confirmed === false ? 'provisional' : ''].filter(Boolean).join(', '))));
      });
      row('Dates', t);
    }
    if (c.timing) row('Timing', c.timing);
    if (c.layer === 'open') row('Fits', 'All programmes. This scheme is open to every discipline.');
    else {
      var ul = h('ul', { class: 'fit-list' });
      (c.programmes || []).forEach(function (x) {
        var p = programme(x.id);
        ul.appendChild(h('li', null, h('strong', null, p ? p.short : x.id), x.why ? ': ' + x.why : ''));
      });
      row('Fits', ul);
    }
    if ((c.themes || []).length) row('Themes', c.themes.map(themeLabel).join(', '));
    row('Type', FORMAT[c.format]);
    if ((c.stage || []).length) row('Career stage', c.stage.map(function (s) { return STAGE[s] || s; }).join(', '));
    row('Success rate', c.successRate);
    if (c.notes) row('Good to know', h('p', null, linkify(c.notes)));
    row('At UG and FEB', h('div', null,
      c.internalSteps ? h('p', null, c.internalSteps) : null,
      h('p', null, 'Tell your research director as soon as you start preparing. ', h('a', { href: '#/apply' }, 'How to apply at FEB'), '.')));
    row('Source', h('p', null, h('a', { href: c.sourceUrl, rel: 'noopener', target: '_blank' }, c.sourceLabel || 'Funder\u2019s page'), ', checked ' + longDate(c.checked) + '.'));
    frag.appendChild(dl);

    if (c._dls.filter(function (d) { return parse(d.date) >= today(); }).length) {
      frag.appendChild(h('div', { class: 'downloads' },
        h('button', { class: 'linkish', type: 'button', onclick: function () { downloadICS([c], c.id + '.ics'); } }, 'Add these dates to your calendar (.ics)')));
    }
    return frag;
  }

  function statusSentence(c) {
    var d = c._next;
    if (c._kind === 'dated') {
      var lead = c.status === 'open' ? 'Open. ' : (c.status === 'forthcoming' ? 'Announced, not open yet. ' : '');
      if (c._opens && c.status !== 'open') lead += 'Opens ' + longDate(c._opens.date) + '. ';
      var what = isMainDeadline(d.label) ? 'The deadline is' : 'The next date is the ' + d.label.toLowerCase() + ',';
      return lead + what + ' ' + weekday(d.date) + ' ' + longDate(d.date) + (d.time ? ' at ' + d.time : '') +
        ' (' + relDays(daysLeft(d.date)) + ')' + (d.confirmed === false ? '. The funder marks this date as provisional.' : '.');
    }
    if (c._kind === 'rolling') return 'Rolling. You can apply at any time.';
    if (c._kind === 'closed') return 'Closed. No next round has been announced yet.';
    if (c._opens) return 'The next round opens on ' + weekday(c._opens.date) + ' ' + longDate(c._opens.date) + '. No closing date has been published.';
    return 'The next round has no published date yet.';
  }

  /* ---------- Won at FEB ---------- */

  var GROUPS = [
    { id: 'individual', label: 'Individual and team grants', cls: 's1', match: ['individual', 'fellowship', 'prize'] },
    { id: 'consortium', label: 'Consortium grants', cls: 's2', match: ['consortium', 'network'] },
    { id: 'teaching', label: 'Teaching grants', cls: 's3', match: ['teaching'] }
  ];

  function groupOf(a) {
    for (var i = 0; i < GROUPS.length; i++) if (GROUPS[i].match.indexOf(a.format) > -1) return GROUPS[i].id;
    return 'individual';
  }

  function yearsSelected() {
    if (state.years === 'recent') return [2025, 2026];
    if (state.years === 'all') return [2023, 2024, 2025, 2026];
    return [Number(state.years)];
  }

  function yearsText() {
    var y = yearsSelected();
    return y.length === 1 ? String(y[0]) : y[0] + (y.length === 2 ? ' and ' : ' to ') + y[y.length - 1];
  }

  function viewWon() {
    var frag = document.createDocumentFragment();
    frag.appendChild(pageHead('Won at FEB',
      'Grants that FEB and UG news announced, by programme and type of funding. Use it to see where each programme\u2019s money comes from, and whom to ask about a scheme.'));
    var res = h('div', { class: 'results' });
    frag.appendChild(filterRow({ years: true }, function () { renderWon(res); }));
    frag.appendChild(res);
    renderWon(res);
    return frag;
  }

  function renderWon(res) {
    res.replaceChildren();
    var yrs = yearsSelected();
    var inYears = DATA.awards.filter(function (a) { return yrs.indexOf(a.year) > -1; });
    var shown = state.p ? inYears.filter(function (a) { return (a.programmes || []).indexOf(state.p) > -1; }) : inYears;

    res.appendChild(h('p', { class: 'count', role: 'status' },
      plural(shown.length, 'grant', 'grants') + ' announced in ' + yearsText() + programmeSuffix() + '. Public announcements only: not every grant gets a news item, and amounts are as announced.'));

    res.appendChild(h('h2', null, 'Where the grants come from'));
    res.appendChild(mixChart(inYears));

    var years = yrs.slice().sort(function (a, b) { return b - a; });
    years.forEach(function (y) {
      var items = shown.filter(function (a) { return a.year === y; })
        .sort(function (a, b) { return b.announced.localeCompare(a.announced) || a.title.localeCompare(b.title); });
      if (!items.length) return;
      res.appendChild(h('h2', { class: 'month' }, String(y) + ' \u00b7 ' + plural(items.length, 'grant', 'grants')));
      var ul = h('ul', { class: 'award-list' });
      items.forEach(function (a) { ul.appendChild(awardRow(a)); });
      res.appendChild(ul);
    });
  }

  function mixChart(awards) {
    var wrap = h('div', { class: 'mix-wrap' });
    var legend = h('ul', { class: 'legend', 'aria-label': 'Legend' });
    GROUPS.forEach(function (g) { legend.appendChild(h('li', null, h('span', { class: 'swatch ' + g.cls }), g.label)); });
    wrap.appendChild(legend);

    var rows = DATA.programmes.map(function (p) {
      var list = awards.filter(function (a) { return (a.programmes || []).indexOf(p.id) > -1; });
      return { id: p.id, label: p.short, list: list };
    });
    var unattributed = awards.filter(function (a) { return !(a.programmes || []).length; });
    if (unattributed.length) rows.push({ id: '', label: 'Programme not stated', list: unattributed });

    rows.forEach(function (r) {
      r.counts = {};
      GROUPS.forEach(function (g) { r.counts[g.id] = r.list.filter(function (a) { return groupOf(a) === g.id; }).length; });
      r.total = r.list.length;
    });
    var max = Math.max.apply(null, rows.map(function (r) { return r.total; }).concat([1]));

    var table = h('table', { class: 'data mix' },
      h('caption', { class: 'sr-only' }, 'Grants by programme and type, ' + yearsText()),
      h('thead', null, h('tr', null,
        h('th', { scope: 'col' }, 'Programme'),
        h('th', { scope: 'col', class: 'num' }, 'Individual and team'),
        h('th', { scope: 'col', class: 'num' }, 'Consortium'),
        h('th', { scope: 'col', class: 'num' }, 'Teaching'),
        h('th', { scope: 'col', class: 'num' }, 'Total'),
        h('th', { scope: 'col', class: 'bar-cell' }, h('span', { class: 'sr-only' }, 'Split')))));
    var tb = h('tbody');
    rows.forEach(function (r) {
      var bar = h('div', { class: 'bar', style: 'width:' + (100 * r.total / max).toFixed(1) + '%' });
      GROUPS.forEach(function (g) {
        var n = r.counts[g.id];
        if (!n) return;
        var text = n + ' ' + g.label.toLowerCase().replace(' grants', '') + (n === 1 ? ' grant' : ' grants');
        var seg = h('span', {
          class: 'seg ' + g.cls,
          style: 'flex:' + n + ' 1 0',
          tabindex: '0',
          role: 'img',
          'aria-label': r.label + ': ' + text + ' of ' + r.total
        });
        seg.addEventListener('pointerenter', function (e) { showTip(e, text, r.label + ', ' + yearsText() + ' (' + n + ' of ' + r.total + ')', g.cls); });
        seg.addEventListener('pointermove', moveTip);
        seg.addEventListener('pointerleave', hideTip);
        seg.addEventListener('focus', function () { showTip({ target: seg }, text, r.label + ', ' + yearsText() + ' (' + n + ' of ' + r.total + ')', g.cls); });
        seg.addEventListener('blur', hideTip);
        bar.appendChild(seg);
      });
      tb.appendChild(h('tr', { class: state.p && r.id === state.p ? 'is-selected' : null },
        h('td', null, r.label, mixSub(r)),
        h('td', { class: 'num' }, String(r.counts.individual)),
        h('td', { class: 'num' }, String(r.counts.consortium)),
        h('td', { class: 'num' }, String(r.counts.teaching)),
        h('td', { class: 'num' }, String(r.total)),
        h('td', { class: 'bar-cell' }, bar)));
    });
    table.appendChild(tb);
    wrap.appendChild(table);
    wrap.appendChild(h('p', { class: 'quiet small' }, 'A grant shared by two programmes counts in both rows.'));
    return wrap;
  }

  function mixSub(r) {
    var parts = [];
    if (r.counts.individual) parts.push(r.counts.individual + ' individual or team');
    if (r.counts.consortium) parts.push(r.counts.consortium + ' consortium');
    if (r.counts.teaching) parts.push(r.counts.teaching + ' teaching');
    return parts.length ? h('span', { class: 'mix-sub', 'aria-hidden': 'true' }, parts.join(', ')) : null;
  }

  function awardRow(a) {
    var byProg = {};
    var order = [];
    (a.people || []).forEach(function (p) {
      var key = p.programme && p.programme !== 'unknown' ? p.programme : '';
      if (!byProg[key]) { byProg[key] = []; order.push(key); }
      byProg[key].push(p.name);
    });
    var people = order.map(function (k) {
      var prog = programme(k);
      return byProg[k].join(', ') + (prog ? ' (' + prog.short + ')' : '');
    }).join('; ');
    var meta = [a.funder + (a.scheme && a.scheme !== a.funder ? ', ' + a.scheme : ''), a.amount].filter(Boolean).join(' \u00b7 ');
    return h('li', null,
      h('div', { class: 'award-date' }, dayMonth(a.announced)),
      h('div', null,
        h('a', { class: 'award-title', href: a.sourceUrl, target: '_blank', rel: 'noopener' }, a.title),
        h('p', { class: 'award-meta' }, people),
        h('p', { class: 'award-meta' }, meta),
        a.amountNote ? h('p', { class: 'award-meta' }, a.amountNote) : null));
  }

  /* ---------- Tooltip ---------- */

  function showTip(e, strong, sub, cls) {
    tip.replaceChildren(h('strong', null, strong), h('span', { class: 'key ' + cls }), sub);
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

  /* ---------- How to apply ---------- */

  function viewApply() {
    var frag = document.createDocumentFragment();
    frag.appendChild(pageHead('How to apply at FEB',
      'The faculty wants an early overview of who applies for what, so that applications do not overlap and support can start in time.'));
    frag.appendChild(h('ol', { class: 'steps' },
      h('li', null, h('strong', null, 'Tell your research director first, '), 'as soon as you start preparing. The research director looks at the academic fit, and the department chair at teaching capacity.'),
      h('li', null, h('strong', null, 'Contact the FEB funding officer, '), 'Lars van den Brink, for research and teaching grants. He runs support groups for NWO Explore, Veni and Vidi, and coordinates Comenius applications with the vice-dean for education.'),
      h('li', null, h('strong', null, 'Ask FEB project control for the budget, '), 'usually as the last step: ', h('a', { href: 'mailto:projectcontrol.feb@rug.nl' }, 'projectcontrol.feb@rug.nl'), '.')));
    var steps = (DATA.meta.internal || []);
    if (steps.length) {
      frag.appendChild(h('h2', null, 'Schemes with internal UG steps'));
      frag.appendChild(h('p', { class: 'quiet' }, 'Some schemes have an internal selection or an internal deadline before the funder\u2019s deadline.'));
      var ul = h('ul', { class: 'compact' });
      steps.forEach(function (s) {
        ul.appendChild(h('li', null,
          h('div', null, h('span', { class: 'row-name' }, s.scheme)),
          h('p', { class: 'sub' }, s.text, ' ', s.url ? h('a', { href: s.url, target: '_blank', rel: 'noopener' }, 'Source') : null)));
      });
      frag.appendChild(ul);
    }
    frag.appendChild(h('h2', null, 'Before you write'));
    frag.appendChild(h('p', null, 'Each call page lists who can apply, the amount, every date, and the funder\u2019s own page. Check that page before you plan: funders change dates and rules between rounds.'));
    frag.appendChild(h('p', null, 'The ', h('a', { href: '#/won' }, 'Won at FEB'), ' page shows who at FEB has won a given scheme. They are usually the best people to ask for an example proposal or a mock interview.'));
    return frag;
  }

  /* ---------- About ---------- */

  function viewAbout() {
    var m = DATA.meta;
    var frag = document.createDocumentFragment();
    frag.appendChild(pageHead('About this dashboard', null));
    frag.appendChild(h('p', null, 'This dashboard brings the funding calls that matter to FEB researchers into one place, and shows what FEB has won. It lists ' +
      plural(DATA.calls.length, 'call', 'calls') + ' and ' + plural(DATA.awards.length, 'grant', 'grants') + '.'));
    frag.appendChild(h('h2', null, 'How the calls are checked'));
    frag.appendChild(h('p', null, 'Every call links to the funder\u2019s own page and shows the date it was last checked. The list is checked every week: dates and amounts are compared with the funder\u2019s page, closed calls move to their next round, and new calls are added. The last check was on ' + longDate(m.checked) + '.'));
    frag.appendChild(h('p', null, 'A date marked provisional is one the funder itself calls provisional. When a funder has not announced its next round, the call appears under \u201cDates not announced yet\u201d with the timing the funder gives.'));
    frag.appendChild(h('h2', null, 'Three groups'));
    frag.appendChild(h('ul', null, DATA.layers.map(function (L) { return h('li', null, h('strong', null, L.label + '. '), L.note); })));
    frag.appendChild(h('p', null, 'Most calls are interdisciplinary, so a thematic call carries every programme it fits, each with a one-line reason. Choosing a programme shows the open schemes, the thematic calls tagged for that programme, and its own field-specific funders.'));
    frag.appendChild(h('h2', null, 'Won at FEB'));
    frag.appendChild(h('p', null, 'The grants come from public announcements in FEB Research News and other UG news pages from 2023 onwards. Not every grant gets a news item, and amounts are as announced, often for a whole consortium rather than for FEB.'));
    frag.appendChild(h('h2', null, 'Who maintains it'));
    frag.appendChild(h('p', null, 'This is not an official FEB page. It is maintained by H.J. van de Brake, research director of the Organizational Behaviour programme. Suggestions and corrections are welcome at ',
      h('a', { href: 'mailto:h.j.van.de.brake@rug.nl?subject=FEB%20Grants%20Dashboard' }, 'h.j.van.de.brake@rug.nl'), '.'));
    return frag;
  }

  /* ---------- Downloads ---------- */

  function csvCell(v) {
    var s = v === null || v === undefined ? '' : String(v);
    return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function downloadCSV(list) {
    var head = ['Call', 'Funder', 'Group', 'Type', 'Amount', 'Next deadline', 'All dates', 'Fits', 'Themes', 'Who can apply', 'Source', 'Checked'];
    var lines = [head.join(',')];
    sortCalls(list).forEach(function (c) {
      lines.push([
        c.name, c.funder, layer(c.layer).label, FORMAT[c.format] || '', c.amount,
        c._next ? c._next.date : (c._kind === 'rolling' ? 'Any time' : 'Not announced'),
        c._dls.map(function (d) { return d.label + ' ' + d.date + (d.confirmed === false ? ' (provisional)' : ''); }).join('; '),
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
    var t = today();
    var stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
    var lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//FEB Grants Dashboard//EN', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:FEB grant deadlines'];
    list.forEach(function (c) {
      (c._dls || []).forEach(function (d) {
        if (parse(d.date) < t || d.label === 'Opens') return;
        var start = d.date.replace(/-/g, '');
        var endDate = new Date(parse(d.date) + DAY).toISOString().slice(0, 10).replace(/-/g, '');
        lines.push('BEGIN:VEVENT');
        lines.push('UID:' + c.id + '-' + start + '-' + d.label.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '@feb-grants');
        lines.push('DTSTAMP:' + stamp);
        lines.push('DTSTART;VALUE=DATE:' + start);
        lines.push('DTEND;VALUE=DATE:' + endDate);
        lines.push(fold('SUMMARY:' + icsText((isMainDeadline(d.label) ? 'Deadline' : d.label) + ': ' + c.name)));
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

  var routes = { '': viewDeadlines, calls: viewCalls, call: viewCall, won: viewWon, apply: viewApply, about: viewAbout };
  var firstRender = true;

  function route() {
    hideTip();
    var hash = location.hash.replace(/^#\/?/, '');
    var parts = hash.split('?');
    var path = parts[0].split('/');
    var name = path[0] || '';
    if (parts[1]) {
      var qp = new URLSearchParams(parts[1]);
      var p = qp.get('p');
      if (p !== null && (p === '' || programme(p))) { state.p = p; safeSet(localStorage, STORE_P, p); }
    }
    var view = routes[name] || viewDeadlines;
    main.replaceChildren(view(path[1] ? decodeURIComponent(path[1]) : undefined));
    var current = name === 'call' ? 'calls' : (name || 'deadlines');
    var links = document.querySelectorAll('.nav a');
    for (var i = 0; i < links.length; i++) {
      if (links[i].getAttribute('data-route') === current) links[i].setAttribute('aria-current', 'page');
      else links[i].removeAttribute('aria-current');
    }
    var h1 = main.querySelector('h1');
    document.title = (h1 && name ? h1.textContent + ' \u00b7 ' : '') + 'FEB Grants Dashboard';
    drawBrushes();
    if (!firstRender) {
      window.scrollTo(0, 0);
      if (h1) h1.focus({ preventScroll: true });
    }
    firstRender = false;
  }

  function renderFoot() {
    foot.replaceChildren(
      h('p', null, 'Not an official FEB page. Maintained by H.J. van de Brake, research director of the Organizational Behaviour programme.'),
      h('p', null, 'Calls last checked ' + longDate(DATA.meta.checked) + '. ', h('a', { href: '#/about' }, 'About this dashboard'), '.'));
  }

  /* ---------- Loading and the password gate ---------- */

  function b64(bytes) { var s = ''; bytes = new Uint8Array(bytes); for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]); return btoa(s); }
  function unb64(str) { var s = atob(str), out = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out; }

  function deriveKey(password, enc) {
    return crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey'])
      .then(function (material) {
        return crypto.subtle.deriveKey(
          { name: 'PBKDF2', salt: unb64(enc.salt), iterations: enc.iter, hash: 'SHA-256' },
          material, { name: 'AES-GCM', length: 256 }, true, ['decrypt']);
      });
  }

  function decrypt(key, enc) {
    return crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(enc.iv) }, key, unb64(enc.ct))
      .then(function (buf) { return JSON.parse(new TextDecoder().decode(buf)); });
  }

  function keyFromStore(raw) {
    return crypto.subtle.importKey('raw', unb64(raw), { name: 'AES-GCM' }, false, ['decrypt']);
  }

  function gate(enc) {
    document.body.classList.add('is-locked');
    return new Promise(function (resolve) {
      var input = h('input', { id: 'pw', type: 'password', autocomplete: 'current-password', required: true });
      var remember = h('input', { id: 'remember', type: 'checkbox' });
      var error = h('p', { class: 'error', role: 'alert' });
      var form = h('form', null,
        h('div', { class: 'field' }, h('label', { for: 'pw' }, 'Password'), input),
        h('label', { class: 'check', for: 'remember' }, remember, 'Remember on this device'),
        h('button', { class: 'primary', type: 'submit' }, 'Open'),
        error);
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        error.textContent = '';
        var key;
        deriveKey(input.value, enc)
          .then(function (k) { key = k; return decrypt(k, enc); })
          .then(function (data) {
            return crypto.subtle.exportKey('raw', key).then(function (raw) {
              safeSet(remember.checked ? localStorage : sessionStorage, STORE_KEY, b64(raw));
              document.body.classList.remove('is-locked');
              resolve(data);
            });
          })
          .catch(function () { error.textContent = 'That password did not work.'; input.select(); });
      });
      main.replaceChildren(h('div', { class: 'gate' },
        h('h1', null, 'FEB Grants Dashboard'),
        h('p', { class: 'lead' }, 'Funding calls and grants for researchers at the Faculty of Economics and Business. This page is for FEB staff; your research director can give you the password.'),
        form));
      input.focus();
    });
  }

  function load() {
    return fetch('data.json', { cache: 'no-cache' }).then(function (r) {
      if (r.ok) return r.json();
      return fetch('data.enc', { cache: 'no-cache' }).then(function (r2) {
        if (!r2.ok) throw new Error('No data file found.');
        return r2.json().then(function (enc) {
          var stored = safeGet(localStorage, STORE_KEY) || safeGet(sessionStorage, STORE_KEY);
          if (!stored) return gate(enc);
          return keyFromStore(stored).then(function (k) { return decrypt(k, enc); }).catch(function () {
            safeDel(localStorage, STORE_KEY);
            safeDel(sessionStorage, STORE_KEY);
            return gate(enc);
          });
        });
      });
    });
  }

  load().then(function (data) {
    DATA = data;
    prepare(DATA);
    if (state.p && !programme(state.p)) state.p = '';
    renderFoot();
    route();
    window.addEventListener('hashchange', route);
    var timer = null;
    window.addEventListener('resize', function () { clearTimeout(timer); timer = setTimeout(drawBrushes, 150); });
  }).catch(function (err) {
    main.replaceChildren(h('p', null, 'The dashboard could not load its data. ' + (err && err.message ? err.message : '')));
  });
})();
