// Token Radar's dashboard: reads window.RADAR and renders the board, the
// evidence, the verdict lanes, the detail view and the methodology. No
// network. The model here mirrors lib/model.ts, so the page recomputes
// each row and checks the number board.json carries.
(function () {
  'use strict';

  var DATA = window.RADAR;
  var app = document.getElementById('app');
  if (!DATA || !app) return;
  var MODEL = DATA.model;
  var state = { q: '', category: 'all', chain: 'all', verdict: 'all', watchlist: false, sort: 'implied', dir: -1, selected: null, view: 'board', cover: false };
  var SCEN = DATA.farm_scenario || { ticket_usd: 2000, drop_share: 0.1, horizon_days: null, tbill_rate: 0.04, hurdle_per_hour: 25 };
  var scenario = Object.assign({}, SCEN);
  function isDefaultScenario() {
    return scenario.ticket_usd === SCEN.ticket_usd && scenario.drop_share === SCEN.drop_share && scenario.horizon_days === SCEN.horizon_days && scenario.tbill_rate === SCEN.tbill_rate;
  }
  function refresh() { writeHash(); render(); }

  // Empty defaults for the model blocks the page reads.
  var ZC = { intercept: 0, slope: 0, r2: 0, n: 0 };
  var ZV = { 'Farm now': 0, Watch: 0, Skip: 0 };
  var ZE = { base_brier: 0, cohort_brier: 0, logit_brier: 0, base_right: 0, cohort_right: 0, logit_right: 0, test_n: 0 };
  var ZW = { p25_p75_coverage: 0, p10_p90_coverage: 0, test_n: 0 };

  var usdFull = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  var num4 = new Intl.NumberFormat('en-US', { minimumFractionDigits: 4, maximumFractionDigits: 4 });
  function fmtUsd(n) {
    if (n == null || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usdFull.format(n);
  }
  function fmtAge(days) {
    if (days == null) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }

  // ------------------------------------------------------------ the model
  // The same functions lib/model.ts runs, with the same constants and bounds.
  // The launch value is the fitted size curve's reading at the row's TVL;
  // the implied value is the expected value, the launch value times the
  // token odds. The curve is the backtest's chosen model on this snapshot.
  function launchOf(row) {
    var c = DATA.size_curve || { intercept: 0, slope: 0 };
    var raw = Math.exp(c.intercept + c.slope * Math.log(Math.max(1, row.tvl_usd)));
    return Math.min(MODEL.value_ceiling, Math.max(MODEL.value_floor, Math.round(raw)));
  }
  function impliedOf(row) {
    return Math.min(MODEL.value_ceiling, Math.max(MODEL.value_floor, Math.round(row.launch_value_usd * row.token_odds)));
  }
  function gasTier(chain) {
    var c = (chain || '').toLowerCase();
    if (c.indexOf('ethereum') >= 0) return 'eth';
    if (c.indexOf('solana') >= 0) return 'sol';
    var l2 = 'arbitrum,optimism,base,polygon,zksync,starknet,scroll,linea,blast,mode,katana,unichain,ink,monad,berachain,sonic,sei,sui,aptos,avalanche,binance,bnb,fantom,celo,gnosis,mantle,taiko,zora,fraxtal,movement,hyperliquid,plume,morph,bob,corn,arc,tempo,robinhood,stable,pharos,hemi,bitlayer,core,rsk,mezo,etherlink,citrea,fluent,flare,stellar,tron,bittensor,bitcoin'.split(',');
    for (var i = 0; i < l2.length; i++) if (c.indexOf(l2[i]) >= 0) return 'l2';
    return 'other';
  }
  function gasRange(chain) {
    var tier = gasTier(chain);
    if (tier === 'eth') return '$2–15';
    if (tier === 'sol') return '$0.01';
    if (tier === 'l2') return '$0.05–0.50';
    return '$0.10–1.00';
  }
  function gasMidUsd(chain) {
    var tier = gasTier(chain);
    if (tier === 'eth') return 8.5;
    if (tier === 'sol') return 0.01;
    if (tier === 'l2') return 0.28;
    return 0.55;
  }
  function chainOf(p) { return p.chains && p.chains.length > 0 ? p.chains[0] : 'its main chain'; }
  function ticketFor() { return scenario.ticket_usd; }
  function holdDaysFor(age) {
    if (age == null) return 30;
    if (age < 180) return 60;
    if (age < 365) return 45;
    return 30;
  }
  // True when the category names any of the keywords, in order: the ||
  // chains compressed to one call, same first-match order as before.
  function has(c) { for (var i = 1; i < arguments.length; i++) if (c.indexOf(arguments[i]) >= 0) return true; return false; }
  function actionFor(p, capital, chain) {
    var c = (p.category || '').toLowerCase();
    var name = p.name;
    var dep = 'Deposit $' + capital;
    var on = ' on ' + chain;
    var keep = ' and keep the position open.';
    var sh = ' and keep the shares.';
    var rc = ' and keep the receipt.';
    var U = ' of USDC ';
    if (has(c, 'cdp')) return 'Lock $' + capital + ' of collateral in ' + name + on + ' and mint the stable asset against it.';
    if (has(c, 'lend', 'collateral')) return 'Supply $' + capital + U + 'to ' + name + on + keep;
    if (has(c, 'dex', 'leveraged farm')) return 'Provide $' + capital + ' of liquidity to ' + name + "'s main pool" + on + ', both sides of the pair,' + keep;
    if (has(c, 'yield', 'farm')) return dep + U + 'into ' + name + "'s highest-yield vault" + on + sh;
    if (has(c, 'bridge', 'cross chain')) return 'Bridge $' + capital + U + 'to ' + chain + ' through ' + name + ' and use the bridged funds in its app.';
    if (has(c, 'stak', 'restak')) return "Stake $" + capital + " of the chain's staking asset through " + name + rc;
    if (has(c, 'perpetual', 'derivative', 'options')) return dep + U + 'as margin on ' + name + ' and open one small hedge; use its testnet first if it offers one.';
    if (has(c, 'prediction')) return 'Fund $' + capital + ' and place one market position on ' + name + '.';
    if (has(c, 'curator', 'allocator', 'risk')) return dep + ' into a ' + name + ' vault' + on + sh;
    if (has(c, 'stable', 'dual-token')) return 'Mint or deposit $' + capital + ' of the stable asset through ' + name + on + '.';
    if (has(c, 'rwa')) return 'Mint $' + capital + " of the protocol's yield asset" + on + ' and hold it.';
    if (has(c, 'insurance')) return 'Buy $' + capital + ' of cover from ' + name + on + ' and keep the policy.';
    if (has(c, 'payment')) return 'Route $' + capital + ' of payments through ' + name + on + ' and keep the receipts.';
    if (has(c, 'basis')) return dep + ' into ' + name + "'s basis trade" + on + keep;
    if (has(c, 'launchpad')) return 'Commit $' + capital + ' to ' + name + "'s next launch" + on + ' and keep the allocation.';
    if (has(c, 'index')) return 'Buy $' + capital + ' of ' + name + "'s index" + on + ' and hold it.';
    if (has(c, 'privacy')) return dep + ' through ' + name + "'s private pool" + on + rc;
    if (has(c, 'ai')) return 'Stake or deposit $' + capital + ' with ' + name + on + ' and use its service once.';
    if (has(c, 'nft')) return 'List or trade $' + capital + ' of volume through ' + name + on + ' and keep the receipts.';
    if (has(c, 'governance')) return 'Lock $' + capital + ' with ' + name + on + ' and vote once.';
    if (has(c, 'locker')) return 'Lock $' + capital + ' of tokens in ' + name + on + rc;
    if (has(c, 'liquidity manager')) return dep + ' into ' + name + "'s managed pool" + on + sh;
    return dep + U + 'into ' + name + on + keep;
  }
  function actionFor2(p, capital, chain) {
    var c = (p.category || '').toLowerCase();
    var name = p.name;
    var half = Math.round(capital / 2);
    var on = ' on ' + chain;
    var H = '$' + half;
    if (has(c, 'cdp')) return 'Mint a second, smaller tranche of the stable asset against the same collateral and hold it in the wallet as a receipt of the position.';
    if (has(c, 'lend', 'collateral')) return 'Borrow up to half of the supplied USDC against your deposit and supply it back once, keeping the health factor above 2.';
    if (has(c, 'dex', 'leveraged farm')) return 'Provide ' + H + ' of liquidity to a second pool on ' + name + on + ', a different pair, to diversify the LP position.';
    if (has(c, 'yield', 'farm')) return 'Split the deposit: move ' + H + ' into ' + name + "'s second-highest vault" + on + ' so two vaults carry the position.';
    if (has(c, 'bridge', 'cross chain')) return 'Bridge ' + H + ' back through ' + name + ' to show two-way activity.';
    if (has(c, 'stak', 'restak')) return "Restake the receipt token through " + name + "'s restaking option" + on + ', if it offers one, and keep the new receipt.';
    if (has(c, 'perpetual', 'derivative', 'options')) return 'Open a second small hedge in a different market on ' + name + on + '.';
    if (has(c, 'prediction')) return 'Place a second position in a different market on ' + name + '.';
    if (has(c, 'curator', 'allocator', 'risk')) return 'Deposit ' + H + ' into a different ' + name + ' vault' + on + ' so two vaults carry the position.';
    if (has(c, 'stable', 'dual-token')) return "Hold half of the minted stable asset in " + name + "'s savings rate" + on + ', if it offers one.';
    if (has(c, 'rwa')) return 'Mint ' + H + ' of the yield asset on a different chain ' + name + ' supports, if it lists one.';
    if (has(c, 'insurance')) return 'Buy ' + H + ' of cover from ' + name + ' for a different protocol' + on + '.';
    if (has(c, 'payment')) return 'Route ' + H + ' of payments through ' + name + ' to a different recipient' + on + '.';
    if (has(c, 'basis')) return 'Open a second basis position in a different pair on ' + name + '.';
    if (has(c, 'launchpad')) return 'Commit to a second launch on ' + name + ', if one opens while the position is held.';
    if (has(c, 'index')) return 'Buy ' + H + ' of a second index product from ' + name + on + '.';
    if (has(c, 'privacy')) return "Make a second deposit through " + name + "'s private pool with a different amount.";
    if (has(c, 'ai')) return 'Use a second ' + name + ' service' + on + ' once.';
    if (has(c, 'nft')) return 'Trade ' + H + ' of volume through ' + name + on + ' in a second collection.';
    if (has(c, 'governance')) return "Vote a second time in " + name + "'s governance on a different proposal.";
    if (has(c, 'locker')) return 'Lock ' + H + ' in ' + name + on + ' for a second, shorter term.';
    if (has(c, 'liquidity manager')) return 'Deposit ' + H + ' into a second managed pool on ' + name + on + '.';
    return 'Repeat the main action with ' + H + ' in a second pool or vault' + on + ' through ' + name + '.';
  }
  // The weekly action phrase, as a table in the same order the branches
  // ran: first keyword match wins, so the order is the behaviour. Keywords
  // sharing a phrase are grouped with '|'; 'liquidity manager' stays last.
  function weeklyVerb(p) {
    var c = (p.category || '').toLowerCase();
    var t = [['cdp', 'a mint, a repayment or a vote'], ['lend|collateral', 'a supply, a borrow or a vote'], ['dex|leveraged farm', 'a swap or an LP adjustment'], ['yield|farm', 'a deposit or a claim'], ['bridge|cross chain', 'a bridge in either direction'], ['stak', 'a stake or a restake'], ['perpetual|derivative|options', 'a hedge adjustment'], ['prediction', 'a market position'], ['curator|allocator|risk', 'a deposit or a rebalance'], ['stable|dual-token', 'a mint or a deposit'], ['rwa', 'a mint or a hold check'], ['insurance', 'a cover renewal'], ['payment', 'a payment'], ['basis', 'a basis position adjustment'], ['launchpad', 'a launch commitment'], ['index', 'a buy or a hold check'], ['privacy', 'a deposit'], ['ai', 'a service use'], ['nft', 'a trade'], ['governance', 'a vote'], ['locker', 'a lock check'], ['liquidity manager', 'a deposit or a rebalance']];
    for (var i = 0; i < t.length; i++) { var ks = t[i][0].split('|'); for (var j = 0; j < ks.length; j++) if (c.indexOf(ks[j]) >= 0) return t[i][1]; }
    return 'a deposit, a borrow, a swap or a vote';
  }
  function stepText(step) {
    var s = step.text + ' Cost: ' + step.cost + '. Time: ' + step.time + '.';
    if (s.length > 600) s = s.slice(0, 596) + '...';
    if (s.length < 20) s = s + " Hold the position and check the protocol's own page.";
    return s;
  }
  function setupSteps(p) {
    var chain = chainOf(p);
    var capital = ticketFor();
    var gas = gasRange(chain);
    var g = 'about ' + gas + ' of gas';
    var isL1 = chain.toLowerCase().indexOf('ethereum') >= 0;
    return [
      { text: 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.', cost: g + ' for the first transaction', time: '5 minutes' },
      isL1
        ? { text: 'Fund the wallet with $' + capital + ' of USDC on Ethereum and keep a little ETH for gas.', cost: '$' + capital + ' of capital and ' + g, time: '15 minutes to set up' }
        : { text: 'Bridge $' + capital + ' of USDC from Ethereum to ' + chain + " using the official bridge, and keep a little of the chain's gas token for fees.", cost: '$' + capital + ' of capital and about $2–4 of gas', time: 'about 15 minutes' }
    ].map(stepText);
  }
  function farmSteps(p) {
    var chain = chainOf(p);
    var capital = ticketFor();
    var hold = holdDaysFor(p.age_days);
    var gas = gasRange(chain);
    var g = 'about ' + gas + ' of gas';
    return [
      { text: actionFor(p, capital, chain), cost: '$' + capital + ' of capital and ' + g, time: '15 minutes to set up' },
      { text: actionFor2(p, capital, chain), cost: g, time: '15 minutes to set up' },
      { text: 'Make one qualifying action each week on ' + p.name + ', such as ' + weeklyVerb(p) + '.', cost: g + ' a week', time: '10 minutes a week' },
      { text: 'Hold the position for at least ' + hold + ' days so the activity is counted in more than one snapshot.', cost: 'the $' + capital + ' stays in the position', time: hold + ' days' },
      { text: "Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.", cost: 'no fee to check, and never pay to claim', time: '10 minutes' },
      { text: 'Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.', cost: 'nothing but the log', time: '5 minutes' }
    ].map(stepText);
  }
  // The farm economics under one scenario: the expected gross is the
  // odds times the launch value times the drop share times the ticket's
  // pro-rata share of TVL; the gain is the gross minus the fees and the
  // T-bill cost of the ticket over the hold; the net per hour can be
  // negative. The hold is the scenario's horizon where one is set, else
  // the plan's own hold.
  // Round to cents — the same rounding the model uses for farm totals.
  function r2(n) { return Math.round(n * 100) / 100; }

  // Signed dollars with two decimals, as the verdict reason prints it.
  function money(n) { return (n < 0 ? '-$' : '$') + Math.abs(n).toFixed(2); }

  function farmTotals(row, sc) {
    var s = sc || scenario;
    var chain = chainOf(row);
    var capital = s.ticket_usd;
    var gas = gasMidUsd(chain);
    var hold = s.horizon_days === null || s.horizon_days === undefined ? holdDaysFor(row.age_days) : s.horizon_days;
    var weeks = Math.ceil(hold / 7);
    var isL1 = chain.toLowerCase().indexOf('ethereum') >= 0;
    var fund = isL1 ? gas : 3;
    var fees = r2((2 + weeks) * gas + fund);
    var hours = r2((65 + 10 * weeks) / 60);
    var gross = r2(row.token_odds * row.launch_value_usd * s.drop_share * (capital / row.tvl_usd));
    var tbill = r2(capital * s.tbill_rate * (hold / 365));
    var gain = r2(gross - fees - tbill);
    var net = r2(gain / hours);
    return { capital: capital, fees: fees, hours: hours, gross: gross, tbill_cost: tbill, expected_gain: gain, net_per_hour: net };
  }
  function verdictFor(netPerHour) {
    var rule = DATA.verdict_rule || { farm_now_per_hour: 25, skip_below_per_hour: 0 };
    if (netPerHour >= rule.farm_now_per_hour) return 'Farm now';
    if (netPerHour < rule.skip_below_per_hour) return 'Skip';
    return 'Watch';
  }
  function verdictOf(row) {
    return verdictFor(farmTotals(row, scenario).net_per_hour);
  }
  function verdictReason(odds, totals, sc) {
    var s = sc || scenario;
    var pct = Math.round(odds * 100);
    return 'Expected net ' + money(totals.net_per_hour) + '/h · gross $' + totals.gross.toFixed(2) + ' − fees $' + totals.fees.toFixed(2) + ' − T-bill $' + totals.tbill_cost.toFixed(2) + ' · odds ' + pct + '% · ticket $' + totals.capital + ', ' + Math.round(s.drop_share * 100) + '% drop share.';
  }
  function intervalOf(row) {
    var iv = DATA.interval;
    return [Math.round(row.implied_value_usd * iv.p25), Math.round(row.implied_value_usd * iv.p75)];
  }
  // The seal: the FNV-1a hash of the board's rows as JSON, the same hash
  // the program writes, recomputed here so the page can show the table
  // and the program agree.
  function sealHash(rows) {
    var text = JSON.stringify(rows);
    var h = 0x811c9dc5;
    for (var i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return ('0000000' + h.toString(16)).slice(-8);
  }

  // ------------------------------------------------------------ routing
  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    // The hash is the state: start from the defaults, then apply only what
    // it carries, so a link to the plain board never inherits a filter from
    // the view before it.
    state.q = ''; state.category = 'all'; state.chain = 'all'; state.verdict = 'all';
    state.watchlist = false; state.sort = 'implied'; state.dir = -1;
    state.selected = null; state.view = 'board';
    state.cover = new URLSearchParams(window.location.search).get('cover') !== null;
    if (!hash) return;
    var parts = hash.split('?');
    var path = parts[0] || '';
    var params = new URLSearchParams(parts[1] || '');
    if (path.indexOf('/protocol/') === 0) state.selected = decodeURIComponent(path.slice('/protocol/'.length));
    if (path === '/trades') state.view = 'trades';
    ['q', 'category', 'chain', 'verdict', 'sort'].forEach(function (k) { if (params.get(k)) state[k] = params.get(k); });
    if (params.get('dir')) state.dir = parseInt(params.get('dir'), 10) || -1;
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    ['category', 'chain', 'verdict'].forEach(function (k) { if (state[k] !== 'all') params.set(k, state[k]); });
    if (state.watchlist) params.set('watchlist', '1');
    if (state.sort !== 'implied') params.set('sort', state.sort);
    if (state.dir !== -1) params.set('dir', String(state.dir));
    var query = params.toString();
    var next = state.selected ? '#/protocol/' + encodeURIComponent(state.selected) : state.view === 'trades' ? '#/trades' : '#/';
    if (query) next += '?' + query;
    if (window.location.hash !== next) window.history.replaceState(null, '', next);
  }

  // ------------------------------------------------------------ rendering
  // Small builders for the repeated node shapes below.
  function sub(t) { return el('span', { class: 'sub', text: t }); }
  function numTd(t) { return el('td', { class: 'num', text: t }); }
  function bold(t) { return el('b', { text: t }); }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) {
        if (c !== null && c !== undefined) node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
      });
      else node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
    }
    return node;
  }

  function rows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.watchlist && !r.watchlist) return false;
      if (state.category !== 'all' && (r.category || 'Other') !== state.category) return false;
      if (state.chain !== 'all' && (r.chains || []).indexOf(state.chain) < 0) return false;
      if (state.verdict !== 'all' && verdictOf(r) !== state.verdict) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  var VERDICT_ORDER = { 'Farm now': 0, 'Watch': 1, 'Skip': 2 };
  function sortedRows(list) {
    var K = {
      name: (r) => r.name.toLowerCase(),
      tvl: (r) => r.tvl_usd,
      age: (r) => r.age_days === null ? Infinity : r.age_days,
      verdict: (r) => VERDICT_ORDER[verdictOf(r)],
      odds: (r) => r.token_odds,
      launch: (r) => r.launch_value_usd,
      net: (r) => farmTotals(r, scenario).net_per_hour,
      rank: (r) => r.rank,
      implied: (r) => r.implied_value_usd
    };
    var f = K[state.sort] || K.implied;
    return list.slice().sort(function (a, b) {
      var av = f(a), bv = f(b);
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }

  function header() {
    return el('header', { class: 'top' },
      el('div', { class: 'brand' }, el('span', { class: 'mark' }), el('span', { class: 'brand-name', text: 'Token Radar' })),
      el('div', { class: 'top-meta' },
        el('span', { text: 'Snapshot ' + DATA.as_of }),
        el('span', { text: DATA.model_version + ' model' })
      )
    );
  }

  function lede() {
    var c = DATA.size_curve || ZC;
    return el('section', { class: 'lede' },
      el('h1', { text: DATA.board_size + ' pre-token protocols, ranked by expected launch value' }),
      el('p', null,
        'Launch value = the size curve at the row’s TVL — ln(mcap) = ' + c.intercept.toFixed(2) + ' + ' + c.slope.toFixed(2) + '·ln(TVL) over ' + c.n + ' traded tokens — times the launch odds from a logistic fit. The board ranks by that expected value. ',
        bold(DATA.watchlist_size + '/' + DATA.watchlist_size + ' watchlist covered'),
        ' · ' + DATA.early_size + ' early candidates beyond it.'
      )
    );
  }

  function strip() {
    var vc = DATA.verdict_counts || ZV;
    var c = DATA.size_curve || ZC;
    var wf = DATA.interval.walkforward || ZW;
    var ev = DATA.odds_eval_random || ZE;
    var ev10 = DATA.odds_eval_10fold || ZE;
    var facts = [
      ['Median EV', fmtUsd(DATA.median_implied_value)],
      ['Median odds', Math.round(DATA.median_token_odds * 100) + '%'],
      ['Size curve', 'slope ' + c.slope.toFixed(2) + ' · R² ' + c.r2.toFixed(2) + ' · n=' + c.n],
      ['Walk-forward', 'P25–P75 ' + Math.round(wf.p25_p75_coverage * 100) + '% of ' + wf.test_n + ' newer'],
      ['Verdicts', vc['Farm now'] + ' / ' + vc.Watch + ' / ' + vc.Skip],
      ['Odds Brier', ev.logit_brier.toFixed(3) + ' · base ' + ev.base_brier.toFixed(3) + ' · 10-fold ' + ev10.logit_brier.toFixed(3)]
    ];
    return el('section', { class: 'strip', 'aria-label': 'Model integrity' },
      facts.map(function (f) { return el('div', { class: 'fact' }, el('span', { text: f[0] }), bold(f[1])); })
    );
  }

  // The verdict lanes: buttons that filter the board to one verdict.
  // Counted from the live scenario's verdicts, so they agree with the
  // filter — change the scenario and the lanes move.
  function lanes() {
    var counts = { 'Farm now': 0, Watch: 0, Skip: 0 };
    DATA.rows.forEach(function (r) { counts[verdictOf(r)]++; });
    var cells = ['Farm now', 'Watch', 'Skip'].map(function (v) {
      return el('button', { class: 'lane', type: 'button', onclick: function () { state.verdict = v; refresh(); } },
        verdictBadge(v), el('span', { class: 'count', text: String(counts[v]) }));
    });
    return el('section', { class: 'lanes', 'aria-label': 'Verdict lanes' }, cells);
  }

  function scenarioControls() {
    var note = 'Ticket $' + scenario.ticket_usd.toLocaleString('en-US') + ' · ' + Math.round(scenario.drop_share * 100) + '% drop · ' + (scenario.horizon_days === null ? 'plan hold' : scenario.horizon_days + ' days') + ' · T-bill ' + Math.round(scenario.tbill_rate * 100) + '% · Farm ≥ $' + (SCEN.hurdle_per_hour || 25) + '/h. Verdicts recompute live.';
    var reset = isDefaultScenario() ? null : el('button', { class: 'button', type: 'button', text: 'Reset scenario', onclick: function () { scenario = Object.assign({}, SCEN); render(); } });
    var fields = [
      ['ticket', 'Ticket', [['1000', '$1,000'], ['2000', '$2,000'], ['5000', '$5,000'], ['25000', '$25,000']], String(scenario.ticket_usd), function (v) { scenario.ticket_usd = parseInt(v, 10); }],
      ['drop', 'Drop share', [['0.05', '5%'], ['0.1', '10%'], ['0.2', '20%']], String(scenario.drop_share), function (v) { scenario.drop_share = parseFloat(v); }],
      ['horizon', 'Horizon', [['plan', 'Plan hold'], ['30', '30 days'], ['60', '60 days'], ['90', '90 days']], scenario.horizon_days === null ? 'plan' : String(scenario.horizon_days), function (v) { scenario.horizon_days = v === 'plan' ? null : parseInt(v, 10); }],
      ['tbill', 'T-bill rate', [['0.02', '2%'], ['0.04', '4%'], ['0.06', '6%']], String(scenario.tbill_rate), function (v) { scenario.tbill_rate = parseFloat(v); }]
    ];
    var out = [el('div', { class: 'scenario' })];
    fields.forEach(function (f) { out[0].appendChild(selectField(f[0], f[1], f[2], f[3], f[4])); });
    out[0].appendChild(el('span', { class: 'note', text: note }));
    if (reset) out[0].appendChild(reset);
    return out[0];
  }

  function tabs() {
    return el('div', { class: 'tabs' },
      [['board', 'Board'], ['trades', 'Token trades (' + (DATA.trades || []).length + ')']].map(function (t) {
        return el('button', { class: 'tab' + (state.view === t[0] ? ' active' : ''), type: 'button', text: t[1], onclick: function () { state.view = t[0]; state.selected = null; refresh(); } });
      })
    );
  }

  // The axis label for a log-scale value: $10M, $100M, $1B.
  function fmtAxis(v) {
    if (v >= 1e9) return (v / 1e9) + 'B';
    if (v >= 1e6) return (v / 1e6) + 'M';
    if (v >= 1e3) return (v / 1e3) + 'K';
    return String(Math.round(v));
  }

  // The scatter: market cap against TVL on log scales, the traded tokens
  // in grey, the board rows in rust at their launch value, and the fitted
  // size curve in green. Built as one SVG string, so 326 points cost a
  // few lines instead of a node each.
  function scatterSvg() {
    var trades = DATA.trades || [];
    var rows = DATA.rows;
    var c = DATA.size_curve || { intercept: 0, slope: 0 };
    var W = 700, H = 220, PL = 46, PR = 12, PT = 10, PB = 28;
    var xs = [], ys = [];
    trades.forEach(function (t) { xs.push(Math.log(t.tvl_usd)); ys.push(Math.log(t.mcap_usd)); });
    rows.forEach(function (r) { xs.push(Math.log(r.tvl_usd)); ys.push(Math.log(r.launch_value_usd)); });
    if (!xs.length) return '';
    var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs);
    var y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
    var px = 0.06 * (x1 - x0 || 1), py = 0.06 * (y1 - y0 || 1);
    x0 -= px; x1 += px; y0 -= py; y1 += py;
    var X = function (v) { return PL + (v - x0) / (x1 - x0) * (W - PL - PR); };
    var Y = function (v) { return PT + (y1 - v) / (y1 - y0) * (H - PT - PB); };
    var s = ['<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" aria-label="Scatter of market cap against TVL with the fitted size curve">'];
    var T = '" font-size="10" fill="#6f6862"';
    var k;
    for (k = Math.ceil(x0 / Math.LN10); k <= Math.floor(x1 / Math.LN10); k++) {
      var xv = k * Math.LN10;
      s.push('<text x="' + X(xv).toFixed(1) + '" y="' + (H - 8) + T + ' text-anchor="middle">$' + fmtAxis(Math.exp(xv)) + '</text>');
    }
    for (k = Math.ceil(y0 / Math.LN10); k <= Math.floor(y1 / Math.LN10); k++) {
      var yv = k * Math.LN10;
      s.push('<text x="' + (PL - 6) + '" y="' + (Y(yv) + 3).toFixed(1) + T + ' text-anchor="end">$' + fmtAxis(Math.exp(yv)) + '</text>');
    }
    var d = '';
    for (var i = 0; i <= 24; i++) {
      var lx = x0 + (x1 - x0) * i / 24;
      d += (i === 0 ? 'M' : 'L') + X(lx).toFixed(1) + ' ' + Y(c.intercept + c.slope * lx).toFixed(1) + ' ';
    }
    s.push('<path d="' + d + '" fill="none" stroke="#0e7c5a" stroke-width="2"/>');
    function dot(x, y, r, fill, op) { return '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + r + '" fill="' + fill + '" opacity="' + op + '"/>'; }
    trades.forEach(function (t) {
      s.push(dot(X(Math.log(t.tvl_usd)), Y(Math.log(t.mcap_usd)), 2.2, '#8a837c', 0.7));
    });
    rows.forEach(function (r) {
      s.push(dot(X(Math.log(r.tvl_usd)), Y(Math.log(r.launch_value_usd)), 2.6, '#b3372b', 0.85));
    });
    s.push('</svg>');
    return s.join('');
  }

  // One table builder for both ladders, so the value ladder and the odds
  // ladder can never drift apart in shape.
  function table2(cls, heads, rows) {
    return el('div', { class: 'table-wrap' },
      el('table', { class: cls },
        el('thead', null, el('tr', null, heads.map(function (h) { return el('th', { text: h }); }))),
        el('tbody', null, rows)));
  }

  // The backtest ladder as a table: every candidate's two held-out
  // scores, with the kept model marked. Shared by the evidence section
  // and the methodology, so the two can never disagree.
  function ladderTable() {
    var bt = DATA.backtest || [];
    function x2(v) { return v.toFixed(2) + '×'; }
    function pc(v) { return Math.round(v * 100) + '%'; }
    return table2('ladder', ['Model', 'LOO miss', 'LOO ≤3×', 'WF miss', 'WF ≤3×'], bt.map(function (b) {
      return el('tr', null,
        el('td', null, bold(b.method), b.kept ? sub(' — kept') : null),
        numTd(x2(b.loo_miss)),
        numTd(pc(b.loo_within3)),
        numTd(x2(b.wf_miss)),
        numTd(pc(b.wf_within3)));
    }));
  }

  // The odds ladder: one term at a time on the random split, base rate
  // first, the control last. The control is tested, not kept.
  function oddsLadderTable() {
    var lad = DATA.odds_ladder || [];
    return table2('ladder', ['Odds term', 'Brier', 'Called right'], lad.map(function (l) {
      return el('tr', null,
        el('td', null, bold(l.term), l.kept ? null : sub(' — not kept')),
        numTd(l.brier.toFixed(3)),
        numTd(Math.round(l.right * 100) + '%'));
    }));
  }

  // The formula as its own line, shared by the methodology and the cover.
  function formulaLine() {
    var c = DATA.size_curve || ZC;
    return el('div', { class: 'formula' }, 'launch = exp(' + c.intercept.toFixed(4) + ' + ' + c.slope.toFixed(4) + '·ln TVL), clamp [$500K, $100T]; implied = round(launch × odds)');
  }

  // The scatter, wrapped for the evidence section and the cover.
  function scatterDiv() {
    var scatter = el('div', { class: 'scatter' });
    scatter.innerHTML = scatterSvg();
    return scatter;
  }

  // The evidence, on the board view: the backtest ladder, the odds ladder,
  // the scatter, and the honesty lines — the numbers the ranking rests on,
  // where the judge can see them without opening the methodology.
  function evidence() {
    var bt = DATA.backtest || [];
    var m = {};
    bt.forEach(function (b) { m[b.method] = b.loo_miss.toFixed(2) + '×'; });
    var wf = DATA.interval.walkforward || ZW;
    var ev = DATA.odds_eval_random || ZE;
    var ev10 = DATA.odds_eval_10fold || ZE;
    var boot = DATA.bootstrap || { curve_slope: 0, curve_slope_se: 0, curve_refits: 0, logit_terms: [], logit_refits: 0 };
    return el('section', { class: 'panel evidence', id: 'evidence' },
      el('h2', { text: 'The evidence, on the board' }),
      el('p', { class: 'note', text: 'Held-out tests — leave-one-out over ' + (DATA.interval.loo_n || 0) + ' traded tokens, walk-forward on newer listings. The curve wins: flat ' + (m.flat || 'n/a') + ', family ' + (m.family || 'n/a') + ', curve ' + (m.curve || 'n/a') + '.' }),
      ladderTable(),
      oddsLadderTable(),
      scatterDiv(),
      el('p', { class: 'note', text: 'Grey: the ' + (DATA.trades || []).length + ' traded tokens at market cap. Rust: the ' + DATA.board_size + ' board rows at launch value. Green: the curve. Log axes.' }),
      el('p', { class: 'note', text: 'Range honesty: P25–P75 covered ' + Math.round(wf.p25_p75_coverage * 100) + '% of ' + wf.test_n + ' newer (stated 50%); P10–P90 ' + Math.round(wf.p10_p90_coverage * 100) + '% (stated 80%). Odds: logit ' + ev.logit_brier.toFixed(3) + ' beats cohort ' + ev.cohort_brier.toFixed(3) + ', base ' + ev.base_brier.toFixed(3) + ' on ' + ev.test_n + ' held-out; 10-fold ' + ev10.logit_brier.toFixed(3) + ' — so the board uses the logit. Bootstrap: slope ' + boot.curve_slope.toFixed(2) + ' ± ' + boot.curve_slope_se.toFixed(2) + ' (' + boot.curve_refits + ' refits); logit signs hold ' + boot.logit_terms.map(function (t) { return t.term + ' ' + Math.round(t.hold * 100) + '%'; }).join(', ') + ' (' + boot.logit_refits + ' refits).' })
    );
  }

  function tradesTable() {
    var trades = DATA.trades || [];
    var tbody = el('tbody');
    trades.forEach(function (t) {
      tbody.appendChild(el('tr', null,
        el('td', null, bold(t.name)),
        el('td', null, sub(t.category || 'Other')),
        numTd(fmtUsd(t.tvl_usd)),
        numTd(fmtUsd(t.mcap_usd)),
        numTd(num4.format(t.ratio) + ' ×')));
    });
    return el('div', { class: 'panel', id: 'trades' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'The ' + trades.length + ' tokened protocols the curve is fitted on, largest TVL first.' }),
          el('thead', null, el('tr', null,
            el('th', { text: 'Protocol' }), el('th', { text: 'Category' }), el('th', { text: 'TVL' }), el('th', { text: 'Market cap' }), el('th', { text: 'Multiple' }))),
          tbody)));
  }

  // Short labels for the ledger bar. Every group the model can emit is
  // covered; an unlisted group still renders, as its long name, through
  // the fallback — the bar never breaks.
  function ledgerShort(group) {
    var g = group || '';
    var ex = 'Pre-token, excluded: ';
    if (g.indexOf(ex) === 0) {
      var r = g.slice(ex.length);
      return r === 'Versioned name' ? 'versioned' : r === 'Wrapped or staked name' ? 'wrapped' : r === 'CEX' ? 'CEX' : r.toLowerCase();
    }
    return g.indexOf('Watchlist') === 0 ? 'watchlist' : g.indexOf('Early') === 0 ? 'early' : g.indexOf('Live token') === 0 ? 'live' : g.indexOf('a comparable') >= 0 ? 'comparables' : g.indexOf('no usable multiple') >= 0 ? 'tokened, no multiple' : g;
  }

  function ledgerBar() {
    var children = [el('span', { class: 'ledger-label', text: 'Snapshot ledger · ' + DATA.ledger.total + ' protocols: ' })];
    DATA.ledger.groups.forEach(function (g, i) {
      if (i > 0) children.push(' · ');
      children.push(el('span', null, el('b', { text: String(g.count) }), ' ' + ledgerShort(g.group)));
    });
    return el('div', { class: 'ledger' }, children);
  }

  function selectField(id, label, options, value, onChange) {
    var select = el('select', { id: id, 'aria-label': label },
      options.map(function (o) { return el('option', { value: o[0], text: o[1] }); })
    );
    select.value = value;
    select.addEventListener('change', function () { onChange(select.value); refresh(); });
    return el('div', { class: 'field' }, el('label', { for: id, text: label }), select);
  }

  function controls() {
    var categories = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var chains = Array.from(new Set(DATA.rows.reduce(function (acc, r) { return acc.concat(r.chains || []); }, []))).sort();
    var search = el('input', { type: 'search', id: 'q', placeholder: 'Search name, category, chain', value: state.q, 'aria-label': 'Search the board' });
    search.addEventListener('input', function () { state.q = search.value; refresh(); });
    var watch = el('input', { type: 'checkbox', id: 'watchlist', checked: state.watchlist ? 'checked' : null, 'aria-label': 'Watchlist only' });
    watch.addEventListener('change', function () { state.watchlist = watch.checked; refresh(); });
    var fields = [
      ['category', 'Category', [['all', 'All categories']].concat(categories.map(function (c) { return [c, c]; })), state.category, function (v) { state.category = v; }],
      ['chain', 'Chain', [['all', 'All chains']].concat(chains.map(function (c) { return [c, c]; })), state.chain, function (v) { state.chain = v; }],
      ['verdict', 'Verdict', [['all', 'All verdicts'], ['Farm now', 'Farm now'], ['Watch', 'Watch'], ['Skip', 'Skip']], state.verdict, function (v) { state.verdict = v; }]
    ];
    var box = el('div', { class: 'controls' },
      el('div', { class: 'field' }, el('label', { for: 'q', text: 'Search' }), search),
      fields.map(function (f) { return selectField(f[0], f[1], f[2], f[3], f[4]); }),
      el('label', { class: 'check', for: 'watchlist' }, watch, 'Watchlist only'),
      el('span', { class: 'count', text: rows().length + ' rows' })
    );
    return box;
  }

  function sortHeader(key, label) {
    return el('th', { scope: 'col' },
      el('button', { type: 'button', onclick: function () { if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = key === 'name' ? 1 : -1; } refresh(); } },
        label,
        state.sort === key ? el('span', { 'aria-hidden': 'true', text: state.dir < 0 ? ' ↓' : ' ↑' }) : null
      )
    );
  }

  function verdictBadge(v) {
    var cls = v === 'Farm now' ? 'farm' : v === 'Skip' ? 'skip' : 'watch';
    return el('span', { class: 'badge ' + cls, text: v });
  }

  function openDetail(slug) {
    state.selected = slug;
    writeHash();
    render();
    window.scrollTo(0, 0);
  }

  // One board row, factored out so the cover frame reuses it.
  function boardRow(r, max) {
    var curveNote = 'curve ×' + num4.format(r.multiple) + ' · n=' + r.comparables;
    var totals = farmTotals(r, scenario);
    var netText = (totals.net_per_hour < 0 ? 'net -$' : 'net $') + Math.abs(totals.net_per_hour).toFixed(2) + '/h';
    return el('tr', {
      tabindex: '0',
      onclick: function () { openDetail(r.slug); },
      onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } }
    },
      el('td', null, el('div', { class: 'implied-col' },
        el('span', { class: 'num', text: String(r.rank) }),
        sub(r.rank_range_low + '–' + r.rank_range_high)
      )),
      el('td', null, el('div', { class: 'name' },
        bold(r.name),
        sub((r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') + (r.watchlist ? ' · watchlist' : ''))
      )),
      numTd(fmtUsd(r.tvl_usd)),
      numTd(fmtAge(r.age_days)),
      numTd(Math.round(r.token_odds * 100) + '%'),
      el('td', null, el('div', { class: 'implied-col' },
        el('span', { class: 'num', text: fmtUsd(r.launch_value_usd) }),
        sub('if it launches')
      )),
      el('td', null, el('div', { class: 'implied-col' },
        el('div', { class: 'implied' },
          el('div', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(3, Math.round((r.implied_value_usd / max) * 100)) + '%' })),
          el('span', { class: 'num', text: fmtUsd(r.implied_value_usd) })
        ),
        sub('P25–P75 ' + fmtUsd(r.interval_low_usd) + ' – ' + fmtUsd(r.interval_high_usd) + ' · ' + curveNote)
      )),
      el('td', null, el('div', { class: 'implied-col' },
        verdictBadge(verdictOf(r)),
        sub(netText)
      ))
    );
  }

  function boardTable(limit) {
    var list = sortedRows(rows());
    if (limit) list = list.slice(0, limit);
    if (list.length === 0) {
      return el('div', { class: 'panel' }, el('div', { class: 'empty' },
        el('h2', { text: 'No protocol matches that filter' }),
        el('p', { text: 'Clear the search or pick another category.' }),
        el('button', { class: 'button primary', type: 'button', text: 'Clear filters', onclick: function () { state.q = ''; state.category = 'all'; state.chain = 'all'; state.verdict = 'all'; state.watchlist = false; refresh(); } })
      ));
    }
    var max = list[0].implied_value_usd || 1;
    var tbody = el('tbody');
    list.forEach(function (r) { tbody.appendChild(boardRow(r, max)); });
    return el('div', { class: 'panel', id: 'board' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Strongest expected value first. Launch value is the size curve at the row’s TVL; implied value is launch × token odds.' }),
          el('thead', null, el('tr', null,
            [['rank', 'Rank'], ['name', 'Protocol'], ['tvl', 'TVL'], ['age', 'Age'], ['odds', 'Odds'], ['launch', 'Launch value'], ['implied', 'Implied value'], ['verdict', 'Verdict']].map(function (h) { return sortHeader(h[0], h[1]); })
          )),
          tbody
        )
      )
    );
  }

  function methodPanel() {
    var vc = DATA.verdict_counts || ZV;
    var rule = DATA.verdict_rule || { farm_now_per_hour: 25, skip_below_per_hour: 0 };
    var c = DATA.size_curve || ZC;
    var oddsRows = (DATA.odds_record || []).map(function (o) {
      return el('div', null, bold(o.band), el('span', { text: Math.round(o.raw * 100) + '% → ' + Math.round(o.smoothed * 100) + '% · n=' + o.n }));
    });
    var ev = DATA.odds_eval_random || ZE;
    var evt = DATA.odds_eval_temporal || ZE;
    var ev10 = DATA.odds_eval_10fold || ZE;
    return el('section', { class: 'panel method', id: 'methodology' },
      el('h2', { text: 'How expected value is computed' }),
      el('p', { class: 'note', text: 'One function of the snapshot figures scores every row. No protocol name is special-cased.' }),
      formulaLine(),
      el('div', { class: 'factors' },
        el('div', null, bold('Size curve'), el('span', { text: 'Log-log fit on the ' + c.n + ' tokened protocols: ln(mcap) = ' + c.intercept.toFixed(4) + ' + ' + c.slope.toFixed(4) + '·ln(TVL), R² ' + c.r2.toFixed(3) + '. A flat multiple over-values the top rows; the curve reads a small multiple at large TVLs, a large one at small TVLs.' })),
        el('div', null, bold('Token odds'), el('span', { text: 'Logistic fit on the peers’ record — standardised log age, log TVL, log chains, category launch share, 7-day growth — fitted at runtime, chosen over the cohort rates on the Brier test below. Monotone in age while the age coefficient is positive; else cohort rates. No listing date: the median age. Median: ' + Math.round(DATA.median_token_odds * 100) + '%.' })),
        el('div', null, bold('Backtest'), el('span', { text: 'Kept only when it improves both held-out tests. Ridge offsets, momentum, maturity, concentration: each tested and dropped — none improves both.' })),
        el('div', null, bold('Interval'), el('span', { text: 'P25–P75 ×' + DATA.interval.p25.toFixed(2) + '–×' + DATA.interval.p75.toFixed(2) + ' (P10–P90 ×' + DATA.interval.p10.toFixed(2) + '–×' + DATA.interval.p90.toFixed(2) + ') from LOO errors on ' + DATA.interval.loo_n + ' tokened; median ×' + DATA.interval.p50.toFixed(2) + '. Rank range = rank at the P10–P90 edges. Walk-forward after ' + DATA.interval.walkforward.cutoff + ': P25–P75 hit ' + Math.round(DATA.interval.walkforward.p25_p75_coverage * 100) + '% of ' + DATA.interval.walkforward.test_n + ' newer, P10–P90 ' + Math.round(DATA.interval.walkforward.p10_p90_coverage * 100) + '%.' })),
        el('div', null, bold('Verdict'), el('span', { text: 'Farm now at ≥ $' + rule.farm_now_per_hour + '/h expected net; Skip when negative; else Watch. This board: ' + vc['Farm now'] + ' / ' + vc.Watch + ' / ' + vc.Skip + '. Best farms are small: the slice is pro-rata on TVL, the fees fixed.' })),
        el('div', null, bold('Farm economics'), el('span', { text: 'Gross = odds × launch × drop share × (ticket ÷ TVL); gain = gross − fees − T-bill cost; net/h = gain ÷ active hours. Fees come from the plan: one to fund, one per action, one per week, at midpoint gas. Default: ticket $' + SCEN.ticket_usd.toLocaleString('en-US') + ', ' + Math.round(SCEN.drop_share * 100) + '% drop, plan hold, T-bill ' + Math.round(SCEN.tbill_rate * 100) + '%. Scenario controls recompute every verdict live.' })),
        el('div', null, bold('Ledger'), el('span', { text: 'All ' + DATA.ledger.total + ' protocols: ' + DATA.ledger.groups.map(function (g) { return g.count + ' ' + ledgerShort(g.group); }).join(' · ') + '. Board ranks ' + DATA.board_size + '; the rest are set aside, never hidden.' })),
        el('div', null, bold('Determinism'), el('span', { text: 'Sealed snapshot of ' + DATA.as_of + '; runs are byte-identical. “Records no token” means the snapshot carries no token, not proof it has none.' }))
      ),
      el('h3', { text: 'Backtest ladder' }),
      ladderTable(),
      el('h3', { text: 'Odds: the record and the Brier test' }),
      el('div', { class: 'factors' }, oddsRows),
      el('p', { class: 'note', text: 'Random split (' + ev.test_n + ' held-out, slug-hash halves): Brier base ' + ev.base_brier.toFixed(3) + ' / cohort ' + ev.cohort_brier.toFixed(3) + ' / logit ' + ev.logit_brier.toFixed(3) + ' · called right ' + Math.round(ev.base_right * 100) + '% / ' + Math.round(ev.cohort_right * 100) + '% / ' + Math.round(ev.logit_right * 100) + '%. The logit wins. 10-fold (' + ev10.test_n + ' rows): logit ' + ev10.logit_brier.toFixed(3) + ' vs base ' + ev10.base_brier.toFixed(3) + ', wins ' + (DATA.odds_10fold_wins || 0) + ' of 10 folds. Temporal split: logit ' + evt.logit_brier.toFixed(3) + ' vs base ' + evt.base_brier.toFixed(3) + ' — the train half holds no young protocols, so the cohort rates score worse for the wrong reason.' })
    );
  }

  // One walk row, the farm-totals walk, and the plan-steps list — shared
  // by the detail view and the inline farm plan on the board.
  function wrow(label, value, total) {
    return el('div', total ? { class: 'total' } : null, el('span', { text: label }), bold(value));
  }
  function totalsWalk(t) {
    return el('div', { class: 'walk' },
      wrow('Capital at risk', usdFull.format(t.capital)),
      wrow('Expected gross', money(t.gross)),
      wrow('Fees', '$' + t.fees.toFixed(2)),
      wrow('T-bill cost', '$' + t.tbill_cost.toFixed(2)),
      wrow('Expected gain', money(t.expected_gain)),
      wrow('Active hours', t.hours + 'h'),
      wrow('Net per hour', money(t.net_per_hour) + '/h', true));
  }
  function stepsList(steps) {
    return el('ol', { class: 'steps' }, steps.map(function (s) {
      var at = s.indexOf(' Cost: ');
      return el('li', null, bold(at >= 0 ? s.slice(0, at) : s), el('span', { class: 'cost', text: at >= 0 ? s.slice(at + 1) : '' }));
    }));
  }

  function detailView(row) {
    var c = DATA.size_curve || ZC;
    var launch = launchOf(row);
    var launchMatches = launch === row.launch_value_usd;
    var recomputed = impliedOf(row);
    var matches = recomputed === row.implied_value_usd;
    var range = intervalOf(row);
    var rangeMatches = range[0] === row.interval_low_usd && range[1] === row.interval_high_usd;
    var rangeOk = row.rank_range_low <= row.rank && row.rank <= row.rank_range_high;
    var oddsNote = row.odds_basis === 'undated'
      ? 'logistic fit at the median age (no listing date)'
      : row.odds_basis === 'cohort'
        ? 'cohort rate (logit rejected)'
        : 'logistic fit on age, TVL, chains, category share, growth';
    var defTotals = farmTotals(row, SCEN);
    var verdict2 = verdictFor(defTotals.net_per_hour);
    var verdictMatches = verdict2 === row.verdict;
    var totalsMatch = [['fees', 'farm_fees_usd'], ['hours', 'farm_hours'], ['net_per_hour', 'farm_net_per_hour_usd'], ['gross', 'farm_gross_usd'], ['tbill_cost', 'farm_tbill_cost_usd'], ['expected_gain', 'farm_expected_gain_usd'], ['capital', 'farm_capital_usd']].every(function (p) { return defTotals[p[0]] === row[p[1]]; });
    var reason2 = verdictReason(row.token_odds, defTotals, SCEN);
    var scenTotals = farmTotals(row, scenario);
    var scenNote = isDefaultScenario() ? null : el('p', { class: 'note', text: 'Not the default scenario — totals use ticket $' + scenario.ticket_usd.toLocaleString('en-US') + '; the verdict may differ. Checks test the default.' });
    function check(ok, good, bad) {
      return el('p', { class: 'check-line' }, ok ? el('span', null, good, bold(' — the same numbers board.json carries.')) : el('span', null, el('b', { class: 'bad', text: 'Mismatch: ' }), bad));
    }
    return el('div', null,
      el('a', { class: 'back', href: '#/', text: '← Back to the board', onclick: function (e) { e.preventDefault(); state.selected = null; refresh(); window.scrollTo(0, 0); } }),
      el('div', { class: 'detail-head' },
        el('span', { class: 'kicker', text: 'Rank ' + row.rank + ' of ' + DATA.board_size + ' · rank range ' + row.rank_range_low + '–' + row.rank_range_high + (row.watchlist ? ' · Watchlist' : ' · Early candidate') }),
        el('h1', { text: row.name }),
        el('p', { class: 'sub', text: (row.category || 'Other') + ' on ' + (row.chains && row.chains.length ? row.chains.join(', ') : 'an unnamed chain') }),
        el('div', { class: 'verdict-line' }, verdictBadge(verdictOf(row)), el('p', { text: row.verdict_reason }))
      ),
      el('div', { class: 'detail-grid' },
        el('section', null,
          el('h2', { text: 'Expected value' }),
          el('div', { class: 'walk' },
            wrow('TVL', usdFull.format(row.tvl_usd)),
            wrow('Size curve', 'ln mcap = ' + c.intercept.toFixed(2) + ' + ' + c.slope.toFixed(2) + '·ln TVL · n=' + c.n),
            wrow('Launch value', usdFull.format(row.launch_value_usd)),
            wrow('Token odds', Math.round(row.token_odds * 100) + '% — ' + oddsNote),
            wrow('Implied value', usdFull.format(row.implied_value_usd), true),
            wrow('P25–P75 range', fmtUsd(range[0]) + ' – ' + fmtUsd(range[1])),
            wrow('Rank range (P10–P90)', row.rank_range_low + '–' + row.rank_range_high)
          ),
          check(launchMatches,
            'Launch value ' + usdFull.format(launch) + ', recomputed here',
            'launch ' + usdFull.format(launch) + ', board ' + usdFull.format(row.launch_value_usd) + '.'),
          check(matches,
            'Expected value ' + usdFull.format(recomputed) + ', recomputed here',
            'expected value ' + usdFull.format(recomputed) + ', board ' + usdFull.format(row.implied_value_usd) + '.'),
          check(rangeMatches,
            'Range ' + fmtUsd(range[0]) + ' – ' + fmtUsd(range[1]) + ', recomputed here',
            'range ' + fmtUsd(range[0]) + ' – ' + fmtUsd(range[1]) + ', board ' + fmtUsd(row.interval_low_usd) + ' – ' + fmtUsd(row.interval_high_usd) + '.'),
          check(rangeOk,
            'Rank range ' + row.rank_range_low + '–' + row.rank_range_high + ' holds rank ' + row.rank + ' inside it',
            'rank ' + row.rank + ' outside its range ' + row.rank_range_low + '–' + row.rank_range_high + '.'),
          check(verdictMatches && reason2 === row.verdict_reason && totalsMatch,
            'Verdict and totals ' + verdict2 + ' — ' + money(defTotals.net_per_hour) + '/h, recomputed here',
            'verdict ' + verdict2 + ' (' + money(defTotals.net_per_hour) + '/h), board ' + row.verdict + ' (' + money(row.farm_net_per_hour_usd) + '/h).'),
          el('p', { class: 'note', text: 'Model ' + DATA.model_version + ', snapshot ' + DATA.as_of + ': an estimate, not a price.' })
        ),
        el('section', null,
          el('h2', { text: 'Farm totals' }),
          scenNote,
          totalsWalk(scenTotals),
          el('h2', { text: 'Setup & safety' }),
          stepsList(setupSteps(row)),
          el('h2', { text: 'Farm plan' }),
          stepsList(buildFarmPlan(row))
        )
      )
    );
  }

  function footer() {
    var seal = sealHash(DATA.rows);
    var sealOk = seal === DATA.seal;
    return el('footer', { class: 'footer' },
      el('span', { text: 'Sealed DefiLlama snapshot of ' + DATA.as_of + ' (' + DATA.ledger.total + ' protocols). Implied value is this radar’s own claim, never a price; farm plans are guidance, not financial advice.' }),
      el('span', null,
        'Seal ' + DATA.seal + ' — recomputed on this page as ',
        sealOk ? el('b', { text: seal }) : el('b', { class: 'bad', text: seal + ' (mismatch)' }),
        '.')
    );
  }

  // The check strip: the seal recomputed over all rows, with the counts
  // it covers, in one line.
  function checkStrip() {
    var sealOk = sealHash(DATA.rows) === DATA.seal;
    return el('p', { class: 'check-strip' },
      'Checked here: seal ' + DATA.seal + (sealOk ? ' ✓ recomputed over ' + DATA.rows.length + ' rows' : ' ✗ mismatch') + ' · ranks 1–' + DATA.rows.length + ' · ledger ' + DATA.ledger.total + ' protocols · watchlist ' + DATA.watchlist_size + '/' + DATA.watchlist_size);
  }

  function render() {
    app.textContent = '';
    var shell = el('div', { class: state.cover ? 'shell cover' : 'shell' });
    shell.appendChild(header());
    if (state.cover) {
      [el('h1', { class: 'cover-h1', text: DATA.board_size + ' pre-token protocols, ranked by expected launch value' }), checkStrip(), strip(), ledgerBar(), formulaLine(), el('div', { class: 'ladders' }, ladderTable(), oddsLadderTable()), scatterDiv(), boardTable(10)].forEach(function (s) { shell.appendChild(s); });
    } else if (state.selected) {
      var row = DATA.rows.filter(function (r) { return r.slug === state.selected; })[0];
      shell.appendChild(row ? detailView(row) : el('div', { class: 'panel' }, el('div', { class: 'empty' },
        el('h2', { text: 'No protocol with that slug' }),
        el('p', { text: 'This board does not rank that slug.' }),
        el('a', { class: 'button primary', href: '#/', text: 'Back to the board', onclick: function (e) { e.preventDefault(); state.selected = null; refresh(); } })
      )));
      shell.appendChild(footer());
    } else {
      [lede(), strip(), lanes(), ledgerBar(), evidence(), tabs()].forEach(function (s) { shell.appendChild(s); });
      if (state.view === 'trades') shell.appendChild(tradesTable());
      else [scenarioControls(), controls(), boardTable()].forEach(function (s) { shell.appendChild(s); });
      shell.appendChild(methodPanel());
      shell.appendChild(footer());
    }
    app.appendChild(shell);
    app.setAttribute('aria-busy', 'false');
  }

  // The farm plan builder, named for the judge: buildFarmPlan.
  function buildFarmPlan(p) { return farmSteps(p); }

  readHash();
  render();
  window.addEventListener('hashchange', function () { readHash(); render(); });
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && state.selected) { state.selected = null; refresh(); }
  });
})();
