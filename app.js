/* FEB Grants: one file, no dependencies.
   Data comes from data.json next to this file.
   All text from the data is inserted with textContent (the h() helper), never as HTML.
   Layout: a top menu with six sections; each section has a side navigation with its subpages,
   so every page shows one thing. */
(function () {
  'use strict';

  var main = document.getElementById('main');
  var foot = document.getElementById('foot');
  var tip = document.getElementById('tooltip');

  var STORE_P = 'febgrants.department';
  var DATA = null;
  var T = 0; // today, as a UTC timestamp
  var WIDE = window.matchMedia ? window.matchMedia('(min-width: 901px)') : { matches: true };

  var state = {
    p: safeGet(localStorage, STORE_P) || '',
    q: '',
    gq: '',
    months: '12',
    view: WIDE.matches ? 'chart' : 'list',
    incOpen: false,
    fStage: '',
    fFunds: [],
    fThemes: [],
    fSize: [],
    fWhen: '12',
    fFields: [],
    fKind: [],
    fStep: 0,
    fSort: 'match'
  };

  var LAST_LIST = '#/calls';
  var TL_SCOPE_NOTE = '';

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

  // Adds a node, or every node of an array, to a plain array of page parts.
  function pushAll(arr, x) {
    if (Array.isArray(x)) x.forEach(function (y) { pushAll(arr, y); });
    else if (x) arr.push(x);
  }

  function byName(a, b) { return a.name.localeCompare(b.name); }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }
  function joinAnd(list) {
    if (list.length < 2) return list.join('');
    if (list.length === 2) return list[0] + ' and ' + list[1];
    return list.slice(0, -1).join(', ') + ', and ' + list[list.length - 1];
  }
  function joinNodes(nodes, sep) {
    var out = [];
    nodes.forEach(function (n, i) { if (i) out.push(sep); out.push(n); });
    return out;
  }
  function ext(url, text, cls) {
    return h('a', { href: url, target: '_blank', rel: 'noopener', class: cls || null }, text);
  }
  function host(url) { try { return new URL(url).hostname.replace(/^www\./, ''); } catch (e) { return url; } }
  function sourceLink(url) {
    if (!url) return null;
    return h('span', { class: 'src' }, ' ', h('a', { href: url, target: '_blank', rel: 'noopener', title: host(url) }, 'source'));
  }
  function words(q) { return String(q || '').toLowerCase().split(/\s+/).filter(Boolean); }
  function hasWords(text, q) {
    var ws = words(q);
    for (var i = 0; i < ws.length; i++) if (text.indexOf(ws[i]) < 0) return false;
    return true;
  }

  var SVGNS = 'http://www.w3.org/2000/svg';

  /* The red brush stroke under page titles, as on joostvandebrake.com. */
  function brush(seed) {
    var svg = document.createElementNS(SVGNS, 'svg');
    svg.setAttribute('class', 'brush');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    svg.setAttribute('data-seed', String(seed));
    return svg;
  }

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
      if (!w) continue;
      w = Math.min(Math.max(w + 6, 60), (hd.clientWidth || w) + 6);
      var seed = seedFrom(svg.getAttribute('data-seed') || 'x');
      var rnd = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      var n = Math.max(9, Math.round(w / 50)), top = [], bot = [];
      for (var k = 0; k <= n; k++) {
        var x = (w * k) / n;
        var mid = 5.5 + (rnd() - 0.5) * 2;
        var th = (k === 0 || k === n) ? 0.4 : 1.0 + rnd() * 1.2;
        top.push([x, mid - th]);
        bot.push([x, mid + th]);
      }
      var pts = top.concat(bot.reverse());
      var d = 'M' + pts[0][0].toFixed(1) + ' ' + pts[0][1].toFixed(1);
      for (var m = 1; m < pts.length; m++) {
        var p0 = pts[m - 1], p1 = pts[m];
        d += ' Q' + p0[0].toFixed(1) + ' ' + p0[1].toFixed(1) + ' ' + ((p0[0] + p1[0]) / 2).toFixed(1) + ' ' + ((p0[1] + p1[1]) / 2).toFixed(1);
      }
      d += ' Z';
      svg.setAttribute('viewBox', '0 0 ' + w.toFixed(0) + ' 11');
      svg.setAttribute('width', w.toFixed(0));
      svg.replaceChildren();
      var path = document.createElementNS(SVGNS, 'path');
      path.setAttribute('d', d);
      path.setAttribute('fill', '#9e454b');
      path.setAttribute('fill-opacity', '0.85');
      svg.appendChild(path);
    }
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
  function monShort(key) { var p = key.split('-'); return MON[+p[1] - 1] + ' ' + p[0]; }
  function monthStart(key) { return parse(key + '-01'); }
  function monthEnd(key) { var p = key.split('-'); return Date.UTC(+p[0], +p[1], 1) - DAY; }
  function monthMid(key) { return monthStart(key) + 14 * DAY; }
  function daysLeft(iso) { return Math.round((parse(iso) - T) / DAY); }
  function isoOf(t) { return new Date(t).toISOString().slice(0, 10); }
  function todayISO() { return isoOf(T); }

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

  var STAGE = { phd: 'PhD candidates', early: 'Early career', mid: 'Mid-career', senior: 'Senior' };

  // Funder groups: the major agencies, then everyone else. Used for Calls by funder and the timelines.
  var AGENCIES = [
    { id: 'nwo', label: 'NWO and ZonMw', lead: 'The Dutch Research Council (NWO), including the Dutch Research Agenda (NWA) and the knowledge and innovation calls (KIC), and ZonMw for health research.' },
    { id: 'eu', label: 'European Union', lead: 'The European Research Council, Marie Skłodowska-Curie Actions, Horizon Europe, Erasmus+, COST, the European partnerships, and the European Central Bank.' },
    { id: 'knaw', label: 'KNAW and KHMW', lead: 'The Royal Netherlands Academy of Arts and Sciences (KNAW), its institute NIAS, and the Royal Holland Society of Sciences and Humanities (KHMW).' },
    { id: 'ug', label: 'University of Groningen', lead: 'Funds of the University of Groningen, its interdisciplinary schools, the ENLIGHT alliance and the Groningen university funds.' },
    { id: 'nl', label: 'Other Dutch and regional funders', lead: 'Ministries, De Nederlandsche Bank, the national teaching programme (NKO), the Lorentz Center, and the Northern Netherlands programmes (SNN).' },
    { id: 'societies', label: 'Societies and foundations', lead: 'Academic societies, private foundations and institutes in the Netherlands and abroad, from project grants to dissertation awards.' }
  ];
  var OLD_FUNDER = { 'dutch-public': 'nl', regional: 'nl', european: 'eu', foundation: 'societies', international: 'societies', university: 'ug', sector: 'societies' };

  function agency(id) { return AGENCIES.filter(function (a) { return a.id === id; })[0] || null; }

  function agencyOf(c) {
    var f = c.funder || '';
    if (c.funderType === 'european') return 'eu';
    if (/ZonMw|\bNWO\b|Dutch Research Council|Nationale Wetenschapsagenda/.test(f) || /^(nwo|nwa)-/.test(c.id)) return 'nwo';
    if (/KNAW|KHMW/.test(f)) return 'knaw';
    if (c.funderType === 'university') return 'ug';
    if (c.funderType === 'dutch-public' || c.funderType === 'regional' || /dinalog/.test(c.id)) return 'nl';
    return 'societies';
  }

  function isTeaching(c) { return c.format === 'teaching' || (c.funds || []).indexOf('teaching') > -1; }

  var GUIDE_SECTIONS = [
    { label: 'Dutch national funders', ids: ['nwo-talent', 'nwo-open-competition-ssh', 'nwo-rubicon', 'nwa', 'nwo-kic-sia', 'zonmw', 'knaw', 'open-science', 'dutch-foundations'] },
    { label: 'European funding', ids: ['erc', 'msca', 'horizon-europe', 'partnerships', 'cost', 'erasmus'] },
    { label: 'Groningen and the north', ids: ['ug-internal', 'regional'] },
    { label: 'Teaching', ids: ['teaching'] },
    { label: 'Societies, foundations and fellowships', ids: ['society-grants', 'visiting-fellowships'] }
  ];
  var MAIN_SCHEMES = ['nwo-talent', 'nwo-open-competition-ssh', 'nwa', 'erc', 'msca', 'horizon-europe'];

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

  function fundShort(id) {
    var f = (DATA.funds || []).filter(function (x) { return x.id === id; })[0];
    return f ? (f.short || f.label) : id;
  }

  function fitsDept(c, id) { return (c.programmes || []).some(function (x) { return x.id === id; }); }

  // A call names a department only when its funder or the call itself is explicitly for that
  // department's field (an accounting or marketing society, say). Every other call is open to
  // researchers from all departments, so it carries no department label.
  function hasDept(c) { return (c.programmes || []).length > 0; }

  // The call's field: the department it explicitly serves, or else the discipline of its funder.
  function fitText(c) {
    var ids = (c.programmes || []).map(function (x) { return x.id; });
    if (ids.length) {
      return DATA.programmes.filter(function (p) { return ids.indexOf(p.id) > -1; })
        .map(function (p) { return p.short; }).join(', ');
    }
    return (DATA.disciplines || []).filter(function (d) { return (c.disciplines || []).indexOf(d.id) > -1; })
      .map(function (d) { return d.label; }).join(', ');
  }

  // Find a grant: does this call suit someone from department pid? Calls for one department suit only that
  // department; funders of a discipline suit the departments that work in it; everything else suits all.
  function suitsDept(c, pid) {
    if (hasDept(c)) return fitsDept(c, pid);
    var d = c.disciplines || [];
    if (!d.length) return true;
    var mine = (dept(pid) || {}).disciplines || [];
    return d.some(function (x) { return mine.indexOf(x) > -1; });
  }

  function sizeLabel(id) {
    var s = (DATA.sizes || []).filter(function (x) { return x.id === id; })[0];
    return s ? s.label : '';
  }

  function fitPhrase(c) {
    var t = fitText(c);
    return t ? 'Field: ' + t : '';
  }

  var STAGE_ORDER = ['phd', 'early', 'mid', 'senior'];
  var STAGE_WORDS = { phd: 'PhD candidates', early: 'early-career researchers', mid: 'mid-career researchers', senior: 'senior researchers' };

  function stagesOf(c) {
    var st = c.stage || [];
    if (st.indexOf('any') > -1) return STAGE_ORDER.slice();
    return STAGE_ORDER.filter(function (s) { return st.indexOf(s) > -1; });
  }

  function stageText(c) {
    var st = stagesOf(c);
    if (!st.length) return '';
    if (st.length === 4) return 'All career stages, PhD candidates included';
    if (st.length === 3 && st[0] === 'early') return 'Researchers with a PhD, at any stage';
    var t = joinAnd(st.map(function (s) { return STAGE_WORDS[s]; }));
    if (st.length > 1) t = t.replace(/ researchers(?= and| ,|,)/g, '');
    return t.charAt(0).toUpperCase() + t.slice(1);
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

  // Funder logos in site/logos/: each funder's own mark (from its website or Wikimedia Commons). Matched on the funder
  // text, first match wins, so the more specific funders come first. Other funders show no logo.
  var FUNDER_LOGOS = [
    { file: 'erc.png', name: 'European Research Council', re: /European Research Council|\bERC\b/ },
    { file: 'snn.svg', name: 'SNN', re: /\bSNN\b|Samenwerkingsverband Noord/ },
    { file: 'nko.png', name: 'NKO', re: /\bNKO\b|Kennisinstituut Onderwijs/ },
    { file: 'ug.png', name: 'University of Groningen', re: /\bUG\b|University of Groningen|Groninger Universiteitsfonds|Ubbo Emmius|Jantina Tammes|Gratama|Young Academy Groningen|^FEB\b|Faculty of Economics and Business/ },
    { file: 'eu.svg', name: 'European Union', re: /European Commission|Erasmus\+|EACEA|Horizon Europe|co-funded partnerships|Interreg|COST Association|European Union|Joint Undertaking|\(EU\)|Sk\u0142odowska/ },
    { file: 'zonmw.png', name: 'ZonMw', re: /^ZonMw/ },
    { file: 'nwo.svg', name: 'NWO', re: /\bNWO\b|Dutch Research Council|Open Science NL|Regieorgaan SIA/ },
    { file: 'knaw.svg', name: 'KNAW', re: /KNAW|NIAS/ },
    { file: 'khmw.png', name: 'KHMW', re: /KHMW|Hollandsche Maatschappij/ },
    { file: 'netspar.png', name: 'Netspar', re: /Netspar/ }
  ];

  function funderLogo(text) {
    var t = String(text || '');
    for (var i = 0; i < FUNDER_LOGOS.length; i++) if (FUNDER_LOGOS[i].re.test(t)) return FUNDER_LOGOS[i];
    return null;
  }

  // A logo image; alt text only when no funder name is written next to it.
  function logoImg(logo, cls, named) {
    return logo ? h('img', { class: 'flogo ' + cls, src: 'logos/' + logo.file, alt: named ? logo.name : '', title: named ? logo.name : null, loading: 'lazy', decoding: 'async' }) : null;
  }

  function clip(text, n) {
    var s = String(text || '');
    if (s.length <= n) return s;
    var cut = s.slice(0, n - 1);
    var sp = cut.lastIndexOf(' ');
    if (sp > n * 0.6) cut = cut.slice(0, sp);
    return cut.replace(/[\s,.;:(–-]+$/, '') + '…';
  }

  function isMainDeadline(label) { return /^(deadline|closing date|application|applications|submission)$/i.test(label || ''); }
  function stageLabel(label) { return isMainDeadline(label) ? 'Deadline' : label; }
  function shortGuideTitle(g) { return String(g.title || '').split(':')[0]; }

  /* ---------- data preparation ---------- */

  var GUIDES = {};
  var AWARDS_BY_GUIDE = {};
  var CALLS_BY_GUIDE = {};

  function prepare(data) {
    T = todayUTC();
    data.groups = data.groups || [];
    data.guides = data.guides || [];
    data.apply = data.apply || {};
    data.funds = data.funds || [];
    GUIDES = {};
    data.guides.forEach(function (g) { GUIDES[g.id] = g; CALLS_BY_GUIDE[g.id] = []; AWARDS_BY_GUIDE[g.id] = []; });

    data.calls.forEach(function (c) {
      var dls = (c.deadlines || []).slice().sort(function (a, b) { return a.date.localeCompare(b.date); });
      var future = dls.filter(function (d) { return parse(d.date) >= T; });
      var upcoming = future.filter(function (d) { return d.label !== 'Opens'; });
      c._dls = dls;
      c._next = upcoming[0] || null;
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

    var maxYear = 0;
    data.awards.forEach(function (a) { if (a.year > maxYear) maxYear = a.year; });
    data.awards.forEach(function (a) {
      if (a.guide && AWARDS_BY_GUIDE[a.guide] && a.year > maxYear - 5) AWARDS_BY_GUIDE[a.guide].push(a);
      a._search = [a.title, a.funder, a.scheme, (a.people || []).map(function (p) { return p.name; }).join(' ')].join(' ').toLowerCase();
    });
    return data;
  }

  function liveCalls() { return DATA.calls.filter(function (c) { return c._kind !== 'closed'; }); }

  function expKey(c) {
    if (c._opens) return c._opens.date.slice(0, 7);
    return c._exp.length ? c._exp[0].month : '9999';
  }

  function sortCalls(list) {
    var rank = { dated: 0, expected: 1, rolling: 2, closed: 3 };
    return list.slice().sort(function (a, b) {
      if (rank[a._kind] !== rank[b._kind]) return rank[a._kind] - rank[b._kind];
      if (a._kind === 'dated') return a._next.date.localeCompare(b._next.date) || byName(a, b);
      if (a._kind === 'expected') return expKey(a).localeCompare(expKey(b)) || byName(a, b);
      return byName(a, b);
    });
  }

  function sortByDate(list) {
    return list.slice().sort(function (a, b) { return a._next.date.localeCompare(b._next.date) || byName(a, b); });
  }

  function statusMatch(c, s) {
    var dated = c._kind === 'dated';
    var isOpen = c.status === 'open' || c.status === 'rolling';
    if (s === 'open') return dated && isOpen;
    if (s === 'upcoming') return (dated && !isOpen) || (c._kind === 'expected' && !!c._opens);
    if (s === 'expected') return c._kind === 'expected' && !c._opens;
    if (s === 'rolling') return c._kind === 'rolling';
    return true;
  }

  /* ---------- page pieces ---------- */

  var UI_FONT = '"Source Serif 4", Georgia, "Times New Roman", serif';

  function pageHead(title, lead, eye) {
    return h('header', { class: 'pg-hd' },
      eye ? h('p', { class: 'eye' }, eye) : null,
      h('h1', { tabindex: '-1' }, title),
      brush(title),
      lead ? h('p', { class: 'lead' }, lead) : null);
  }

  // A page with the section's side navigation on the left and the content on the right.
  function withSide(side, content) {
    return h('div', { class: 'with-side' }, side, h('div', { class: 'content' }, content));
  }

  // groups: [{ label, items: [{ label, href, current, open, sub: [...] }] }]
  function sideNav(title, groups, currentLabel) {
    var box = h('details', { class: 'side-box' });
    if (WIDE.matches) box.open = true;
    box.appendChild(h('summary', { class: 'side-summary' },
      h('span', { class: 'side-summary-title' }, title),
      currentLabel ? h('span', { class: 'side-summary-cur' }, currentLabel) : null));
    groups.forEach(function (g) {
      if (!g.items.length) return;
      if (g.fold) { // a folded group opens when it holds the current page
        var d = h('details', { class: 'side-fold' }, h('summary', { class: 'side-group' }, g.label), sideList(g.items));
        if (g.items.some(function (it) { return it.current; })) d.open = true;
        box.appendChild(d);
        return;
      }
      if (g.label) box.appendChild(h('p', { class: 'side-group' }, g.label));
      box.appendChild(sideList(g.items));
    });
    return h('nav', { class: 'side', 'aria-label': title }, h('p', { class: 'side-title' }, title), box);
  }

  function sideList(items) {
    return h('ul', null, items.map(function (it) {
      return h('li', { class: it.open ? 'is-open' : null },
        h('a', { href: it.href, 'aria-current': it.current ? 'page' : null }, it.label),
        it.sub && it.sub.length ? sideList(it.sub) : null);
    }));
  }

  function jumpTo(id) {
    return function (e) {
      e.preventDefault();
      var el = document.getElementById(id);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
  }

  function onPageNav(title, secs, back) {
    var box = h('details', { class: 'side-box' });
    if (WIDE.matches) box.open = true;
    box.appendChild(h('summary', { class: 'side-summary' }, h('span', { class: 'side-summary-title' }, title)));
    box.appendChild(h('ul', null, secs.map(function (s) {
      return h('li', null, h('a', { href: '#' + s[0], onclick: jumpTo(s[0]) }, s[1]));
    })));
    return h('nav', { class: 'side', 'aria-label': title },
      back ? h('p', { class: 'side-back' }, back) : null,
      h('p', { class: 'side-title' }, title), box);
  }

  function callLink(c, cls) { return h('a', { class: cls || null, href: '#/call/' + encodeURIComponent(c.id) }, c.name); }

  function callItems(list, opts) {
    opts = opts || {};
    return h('ul', { class: 'items' }, list.map(function (c) { return callItem(c, opts); }));
  }

  function callItem(c, opts) {
    var meta = [shortFunder(c.funder), shortAmount(c.amount), opts.dept || opts.noFit ? '' : fitText(c)].filter(Boolean).join(' · ');
    var why = '';
    if (opts.dept) {
      var x = (c.programmes || []).filter(function (y) { return y.id === opts.dept; })[0];
      var ds = (DATA.disciplines || []).filter(function (d) { return (c.disciplines || []).indexOf(d.id) > -1; })
        .map(function (d) { return d.label.toLowerCase(); });
      why = x && x.why ? x.why : (ds.length ? 'A funder in ' + (ds.length < 3 ? ds.join(' and ') : ds.slice(0, -1).join(', ') + ', and ' + ds[ds.length - 1]) + '.' : '');
    }
    return h('li', { class: 'item' },
      h('div', { class: 'item-main' },
        callLink(c, 'item-title'),
        h('p', { class: 'item-meta' }, logoImg(funderLogo(c.funder), 'flogo-sm'), meta),
        why ? h('p', { class: 'item-why' }, why) : null),
      dateCell(c));
  }

  function dateCell(c) {
    if (c._kind === 'dated') {
      var n = daysLeft(c._next.date);
      var sub = [];
      if (!isMainDeadline(c._next.label)) sub.push(c._next.label.toLowerCase());
      sub.push(relDays(n));
      if (c._next.confirmed === false) sub.push('provisional');
      return h('p', { class: 'item-date' + (n <= 30 ? ' is-soon' : '') }, shortDate(c._next.date), h('small', null, sub.join(', ')));
    }
    if (c._opens) return h('p', { class: 'item-date' }, 'Opens ' + shortDate(c._opens.date), h('small', null, 'closing date not out yet'));
    if (c._kind === 'rolling') return h('p', { class: 'item-date' }, 'Any time', h('small', null, 'no deadline'));
    if (c._exp.length) return h('p', { class: 'item-date is-exp' }, 'Around ' + monShort(c._exp[0].month), h('small', null, 'expected, not announced'));
    if (c._kind === 'closed') return h('p', { class: 'item-date is-exp' }, 'Closed');
    return h('p', { class: 'item-date is-exp' }, 'Not announced');
  }

  // Lists calls under month headings. keyFn returns a month key (YYYY-MM) or '' for "no month".
  function monthGroups(list, keyFn, opts, emptyLabel) {
    var frag = document.createDocumentFragment();
    var cur = null, grp = null;
    list.forEach(function (c) {
      var k = keyFn(c);
      if (k !== cur) {
        cur = k;
        frag.appendChild(h('h2', { class: 'group-h' }, k ? monthLabel(k) : (emptyLabel || 'No date')));
        grp = h('ul', { class: 'items' });
        frag.appendChild(grp);
      }
      grp.appendChild(callItem(c, opts || {}));
    });
    return frag;
  }

  function downloadsLine(list) {
    if (!list.length) return null;
    return h('p', { class: 'downloads' },
      h('button', { class: 'linkish', type: 'button', onclick: function () { downloadICS(list, 'feb-grant-deadlines.ics'); } }, 'Add these deadlines to your calendar (.ics)'),
      h('button', { class: 'linkish', type: 'button', onclick: function () { downloadCSV(list); } }, 'Download this list (CSV)'));
  }

  function searchBox(key, label, placeholder, onChange) {
    var id = 'q-' + key;
    var input = h('input', { id: id, type: 'search', placeholder: placeholder, value: state[key] || '', autocomplete: 'off' });
    var timer = null;
    input.addEventListener('input', function () {
      clearTimeout(timer);
      timer = setTimeout(function () { state[key] = input.value.trim(); onChange(); }, 160);
    });
    return h('div', { class: 'field field-search' }, h('label', { for: id }, label), input);
  }

  // A row of text buttons, one of which is chosen (like the language switch on joostvandebrake.com).
  function choice(key, options, onChange, label) {
    var wrap = h('div', { class: 'choice', role: 'group', 'aria-label': label }, h('span', { class: 'choice-label', 'aria-hidden': 'true' }, label));
    options.forEach(function (o) {
      var b = h('button', { type: 'button', 'aria-pressed': state[key] === o[0] ? 'true' : 'false' }, o[1]);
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

  function selectField(label, key, options, onChange) {
    var id = 'f-' + key;
    var sel = h('select', { id: id });
    options.forEach(function (o) {
      var opt = h('option', { value: o[0] }, o[1]);
      if (state[key] === o[0]) opt.selected = true;
      sel.appendChild(opt);
    });
    sel.addEventListener('change', function () { state[key] = sel.value; onChange(); });
    return h('div', { class: 'field field-inline' }, h('label', { for: id }, label), sel);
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
    return joinNodes(bits, ' \u00b7 ');
  }

  function larsNote() {
    var L = lars();
    return h('p', { class: 'note' },
      h('strong', null, 'Before you apply: '),
      'contact ' + L.name + ', the FEB funding officer, before you start writing. The funding officer knows the internal deadlines and arranges the signatures and letters the funder asks for. ',
      contactLinks(L));
  }

  /* ---------- Home ---------- */

  function viewHome() {
    var L = lars();
    var live = liveCalls();
    var next = sortByDate(live.filter(function (c) { return c._kind === 'dated'; })).slice(0, 5);
    var frag = document.createDocumentFragment();
    frag.appendChild(h('div', { class: 'home-hd' },
      h('h1', { tabindex: '-1' }, 'Research funding for FEB researchers'),
      brush('home'),
      h('p', { class: 'lead' }, 'Open and upcoming funding calls for the seven departments of the Faculty of Economics and Business, with tips for the main schemes, the grants FEB colleagues received, and how to apply.'),
      h('p', { class: 'home-note' }, plural(live.length, 'call', 'calls') + ', each checked against the funder’s own page. Last check ' + longDate(DATA.meta.checked) + '.')));

    frag.appendChild(h('div', { class: 'home-cols' },
      h('section', { class: 'home-col' },
        h('h2', null, 'Find a grant'),
        h('p', null, 'Answer a few questions about your career stage, what you want funded, the size and kind of grant, and your field, and see the calls that fit.'),
        h('p', null, h('a', { class: 'btn', href: '#/find' }, 'Find a grant'))),
      h('section', { class: 'home-col' },
        h('h2', null, 'Closing soon'),
        h('ul', { class: 'mini' }, next.map(function (c) {
          var n = daysLeft(c._next.date);
          return h('li', null, h('span', { class: 'mini-call' }, logoImg(funderLogo(c.funder), 'flogo-sm'), callLink(c)), h('span', { class: 'mini-date' + (n <= 30 ? ' is-soon' : '') }, dayMon(c._next.date)));
        })),
        h('p', null, h('a', { href: '#/calls/soon' }, 'All calls closing in the next three months'))),
      h('section', { class: 'home-col' },
        h('h2', null, 'Before you apply'),
        h('p', null, 'Contact ' + L.name + ', the FEB funding officer, before you start writing. The funding officer knows the internal deadlines and arranges the signatures and letters a funder asks for.'),
        h('p', { class: 'home-contact' }, contactLinks(L)),
        h('p', null, h('a', { href: '#/apply' }, 'How to apply at FEB')))));

    frag.appendChild(h('div', { class: 'home-cols home-browse' },
      h('section', { class: 'home-col' },
        h('h2', null, 'Calls by department'),
        h('ul', { class: 'plain-links' }, DATA.programmes.map(function (p) {
          return h('li', null, h('a', { href: '#/calls/dept/' + p.id }, p.dept));
        }))),
      h('section', { class: 'home-col' },
        h('h2', null, 'Scheme guides and tips'),
        h('ul', { class: 'plain-links' }, MAIN_SCHEMES.filter(function (id) { return GUIDES[id]; }).map(function (id) {
          return h('li', null, logoImg(funderLogo(GUIDES[id].funder), 'flogo-sm'), h('a', { href: '#/guide/' + id }, shortGuideTitle(GUIDES[id])));
        })),
        h('p', null, h('a', { href: '#/guides' }, 'All ' + DATA.guides.length + ' scheme guides'))),
      h('section', { class: 'home-col' },
        h('h2', null, 'Past grants at FEB'),
        h('p', null, 'Who at FEB received which grant in the last five years, so you can ask a colleague who has been through the same scheme.'),
        h('p', null, h('a', { href: '#/grants' }, 'See past grants')))));

    var marks = funderMarks(live, 10);
    if (marks.length) {
      frag.appendChild(h('section', { class: 'home-funders', 'aria-labelledby': 'home-funders-h' },
        h('h2', { id: 'home-funders-h' }, 'Funders on this site include'),
        h('ul', null, marks.map(function (l) { return h('li', null, logoImg(l, 'flogo-home'), h('span', null, l.name)); }))));
    }
    return frag;
  }

  /* ---------- Find a grant ---------- */

  var FIND_STAGES = [
    { id: 'phd', label: 'PhD candidate', hint: 'You are working on your PhD.' },
    { id: 'early', label: 'Early career', hint: 'Up to about five years after your PhD.' },
    { id: 'mid', label: 'Mid-career', hint: 'More than about five years after your PhD.' },
    { id: 'senior', label: 'Senior', hint: 'Full professor or a similar senior role.' }
  ];
  var FIND_WHEN = [['3', 'Within 3 months'], ['6', 'Within 6 months'], ['12', 'Within a year'], ['any', 'Any time']];
  var FIND_KIND = [
    ['individual', 'Individual grant', 'You can apply on your own.'],
    ['joint', 'Joint grant with other researchers', 'You can apply with co-applicants, or must apply as a consortium or network.'],
    ['society', 'With partners from society', 'Companies, public bodies, or care or civil-society organisations take part.']
  ];
  var FIND_SORT = [['match', 'Best match'], ['date', 'Next date']];

  function oneOf(value, options, fallback) {
    return options.some(function (o) { return (o.id || o[0]) === value; }) ? value : fallback;
  }

  function readFindParams(qp) {
    if (!qp) return;
    function list(key, allowed) {
      return (qp.get(key) || '').split(',').filter(function (x) { return allowed.indexOf(x) > -1; });
    }
    if (qp.has('stage')) state.fStage = oneOf(qp.get('stage'), FIND_STAGES, '');
    if (qp.has('funds')) state.fFunds = list('funds', DATA.funds.map(function (f) { return f.id; }));
    if (qp.has('topic')) state.fThemes = list('topic', DATA.themes.map(function (t) { return t.id; }));
    if (qp.has('size')) state.fSize = list('size', (DATA.sizes || []).map(function (t) { return t.id; }));
    if (qp.has('when')) state.fWhen = oneOf(qp.get('when'), FIND_WHEN, '12');
    if (qp.has('field')) state.fFields = list('field', DATA.programmes.map(function (x) { return x.id; }));
    else if (qp.has('p')) state.fFields = list('p', DATA.programmes.map(function (x) { return x.id; })); // older links
    if (qp.has('kind')) state.fKind = list('kind', FIND_KIND.map(function (k) { return k[0]; }));
    else if (qp.get('with') === 'alone') state.fKind = ['individual']; // older links
    else if (qp.get('with') === 'partners') state.fKind = ['joint', 'society'];
  }

  function findQuery() {
    var q = [];
    if (state.fStage) q.push('stage=' + state.fStage);
    if (state.fFunds.length) q.push('funds=' + state.fFunds.join(','));
    if (state.fSize.length) q.push('size=' + state.fSize.join(','));
    if (state.fKind.length) q.push('kind=' + state.fKind.join(','));
    if (state.fFields.length) q.push('field=' + state.fFields.join(','));
    if (state.fThemes.length) q.push('topic=' + state.fThemes.join(','));
    if (state.fWhen !== '12') q.push('when=' + state.fWhen);
    return q.length ? '?' + q.join('&') : '';
  }

  // Questions of Find a grant. options: [[value, label, hint, short label]].
  function radioOpts(key, options, onChange) {
    var name = 'r-' + key;
    return options.map(function (o) {
      var id = name + '-' + (o[0] || 'none');
      var input = h('input', { type: 'radio', name: name, id: id, value: o[0] });
      input.checked = state[key] === o[0];
      input.addEventListener('change', function () { if (input.checked) { state[key] = o[0]; onChange(); } });
      return h('label', { class: 'q-opt', for: id }, input, h('span', null, o[1], o[2] ? h('small', null, o[2]) : null));
    });
  }

  // all: [label, hint] for a first box that means "no restriction"; it is ticked when nothing else is.
  function checkOpts(key, options, onChange, all) {
    var boxes = [];
    var allBox = null;
    function sync() {
      boxes.forEach(function (b) { b.checked = state[key].indexOf(b.value) > -1; });
      if (allBox) allBox.checked = !state[key].length;
    }
    var out = options.map(function (o) {
      var id = 'c-' + key + '-' + o[0];
      var input = h('input', { type: 'checkbox', id: id, value: o[0] });
      boxes.push(input);
      input.addEventListener('change', function () {
        state[key] = input.checked ? state[key].concat([o[0]]) : state[key].filter(function (x) { return x !== o[0]; });
        sync();
        onChange();
      });
      return h('label', { class: 'q-opt', for: id }, input, h('span', null, o[1], o[2] ? h('small', null, o[2]) : null));
    });
    if (all) {
      var aid = 'c-' + key + '-all';
      allBox = h('input', { type: 'checkbox', id: aid, value: '' });
      allBox.addEventListener('change', function () {
        state[key] = [];
        sync();
        onChange();
      });
      out.unshift(h('label', { class: 'q-opt q-opt-all', for: aid }, allBox, h('span', null, all[0], all[1] ? h('small', null, all[1]) : null)));
    }
    sync();
    return out;
  }

  // The current answer, shown next to a closed question.
  function answerText(key, options, multi) {
    var shortOf = function (o) { return o[3] || o[1]; };
    if (!multi) {
      var one = options.filter(function (o) { return o[0] === state[key]; })[0];
      return one ? shortOf(one) : '';
    }
    var picked = options.filter(function (o) { return state[key].indexOf(o[0]) > -1; }).map(shortOf);
    if (picked.length > 2) return picked.slice(0, 2).join(', ') + ' and ' + (picked.length - 2) + ' more';
    return picked.join(', ');
  }

  function findQuestions() {
    var more = 'Choose one or more.';
    return [
      { key: 'fStage', title: 'What is your career stage?', label: 'Career stage', multi: false,
        options: [['', 'Any stage', 'Show the calls for every stage.']].concat(FIND_STAGES.map(function (s) { return [s.id, s.label, s.hint]; })),
        hint: 'You will see only the calls that accept researchers at your stage.' },
      { key: 'fFunds', title: 'What do you want funded?', label: 'What to fund', multi: true, all: ['Show all', 'Calls that pay for any of these.'],
        options: DATA.funds.map(function (f) { return [f.id, f.label, f.hint, f.short]; }), hint: more },
      { key: 'fSize', title: 'What size of grant are you looking for?', label: 'Size of grant', multi: true, all: ['Any size', 'Calls of every size.'],
        options: (DATA.sizes || []).map(function (f) { return [f.id, f.label]; }), hint: 'The most one grant can give. ' + more },
      { key: 'fKind', title: 'What kind of grant are you looking for?', label: 'Kind of grant', multi: true, all: ['Any kind', 'Individual and joint grants.'],
        options: FIND_KIND.map(function (k) { return [k[0], k[1], k[2], { individual: 'Individual grant', joint: 'Joint grant', society: 'Partners from society' }[k[0]]]; }), hint: more },
      { key: 'fFields', title: 'Which field do you work in?', label: 'Field (department)', multi: true, all: ['Any field', 'Calls for every field.'],
        options: DATA.programmes.map(function (x) { return [x.id, x.dept, '', x.short]; }),
        hint: 'Choose your department, or more than one. You will see the calls for these fields and the calls open to every field; funders of other fields are left out.' },
      { key: 'fThemes', title: 'Is your work on one of these topics?', label: 'Topic', multi: true, all: ['Any topic', 'Calls on every topic, and calls without a topic.'],
        options: DATA.themes.map(function (t) { return [t.id, t.label]; }),
        hint: 'If you choose a topic, you will see only the calls on that topic.' },
      { key: 'fWhen', title: 'When do you want to apply?', label: 'When', multi: false, options: FIND_WHEN }
    ];
  }

  function resetFind() {
    state.fStage = ''; state.fFunds = []; state.fThemes = []; state.fSize = []; state.fWhen = '12';
    state.fFields = []; state.fKind = []; state.fSort = 'match'; state.fStep = 0;
  }

  function viewFind(sub, b, qp) {
    if (sub === 'ask') return viewAsk();
    if (sub === 'results') return viewFindResults(qp);
    if (sub === 'survey') return viewFindSurvey();
    return viewFindStart();
  }

  // The start: choose between the quick questions and the assistant.
  function viewFindStart() {
    var n = findQuestions().length;
    function choice(href, title, text, go, icon) {
      return h('a', { class: 'find-choice', href: href },
        h('h2', null, icon || null, title), h('p', null, text), h('span', { class: 'find-choice-go' }, go, ' \u2192'));
    }
    return h('div', { class: 'narrow' },
      pageHead('Find a grant', 'Two ways to find the grant calls that fit you. Pick the one you like.'),
      h('div', { class: 'find-choices' },
        choice('#/find/survey', 'Answer ' + n + ' quick questions',
          'Click through ' + n + ' short questions about your career stage, field and plans, and get a list of the calls that fit. You can change your answers afterwards.',
          'Start the questions'),
        choice('#/find/ask', 'Ask the assistant',
          'Tell an AI assistant what you are looking for, or give it your ORCID iD or UG staff page. It suggests calls and answers your questions about grants.',
          'Ask the assistant', askLogo(30))),
      h('p', { class: 'aside-p' }, 'Rather browse? See ', h('a', { href: '#/calls' }, 'all grant calls'), ' or the ', h('a', { href: '#/timeline' }, 'timeline'), '.'));
  }

  // Step 1: a short survey, one question at a time.
  function viewFindSurvey() {
    var qs = findQuestions();
    var box = h('section', { class: 'survey', 'aria-labelledby': 'survey-q' });
    function finish() {
      state.fStep = 0;
      location.hash = '#/find/results' + findQuery();
    }
    function noop() { /* answers are read when the survey ends */ }
    function show(i, focus) {
      state.fStep = i;
      var q = qs[i];
      var last = i === qs.length - 1;
      var head = h('h2', { class: 'survey-q', id: 'survey-q', tabindex: '-1' }, q.title);
      var form = h('form', {
        class: 'survey-form', onsubmit: function (e) { e.preventDefault(); if (last) finish(); else show(i + 1, true); }
      },
        h('fieldset', { class: 'q survey-opts' }, h('legend', { class: 'sr-only' }, q.title),
          q.multi ? checkOpts(q.key, q.options, noop, q.all) : radioOpts(q.key, q.options, noop)),
        h('div', { class: 'survey-nav' },
          h('button', { type: 'submit', class: 'btn btn-main' }, last ? 'Show the grants' : 'Next'),
          i > 0 ? h('button', { type: 'button', class: 'linkish', onclick: function () { show(i - 1, true); } }, 'Back') : null));
      box.replaceChildren(
        h('p', { class: 'survey-step' }, 'Question ' + (i + 1) + ' of ' + qs.length),
        h('div', { class: 'survey-bar', 'aria-hidden': 'true' }, h('span', { style: 'width:' + Math.round((i + 1) / qs.length * 100) + '%' })),
        head,
        q.hint ? h('p', { class: 'survey-hint' }, q.hint) : null,
        form,
        last ? null : h('p', { class: 'survey-skip' }, h('button', { type: 'button', class: 'linkish', onclick: finish }, 'Skip the other questions and show the grants')));
      if (focus) { head.focus(); window.scrollTo(0, 0); }
    }
    show(Math.min(Math.max(state.fStep || 0, 0), qs.length - 1), false);
    return h('div', { class: 'narrow' },
      pageHead('Quick questions', 'Answer ' + qs.length + ' short questions and see the grant calls that fit you. You can change your answers on the next page.', 'Find a grant'),
      box,
      h('p', { class: 'aside-p' }, 'Rather browse? See ', h('a', { href: '#/calls' }, 'all grant calls'), ' or the ', h('a', { href: '#/timeline' }, 'timeline'), '. Rather describe what you need in your own words? ', h('a', { href: '#/find/ask' }, 'Ask the assistant'), '.'));
  }

  // Step 2: the matching calls, with the answers on the side, each one easy to change.
  function viewFindResults(qp) {
    readFindParams(qp);
    var res = h('div', { class: 'find-res', id: 'find-res', tabindex: '-1' });
    var count = h('p', { class: 'count', 'aria-live': 'polite' });
    var jump = h('a', { href: '#find-res', onclick: jumpTo('find-res') }, 'Show the calls');
    var refreshers = [];
    function update() {
      try { history.replaceState(null, '', '#/find/results' + findQuery()); } catch (e) { /* file:// or old browser */ }
      refreshers.forEach(function (f) { f(); });
      renderFind(res, count, jump);
    }
    function answerRow(q) {
      var opts = q.options.map(function (o) { return [o[0], o[1], '', o[3]]; });
      var val = h('span', { class: 'ans-val' });
      var editor = h('fieldset', { class: 'q ans-edit', hidden: true }, h('legend', { class: 'sr-only' }, q.label),
        q.multi ? checkOpts(q.key, opts, update, q.all ? [q.all[0]] : null) : radioOpts(q.key, opts, update));
      var btn = h('button', { type: 'button', class: 'linkish ans-change', 'aria-expanded': 'false' }, 'Change', h('span', { class: 'sr-only' }, ' ' + q.label.toLowerCase()));
      btn.addEventListener('click', function () {
        var open = editor.hidden;
        editor.hidden = !open;
        btn.firstChild.textContent = open ? 'Done' : 'Change';
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
      function refresh() {
        var t = answerText(q.key, q.options, q.multi);
        val.textContent = t || (q.all ? q.all[0] : 'Any');
        val.classList.toggle('is-any', !t);
      }
      refresh();
      refreshers.push(refresh);
      return h('div', { class: 'ans-row' }, h('div', { class: 'ans-head' }, h('span', { class: 'ans-label' }, q.label), btn), val, editor);
    }
    var side = h('aside', { class: 'side find-side', 'aria-labelledby': 'find-q' },
      h('h2', { class: 'find-title', id: 'find-q' }, 'Your search'),
      h('p', { class: 'q-hint find-intro' }, 'Change any answer and the list updates at once.'),
      h('div', { class: 'ans-list' }, findQuestions().map(answerRow)),
      h('p', { class: 'find-form-end' },
        h('button', {
          type: 'button', class: 'linkish', onclick: function () { resetFind(); location.hash = '#/find/survey'; }
        }, 'Start again')),
      h('p', { class: 'find-jump' }, jump),
      h('p', { class: 'find-ask' }, 'Not sure? ', h('a', { href: '#/find/ask' }, 'Ask the assistant'), '.'));
    var content = [
      pageHead('Grant calls for you', 'The calls that fit your answers, best match first. Within a question a call needs to fit one of your answers; across questions it needs to fit all of them.', 'Find a grant'),
      res
    ];
    renderFind(res, count, jump);
    return h('div', { class: 'with-side with-side-find' }, side, h('div', { class: 'content' }, content));
  }

  function isJoint(c) { return c.format === 'consortium' || c.format === 'network'; }

  // applicants: single (one applicant), optional (co-applicants allowed), required (several must apply together).
  function applicantsOf(c) { return c.applicants || (isJoint(c) ? 'required' : 'single'); }

  function kindFits(c, k) {
    if (k === 'individual') return applicantsOf(c) !== 'required';
    if (k === 'joint') return applicantsOf(c) !== 'single';
    if (k === 'society') return c.society === true;
    return false;
  }

  var APPLICANTS = {
    single: 'One applicant',
    optional: 'A main applicant; co-applicants are allowed',
    required: 'Several applicants or partners together'
  };

  function kindText(c) {
    var a = applicantsOf(c);
    var t = a === 'required' ? 'Joint grant' : c.format === 'prize' ? 'Prize' : c.format === 'fellowship' ? 'Fellowship' : 'Individual grant';
    if (a === 'optional') t += ', co-applicants allowed';
    return c.society ? t + ', with partners from society' : t;
  }

  // A call made for this department's field: tagged for it, or a funder in one of its disciplines.
  function fieldSpecific(c, pid) {
    return suitsDept(c, pid) && (hasDept(c) || (c.disciplines || []).length > 0);
  }

  function findWhen(c) {
    if (c._next) return { t: parse(c._next.date), kind: 'dated' };
    if (c._kind === 'rolling') return { t: null, kind: 'rolling' };
    if (c._opens) return { t: parse(c._opens.date), kind: 'opens' };
    if (c._exp.length) return { t: monthStart(c._exp[0].month) + 14 * DAY, kind: 'expected' };
    return { t: null, kind: 'undated' };
  }

  function findMatches() {
    var d = dateObj(T);
    var end = state.fWhen === 'any' ? Infinity : Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + Number(state.fWhen), d.getUTCDate());
    var out = [];
    DATA.calls.forEach(function (c) {
      if (c._kind === 'closed') return;
      var st = stagesOf(c);
      if (state.fStage && st.indexOf(state.fStage) < 0) return; // only calls that explicitly accept this stage
      // Within a question: any of the answers. Across questions: all of them.
      if (state.fFields.length && !state.fFields.some(function (pid) { return suitsDept(c, pid); })) return; // funders of other fields out
      if (state.fSize.length && state.fSize.indexOf(c.size || 'other') < 0) return;
      if (state.fThemes.length && !(c.themes || []).some(function (t) { return state.fThemes.indexOf(t) > -1; })) return; // topic is exclusive
      if (state.fKind.length && !state.fKind.some(function (k) { return kindFits(c, k); })) return;
      var funds = c.funds || [];
      var w = findWhen(c);
      if (w.kind === 'undated' && end !== Infinity) return;
      if (w.t !== null && w.t > end) return;
      var hits = funds.filter(function (f) { return state.fFunds.indexOf(f) > -1; });
      if (state.fFunds.length && !hits.length) return;
      // Calls aimed at the chosen stage (few stages) rank above calls that merely accept it.
      var specific = state.fFields.some(function (pid) { return fieldSpecific(c, pid); });
      var score = hits.length * 10 + (specific ? 3 : 0) + (state.fStage ? Math.max(0, 3 - st.length) : 0);
      var t = w.kind === 'rolling' ? T + 60 * DAY : (w.t === null ? Infinity : w.t);
      out.push({ c: c, hits: hits, score: score, t: t });
    });
    out.sort(function (p, q) {
      if (state.fSort !== 'date' && q.score !== p.score) return q.score - p.score;
      return p.t - q.t || byName(p.c, q.c);
    });
    return out;
  }

  function renderFind(res, count, jump) {
    var list = findMatches();
    count.textContent = plural(list.length, 'call matches', 'calls match') + ' your answers.';
    if (jump) jump.textContent = 'Show the ' + plural(list.length, 'matching call', 'matching calls');
    res.replaceChildren(
      h('div', { class: 'find-tools' }, count,
        selectField('Sort by', 'fSort', FIND_SORT, function () { renderFind(res, count, jump); }),
        h('button', { type: 'button', class: 'linkish', onclick: copyFindLink }, 'Copy a link to these answers')),
      larsNote());
    if (!list.length) { res.appendChild(findEmpty(res, count, jump)); return; }
    res.appendChild(h('ol', { class: 'items' }, list.map(findItem)));
  }

  function copyFindLink(e) {
    var btn = e.currentTarget;
    var url = location.href;
    function done() {
      btn.textContent = 'Link copied';
      setTimeout(function () { btn.textContent = 'Copy a link to these answers'; }, 2000);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done, function () { window.prompt('Copy this link', url); });
    else window.prompt('Copy this link', url);
  }

  function findEmpty() {
    var tips = [];
    if (state.fWhen !== 'any') tips.push(['look further ahead', function () { state.fWhen = 'any'; }]);
    if (state.fKind.length) tips.push(['clear the kind of grant', function () { state.fKind = []; }]);
    if (state.fThemes.length) tips.push(['clear the topics', function () { state.fThemes = []; }]);
    if (state.fFields.length) tips.push(['clear the field', function () { state.fFields = []; }]);
    if (state.fStage) tips.push(['clear the career stage', function () { state.fStage = ''; }]);
    if (state.fFunds.length) tips.push(['clear what you want funded', function () { state.fFunds = []; }]);
    if (state.fSize.length) tips.push(['clear the grant size', function () { state.fSize = []; }]);
    return h('div', { class: 'empty-box' },
      h('p', null, 'No calls match all your answers. Try one of these:'),
      h('ul', { class: 'plain-links' }, tips.map(function (t) {
        return h('li', null, h('button', {
          type: 'button', class: 'linkish', onclick: function () {
            t[1]();
            try { history.replaceState(null, '', '#/find/results' + findQuery()); } catch (e) { /* ignore */ }
            main.replaceChildren(viewFind('results'));
            drawBrushes();
          }
        }, t[0].charAt(0).toUpperCase() + t[0].slice(1)));
      })));
  }

  function findWhy(c) {
    if (c.layer === 'open') return 'Open to all disciplines.';
    var fits = c.programmes || [];
    if (fits.length) {
      var x = fits.filter(function (f) { return state.fFields.indexOf(f.id) > -1; })[0] || fits[0];
      return 'For ' + deptShort(x.id) + (x.why ? ': ' + x.why : '.');
    }
    if ((c.disciplines || []).length) return 'Field: ' + fitText(c).toLowerCase() + '.';
    if ((c.themes || []).length) return 'Topic: ' + c.themes.map(themeLabel).join(', ') + '.';
    return '';
  }

  function findItem(m) {
    var c = m.c;
    var funds = c.funds || [];
    return h('li', { class: 'item' },
      h('div', { class: 'item-main' },
        callLink(c, 'item-title'),
        h('p', { class: 'item-meta' }, logoImg(funderLogo(c.funder), 'flogo-sm'), [shortFunder(c.funder), shortAmount(c.amount), kindText(c), stageText(c)].filter(Boolean).join(' · ')),
        funds.length ? h('p', { class: 'find-pays' }, 'Pays for: ', joinNodes(funds.map(function (f) {
          return m.hits.indexOf(f) > -1 ? h('strong', null, fundShort(f), h('span', { class: 'sr-only' }, ' (you asked for this)')) : fundShort(f);
        }), ', ')) : null,
        findWhy(c) ? h('p', { class: 'item-why' }, findWhy(c)) : null),
      dateCell(c));
  }

  /* ---------- Calls ---------- */

  var CALL_PAGES = [
    { id: 'soon', label: 'Closing soon' },
    { id: 'open', label: 'Open now' },
    { id: 'upcoming', label: 'Opening later' },
    { id: 'expected', label: 'Expected rounds' },
    { id: 'anytime', label: 'Apply any time' }
  ];
  var STATUS_TO_SUB = { open: 'open', soon: 'soon', upcoming: 'upcoming', expected: 'expected', rolling: 'anytime' };

  function callsNav(sub, arg, label) {
    var live = liveCalls();
    var has = function (fn) { return live.some(fn); };
    return sideNav('Grant calls', [
      { items: [{ label: 'All grant calls, A to Z', href: '#/calls', current: sub === 'all' }] },
      { label: 'Calls by date', fold: true, items: CALL_PAGES.map(function (p) { return { label: p.label, href: '#/calls/' + p.id, current: sub === p.id }; }) },
      {
        label: 'Calls by topic', fold: true, items: [{ label: 'Teaching and education grants', href: '#/calls/teaching', current: sub === 'teaching' }]
          .concat(DATA.themes.filter(function (t) { return has(function (c) { return (c.themes || []).indexOf(t.id) > -1; }); })
            .map(function (t) { return { label: t.label, href: '#/calls/topic/' + t.id, current: sub === 'topic' && arg === t.id }; }))
      },
      {
        label: 'Calls by department', fold: true, items: [{ label: 'Open to all disciplines', href: '#/calls/everyone', current: sub === 'everyone' }]
          .concat(DATA.programmes.map(function (p) { return { label: p.dept, href: '#/calls/dept/' + p.id, current: sub === 'dept' && arg === p.id }; }))
      },
      {
        label: 'Calls by funder', fold: true, items: AGENCIES.filter(function (a) { return has(function (c) { return agencyOf(c) === a.id; }); })
          .map(function (a) { return { label: a.label, href: '#/calls/funder/' + a.id, current: sub === 'funder' && arg === a.id }; })
      }
    ], label);
  }

  // The logos of the funders behind a list of calls, most calls first.
  function funderMarks(list, max) {
    var n = {};
    list.forEach(function (c) { var l = funderLogo(c.funder); if (l) n[l.file] = (n[l.file] || 0) + 1; });
    return FUNDER_LOGOS.filter(function (l) { return n[l.file]; }).sort(function (a, b) { return n[b.file] - n[a.file]; }).slice(0, max);
  }

  // A row of the funders' logos above a list or timeline of calls.
  function funderRow(list) {
    var marks = funderMarks(list, 6);
    return marks.length ? h('p', { class: 'flogos' }, marks.map(function (l) { return logoImg(l, 'flogo-md', true); })) : null;
  }

  function viewCalls(sub, arg) {
    sub = sub || 'all';
    var live = liveCalls();
    var content = [];
    var list = [];
    var label = '';

    if (sub === 'funder' && agency(arg)) {
      var ag = agency(arg);
      label = ag.label;
      list = sortCalls(live.filter(function (c) { return agencyOf(c) === ag.id; }));
      content.push(pageHead(label, ag.lead, 'Calls by funder'));
      content.push(funderRow(list));
      content.push(callItems(list));
      content.push(h('p', { class: 'aside-p' }, h('a', { href: '#/timeline/funder/' + ag.id }, 'These calls on a timeline')));
    } else if (sub === 'teaching') {
      label = 'Teaching and education grants';
      list = sortCalls(live.filter(isTeaching));
      content.push(pageHead(label, 'Grants for teaching innovation, research on education, and education projects with partners.', 'Calls by topic'));
      content.push(callItems(list));
      content.push(h('p', { class: 'aside-p' }, h('a', { href: '#/timeline/teaching' }, 'These calls on a timeline')));
    } else if (sub === 'topic' && DATA.themes.some(function (t) { return t.id === arg; })) {
      label = themeLabel(arg);
      list = sortCalls(live.filter(function (c) { return (c.themes || []).indexOf(arg) > -1; }));
      content.push(pageHead(label, 'Calls on this topic. They are open to researchers from every department who work on it, and many ask for partners from several fields.', 'Calls by topic'));
      content.push(list.length ? callItems(list) : h('p', { class: 'empty' }, 'No calls on this topic at the moment.'));
    } else if (sub === 'topic') {
      label = 'Calls by topic';
      content.push(pageHead('Calls by topic', 'Thematic calls are open to researchers from every department who work on the topic. Many ask for partners from several fields.'));
      content.push(h('ul', { class: 'items' }, DATA.themes.map(function (t) {
        var n = live.filter(function (c) { return (c.themes || []).indexOf(t.id) > -1; }).length;
        return n ? h('li', { class: 'item item-wide' }, h('div', { class: 'item-main' },
          h('a', { class: 'item-title', href: '#/calls/topic/' + t.id }, t.label),
          h('p', { class: 'item-meta' }, plural(n, 'call', 'calls')))) : null;
      })));
    } else if (sub === 'dept' && dept(arg)) {
      var p = dept(arg);
      label = p.dept;
      list = sortCalls(live.filter(function (c) { return fieldSpecific(c, p.id); }));
      var fields = (DATA.disciplines || []).filter(function (d) { return (p.disciplines || []).indexOf(d.id) > -1; })
        .map(function (d) { return d.label.toLowerCase(); });
      content.push(pageHead(p.dept, 'Calls from funders that serve this department’s field, such as its academic societies' +
        (fields.length ? ', and from funders in ' + fields.join(' or ') : '') + '. Each says why.', 'Calls by department'));
      content.push(list.length ? callItems(list, { dept: p.id }) : h('p', { class: 'empty' }, 'No funder on this site serves this field alone at the moment.'));
      content.push(h('p', { class: 'aside-p' }, 'Most calls are open to researchers from every department, and many projects bring several fields together. Find them ',
        h('a', { href: '#/calls/everyone' }, 'open to all disciplines'), ', ', h('a', { href: '#/calls/topic' }, 'by topic'), ', or with ', h('a', { href: '#/find' }, 'Find a grant'), '.'));
    } else {
      var pg = CALL_PAGES.concat([{ id: 'everyone', label: 'Open to all disciplines' }]).filter(function (x) { return x.id === sub; })[0] || { id: 'all', label: 'All calls, A to Z' };
      sub = pg.id;
      label = pg.label;
      if (sub === 'soon') {
        var end = T + 92 * DAY;
        list = sortByDate(live.filter(function (c) { return c._kind === 'dated' && parse(c._next.date) <= end; }));
        content.push(pageHead('Closing soon', 'Calls with a deadline or other date in the next three months. Dates within 30 days are in red.'));
        content.push(list.length ? monthGroups(list, function (c) { return c._next.date.slice(0, 7); }) : h('p', { class: 'empty' }, 'No dates in the next three months.'));
      } else if (sub === 'open') {
        list = sortByDate(live.filter(function (c) { return statusMatch(c, 'open'); }));
        content.push(pageHead('Open now', 'Calls that accept applications today, by closing date.'));
        content.push(monthGroups(list, function (c) { return c._next.date.slice(0, 7); }));
      } else if (sub === 'upcoming') {
        list = live.filter(function (c) { return statusMatch(c, 'upcoming'); }).sort(function (a, b) {
          var da = a._opens ? a._opens.date : (a._next ? a._next.date : '9999');
          var db = b._opens ? b._opens.date : (b._next ? b._next.date : '9999');
          return da.localeCompare(db) || byName(a, b);
        });
        content.push(pageHead('Opening later', 'Calls whose next round is announced but does not accept applications yet.'));
        content.push(callItems(list));
      } else if (sub === 'expected') {
        list = live.filter(function (c) { return statusMatch(c, 'expected'); }).sort(function (a, b) { return expKey(a).localeCompare(expKey(b)) || byName(a, b); });
        content.push(pageHead('Expected rounds', 'Recurring schemes whose next dates are not announced yet. The month comes from the last round or from what the funder says about its timing, so check the call page before you plan.'));
        content.push(monthGroups(list, function (c) { return c._exp.length ? c._exp[0].month : ''; }, null, 'Month not known'));
      } else if (sub === 'anytime') {
        list = live.filter(function (c) { return c._kind === 'rolling'; }).sort(byName);
        content.push(pageHead('Apply any time', 'Schemes without a deadline. You can apply whenever you are ready.'));
        content.push(callItems(list));
      } else if (sub === 'everyone') {
        list = sortCalls(live.filter(function (c) { return c.layer === 'open'; }));
        content.push(pageHead('Open to all disciplines', 'Schemes open to researchers in every field. They fit every FEB department.'));
        content.push(callItems(list, { noFit: true }));
      } else {
        var res = h('div', null);
        var renderAll = function () {
          var found = live.filter(function (c) { return hasWords(c._search, state.q); }).sort(byName);
          res.replaceChildren(
            h('p', { class: 'count', role: 'status' }, state.q ? plural(found.length, 'call matches', 'calls match') + ' “' + state.q + '”.' : plural(found.length, 'call', 'calls') + ', A to Z.'),
            found.length ? callItems(found) : h('p', { class: 'empty' }, 'No calls match this search.'),
            downloadsLine(found));
        };
        content.push(pageHead('All grant calls', 'Every grant call on this site, A to Z. Search by funder, scheme or topic, or use the menu to see the calls by date, topic, department or funder.'));
        content.push(searchBox('q', 'Search the calls', 'For example Veni, pensions or Horizon', renderAll));
        content.push(res);
        renderAll();
        LAST_LIST = '#/calls';
        return withSide(callsNav(sub, arg, label), content);
      }
    }
    if (list.length) content.push(downloadsLine(list));
    LAST_LIST = location.hash || '#/calls';
    return withSide(callsNav(sub, arg, label), content);
  }

  /* ---------- One call ---------- */

  function viewCall(id) {
    var c = DATA.calls.filter(function (x) { return x.id === id; })[0];
    if (!c) {
      return withSide(callsNav('', '', 'Grant calls'), [
        pageHead('Call not found', 'This call is no longer listed. It may have closed or been replaced by a newer round.'),
        h('p', null, h('a', { href: '#/calls' }, 'All calls, A to Z'))]);
    }
    var secs = [];
    function sec(key, title, body) {
      if (!body) return null;
      secs.push(['c-' + key, title]);
      return h('section', { class: 'block', id: 'c-' + key }, h('h2', null, title), body);
    }
    var hasDates = c._dls.some(function (d) { return parse(d.date) >= T && d.label !== 'Opens'; }) || c._inv.length;
    var aw = c._guide ? (AWARDS_BY_GUIDE[c._guide.id] || []) : [];

    var good = null;
    if (c.notes || c.successRate) {
      good = [];
      if (c.successRate) good.push(h('p', null, 'Success rate: ' + c.successRate));
      if (c.notes) good.push(h('p', null, linkify(c.notes)));
    }

    var content = [
      h('header', { class: 'pg-hd' },
        h('p', { class: 'eye eye-logo' }, logoImg(funderLogo(c.funder), 'flogo-lg'), h('span', null, c.funder)),
        h('h1', { tabindex: '-1' }, c.name),
        brush(c.id),
        h('p', { class: 'lead' }, statusSentence(c))),
      h('dl', { class: 'facts' },
        fact('Next date', nextFact(c)),
        fact('Amount', c.amount || 'Not stated'),
        c.duration && c.duration !== 'Not stated' ? fact('Duration', c.duration) : null,
        fact('Type', (FORMAT[c.format] || '') + (c.society ? ', with partners from society' : '')),
        fact('Who applies', APPLICANTS[applicantsOf(c)]),
        fact('Career stage', stageText(c)),
        (c.funds || []).length ? fact('Pays for', c.funds.map(fundShort).join(', ')) : null,
        (c.themes || []).length ? fact('Topics', c.themes.map(themeLabel).join(', ')) : null,
        fitText(c) ? fact('Field', fitText(c)) : null),
      h('p', { class: 'actions' },
        ext(c.sourceUrl, 'Go to the funder’s page', 'btn'),
        hasDates ? h('button', { class: 'linkish', type: 'button', onclick: function () { downloadICS([c], c.id + '.ics'); } }, 'Add the dates to your calendar') : null),
      h('p', { class: 'checked' }, 'Checked on ' + longDate(c.checked) + '. Dates and rules can change between rounds, so check the funder’s page before you plan.'),
      sec('funds', 'What it funds', h('p', null, c.summary)),
      sec('who', 'Who can apply', h('p', null, c.eligibility)),
      sec('dates', 'Dates', rail(c)),
      hasDept(c) ? sec('fit', 'Field', fitList(c)) : null,
      sec('good', 'Good to know', good),
      sec('feb', 'Applying from FEB', atFeb(c)),
      c._guide ? sec('tips', 'Tips for this scheme', guideDigest(c._guide)) : null,
      aw.length ? sec('past', 'Past grants at FEB', [h('p', { class: 'quiet' }, 'FEB colleagues who received a grant in this scheme family in the last five years. Ask them about their application.'), peopleList(aw)]) : null
    ];
    var back = h('a', { href: LAST_LIST }, '\u2039 Back to the list');
    return withSide(onPageNav('On this page', secs, back), content);
  }

  function fact(label, value) {
    return h('div', null, h('dt', null, label), h('dd', null, value));
  }

  function fitList(c) {
    var ul = h('ul', { class: 'plain' });
    DATA.programmes.forEach(function (p) {
      var x = (c.programmes || []).filter(function (y) { return y.id === p.id; })[0];
      if (x) ul.appendChild(h('li', null, h('strong', null, p.dept), x.why ? '. ' + x.why : ''));
    });
    return [ul, h('p', { class: 'quiet small' }, 'The funder serves this field. Researchers from other departments can usually apply too.')];
  }

  function nextFact(c) {
    if (c._kind === 'dated') return shortDate(c._next.date) + (isMainDeadline(c._next.label) ? '' : ' (' + c._next.label.toLowerCase() + ')');
    if (c._kind === 'rolling') return 'Any time';
    if (c._kind === 'closed') return 'Closed';
    if (c._opens) return 'Opens ' + shortDate(c._opens.date);
    if (c._exp.length) return 'Around ' + monthLabel(c._exp[0].month);
    return 'Not announced';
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
    if (c._kind === 'rolling') return 'You can apply at any time.';
    if (c._kind === 'closed') return 'Closed. No next round has been announced yet.';
    var s = '';
    if (c._opens) s = 'The next round opens on ' + weekday(c._opens.date) + ' ' + longDate(c._opens.date) + '. No closing date has been published.';
    else if (c._exp.length) s = 'The next round has no published date yet. Based on the last round, expect the ' + stageLabel(c._exp[0].label).toLowerCase() + ' around ' + monthLabel(c._exp[0].month) + '.';
    else s = 'The next round has no published date yet.';
    if (c._inv.length) s += ' For invited applicants: ' + c._inv.map(function (x) { return x.label.charAt(0).toLowerCase() + x.label.slice(1) + ', due ' + weekday(x.date) + ' ' + longDate(x.date) + (x.time ? ' at ' + x.time : ''); }).join('; ') + '.';
    return s;
  }

  function rail(c) {
    var items = [];
    c._dls.forEach(function (d) { items.push({ t: parse(d.date), date: d.date, label: d.label === 'Opens' ? 'Call opens' : stageLabel(d.label), time: d.time, prov: d.confirmed === false, kind: d.label === 'Opens' ? 'opens' : 'deadline' }); });
    (c.invited || []).forEach(function (d) { items.push({ t: parse(d.date), date: d.date, label: d.label + ' (invited applicants only)', time: d.time, kind: 'invited' }); });
    c._exp.forEach(function (e) { items.push({ t: monthMid(e.month), month: e.month, label: stageLabel(e.label) + ', expected', kind: 'expected' }); });
    items.push({ t: T, label: 'Today', kind: 'today', date: todayISO() });
    items.sort(function (a, b) { return a.t - b.t || (a.kind === 'today' ? -1 : 1); });
    var ol = h('ol', { class: 'rail' });
    items.forEach(function (it) {
      var past = it.kind !== 'today' && it.t < T && it.kind !== 'expected';
      var when = it.kind === 'expected' ? 'Around ' + monthLabel(it.month) : weekday(it.date) + ' ' + longDate(it.date);
      var n = it.kind === 'expected' || it.kind === 'today' ? null : daysLeft(it.date);
      ol.appendChild(h('li', { class: 'rail-item rail-' + it.kind + (past ? ' is-past' : '') + (it.prov ? ' is-prov' : '') + (n !== null && n >= 0 && n <= 30 && it.kind !== 'opens' ? ' is-soon' : '') },
        h('span', { class: 'rail-dot', 'aria-hidden': 'true' }),
        h('span', { class: 'rail-label' }, it.label),
        h('span', { class: 'rail-when' }, when, it.time ? ', ' + it.time : '', it.prov ? ' (provisional)' : ''),
        h('span', { class: 'rail-left' }, n === null ? '' : (past ? 'passed' : relDays(n)))));
    });
    var wrap = [ol];
    if (items.length === 1) wrap.push(h('p', { class: 'quiet' }, 'No dates published.'));
    if (c.timing) wrap.push(h('p', { class: 'quiet small' }, c.timing));
    return wrap;
  }

  function guideDigest(g) {
    var out = [h('p', { class: 'quiet' }, 'From the guide ', h('a', { href: '#/guide/' + g.id }, shortGuideTitle(g)), ', based on the funder’s own rules and published advice.')];
    if ((g.successRates || []).length) {
      out.push(h('h3', null, 'Success rates'));
      out.push(h('ul', { class: 'plain' }, g.successRates.slice(0, 2).map(function (x) { return h('li', null, x.text, sourceLink(x.url)); })));
    }
    if ((g.tips || []).length) {
      out.push(h('h3', null, 'Tips'));
      out.push(h('ol', { class: 'tips' }, g.tips.slice(0, 4).map(function (x) { return h('li', null, x.text, sourceLink(x.url)); })));
    }
    out.push(h('p', null, h('a', { href: '#/guide/' + g.id }, 'The full guide: selection, assessment, planning, pitfalls and support')));
    return out;
  }

  function atFeb(c) {
    var L = lars();
    var out = [h('ol', { class: 'steps' },
      h('li', null, h('strong', null, 'Contact the funding officer first. '), L.name + ' knows FEB’s internal deadlines and arranges the signatures and letters the funder asks for. ', contactLinks(L)),
      h('li', null, h('strong', null, 'Then talk to your department head and research director '), 'about your plan, your time, and how the project fits the department.'),
      h('li', null, h('a', { href: '#/apply/steps' }, 'All steps from idea to submission'), '.'))];
    var internal = internalFor(c);
    if (c.internalSteps || internal.length) {
      out.push(h('h3', null, 'Internal UG and FEB steps for this scheme'));
      if (c.internalSteps) out.push(h('p', null, linkify(c.internalSteps)));
      internal.forEach(function (s) { out.push(h('p', null, s.text, sourceLink(s.url))); });
    }
    return out;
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
        h('span', { class: 'people-meta' }, schemeName(a) + ', ' + a.year + ': ', ext(a.sourceUrl, a.title))));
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

  /* ---------- Timeline ---------- */

  var CHARTS = [];
  var TL_SEL = {};
  var MEASURE = null;
  var TL_LABEL_FONT = '600 12.5px ' + UI_FONT;
  var TL_DATE_FONT = '700 12px ' + UI_FONT;

  function textW(s, font) {
    if (!MEASURE) MEASURE = document.createElement('canvas').getContext('2d');
    MEASURE.font = font;
    return MEASURE.measureText(s).width;
  }

  function svgEl(tag, attrs, parent) {
    var el = document.createElementNS(SVGNS, tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      el.setAttribute(k, typeof v === 'number' ? String(Math.round(v * 10) / 10) : v);
    });
    if (parent) parent.appendChild(el);
    return el;
  }

  // Timeline scopes: all calls, teaching, one funder group, or one department.
  function tlScope(sub, arg) {
    if (sub === 'teaching') return { id: 'teaching', label: 'Teaching and education grants', test: isTeaching,
      lead: 'Upcoming dates of the grants for teaching innovation, research on education, and education projects with partners. Select a call to see its details.' };
    if (sub === 'funder' && agency(arg)) {
      var ag = agency(arg);
      return { id: 'funder-' + ag.id, label: ag.label, funder: ag.id, test: function (c) { return agencyOf(c) === ag.id; },
        lead: ag.lead + ' Select a call to see its details.' };
    }
    if (sub && dept(sub)) {
      var p = dept(sub);
      return { id: p.id, label: p.dept, dept: p, test: function (c) { return state.incOpen ? suitsDept(c, p.id) : fieldSpecific(c, p.id); },
        lead: 'Upcoming dates of the calls from funders that serve this department’s field. Most calls are open to every department: tick the box to add them. Select a call to see its details.' };
    }
    return { id: 'all', label: 'All calls', test: function () { return true; },
      lead: 'Upcoming dates of all calls, one pill per call at its next date. For a shorter view, pick a funder or a department in the menu. Select a call to see its details.' };
  }

  function viewTimeline(sub, arg) {
    var sc = tlScope(sub, arg);
    var live = liveCalls();
    var nav = sideNav('Timeline', [
      { items: [{ label: 'All calls', href: '#/timeline', current: sc.id === 'all' }] },
      { label: 'By funder', items: AGENCIES.filter(function (a) { return live.some(function (c) { return agencyOf(c) === a.id; }); })
        .map(function (a) { return { label: a.label, href: '#/timeline/funder/' + a.id, current: sc.funder === a.id }; })
        .concat([{ label: 'Teaching and education grants', href: '#/timeline/teaching', current: sc.id === 'teaching' }]) },
      { label: 'By department', items: DATA.programmes.map(function (x) { return { label: x.dept, href: '#/timeline/' + x.id, current: sc.dept === x }; }) }
    ], sc.label);
    var body = h('div', { class: 'tl-wrap' });
    function rerender() { renderTl(body, sc); }
    var controls = h('div', { class: 'controls' },
      choice('months', [['6', '6'], ['12', '12'], ['18', '18'], ['24', '24 months']], rerender, 'Period'),
      choice('view', [['chart', 'Chart'], ['list', 'List']], rerender, 'Show as'));
    if (sc.dept) {
      var chk = h('input', { type: 'checkbox', id: 'f-incopen' });
      chk.checked = !!state.incOpen;
      chk.addEventListener('change', function () { state.incOpen = chk.checked; rerender(); });
      controls.appendChild(h('label', { class: 'check', for: 'f-incopen' }, chk, 'Add the calls open to every department'));
    }
    var eye = sc.id === 'all' ? null : (sc.funder ? 'Timeline by funder' : sc.dept ? 'Timeline by department' : 'Timeline');
    var content = [
      pageHead(sc.id === 'all' ? 'Timeline' : sc.label, sc.lead, eye),
      sc.funder ? funderRow(liveCalls().filter(function (c) { return agencyOf(c) === sc.funder; })) : null,
      controls,
      body
    ];
    if (sc.funder) content.push(h('p', { class: 'aside-p' }, h('a', { href: '#/calls/funder/' + sc.funder }, 'These calls as a list')));
    if (sc.id === 'teaching') content.push(h('p', { class: 'aside-p' }, h('a', { href: '#/calls/teaching' }, 'These calls as a list')));
    rerender();
    return withSide(nav, content);
  }

  function renderTl(body, scope) {
    hideTip();
    CHARTS = [];
    body.replaceChildren();
    var sc = tlScale(Number(state.months) || 12);
    var calls = DATA.calls.filter(scope.test);
    var d = tlItems(calls, sc);
    var sid = scope.id;
    if (!d.items.length) body.appendChild(h('p', { class: 'empty' }, 'No dates in the next ' + state.months + ' months.'));
    else if (state.view === 'list') body.appendChild(tlList(d.items));
    else { body.appendChild(tlChart(d.items, sc, sid)); body.appendChild(tlLegend()); }
    var later = laterLists(d, sc);
    if (later) body.appendChild(later);
    body.appendChild(downloadsLine(calls.filter(function (c) { return c._kind !== 'closed'; })));
    requestAnimationFrame(function () { CHARTS.forEach(function (ch) { if (ch.box.isConnected) ch.draw(); }); });
  }

  function tlScale(months) {
    var d = dateObj(T);
    var y = d.getUTCFullYear(), m = d.getUTCMonth();
    var keys = [];
    for (var i = 0; i < months; i++) keys.push(monthKey(Date.UTC(y, m + i, 1)));
    return { start: Date.UTC(y, m, 1), end: Date.UTC(y, m + months, 1), months: keys };
  }

  function tlItems(calls, sc) {
    var out = { items: [], later: [], rolling: [], undated: [] };
    calls.forEach(function (c) {
      if (c._kind === 'closed') return;
      var it = null;
      if (c._next) it = { c: c, kind: 'deadline', t: parse(c._next.date), date: c._next.date, prov: c._next.confirmed === false };
      else if (c._kind === 'rolling') { out.rolling.push(c); return; }
      else if (c._opens) it = { c: c, kind: 'opens', t: parse(c._opens.date), date: c._opens.date, prov: c._opens.confirmed === false };
      else if (c._exp.length) it = { c: c, kind: 'expected', t: monthStart(c._exp[0].month), t2: monthEnd(c._exp[0].month) + DAY, month: c._exp[0].month };
      else { out.undated.push(c); return; }
      (it.t < sc.end ? out.items : out.later).push(it);
    });
    var byT = function (p, q) { return p.t - q.t || byName(p.c, q.c); };
    out.items.sort(byT);
    out.later.sort(byT);
    out.rolling.sort(byName);
    out.undated.sort(byName);
    return out;
  }

  function tlTone(it) {
    if (it.kind === 'expected') return 'expected';
    if (it.kind === 'opens') return 'opens';
    var n = daysLeft(it.date);
    if (n <= 30) return 'soon';
    if (n <= 91) return 'upcoming';
    return 'later';
  }

  function tlWhen(it) {
    if (it.kind === 'expected') return 'Expected round around ' + monthLabel(it.month) + ', date not announced';
    var what = it.kind === 'opens' ? 'Call opens' : stageLabel(it.c._next.label);
    return what + ': ' + weekday(it.date) + ' ' + longDate(it.date) + ' (' + relDays(daysLeft(it.date)) + ')' + (it.prov ? ', provisional' : '');
  }

  function tlLegend() {
    function sw(cls, text) { return h('li', null, h('span', { class: 'sw ' + cls, 'aria-hidden': 'true' }), text); }
    return h('ul', { class: 'legend', 'aria-label': 'Legend' },
      sw('sw-soon', 'Closes within 30 days'),
      sw('sw-upcoming', 'Within 3 months'),
      sw('sw-later', 'Later'),
      sw('sw-opens', 'Call opens'),
      sw('sw-expected', 'Expected, month only'),
      sw('sw-today', 'Today'));
  }

  function tlChart(items, sc, sid) {
    var axis = h('div', { class: 'tl-axis', 'aria-hidden': 'true' });
    var body = h('div', { class: 'tl-body' });
    var frame = h('div', { class: 'tl-frame' }, axis, body);
    var detail = h('div', { class: 'tl-detail', 'aria-live': 'polite' });
    var chart = { box: frame, draw: function () { drawTl(frame, axis, body, items, sc, detail, sid); } };
    CHARTS.push(chart);
    return h('div', { class: 'tl-chart' }, frame, detail);
  }

  function drawTl(frame, axisBox, bodyBox, items, sc, detail, sid) {
    var W = Math.max(680, Math.floor(frame.clientWidth || 0));
    var M = { right: 10, left: 10 };
    var iw = W - M.left - M.right;
    var span = sc.end - sc.start;
    var x = function (t) { return M.left + (t - sc.start) / span * iw; };
    var LANE = 27, PILL = 22, GAP = 5, TOP = 8, BOTTOM = 8, AXIS = 44;

    var placed = items.map(function (it) {
      var name = clip(it.c.name, 38);
      var xd, ds;
      if (it.kind === 'expected') {
        xd = x(Math.min(Math.max(it.t + 14 * DAY, sc.start), sc.end - DAY));
        ds = 'Exp. ' + MON[+it.month.slice(5) - 1];
      } else {
        xd = x(it.t);
        ds = (it.kind === 'opens' ? 'Opens ' : '') + dayMon(it.date);
      }
      var dw = textW(ds, TL_DATE_FONT), nw = textW(name, TL_LABEL_FONT);
      var w = 20 + dw + 7 + nw + 12;
      var flip = xd - 10 + w > W - M.right;
      var a2 = flip ? xd + 10 - w : xd - 10;
      return { it: it, label: name, date: ds, dw: dw, a: a2, b: a2 + w, xd: xd, flip: flip };
    });
    placed.sort(function (p, q) { return p.a - q.a || p.it.t - q.it.t; });
    var ends = [];
    placed.forEach(function (p) {
      var lane = 0;
      while (lane < ends.length && ends[lane] > p.a - GAP) lane++;
      ends[lane] = p.b;
      p.lane = lane;
    });
    var tx = x(T);

    // Axis: today label and month names; it stays in view while the chart scrolls.
    var ax = svgEl('svg', { class: 'tl-svg', width: W, height: AXIS, viewBox: '0 0 ' + W + ' ' + AXIS });
    sc.months.forEach(function (k) {
      var mx = x(monthStart(k));
      svgEl('line', { class: 'tl-grid', x1: mx, x2: mx, y1: 22, y2: AXIS }, ax);
    });
    svgEl('line', { class: 'tl-now', x1: tx, x2: tx, y1: 19, y2: AXIS }, ax);
    sc.months.forEach(function (k, i) {
      var p = k.split('-');
      svgEl('text', { class: 'tl-month', x: x(monthStart(k)) + 6, y: 36 }, ax).textContent = MON[+p[1] - 1] + (i === 0 || p[1] === '01' ? ' ' + p[0] : '');
    });
    var nowRight = tx > W - 140;
    svgEl('text', { class: 'tl-now-label', x: nowRight ? tx - 6 : tx + 6, y: 14, 'text-anchor': nowRight ? 'end' : 'start' }, ax).textContent = 'Today, ' + dayMon(todayISO());
    axisBox.replaceChildren(ax);

    var H = TOP + Math.max(1, ends.length) * LANE + BOTTOM;
    var svg = svgEl('svg', {
      class: 'tl-svg', width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, role: 'group',
      'aria-label': 'Timeline of ' + plural(items.length, 'call', 'calls') + ' from ' + monthLabel(sc.months[0]) + ' to ' + monthLabel(sc.months[sc.months.length - 1])
    });
    sc.months.forEach(function (k, i) {
      var a = x(monthStart(k)), b = x(monthEnd(k) + DAY);
      if (i % 2 === 1) svgEl('rect', { class: 'tl-band', x: a, y: 0, width: b - a, height: H }, svg);
      svgEl('line', { class: 'tl-grid', x1: a, x2: a, y1: 0, y2: H }, svg);
    });
    svgEl('line', { class: 'tl-now', x1: tx, x2: tx, y1: 0, y2: H }, svg);

    var selId = TL_SEL[sid] || '';
    placed.forEach(function (p) {
      var it = p.it, c = it.c;
      var y = TOP + p.lane * LANE + (LANE - PILL) / 2;
      var cy = y + PILL / 2;
      var g = svgEl('g', {
        class: 'tl-pill tone-' + tlTone(it) + (it.prov ? ' is-prov' : '') + (c.id === selId ? ' is-selected' : ''),
        tabindex: '0', role: 'button', 'aria-label': c.name + '. ' + tlWhen(it) + '.', 'data-id': c.id
      }, svg);
      svgEl('rect', { class: 'tl-shape', x: p.a, y: y, width: p.b - p.a, height: PILL, rx: PILL / 2 }, g);
      svgEl('circle', { class: 'tl-dot', cx: p.xd, cy: cy, r: 4.5 }, g);
      if (!p.flip) {
        svgEl('text', { class: 'tl-date', x: p.xd + 10, y: cy, dy: '0.35em' }, g).textContent = p.date;
        svgEl('text', { class: 'tl-label', x: p.xd + 10 + p.dw + 7, y: cy, dy: '0.35em' }, g).textContent = p.label;
      } else {
        svgEl('text', { class: 'tl-date', x: p.xd - 10, y: cy, dy: '0.35em', 'text-anchor': 'end' }, g).textContent = p.date;
        svgEl('text', { class: 'tl-label', x: p.xd - 10 - p.dw - 7, y: cy, dy: '0.35em', 'text-anchor': 'end' }, g).textContent = p.label;
      }
      bindTip(g, c.name, [tlWhen(it), [shortFunder(c.funder), shortAmount(c.amount)].filter(Boolean).join(' · '), fitPhrase(c), 'Select for details']);
      g.addEventListener('click', function () { tlSelect(svg, detail, sid, it); });
      g.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tlSelect(svg, detail, sid, it); }
      });
    });
    bodyBox.replaceChildren(svg);
    if (selId && !detail.firstChild) {
      var s = items.filter(function (it) { return it.c.id === selId; })[0];
      if (s) tlCard(detail, sid, s, svg);
    }
  }

  function tlSelect(svg, detail, sid, it) {
    var same = TL_SEL[sid] === it.c.id;
    TL_SEL[sid] = same ? '' : it.c.id;
    svg.querySelectorAll('.tl-pill').forEach(function (g) { g.classList.toggle('is-selected', g.getAttribute('data-id') === TL_SEL[sid]); });
    hideTip();
    if (same) { detail.replaceChildren(); return; }
    tlCard(detail, sid, it, svg);
  }

  function tlCard(detail, sid, it, svg) {
    var c = it.c;
    var close = function () {
      TL_SEL[sid] = '';
      detail.replaceChildren();
      svg.querySelectorAll('.tl-pill.is-selected').forEach(function (g) { g.classList.remove('is-selected'); });
    };
    var links = [h('a', { href: '#/call/' + encodeURIComponent(c.id) }, 'Call details'), ext(c.sourceUrl, 'Funder’s page')];
    if (c._guide) links.push(h('a', { href: '#/guide/' + c._guide.id }, 'Tips for this scheme'));
    links.push(h('button', { type: 'button', class: 'linkish', onclick: close }, 'Close'));
    detail.replaceChildren(h('article', { class: 'tl-card' },
      h('p', { class: 'eye eye-logo' }, logoImg(funderLogo(c.funder), 'flogo-md'), h('span', null, c.funder)),
      h('h3', null, callLink(c)),
      h('p', null, statusSentence(c)),
      h('p', { class: 'item-meta' }, [c.amount ? shortAmount(c.amount) : '', FORMAT[c.format], stageText(c), fitPhrase(c)].filter(Boolean).join(' · ')),
      h('p', { class: 'tl-card-links' }, joinNodes(links, ' \u00b7 '))));
  }

  function laterLists(d, sc) {
    var groups = [];
    function more(title, rows) {
      return h('details', { class: 'more' },
        h('summary', null, title + ' (' + rows.length + ')'),
        h('ul', { class: 'mini' }, rows));
    }
    function row(c, when) { return h('li', null, callLink(c), when ? h('span', { class: 'mini-date' }, when) : null); }
    if (d.later.length) {
      groups.push(more('After ' + monthLabel(sc.months[sc.months.length - 1]), d.later.map(function (it) {
        return row(it.c, it.kind === 'expected' ? 'around ' + monShort(it.month) : (it.kind === 'opens' ? 'opens ' : '') + shortDate(it.date));
      })));
    }
    if (d.rolling.length) groups.push(more('Open all year', d.rolling.map(function (c) { return row(c); })));
    if (d.undated.length) groups.push(more('No date announced yet', d.undated.map(function (c) { return row(c); })));
    return groups.length ? h('div', { class: 'more-list' }, groups) : null;
  }

  function tlList(items) {
    var wrap = h('div', { class: 'agenda' });
    var cur = null, ul = null;
    items.forEach(function (it) {
      var k = it.kind === 'expected' ? it.month : monthKey(it.t);
      if (k !== cur) {
        cur = k;
        wrap.appendChild(h('h2', { class: 'group-h' }, monthLabel(k)));
        ul = h('ul', { class: 'items' });
        wrap.appendChild(ul);
      }
      ul.appendChild(agendaItem(it));
    });
    return wrap;
  }

  function agendaItem(it) {
    var c = it.c;
    var what = it.kind === 'expected' ? 'Expected round' : (it.kind === 'opens' ? 'Call opens' : stageLabel(c._next.label));
    var date;
    if (it.kind === 'expected') date = h('p', { class: 'item-date is-exp' }, 'Around ' + monShort(it.month), h('small', null, 'not announced'));
    else {
      var n = daysLeft(it.date);
      date = h('p', { class: 'item-date' + (n <= 30 && it.kind !== 'opens' ? ' is-soon' : '') }, shortDate(it.date), h('small', null, relDays(n) + (it.prov ? ', provisional' : '')));
    }
    return h('li', { class: 'item' },
      h('div', { class: 'item-main' },
        callLink(c, 'item-title'),
        h('p', { class: 'item-meta' }, logoImg(funderLogo(c.funder), 'flogo-sm'), [what, shortFunder(c.funder), shortAmount(c.amount), fitText(c)].filter(Boolean).join(' · '))),
      date);
  }

  /* ---------- Schemes (guides) ---------- */

  var PARTS = [
    { id: '', title: 'Overview' },
    { id: 'procedure', title: 'How selection works' },
    { id: 'assessment', title: 'How proposals are assessed' },
    { id: 'rates', title: 'Success rates' },
    { id: 'planning', title: 'What to do when' },
    { id: 'tips', title: 'Tips' },
    { id: 'pitfalls', title: 'Common pitfalls' },
    { id: 'support', title: 'Support' },
    { id: 'calls', title: 'Calls' },
    { id: 'past-grants', title: 'Past grants at FEB' },
    { id: 'links', title: 'Official links' }
  ];

  function guideCalls(g) { return sortCalls((CALLS_BY_GUIDE[g.id] || []).filter(function (c) { return c._kind !== 'closed'; })); }

  function guideParts(g) {
    var has = {
      procedure: (g.procedure || []).length,
      assessment: (g.assessment || []).length,
      rates: (g.successRates || []).length,
      planning: (g.planning || []).length,
      tips: (g.tips || []).length,
      pitfalls: (g.pitfalls || []).length,
      support: 1,
      calls: guideCalls(g).length,
      'past-grants': (AWARDS_BY_GUIDE[g.id] || []).length,
      links: (g.links || []).length
    };
    return PARTS.filter(function (p) { return !p.id || has[p.id]; });
  }

  function guideSections() {
    var listed = {}, out = [];
    GUIDE_SECTIONS.concat([{ label: 'Other guides', ids: DATA.guides.map(function (g) { return g.id; }) }]).forEach(function (s) {
      var gs = s.ids.map(function (id) { return GUIDES[id]; }).filter(function (g) { return g && !listed[g.id]; });
      gs.forEach(function (g) { listed[g.id] = true; });
      if (gs.length) out.push({ label: s.label, guides: gs });
    });
    return out;
  }

  function guidesNav(cur, part) {
    var groups = [{ items: [{ label: 'All schemes', href: '#/guides', current: !cur }] }];
    guideSections().forEach(function (s) {
      groups.push({
        label: s.label, items: s.guides.map(function (g) {
          var it = { label: shortGuideTitle(g), href: '#/guide/' + g.id, current: g === cur && !part };
          if (g === cur) {
            it.open = true;
            it.sub = guideParts(g).filter(function (p) { return p.id; }).map(function (p) {
              return { label: p.title, href: '#/guide/' + g.id + '/' + p.id, current: part === p.id };
            });
          }
          return it;
        })
      });
    });
    return sideNav('Scheme guides and tips', groups, cur ? shortGuideTitle(cur) : 'All scheme guides');
  }

  function guideFacts(g) {
    var live = guideCalls(g);
    var dated = sortByDate(live.filter(function (c) { return c._kind === 'dated'; }));
    var n = (AWARDS_BY_GUIDE[g.id] || []).length;
    return [
      live.length ? plural(live.length, 'call', 'calls') + ' on this site' : '',
      dated.length ? 'next deadline ' + shortDate(dated[0]._next.date) : '',
      n ? plural(n, 'past grant', 'past grants') + ' at FEB' : ''
    ].filter(Boolean);
  }

  function viewGuides() {
    var content = [pageHead('Scheme guides and tips',
      'Instructions and tips for ' + DATA.guides.length + ' funding schemes: how selection works, how proposals are scored, success rates, what to prepare when, tips from the funders and reviewers, common pitfalls, and where to get help. Every point links to its source.')];
    guideSections().forEach(function (s) {
      content.push(h('h2', { class: 'group-h' }, s.label));
      content.push(h('ul', { class: 'items' }, s.guides.map(function (g) {
        var facts = guideFacts(g);
        return h('li', { class: 'item item-wide' }, h('div', { class: 'item-main' },
          h('a', { class: 'item-title', href: '#/guide/' + g.id }, g.title),
          h('p', { class: 'item-text' }, clip(g.summary, 210)),
          h('p', { class: 'item-meta' }, logoImg(funderLogo(g.funder), 'flogo-sm'), facts.join(' · '))));
      })));
    });
    return withSide(guidesNav(null), content);
  }

  function viewGuide(id, part) {
    var g = GUIDES[id];
    if (!g) return withSide(guidesNav(null), [pageHead('Guide not found', null), h('p', null, h('a', { href: '#/guides' }, 'All schemes'))]);
    if (part === 'experience') part = 'past-grants';
    var parts = guideParts(g);
    var cur = parts.filter(function (p) { return p.id === (part || ''); })[0] || parts[0];
    part = cur.id;
    var content = [];
    if (!part) {
      content.push(h('header', { class: 'pg-hd' }, h('p', { class: 'eye eye-logo' }, logoImg(funderLogo(g.funder), 'flogo-lg'), h('span', null, g.funder)), h('h1', { tabindex: '-1' }, g.title), brush(g.id), h('p', { class: 'lead' }, g.summary)));
    } else {
      content.push(h('header', { class: 'pg-hd' }, h('p', { class: 'eye' }, h('a', { href: '#/guide/' + g.id }, shortGuideTitle(g))), h('h1', { tabindex: '-1' }, cur.title), brush(g.id + part)));
    }
    pushAll(content, guidePart(g, part, parts));

    var all = [];
    guideSections().forEach(function (s) { all = all.concat(s.guides); });
    var i = parts.indexOf(cur);
    var gi = all.indexOf(g);
    var prev = i > 0 ? { href: '#/guide/' + g.id + (parts[i - 1].id ? '/' + parts[i - 1].id : ''), dir: 'Previous', name: parts[i - 1].title }
      : (all[gi - 1] ? { href: '#/guide/' + all[gi - 1].id, dir: 'Previous scheme', name: shortGuideTitle(all[gi - 1]) } : null);
    var next = i < parts.length - 1 ? { href: '#/guide/' + g.id + '/' + parts[i + 1].id, dir: 'Next', name: parts[i + 1].title }
      : (all[gi + 1] ? { href: '#/guide/' + all[gi + 1].id, dir: 'Next scheme', name: shortGuideTitle(all[gi + 1]) } : null);
    content.push(pager(prev, next));
    content.push(h('p', { class: 'checked' }, 'Checked on the official pages on ' + longDate(g.checked) + '.'));
    return withSide(guidesNav(g, part), content);
  }

  function pager(prev, next) {
    function link(x, cls) {
      return x ? h('a', { class: cls, href: x.href }, h('span', { class: 'pager-dir' }, x.dir), h('span', { class: 'pager-name' }, x.name)) : h('span');
    }
    return h('nav', { class: 'pager', 'aria-label': 'Previous and next' }, link(prev, 'pager-prev'), link(next, 'pager-next'));
  }

  function srcList(items, ordered) {
    return h(ordered ? 'ol' : 'ul', { class: ordered ? 'tips' : 'plain' }, items.map(function (x) { return h('li', null, x.text, sourceLink(x.url)); }));
  }

  function guidePart(g, part, parts) {
    if (!part) {
      var out = [];
      var facts = guideFacts(g);
      if (facts.length) out.push(h('p', { class: 'quiet' }, facts.join(' · ').replace(/^./, function (s) { return s.toUpperCase(); }) + '.'));
      if ((g.schemes || []).length) {
        out.push(h('h2', { class: 'group-h' }, 'Schemes at a glance'));
        out.push(h('dl', { class: 'schemes' }, g.schemes.map(function (s) {
          return h('div', null,
            h('dt', null, s.name, sourceLink(s.url)),
            h('dd', null,
              [s.amount, s.duration].filter(Boolean).length ? h('p', null, [s.amount, s.duration].filter(Boolean).join('; ')) : null,
              s.who ? h('p', { class: 'quiet' }, s.who) : null,
              s.rounds ? h('p', { class: 'quiet' }, s.rounds) : null));
        })));
      }
      out.push(h('h2', { class: 'group-h' }, 'In this guide'));
      out.push(h('ul', { class: 'plain-links' }, parts.filter(function (p) { return p.id; }).map(function (p) {
        return h('li', null, h('a', { href: '#/guide/' + g.id + '/' + p.id }, p.title));
      })));
      return out;
    }
    if (part === 'procedure') return h('ol', { class: 'steps' }, g.procedure.map(function (s) { return h('li', null, h('strong', null, s.step + '. '), s.text, sourceLink(s.url)); }));
    if (part === 'assessment') return srcList(g.assessment);
    if (part === 'rates') return [srcList(g.successRates), h('p', { class: 'quiet small' }, 'As published by the funder. Rates differ by round, domain and panel.')];
    if (part === 'planning') {
      return h('ol', { class: 'plan' }, g.planning.map(function (x) {
        return h('li', null, h('span', { class: 'plan-when' }, x.when), h('span', { class: 'plan-what' }, x.text, sourceLink(x.url)));
      }));
    }
    if (part === 'tips') return srcList(g.tips, true);
    if (part === 'pitfalls') return srcList(g.pitfalls);
    if (part === 'support') {
      var L = lars();
      var items = [h('li', null, 'At FEB, start with the funding officer, ' + L.name + ', who knows the internal deadlines and arranges the signatures and letters the funder asks for: ', contactLinks(L), '.')];
      (g.support || []).forEach(function (x) { items.push(h('li', null, x.text, sourceLink(x.url))); });
      return h('ul', { class: 'plain' }, items);
    }
    if (part === 'calls') return callItems(guideCalls(g));
    if (part === 'past-grants') {
      return [h('p', { class: 'quiet' }, 'FEB colleagues who received a grant in this scheme family in the last five years, from public announcements. Ask them about their application.'),
        peopleList(AWARDS_BY_GUIDE[g.id] || [])];
    }
    if (part === 'links') return h('ul', { class: 'plain' }, g.links.map(function (x) { return h('li', null, ext(x.url, x.label), h('span', { class: 'quiet small' }, ' ' + host(x.url))); }));
    return null;
  }

  /* ---------- Past grants ---------- */

  function awardYears() {
    var max = 0;
    DATA.awards.forEach(function (a) { if (a.year > max) max = a.year; });
    var ys = [];
    for (var y = max; y > max - 5; y--) ys.push(y);
    return ys;
  }

  function recentAwards() {
    var ys = awardYears();
    return DATA.awards.filter(function (a) { return a.year >= ys[ys.length - 1]; })
      .sort(function (a, b) { return b.announced.localeCompare(a.announced) || a.title.localeCompare(b.title); });
  }

  function grantsNav(sub, arg, label) {
    var all = recentAwards();
    return sideNav('Past grants at FEB', [
      { items: [{ label: 'Recent grants', href: '#/grants', current: !sub }, { label: 'Search', href: '#/grants/search', current: sub === 'search' }] },
      { label: 'By year', fold: true, items: awardYears().map(function (y) { return { label: String(y), href: '#/grants/year/' + y, current: sub === 'year' && arg === String(y) }; }) },
      { label: 'By department', fold: true, items: DATA.programmes.map(function (p) { return { label: p.dept, href: '#/grants/dept/' + p.id, current: sub === 'dept' && arg === p.id }; }) },
      {
        label: 'By kind of grant', fold: true, items: DATA.groups.filter(function (g) { return all.some(function (a) { return a.group === g.id; }); })
          .map(function (g) { return { label: g.label, href: '#/grants/kind/' + g.id, current: sub === 'kind' && arg === g.id }; })
      }
    ], label);
  }

  function viewGrants(sub, arg) {
    var ys = awardYears();
    var all = recentAwards();
    var content = [];
    var label = 'Recent grants';
    if (sub === 'year' && ys.indexOf(Number(arg)) > -1) {
      label = String(arg);
      content.push(pageHead('Grants announced in ' + arg, null, 'Past grants at FEB'));
      content.push(grantList(all.filter(function (a) { return String(a.year) === String(arg); })));
    } else if (sub === 'dept' && dept(arg)) {
      var p = dept(arg);
      label = p.dept;
      content.push(pageHead(p.dept, 'Grants that colleagues in this department received in the last five years, newest first.', 'Past grants at FEB'));
      pushAll(content, byYear(all.filter(function (a) { return (a.people || []).some(function (x) { return x.programme === p.id; }); })));
    } else if (sub === 'kind' && DATA.groups.some(function (g) { return g.id === arg; })) {
      label = groupLabel(arg);
      content.push(pageHead(label, null, 'Past grants at FEB'));
      pushAll(content, byYear(all.filter(function (a) { return a.group === arg; })));
    } else if (sub === 'search') {
      label = 'Search';
      var res = h('div', null);
      var run = function () {
        if (!state.gq) { res.replaceChildren(h('p', { class: 'quiet' }, 'Type a name, a scheme, a funder or a topic.')); return; }
        var found = all.filter(function (a) { return hasWords(a._search, state.gq); });
        res.replaceChildren(h('p', { class: 'count', role: 'status' }, plural(found.length, 'grant matches', 'grants match') + ' “' + state.gq + '”.'), found.length ? grantList(found) : null);
      };
      content.push(pageHead('Search past grants', 'Search the grants of the last five years by name, scheme, funder or topic.', 'Past grants at FEB'));
      content.push(searchBox('gq', 'Search', 'For example Vici, Horizon Europe or circular', run));
      content.push(res);
      run();
    } else {
      sub = '';
      var since = isoOf(T - 183 * DAY);
      content.push(pageHead('Past grants at FEB',
        'Grants that researchers at the Faculty of Economics and Business received in the last five years (' + ys[ys.length - 1] + ' to ' + ys[0] + '). These are funded grants, not open calls, taken from public announcements by the funders, FEB and the UG. Planning an application? Ask a colleague who has been through the same scheme.'));
      content.push(h('h2', { class: 'group-h' }, 'Announced in the last six months'));
      content.push(grantList(all.filter(function (a) { return a.announced >= since; })));
      content.push(h('p', { class: 'aside-p' }, 'Older grants are listed by year, department and kind of grant in the menu.'));
    }
    return withSide(grantsNav(sub, arg, label), content);
  }

  function byYear(list) {
    if (!list.length) return [h('p', { class: 'empty' }, 'No grants found.')];
    var out = [], cur = null, grp = null;
    list.forEach(function (a) {
      if (a.year !== cur) {
        cur = a.year;
        out.push(h('h2', { class: 'group-h' }, String(a.year)));
        grp = h('ul', { class: 'items' });
        out.push(grp);
      }
      grp.appendChild(grantItem(a));
    });
    return out;
  }

  function grantList(list) {
    if (!list.length) return h('p', { class: 'empty' }, 'No grants found.');
    return h('ul', { class: 'items' }, list.map(grantItem));
  }

  function grantItem(a) {
    var scheme = schemeName(a);
    var guide = a.guide && GUIDES[a.guide] ? GUIDES[a.guide] : null;
    var meta = [ext(a.sourceUrl, a.title)];
    if (a.amount && a.amount !== 'Not stated') meta.push(a.amount);
    if (guide) meta.push(h('a', { href: '#/guide/' + guide.id }, 'Tips for this scheme'));
    var d = dateObj(a.announced);
    return h('li', { class: 'item item-grant' },
      h('div', { class: 'item-main' },
        h('p', { class: 'grant-who' }, peopleLine(a.people)),
        h('p', { class: 'grant-what' }, logoImg(funderLogo(a.funder), 'flogo-sm'), scheme, scheme.indexOf(a.funder) < 0 ? h('span', { class: 'quiet' }, ', ' + a.funder) : null),
        h('p', { class: 'item-meta' }, joinNodes(meta, ' \u00b7 '))),
      h('p', { class: 'item-date' }, MON[d.getUTCMonth()] + ' ' + d.getUTCFullYear()));
  }

  function peopleLine(people) {
    return joinNodes((people || []).map(function (p) {
      var d = p.programme && p.programme !== 'unknown' ? deptShort(p.programme) : '';
      return h('span', { class: 'person' }, p.name, d ? h('span', { class: 'person-dept' }, ' (' + d + ')') : null);
    }), ', ');
  }

  /* ---------- How to apply ---------- */

  var APPLY_PAGES = [
    { id: '', label: 'Start with the funding officer' },
    { id: 'steps', label: 'Steps from idea to submission' },
    { id: 'internal', label: 'Internal deadlines' },
    { id: 'support', label: 'Support at the UG' },
    { id: 'contacts', label: 'Other contacts' }
  ];

  function viewApply(sub) {
    var A = DATA.apply;
    var L = lars();
    var pages = APPLY_PAGES.filter(function (p) {
      if (p.id === 'internal') return ((A.internal && A.internal.length ? A.internal : DATA.meta.internal) || []).length;
      if (p.id === 'support') return (A.services || []).length;
      if (p.id === 'contacts') return (A.contacts || []).length > 1;
      return true;
    });
    var pg = pages.filter(function (p) { return p.id === (sub || ''); })[0] || pages[0];
    sub = pg.id;
    var nav = sideNav('How to apply', [{ items: pages.map(function (p) { return { label: p.label, href: '#/apply' + (p.id ? '/' + p.id : ''), current: p === pg }; }) }], pg.label);
    var content = [];

    if (!sub) {
      content.push(pageHead('How to apply at FEB', 'Start every external application by contacting the faculty’s funding officer, before you write. Then discuss your plan with your department head and research director.'));
      content.push(h('div', { class: 'contact' },
        h('p', { class: 'eye' }, 'Funding officer, Faculty of Economics and Business'),
        h('p', { class: 'contact-name' }, L.name),
        L.role ? h('p', { class: 'contact-role' }, L.role) : null,
        h('p', null, contactLinks(L)),
        L.what ? h('p', null, L.what) : null));
      content.push(h('h2', { class: 'group-h' }, 'Why first'));
      content.push(h('ul', { class: 'plain' },
        h('li', null, 'The funding officer knows FEB’s internal deadlines and procedures, which often come weeks before the funder’s deadline.'),
        h('li', null, 'The funding officer arranges the signatures and letters a funder asks for from FEB or the UG.'),
        h('li', null, 'The funding officer gives access to UG training, feedback and editing support.')));
      content.push(h('h2', { class: 'group-h' }, 'Then'));
      content.push(h('p', null, 'Discuss your plan with your department head and research director: your time, the department’s staffing, and how the project fits the research programme.'));
      content.push(pager(null, { href: '#/apply/steps', dir: 'Next', name: 'Steps from idea to submission' }));
    } else if (sub === 'steps') {
      content.push(pageHead('Steps from idea to submission', null, 'How to apply at FEB'));
      var steps = A.steps || [];
      content.push(h('ol', { class: 'steps' }, steps.map(function (s) {
        return h('li', null, h('strong', null, s.title + '. '), linkify(s.text), sourceLink(s.url));
      })));
    } else if (sub === 'internal') {
      var internal = (A.internal && A.internal.length ? A.internal : DATA.meta.internal) || [];
      content.push(pageHead('Internal deadlines', 'Some schemes have a UG or FEB step before the funder’s deadline. Plan for it.', 'How to apply at FEB'));
      content.push(h('ul', { class: 'items' }, internal.map(function (s) {
        return h('li', { class: 'item' },
          h('div', { class: 'item-main' }, h('p', { class: 'grant-who' }, s.scheme), h('p', { class: 'item-text' }, linkify(s.text), sourceLink(s.url))),
          h('p', { class: 'item-date' }, s.deadline ? shortDate(s.deadline) : h('small', null, 'set per round')));
      })));
    } else if (sub === 'support') {
      content.push(pageHead('Support at the UG', null, 'How to apply at FEB'));
      content.push(h('ul', { class: 'items' }, (A.services || []).map(function (s) {
        return h('li', { class: 'item item-wide' }, h('div', { class: 'item-main' },
          h('p', { class: 'grant-who' }, s.name),
          h('p', { class: 'item-text' }, linkify(s.text), sourceLink(s.url)),
          s.contact ? h('p', { class: 'item-meta' }, linkify(s.contact)) : null));
      })));
    } else {
      content.push(pageHead('Other contacts', null, 'How to apply at FEB'));
      content.push(h('ul', { class: 'items' }, (A.contacts || []).filter(function (p) { return p !== L; }).map(function (p) {
        return h('li', { class: 'item item-wide' }, h('div', { class: 'item-main' },
          h('p', { class: 'grant-who' }, p.name, p.role ? h('span', { class: 'person-dept' }, ', ' + p.role) : null),
          p.what ? h('p', { class: 'item-text' }, p.what) : null,
          h('p', { class: 'item-meta' }, contactLinks(p))));
      })));
    }
    return withSide(nav, content);
  }

  /* ---------- About ---------- */

  function viewAbout() {
    var m = DATA.meta;
    var c = [pageHead('About this site', null)];
    c.push(h('p', null, 'This site brings together the funding calls that matter to researchers at the Faculty of Economics and Business: ' +
      plural(DATA.calls.length, 'call', 'calls') + ', ' + plural(DATA.guides.length, 'scheme guide', 'scheme guides') + ', and ' + plural(DATA.awards.length, 'grant', 'grants') + ' that FEB colleagues received in the last five years.'));
    c.push(h('h2', { class: 'group-h' }, 'Seven departments, treated alike'));
    c.push(h('p', null, 'Most calls are open to researchers from every department, and many projects bring several fields together, so the site does not sort calls by department. A call is listed under a department only when its funder serves that department’s field, such as an accounting or a marketing society. Each department hosts one FEBRI research programme:'));
    c.push(h('ul', { class: 'plain' }, DATA.programmes.map(function (p) { return h('li', null, h('strong', null, p.dept), p.programme && p.programme !== p.dept ? ' (programme ' + p.programme + ')' : ''); })));
    c.push(h('h2', { class: 'group-h' }, 'How the calls are checked'));
    c.push(h('p', null, 'Every call links to the funder’s own page and shows the date it was last checked. The list is checked every week: dates and amounts are compared with the funder’s page, closed calls move to their next round, and new calls are added. The last check was on ' + longDate(m.checked) + '.'));
    c.push(h('p', null, 'A date marked provisional is one the funder calls provisional. An expected round is a recurring scheme whose next dates are not announced; the timeline places it in the month of the last round, and the call page says what the funder wrote. Invited-only dates are the later stages of a round that already closed for new applicants.'));
    c.push(h('h2', { class: 'group-h' }, 'Three groups of calls'));
    c.push(h('ul', { class: 'plain' }, DATA.layers.map(function (L) { return h('li', null, h('strong', null, L.label + '. '), L.note); })));
    c.push(h('h2', { class: 'group-h' }, 'Scheme guides and tips'));
    c.push(h('p', null, 'The guides summarise each funder’s own rules, guides for applicants, statistics and published advice, and the UG’s support pages. Each point links to its source.'));
    c.push(h('h2', { class: 'group-h' }, 'Past grants at FEB'));
    c.push(h('p', null, 'The grants come from public announcements for the last five years: the funders’ own award lists (such as NWO, the ERC and the EU’s CORDIS database), FEB Research News and other UG news pages. The site shows who received which grant, so colleagues can ask each other; it is not a ranking.'));
    c.push(h('h2', { class: 'group-h' }, 'Who maintains it'));
    c.push(h('p', null, 'This is not an official FEB page. It is maintained by H.J. van de Brake. Suggestions and corrections are welcome at ',
      h('a', { href: 'mailto:h.j.van.de.brake@rug.nl?subject=FEB%20Grants' }, 'h.j.van.de.brake@rug.nl'), '.'));
    return h('div', { class: 'narrow' }, c);
  }

  /* ---------- Ask the grants assistant ---------- */
  // Part of Find a grant. The page talks to a small Cloudflare Worker (worker/ in the project), which adds the site data and asks
  // Claude. The conversation lives only in this page's memory: nothing is stored in the browser or on a server.

  var ASK_API = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? 'http://127.0.0.1:8787' : 'https://feb-grants-assistant.feb-grants-assistant.workers.dev';
  var ASK_TURNSTILE_KEY = '0x4AAAAAAGfqbfK6bp8RLrk2'; // public site key of the Turnstile widget "FEB Grants assistant"
  var ASK_CONSENT = 'febgrants.ask.consent';
  var ASK_TURNS = 25; // questions per conversation; the Worker's LIMIT.turns
  var ASK_STARTERS = [
    ['Ask me a few questions', 'Please ask me a few short questions to find grants that fit me.'],
    ['How does the Veni work, and when is the next deadline?', 'How does the Veni work, and when is the next deadline?'],
    ['Which small grants pay for data collection?', 'Which small grants pay for data collection?']
  ];
  var ASK_GREETING = 'Hello! I can help you find the grant calls on this site that fit your work, and answer your questions about research grants: ' +
    'how a scheme works, when to apply, or which grants suit the next step in your career.\n\n' +
    'The quickest start is to paste your ORCID iD or the link to your UG staff page. I will read that public page and then ask about anything it does not tell me. ' +
    'You can also just tell me what you work on and where you are in your career, or let me ask you a few questions.';
  // An ORCID iD or a staff page on www.rug.nl in a message is looked up before the message is sent.
  var ASK_PROFILE_RE = /(?:https?:\/\/)?(?:www\.)?rug\.nl\/staff\/[^\s,;()<>"']+|\b\d{4}-\d{4}-\d{4}-\d{3}[\dXx]\b/i;
  var ASK_PAGES = {
    find: ['Find a grant', '#/find'], calls: ['Grant calls', '#/calls'], topics: ['Calls by topic', '#/calls/topic'],
    everyone: ['Calls open to all disciplines', '#/calls/everyone'], timeline: ['Timeline', '#/timeline'],
    guides: ['Scheme guides and tips', '#/guides'], grants: ['Past grants at FEB', '#/grants'],
    apply: ['How to apply', '#/apply'], about: ['About this site', '#/about']
  };
  var ask = { status: null, session: null, messages: [], view: [], profile: null, turnsLeft: ASK_TURNS, busy: false, draft: '' };

  function askPost(path, body) {
    return fetch(ASK_API + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (d) { d._status = r.status; return d; });
      }, function () { return { error: 'The assistant cannot be reached right now. Please try again later, or use Find a grant.', _status: 0 }; });
  }

  function askStatus() {
    if (ask.status) return Promise.resolve(ask.status);
    return fetch(ASK_API + '/status').then(function (r) { return r.json(); }).then(function (s) { ask.status = s; return s; },
      function () { return { ok: false, error: 'The assistant cannot be reached right now. Please try again later, or use Find a grant.' }; });
  }

  function askTurnstile(holder) {
    return new Promise(function (resolve, reject) {
      function go() {
        window.turnstile.render(holder, {
          sitekey: ASK_TURNSTILE_KEY, appearance: 'interaction-only', action: 'ask',
          callback: resolve, 'error-callback': function () { reject(new Error('turnstile')); }
        });
      }
      if (window.turnstile) { go(); return; }
      var s = document.createElement('script');
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      s.async = true;
      s.onload = go;
      s.onerror = function () { reject(new Error('turnstile')); };
      document.head.appendChild(s);
    });
  }

  function askSession(holder) {
    if (ask.session) return Promise.resolve(ask.session);
    var token = ask.status && ask.status.turnstile && ASK_TURNSTILE_KEY ? askTurnstile(holder) : Promise.resolve('');
    return token.then(function (t) { return askPost('/session', { turnstile: t }); })
      .then(function (d) {
        if (!d.session) throw new Error(d.error || 'session');
        ask.session = d.session;
        return d.session;
      });
  }

  function askNewConversation() {
    ask.messages = [];
    ask.view = [];
    ask.profile = null;
    ask.turnsLeft = ASK_TURNS;
  }

  // Plain text from the assistant: blank lines split paragraphs, lines starting with "- " make a list.
  function askText(text) {
    var out = [];
    String(text || '').split(/\n\s*\n/).forEach(function (block) {
      var lines = block.split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
      var list = null, para = [];
      function flush() { if (para.length) { out.push(h('p', null, para.join(' '))); para = []; } }
      lines.forEach(function (l) {
        var m = l.match(/^[-•*]\s+(.*)$/);
        if (m) { flush(); if (!list) { list = h('ul', { class: 'plain' }); out.push(list); } list.appendChild(h('li', null, m[1])); }
        else { list = null; para.push(l); }
      });
      flush();
    });
    return out;
  }

  function askCallList(ids) {
    var list = ids.map(function (id) { return DATA.calls.filter(function (c) { return c.id === id; })[0]; }).filter(Boolean);
    return list.length ? h('div', { class: 'ask-calls' }, h('p', { class: 'ask-sub' }, list.length === 1 ? 'The call' : 'The calls'), callItems(list, {})) : null;
  }

  function askPageLinks(keys) {
    var links = keys.map(function (k) {
      if (ASK_PAGES[k]) return h('a', { href: ASK_PAGES[k][1] }, ASK_PAGES[k][0]);
      var t = k.indexOf('topic:') === 0 && DATA.themes.filter(function (x) { return x.id === k.slice(6); })[0];
      if (t) return h('a', { href: '#/calls/topic/' + t.id }, 'Topic: ' + t.label);
      var d = k.indexOf('dept:') === 0 && dept(k.slice(5));
      if (d) return h('a', { href: '#/calls/dept/' + d.id }, 'Calls for ' + d.dept);
      var g = k.indexOf('guide:') === 0 && GUIDES[k.slice(6)];
      return g ? h('a', { href: '#/guide/' + g.id }, 'Guide: ' + shortGuideTitle(g)) : null;
    }).filter(Boolean);
    if (!links.length) return null;
    var p = h('p', { class: 'ask-pages' }, h('span', { class: 'ask-sub' }, 'See also '));
    links.forEach(function (a, i) { if (i) p.appendChild(document.createTextNode(' · ')); p.appendChild(a); });
    return p;
  }

  // The assistant's logo: a speech bubble with the site's lines and red underline, on a red disc.
  function askLogo(size) {
    var svg = svgEl('svg', { viewBox: '0 0 40 40', width: size, height: size, class: 'ask-logo', 'aria-hidden': 'true', focusable: 'false' });
    svgEl('circle', { cx: 20, cy: 20, r: 20, fill: '#9e454b' }, svg);
    svgEl('path', { d: 'M11.5 11.5h17a3.5 3.5 0 0 1 3.5 3.5v9a3.5 3.5 0 0 1-3.5 3.5h-8.8l-5.7 4.6v-4.6h-2.5a3.5 3.5 0 0 1-3.5-3.5v-9a3.5 3.5 0 0 1 3.5-3.5z', fill: '#fbfaf6' }, svg);
    svgEl('path', { d: 'M14.2 17.3h11.6', stroke: '#1d1d1b', 'stroke-width': '1.8', 'stroke-linecap': 'round', fill: 'none' }, svg);
    svgEl('path', { d: 'M13.8 22.2c3.7-1.05 8.8-1.25 12.6-.45', stroke: '#9e454b', 'stroke-width': '2.1', 'stroke-linecap': 'round', fill: 'none' }, svg);
    return svg;
  }

  function askSendIcon() {
    var svg = svgEl('svg', { viewBox: '0 0 24 24', width: '20', height: '20', 'aria-hidden': 'true', focusable: 'false' });
    svgEl('path', { d: 'M12 19V5M5.5 11.5 12 5l6.5 6.5', stroke: 'currentColor', 'stroke-width': '2.4', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', fill: 'none' }, svg);
    return svg;
  }

  function askBot(kids, extra) {
    return h('div', { class: 'msg is-bot' + (extra ? ' ' + extra : '') },
      h('div', { class: 'msg-bubble' }, h('span', { class: 'sr-only' }, 'Assistant: '), kids));
  }

  function askMessage(m) {
    if (m.role === 'user') return h('div', { class: 'msg is-user' }, h('div', { class: 'msg-bubble' }, h('span', { class: 'sr-only' }, 'You: '), askText(m.text)));
    if (m.role === 'error') return h('p', { class: 'msg-note is-error', role: 'alert' }, m.text);
    if (m.role === 'note') return h('p', { class: 'msg-note' }, m.text);
    var calls = askCallList(m.calls || []);
    return askBot([
      askText(m.reply),
      calls,
      askPageLinks(m.pages || []),
      m.askProfile ? h('p', { class: 'ask-hint' }, 'You can paste your ORCID iD or the link to your UG staff page below.') : null
    ], calls ? 'has-calls' : '');
  }

  // The chat panel: header with the logo, the conversation, and the message box.
  function askPanel(log, below, newBtn, online) {
    var status = h('span', { class: 'chat-status' + (online ? '' : ' is-off') }, h('i', null), online ? 'Online' : 'Not available');
    return {
      status: status,
      el: h('section', { class: 'chat', 'aria-label': 'Chat with the grants assistant' },
        h('div', { class: 'chat-head' }, askLogo(42),
          h('div', { class: 'chat-id' }, h('strong', null, 'Grants assistant'), status),
          newBtn),
        log, below)
    };
  }

  // Part of Find a grant (#/find/ask). The assistant opens with a greeting that offers the ways to start. An ORCID iD or a
  // UG staff page link typed in the chat is looked up first, and the visitor sees the exact text the assistant reads.
  function viewAsk() {
    var head = pageHead('Ask the assistant', 'Chat about research grants, or let the assistant find the calls on this site that fit you.', 'Find a grant');
    var back = h('p', { class: 'aside-p' }, 'Rather answer a few quick questions? ', h('a', { href: '#/find/survey' }, 'Go to the quick questions'), '.');
    if (safeGet(sessionStorage, ASK_CONSENT) !== '1') return askConsent(head, back);

    var log = h('div', { class: 'chat-log', role: 'log', 'aria-live': 'polite' });
    var area = h('textarea', { id: 'ask-input', rows: '1', maxlength: '1200', placeholder: 'Type your message…' });
    var send = h('button', { type: 'submit', class: 'chat-send', 'aria-label': 'Send' }, askSendIcon());
    var tsHolder = h('div', { class: 'ask-ts' });
    var left = h('span', null);
    var counter = h('span', { class: 'ask-count' });
    var newBtn = h('button', { type: 'button', class: 'chat-new', onclick: function () { askNewConversation(); renderLog(); renderBar(); area.focus(); } }, 'New chat');
    area.value = ask.draft;

    function profileCard(m) {
      if (m.removed) return h('p', { class: 'msg-note' }, 'Profile removed. The assistant no longer uses it.');
      if (m.replaced) return h('p', { class: 'msg-note' }, 'Read ' + m.label + ', later replaced by another profile.');
      return h('div', { class: 'msg-note msg-prof' },
        h('p', null, 'Read your public profile: ', h('strong', null, m.label), '. The assistant uses it from now on.'),
        h('details', { class: 'ask-prof-read' }, h('summary', null, 'What the assistant reads'), h('pre', null, m.text)),
        h('p', null, h('button', {
          type: 'button', class: 'linkish', onclick: function () {
            if (ask.profile && ask.profile.card === m) ask.profile = null;
            m.removed = true;
            renderLog();
          }
        }, 'Remove the profile')));
    }

    function renderLog() {
      log.replaceChildren(askMessage({ role: 'assistant', reply: ASK_GREETING }));
      if (!ask.view.length && !ask.busy) {
        log.appendChild(h('div', { class: 'chat-chips' }, ASK_STARTERS.map(function (s) {
          return h('button', { type: 'button', class: 'chat-chip', onclick: function () { submit(s[1]); } }, s[0]);
        })));
      }
      ask.view.forEach(function (m) { log.appendChild(m.role === 'profile' ? profileCard(m) : askMessage(m)); });
      if (ask.busy) {
        log.appendChild(askBot([
          h('span', { class: 'typing-label' }, ask.busy === 'profile' ? 'Reading your public profile' : 'Looking through the calls; this can take up to half a minute'),
          h('span', { class: 'typing', 'aria-label': 'The assistant is typing' }, h('span'), h('span'), h('span'))
        ], 'is-busy'));
      }
      newBtn.hidden = !ask.view.length;
      // While waiting, show the bottom; once an answer is in, show it from the visitor's question down.
      setTimeout(function () {
        var users = log.querySelectorAll('.msg.is-user');
        var q = users[users.length - 1];
        log.scrollTop = ask.busy || !q ? (ask.view.length ? log.scrollHeight : 0) : Math.max(0, q.offsetTop - 12);
      }, 0);
    }

    function renderBar() {
      send.disabled = !!ask.busy || ask.turnsLeft <= 0 || !area.value.trim();
      area.disabled = ask.turnsLeft <= 0;
      counter.textContent = area.value.length > 900 ? (1200 - area.value.length) + ' characters left' : '';
      left.textContent = ask.turnsLeft < ASK_TURNS ? plural(ask.turnsLeft, 'question', 'questions') + ' left in this chat' : '';
      area.style.height = 'auto';
      area.style.height = Math.min(area.scrollHeight + 2, 160) + 'px';
    }

    function render() { renderLog(); renderBar(); }

    // Resolves to null when the profile was read, or to a message saying why not.
    function lookupProfile(query, at, quiet) {
      var tries = 0;
      function go() {
        return askSession(tsHolder).then(function (session) { return askPost('/profile', { session: session, query: query }); })
          .then(function (d) {
            if (d._status === 401 && d.code === 'session' && tries++ === 0) { ask.session = null; return go(); }
            return d;
          });
      }
      return go().then(function (d) {
        if (!d.profile) return d.error || 'That profile could not be read.';
        var card = quiet && ask.profile ? ask.profile.card : { role: 'profile', label: d.profile.label, text: d.profile.text };
        if (!quiet) {
          if (ask.profile && ask.profile.card) ask.profile.card.replaced = true;
          ask.view.push(card);
        }
        ask.profile = { label: d.profile.label, source: d.profile.source, text: d.profile.text, sig: d.profile.sig, query: query, at: at, card: card };
        return null;
      }, function () { return 'The profile could not be looked up right now.'; });
    }

    function submit(text) {
      text = String(text || '').trim();
      if (!text || ask.busy || ask.turnsLeft <= 0) return;
      ask.view = ask.view.filter(function (m) { return m.role !== 'error'; });
      var before = { profile: ask.profile, view: ask.view.length };
      ask.messages.push({ role: 'user', content: text });
      ask.view.push({ role: 'user', text: text });
      area.value = '';
      ask.draft = '';
      var at = ask.messages.length - 1;
      var found = text.match(ASK_PROFILE_RE);
      var asked = found ? found[0].replace(/[.,;:!?]+$/, '') : '';
      var query = asked && !(ask.profile && ask.profile.query === asked) ? asked : null;
      ask.busy = query ? 'profile' : true;
      render();

      function failed(msg) {
        ask.busy = false;
        ask.messages.pop();
        ask.view.length = before.view;
        if (ask.profile !== before.profile) {
          if (ask.profile && ask.profile.card) ask.profile.card.removed = true;
          ask.profile = before.profile;
          if (ask.profile && ask.profile.card) ask.profile.card.replaced = false;
        }
        area.value = text;
        ask.view.push({ role: 'error', text: msg });
        render();
      }

      var tries = 0;
      function attempt() {
        return askSession(tsHolder).then(function (session) {
          var body = { session: session, messages: ask.messages };
          if (ask.profile) body.profile = { source: ask.profile.source, text: ask.profile.text, sig: ask.profile.sig, at: ask.profile.at };
          return askPost('/chat', body);
        }).then(function (d) {
          if (d._status === 401 && d.code === 'session' && tries++ === 0) {
            ask.session = null;
            if (!ask.profile) return attempt();
            return lookupProfile(ask.profile.query, ask.profile.at, true).then(function (err) { if (err) ask.profile = null; return attempt(); });
          }
          return d;
        });
      }

      (query ? lookupProfile(query, at, false) : Promise.resolve(null)).then(function (err) {
        if (err) ask.view.push({ role: 'note', text: err });
        ask.busy = true;
        render();
        return attempt();
      }).then(function (d) {
        if (d.reply !== undefined && d.message) {
          ask.busy = false;
          ask.messages.push(d.message);
          ask.view.push({ role: 'assistant', reply: d.reply, calls: d.calls, pages: d.pages, askProfile: d.askProfile });
          ask.turnsLeft = d.turnsLeft;
          render();
        } else {
          if (d.code === 'turns') ask.turnsLeft = 0;
          failed(d.error || 'Something went wrong. Please try again.');
        }
      }, function (e) {
        failed(e && e.message && e.message.length > 20 ? e.message : 'The assistant could not start. Please reload the page and try again.');
      });
    }

    area.addEventListener('input', function () { ask.draft = area.value; renderBar(); });
    area.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); submit(area.value); }
    });

    var form = h('form', { class: 'chat-input', onsubmit: function (e) { e.preventDefault(); submit(area.value); } },
      h('label', { class: 'sr-only', for: 'ask-input' }, 'Your message'), area, send);
    var below = h('div', { class: 'chat-bottom' }, form, h('p', { class: 'chat-foot' }, left, counter), tsHolder);
    var panel = askPanel(log, below, newBtn, true);

    askStatus().then(function (s) {
      if (s.ok) return;
      panel.status.className = 'chat-status is-off';
      panel.status.lastChild.textContent = 'Not available';
      below.hidden = true;
      log.replaceChildren(askBot(h('p', null, s.error)));
    });
    render();

    return h('div', { class: 'narrow' }, head, panel.el,
      h('p', { class: 'ask-small' }, 'Answers come from Claude, an AI model, in the United States, and can be wrong. Share only public information, check the call page, and contact the FEB funding officer before you apply.'),
      back);
  }

  function askConsent(head, back) {
    var log = h('div', { class: 'chat-log' },
      askBot([
        h('p', null, h('strong', null, 'Before we start, please read this.')),
        h('ul', { class: 'plain' },
          h('li', null, h('strong', null, 'Your messages go to the United States. '), 'Everything you type, and any public profile you add, is sent to Claude, an AI model by Anthropic, in the United States.'),
          h('li', null, h('strong', null, 'Share only public information. '), 'No unpublished research ideas, personal details, information about other people, or anything confidential.'),
          h('li', null, h('strong', null, 'Nothing is kept on this site. '), 'The conversation disappears when you leave or reload the page.'),
          h('li', null, h('strong', null, 'Answers can be wrong. '), 'Check the call page and the funder’s website, and contact the FEB funding officer before you apply.')),
        h('p', null, h('button', { type: 'button', class: 'btn btn-main', onclick: function () { safeSet(sessionStorage, ASK_CONSENT, '1'); route(); } }, 'I understand, start'))
      ], 'is-notice'));
    var panel = askPanel(log, null, null, true).el;
    panel.classList.add('is-intro');
    return h('div', { class: 'narrow' }, head, panel, back);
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
    var head = ['Call', 'Funder', 'Group', 'Type', 'Who applies', 'With partners from society', 'Career stage', 'Pays for', 'Amount', 'Next deadline', 'All dates', 'Expected', 'Field', 'Topics', 'Who can apply', 'Source', 'Checked'];
    var lines = [head.join(',')];
    sortCalls(list).forEach(function (c) {
      lines.push([
        c.name, c.funder, layer(c.layer).label, FORMAT[c.format] || '', APPLICANTS[applicantsOf(c)], c.society ? 'Yes' : '', stageText(c), (c.funds || []).map(fundShort).join('; '), c.amount,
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
    var lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//FEB Grants//EN', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:FEB grant deadlines'];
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

  /* ---------- Router ---------- */

  var routes = { '': viewHome, find: viewFind, calls: viewCalls, call: viewCall, timeline: viewTimeline, guides: viewGuides, guide: viewGuide, grants: viewGrants, apply: viewApply, about: viewAbout };
  var NAV = { call: 'calls', guide: 'guides' };
  var firstRender = true;
  var navList = document.getElementById('nav');
  var navToggle = document.getElementById('nav-toggle');

  function route() {
    hideTip();
    var hash = location.hash.replace(/^#\/?/, '');
    if (/^(c-|g-|tl-|find-res)/.test(hash)) return; // in-page anchors
    CHARTS = [];
    var parts = hash.split('?');
    var path = parts[0].split('/');
    var name = path[0] || '';
    var qp = new URLSearchParams(parts[1] || '');

    // Links from earlier versions of the site.
    if (name === 'won' || name === 'experience') { location.replace('#/grants'); return; }
    if (name === 'deadlines') { location.replace('#/timeline'); return; }
    if (name === 'ask') { location.replace('#/find/ask'); return; }
    if (name === 'timeline' && qp.get('dept') && dept(qp.get('dept'))) { location.replace('#/timeline/' + qp.get('dept')); return; }
    if (name === 'calls' && !path[1]) {
      if (qp.get('status') && STATUS_TO_SUB[qp.get('status')]) { location.replace('#/calls/' + STATUS_TO_SUB[qp.get('status')]); return; }
      if (qp.get('p') && dept(qp.get('p'))) { location.replace('#/calls/dept/' + qp.get('p')); return; }
      if (qp.get('q')) { state.q = qp.get('q'); location.replace('#/calls'); return; }
    }
    if (name === 'calls' && path[1] === 'all') { location.replace('#/calls'); return; }
    if (name === 'find' && !path[1] && parts[1]) { location.replace('#/find/results?' + parts[1]); return; } // answers in the link: straight to the results
    if (name === 'calls' && path[1] === 'funder' && OLD_FUNDER[path[2]]) { location.replace('#/calls/funder/' + OLD_FUNDER[path[2]]); return; }
    if (name === 'grants' && !path[1] && qp.get('p') && dept(qp.get('p'))) { location.replace('#/grants/dept/' + qp.get('p')); return; }

    var view = routes[name] || viewHome;
    main.replaceChildren(view(path[1] ? decodeURIComponent(path[1]) : undefined, path[2] ? decodeURIComponent(path[2]) : undefined, qp));
    var current = NAV[name] || name;
    var links = navList.querySelectorAll('a');
    for (var i = 0; i < links.length; i++) {
      if (links[i].getAttribute('data-route') === current) links[i].setAttribute('aria-current', 'page');
      else links[i].removeAttribute('aria-current');
    }
    setMenu(false);
    var h1 = main.querySelector('h1');
    document.title = (h1 && name ? h1.textContent + ' · ' : '') + 'FEB Grants';
    drawBrushes();
    if (!firstRender) {
      window.scrollTo(0, 0);
      if (h1) h1.focus({ preventScroll: true });
    }
    firstRender = false;
  }

  function setMenu(open) {
    if (!navToggle) return;
    navToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    navList.classList.toggle('open', open);
  }

  function renderFoot() {
    foot.replaceChildren(
      h('p', null, 'Not an official FEB page. Maintained by H.J. van de Brake. Calls last checked ' + longDate(DATA.meta.checked) + '.'),
      h('p', { class: 'foot-links' }, h('a', { href: '#/about' }, 'About this site')));
  }

  /* ---------- Loading ---------- */

  function load() {
    return fetch('data.json', { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error('No data file found.');
      return r.json();
    });
  }

  if (navToggle) navToggle.addEventListener('click', function () { setMenu(navToggle.getAttribute('aria-expanded') !== 'true'); });

  function redraw() {
    if (WIDE.matches) main.querySelectorAll('details.side-box').forEach(function (d) { d.open = true; });
    drawBrushes();
    CHARTS.forEach(function (ch) { if (ch.box.isConnected) ch.draw(); });
  }

  load().then(function (data) {
    DATA = data;
    prepare(DATA);
    if (state.p && !dept(state.p)) state.p = '';
    renderFoot();
    route();
    window.addEventListener('hashchange', route);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { MEASURE = null; redraw(); });
    var timer = null;
    window.addEventListener('resize', function () { clearTimeout(timer); timer = setTimeout(redraw, 150); });
  }).catch(function (err) {
    main.replaceChildren(h('p', null, 'The site could not load its data. ' + (err && err.message ? err.message : '')));
  });
})();
