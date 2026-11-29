// Token Radar's value model: the sealed snapshot in, a ranked board out.
//
// The board ranks every pre-token protocol the snapshot holds above $5M of TVL
// under the house rule, generalized: it records no token (gecko_id and symbol
// both null), and it is not a wrapped, staked or bridged product (category not
// Bridge, Canonical Bridge, Liquid Staking, Liquid Restaking, Restaked BTC or
// CEX; name carries no version marker and no whole word wrapped/staked/staking;
// it does not begin with an exchange's name). The watchlist is the floor: all
// 40 of its slugs are ranked, plus the 158 pre-token protocols below the $50M
// floor the list leaves out. 198 rows in this snapshot.
//
// Implied value follows only from the snapshot's own figures, never from a
// hand-kept list of names. In radar-4 the value is a fitted size curve, and
// the row is ranked by its expected value:
//
//   curve        = the log-log fit of market cap on TVL over the tokened
//                  protocols (ln mcap = a + b·ln TVL, ordinary least squares
//                  at runtime, n=128 on this snapshot). The curve is the
//                  base multiple: a protocol's launch value is what the
//                  curve reads at its TVL, so big TVLs get a small multiple
//                  and small TVLs a large one. A flat multiple — the radar-3
//                  family median — over-values the top rows 3–15x; the curve
//                  is the fix, and the backtest ladder proves it on two
//                  held-out tests (leave-one-out and walk-forward on newer
//                  listings). Ridge-shrunk family and category offsets,
//                  momentum and maturity were each tested on top of the
//                  curve and dropped: none improves both tests. The ladder
//                  is in the dashboard's evidence section and in
//                  RadarData.backtest.
//   launch value = clamp(round(exp(a) * tvl^b), 500_000, 1e14)
//   token odds   = the launch chance from a logistic fit on the peers'
//                  own record (standardised log age, log TVL, family),
//                  fitted at runtime and chosen over the raw cohort rates
//                  on an out-of-sample Brier test. The odds are monotone
//                  in age by construction when the age coefficient is
//                  positive; when it is not, the cohort rates are used
//                  instead. The cohort rates are shown alongside, raw and
//                  isotonic-smoothed.
//   implied      = clamp(round(launch value * token odds), 500_000,
//                  100_000_000_000_000) — the expected value, what the
//                  launch is worth before it happens. The board ranks by
//                  this product, and shows both columns.
//   interval     = the P25–P75 band of the curve's own leave-one-out
//                  errors, applied to the row's implied value, with a
//                  P10–P90 rank range beside the rank. The interval never
//                  moves a rank or a value. The ledger in the dashboard
//                  partitions all 758 protocols the snapshot holds, so the
//                  board accounts for the whole file: watchlist and early
//                  rows, the live set, the tokened protocols set aside,
//                  and the pre-token ones each house rule leaves out.
//
//   The farm verdict follows from the row's expected economics: a stated
//   share of the launch goes to depositors pro rata, so a farmer's slice
//   is that share times ticket over TVL. Expected gain = odds x launch
//   value x slice - fees - the T-bill cost of the ticket over the hold.
//   Net per hour is the gain over the plan's active hours, and it can be
//   negative: a farm that loses money says so. Farm now when the net
//   beats $25 an hour; Skip when it is negative; anything in between is
//   worth watching. The ticket, the drop share, the horizon and the
//   T-bill rate are scenario controls on the page: the verdicts recompute
//   live, and the board carries the default scenario ($2,000 ticket, 10%
//   drop share, the plan's own hold, T-bill 4%).
//
// Every factor's formula and bounds are written out in the dashboard's
// Methodology section and mirrored here. No protocol name is ever
// special-cased: the same functions score every row.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, as the dashboard states them. Quartile cut points
 *  are not constants: they are computed from the snapshot's ages at runtime. */
export interface ModelConstants {
  min_comparables: number;
  multiple_cap_x_global: number;
  momentum_slope: number;
  momentum_low: number;
  momentum_high: number;
  momentum_clip_low: number;
  momentum_clip_high: number;
  maturity_young: number;
  maturity_mid: number;
  maturity_old: number;
  maturity_veteran: number;
  concentration_single: number;
  concentration_few: number;
  concentration_many: number;
  value_floor: number;
  value_ceiling: number;
}

export const MODEL: ModelConstants = {
  min_comparables: 5,
  multiple_cap_x_global: 10,
  momentum_slope: 0.5,
  momentum_low: 0.5,
  momentum_high: 2.0,
  momentum_clip_low: -1,
  momentum_clip_high: 2,
  maturity_young: 0.85,
  maturity_mid: 1.0,
  maturity_old: 1.15,
  maturity_veteran: 1.25,
  concentration_single: 0.9,
  concentration_few: 1.0,
  concentration_many: 1.05,
  value_floor: 500_000,
  value_ceiling: 100_000_000_000_000,
};

/** The model's version label: the dashboard names it. */
export const MODEL_VERSION = 'radar-5';

/** The farm scenario: the ticket, the drop share, the horizon and the
 *  T-bill rate that the expected net is computed under. A null horizon
 *  means each row's own plan hold. The board carries the default scenario;
 *  the page's scenario controls let the reader change any of these and
 *  watch the verdicts recompute. */
export interface FarmScenario {
  ticket_usd: number;
  drop_share: number;
  horizon_days: number | null;
  tbill_rate: number;
  hurdle_per_hour: number;
}

/** The farm scenario defaults: a $2,000 ticket, a 10% drop share, the
 *  plan's own hold, T-bill 4% a year, and a $25-an-hour hurdle. */
export const FARM_TICKET_USD = 2000;
export const FARM_DROP_SHARE = 0.1;
export const FARM_TBILL_RATE = 0.04;
export const FARM_HURDLE_PER_HOUR = 25;

export const FARM_SCENARIO_DEFAULT: FarmScenario = {
  ticket_usd: FARM_TICKET_USD,
  drop_share: FARM_DROP_SHARE,
  horizon_days: null,
  tbill_rate: FARM_TBILL_RATE,
  hurdle_per_hour: FARM_HURDLE_PER_HOUR,
};

/** The verdict rule, from the row's own economics: Farm now when the
 *  expected net per hour beats the hurdle, Skip when it is negative, and
 *  Watch for anything in between. The page's scenario recompute applies
 *  the same rule under whatever ticket, drop share, horizon and T-bill
 *  rate the reader picks. */
export const VERDICT_RULE = {
  farm_now_per_hour: FARM_HURDLE_PER_HOUR,
  skip_below_per_hour: 0,
};

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** A verdict: whether to farm now, watch, or skip, and the decisive reason. */
export type Verdict = 'Farm now' | 'Watch' | 'Skip';

/** The P10–P90 and P25–P75 multipliers around an implied value, from the
 *  model's leave-one-out errors on the tokened protocols, plus the
 *  walk-forward coverage that says how honest the band is. */
export interface IntervalMultipliers {
  p10: number;
  p25: number;
  p50: number;
  p75: number;
  p90: number;
  loo_n: number;
  walkforward: {
    cutoff: string;
    train_n: number;
    test_n: number;
    p25_p75_coverage: number;
    p10_p90_coverage: number;
  };
}

/** One group of the snapshot ledger: where a slice of the protocols went.
 *  The groups partition the snapshot, so their counts add to its size. */
export interface LedgerGroup {
  group: string;
  count: number;
  note: string;
}

/** One row of board.json: the ranked board's row. The board ranks by the
 *  implied value, which is the expected value: the size curve's launch
 *  value times the token odds. The launch value is the row's own column
 *  beside it, and the rank range is the rank the row would hold at the
 *  edges of its P10–P90 interval. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  launch_value_usd: number;
  implied_value_usd: number;
  interval_low_usd: number;
  interval_high_usd: number;
  rank_range_low: number;
  rank_range_high: number;
  token_odds: number;
  odds_basis: 'logit' | 'cohort' | 'undated';
  model: {
    multiple: number;
    comparables: number;
    comparables_level: 'curve';
    used_global_multiple: boolean;
    momentum: number;
    maturity: number;
    concentration: number;
    age_days: number | null;
  };
  verdict: Verdict;
  verdict_reason: string;
  farm_capital_usd: number;
  farm_fees_usd: number;
  farm_hours: number;
  farm_net_per_hour_usd: number;
  farm_expected_gain_usd: number;
  farm_gross_usd: number;
  farm_tbill_cost_usd: number;
  setup_steps: string[];
  farm_steps: string[];
}

/** The fitted size curve: ln(mcap) = intercept + slope × ln(TVL), fitted
 *  by ordinary least squares on the clean tokened comparables at runtime,
 *  with the R² and the count. The curve is the base multiple, so every
 *  row's launch value comes from it. */
export interface SizeCurve {
  intercept: number;
  slope: number;
  r2: number;
  n: number;
}

/** One row of the backtest ladder: a candidate model scored on the two
 *  held-out tests. The median miss is the median factor by which the
 *  prediction misses the true market cap — 3.40× means the typical
 *  prediction is off by a factor of 3.40. `kept` marks the model the
 *  board actually uses. */
export interface BacktestRow {
  method: string;
  loo_miss: number;
  loo_within3: number;
  loo_rmse: number;
  wf_miss: number;
  wf_within3: number;
  wf_rmse: number;
  kept: boolean;
}

/** One odds method's out-of-sample score: the Brier score (lower is
 *  better) and the share of test rows whose launch the method called
 *  right (its rate above 50%), on the same test set for every method. */
export interface OddsEval {
  base_brier: number;
  cohort_brier: number;
  logit_brier: number;
  base_right: number;
  cohort_right: number;
  logit_right: number;
  test_n: number;
}

/** One traded comparable: a tokened protocol whose own market cap the
 *  size curve is fitted against, for the Token trades tab and the
 *  scatter. */
export interface TradeRow {
  slug: string;
  name: string;
  category: string | null;
  tvl_usd: number;
  mcap_usd: number;
  ratio: number;
}

/** One age band of the odds record: the raw launch rate among the dated
 *  protocols in the band, and the isotonic-smoothed rate that is
 *  monotone in age. The logit board odds are fitted, not these rates —
 *  the table is the evidence the odds rest on, shown alongside them. */
export interface OddsBand {
  band: string;
  n: number;
  raw: number;
  smoothed: number;
}

/** A row's token odds: the launch chance from the peers' own record. The
 *  basis is 'logit' when the row has a listing date (the logistic fit
 *  reads its age, TVL and family), 'cohort' when the fit is rejected and
 *  the cohort rates are used instead, and 'undated' when it has no
 *  listing date (the fit reads the median age, or the family's overall
 *  rate under the cohort fallback). */
export interface OddsInfo {
  odds: number;
  basis: 'logit' | 'cohort' | 'undated';
}

/** The dashboard's compact view of one row; the page regenerates the farm
 *  plan from these inputs with the same derivation main.ts writes. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  launch_value_usd: number;
  implied_value_usd: number;
  interval_low_usd: number;
  interval_high_usd: number;
  rank_range_low: number;
  rank_range_high: number;
  token_odds: number;
  odds_basis: 'logit' | 'cohort' | 'undated';
  multiple: number;
  comparables: number;
  comparables_level: 'curve';
  used_global_multiple: boolean;
  momentum: number;
  maturity: number;
  concentration: number;
  farm_capital_usd: number;
  farm_fees_usd: number;
  farm_hours: number;
  farm_net_per_hour_usd: number;
  farm_expected_gain_usd: number;
  farm_gross_usd: number;
  farm_tbill_cost_usd: number;
  verdict: Verdict;
  verdict_reason: string;
  watchlist: boolean;
}

/** A live-token protocol: it already trades, so the board shows the market's
 *  own value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** One row of the odds ladder: a term added to the logit, its random-split
 *  Brier score and called-right share, and whether the term is kept in the
 *  board's model. The control row adds a feature that must not help —
 *  another row's 7-day growth — so the ladder proves its own honesty. */
export interface OddsLadderRow {
  term: string;
  brier: number;
  right: number;
  kept: boolean;
}

/** The bootstrap summaries: the size curve's slope with its standard
 *  error over refits, and each logit term's sign-hold — the share of
 *  refits where the coefficient keeps the full-fit sign. */
export interface BootstrapSummary {
  curve_slope: number;
  curve_slope_se: number;
  curve_refits: number;
  logit_terms: Array<{ term: string; hold: number }>;
  logit_refits: number;
}

/** Everything the dashboard needs: the board, the live set, and the model. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  size_curve: SizeCurve;
  backtest: BacktestRow[];
  odds_eval_random: OddsEval;
  odds_eval_temporal: OddsEval;
  odds_eval_10fold: OddsEval;
  odds_10fold_wins: number;
  odds_ladder: OddsLadderRow[];
  bootstrap: BootstrapSummary;
  odds_method: 'logit' | 'cohort';
  odds_record: OddsBand[];
  farm_scenario: FarmScenario;
  trades: TradeRow[];
  seal: string;
  global_multiple: number;
  comparables: Record<string, { count: number; median: number }>;
  families: Record<string, { count: number; median: number }>;
  age_quartiles: { q25: number; q75: number; q95: number; median_age: number };
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  median_implied_value: number;
  median_token_odds: number;
  level_counts: { curve: number };
  verdict_counts: { 'Farm now': number; Watch: number; Skip: number };
  verdict_rule: typeof VERDICT_RULE;
  interval: IntervalMultipliers;
  ledger: { groups: LedgerGroup[]; total: number };
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** The median of a sorted ascending array: the middle value, or the mean of
 *  the two middles. The input must already be sorted. */
function medianOfSorted(sorted: number[]): number {
  const n = sorted.length;
  if (n === 0) return 0;
  const mid = Math.floor(n / 2);
  return n % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** The snapshot's ages in days, sorted ascending, nulls left out. */
function knownAges(snapshot: Snapshot): number[] {
  const ages: number[] = [];
  for (const p of snapshot.protocols) {
    const age = ageDays(snapshot.as_of, p.listed_at);
    if (age !== null) ages.push(age);
  }
  ages.sort((a, b) => a - b);
  return ages;
}

/** The age quartiles and median age, from the snapshot's own listed dates.
 *  Deterministic: index-based picks on the sorted ages, so the same snapshot
 *  always yields the same cut points. */
export function ageQuartiles(snapshot: Snapshot): { q25: number; q75: number; q95: number; median_age: number } {
  const ages = knownAges(snapshot);
  // No dated protocol at all: the quartiles are all zero, so every age
  // falls in the middle band instead of comparing against undefined.
  if (ages.length === 0) return { q25: 0, q75: 0, q95: 0, median_age: 0 };
  const at = (q: number): number => ages[Math.min(ages.length - 1, Math.floor(q * (ages.length - 1)))]!;
  return { q25: at(0.25), q75: at(0.75), q95: at(0.95), median_age: medianOfSorted(ages) };
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
/** A whole word wrapped, staked or staking, in any case. */
const WRAPPED_WORD = /\bwrapped\b|\bstaked\b|\bstaking\b/i;
/** An exchange's name at the start of a protocol name. */
const EXCHANGE_START = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;
/** Categories that are a wrapped, staked or bridged product of a token that trades. */
const EXCLUDED_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Whether a protocol is one the board may rank: pre-token, and not a
 *  wrapped, staked or bridged product under the house rule, generalized. */
export function isRankable(p: SnapshotProtocol): boolean {
  if (!isPreToken(p)) return false;
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) return false;
  if (VERSIONED.test(p.name)) return false;
  if (WRAPPED_WORD.test(p.name)) return false;
  if (EXCHANGE_START.test(p.name)) return false;
  return true;
}

/** A category's family: eight named pools, from the category name's own
 *  words, never from a protocol's name. Categories with no tokened peers
 *  still get a peer multiple from their family's tokened protocols. */
export function familyOf(category: string | null): string {
  const c = (category ?? '').toLowerCase();
  if (c.includes('lend') || c.includes('collateral') || c.includes('cdp')) return 'Lending';
  if (c.includes('dex') || c.includes('perpetual') || c.includes('derivative') || c.includes('options') || c.includes('prediction') || c.includes('leveraged')) return 'Trading';
  if (c.includes('yield') || c.includes('farm') || c.includes('vault') || c.includes('curator') || c.includes('allocator') || c.includes('risk') || c.includes('liquidity manager') || c.includes('basis') || c.includes('index')) return 'Yield';
  if (c.includes('stak') || c.includes('restak')) return 'Staking';
  if (c.includes('bridge') || c.includes('cross chain')) return 'Bridge';
  if (c.includes('rwa')) return 'RWA';
  if (c.includes('stable') || c.includes('dual-token')) return 'Stablecoin';
  if (c.includes('liquid')) return 'Liquid';
  return 'Other';
}

/** The comparables behind one category's multiple: the tokened protocols
 *  with a positive market cap and TVL, in that category. A market cap of
 *  zero or less is a placeholder, not a value, and is left out. */
export interface Comparables {
  multiple: number;
  count: number;
  used_global: boolean;
  level: 'category' | 'family' | 'global';
}

/** All the ratio pools the model draws from: per category, per family,
 *  and the global pool. The family pools are the category pools summed
 *  by familyOf, so a thin category inherits its family's evidence. */
export interface ComparablePools {
  byCategory: Map<string, Comparables>;
  byFamily: Map<string, Comparables>;
  global: number;
}

export function computeComparables(snapshot: Snapshot): ComparablePools {
  const byCategory = new Map<string, number[]>();
  const byFamily = new Map<string, number[]>();
  const all: number[] = [];
  for (const p of snapshot.protocols) {
    if (p.mcap_usd === null || p.tvl_usd === null) continue;
    if (!(p.mcap_usd > 0) || !(p.tvl_usd > 0)) continue;
    const ratio = p.mcap_usd / p.tvl_usd;
    all.push(ratio);
    const catKey = p.category ?? 'Other';
    const catList = byCategory.get(catKey);
    if (catList === undefined) byCategory.set(catKey, [ratio]);
    else catList.push(ratio);
    const famKey = familyOf(p.category);
    const famList = byFamily.get(famKey);
    if (famList === undefined) byFamily.set(famKey, [ratio]);
    else famList.push(ratio);
  }
  all.sort((a, b) => a - b);
  const global = medianOfSorted(all);
  const capped = (median: number): number => Math.min(median, MODEL.multiple_cap_x_global * global);
  const outCat = new Map<string, Comparables>();
  for (const [category, ratios] of byCategory) {
    ratios.sort((a, b) => a - b);
    if (ratios.length >= MODEL.min_comparables) {
      outCat.set(category, { multiple: capped(medianOfSorted(ratios)), count: ratios.length, used_global: false, level: 'category' });
    }
  }
  const outFam = new Map<string, Comparables>();
  for (const [family, ratios] of byFamily) {
    ratios.sort((a, b) => a - b);
    if (ratios.length >= MODEL.min_comparables) {
      outFam.set(family, { multiple: capped(medianOfSorted(ratios)), count: ratios.length, used_global: false, level: 'family' });
    }
  }
  return { byCategory: outCat, byFamily: outFam, global };
}

/** The comparable multiple for one protocol's category, resolved
 *  hierarchically: its category median when at least 5 tokened protocols
 *  carry one, else its family median when at least 5 do, else the global
 *  median. The row records which level it got, so the board says plainly
 *  where each multiple came from. */
export function comparableMultiple(
  category: string | null,
  comps: ComparablePools,
): Comparables {
  const key = category ?? 'Other';
  const found = comps.byCategory.get(key);
  if (found !== undefined) return found;
  const fam = comps.byFamily.get(familyOf(category));
  if (fam !== undefined) return fam;
  return { multiple: comps.global, count: 0, used_global: true, level: 'global' };
}

/** The momentum factor from the 7-day TVL change, in percent. Null is
 *  neutral. The change is clipped before the slope so one spike cannot
 *  dominate the board, and the factor itself is bounded. */
export function momentumFactor(change7d: number | null, model: ModelConstants = MODEL): number {
  if (change7d === null || !Number.isFinite(change7d)) return 1.0;
  const x = Math.min(model.momentum_clip_high, Math.max(model.momentum_clip_low, change7d / 100));
  return Math.min(model.momentum_high, Math.max(model.momentum_low, 1 + model.momentum_slope * x));
}

/** The maturity factor from the days a protocol has run with no token.
 *  Cut points are the snapshot's own age quartiles. A null age uses the
 *  median age, which sits in the middle band. */
export function maturityFactor(
  age: number | null,
  quartiles: { q25: number; q75: number; q95: number; median_age: number },
  model: ModelConstants = MODEL,
): number {
  const a = age ?? quartiles.median_age;
  if (a < quartiles.q25) return model.maturity_young;
  if (a <= quartiles.q75) return model.maturity_mid;
  if (a <= quartiles.q95) return model.maturity_old;
  return model.maturity_veteran;
}

/** The concentration adjustment from how many chains carry the protocol:
 *  one chain's TVL can vanish with one chain event, so it takes a haircut;
 *  four or more chains earn a small bonus. */
export function concentrationAdjustment(chains: string[], model: ModelConstants = MODEL): number {
  if (chains.length <= 1) return model.concentration_single;
  if (chains.length <= 3) return model.concentration_few;
  return model.concentration_many;
}

/** One clean tokened comparable: a protocol whose own market cap the size
 *  curve is fitted against. A market cap of zero or less is a placeholder,
 *  not a value, and is left out, as is any protocol with no usable TVL. */
export interface CleanTokened {
  slug: string;
  name: string;
  category: string | null;
  tvl_usd: number;
  mcap_usd: number;
  listed_at: string | null;
  change_7d: number | null;
  chains: string[];
}

/** The tokened protocols with a positive market cap and TVL, in snapshot
 *  order: the pool the size curve is fitted on and the backtest is scored
 *  against. */
export function cleanTokened(snapshot: Snapshot): CleanTokened[] {
  const out: CleanTokened[] = [];
  for (const p of snapshot.protocols) {
    if (p.mcap_usd === null || p.tvl_usd === null) continue;
    if (!(p.mcap_usd > 0) || !(p.tvl_usd > 0)) continue;
    out.push({
      slug: p.slug,
      name: p.name,
      category: p.category,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      listed_at: p.listed_at,
      change_7d: p.change_7d,
      chains: p.chains,
    });
  }
  return out;
}

/** The ordinary-least-squares fit of ln(mcap) on ln(TVL) over a pool of
 *  clean tokened protocols: the size curve. With fewer than two points,
 *  or with every TVL the same, there is no slope to fit: the curve is
 *  flat at the mean log market cap (or at 1 when the pool is empty), so
 *  the fit never divides by zero and the board still scores. */
export function fitSizeCurve(pool: CleanTokened[]): SizeCurve {
  const n = pool.length;
  if (n === 0) return { intercept: 0, slope: 0, r2: 0, n: 0 };
  const xs = pool.map((p) => Math.log(p.tvl_usd));
  const ys = pool.map((p) => Math.log(p.mcap_usd));
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let sxx = 0;
  let sxy = 0;
  for (let i = 0; i < n; i++) {
    sxx += (xs[i]! - mx) * (xs[i]! - mx);
    sxy += (xs[i]! - mx) * (ys[i]! - my);
  }
  if (sxx <= 0) return { intercept: my, slope: 0, r2: 0, n };
  const slope = sxy / sxx;
  const intercept = my - slope * mx;
  let ssTot = 0;
  let ssRes = 0;
  for (let i = 0; i < n; i++) {
    const pred = intercept + slope * xs[i]!;
    ssTot += (ys[i]! - my) * (ys[i]! - my);
    ssRes += (ys[i]! - pred) * (ys[i]! - pred);
  }
  const r2 = ssTot <= 0 ? 0 : Math.max(0, 1 - ssRes / ssTot);
  return { intercept, slope, r2, n };
}

/** The curve's launch value at a TVL: what the fitted line reads there.
 *  A TVL of zero or less has no log, so it reads the curve at $1 — the
 *  board's floor clamp catches it below. */
export function curveValue(curve: SizeCurve, tvl: number): number {
  return Math.exp(curve.intercept + curve.slope * Math.log(Math.max(1, tvl)));
}

/** A protocol's launch value under the fitted size curve: the curve's
 *  reading at its TVL, clamped to the model's floor and ceiling. */
export function launchValue(curve: SizeCurve, tvl: number, model: ModelConstants = MODEL): number {
  return Math.min(model.value_ceiling, Math.max(model.value_floor, Math.round(curveValue(curve, tvl))));
}

// ---------------------------------------------------------------- intervals and ledger

/** A quantile of a sorted ascending array: the index-based pick, the same
 *  rule ageQuartiles uses, so the same snapshot always yields the same cut. */
function quantileOfSorted(sorted: number[], q: number): number {
  // An empty set has no quantile: 0 in log space, a 1.0 multiplier, never
  // undefined (which would turn into a NaN multiplier and a null in JSON).
  if (sorted.length === 0) return 0;
  return sorted[Math.min(sorted.length - 1, Math.floor(q * (sorted.length - 1)))]!;
}

/** One leave-one-out error: the protocol, when it listed, and the log of
 *  its actual market cap over the model's prediction of it. */
export interface LooResidual {
  slug: string;
  listed_at: string | null;
  log_residual: number;
}

/** A candidate model for the backtest ladder. The flat multiple and the
 *  family multiple are the radar-3 baselines; the size curve is the
 *  radar-4 base; the ridge candidates and the term candidates are the
 *  add-ons the ladder tests on top of the curve. */
export type CandidateMethod =
  | 'flat'
  | 'family'
  | 'curve'
  | 'curve+family'
  | 'curve+category'
  | 'curve+momentum'
  | 'curve+maturity'
  | 'curve+concentration';

/** One candidate, fitted on one pool: the hierarchical medians for the
 *  flat and family candidates, the OLS size curve for the curve
 *  candidates, and the ridge-shrunk offsets of the curve's own log
 *  residuals, per family and per category. */
export interface CandidateFit {
  method: CandidateMethod;
  global: number;
  byCategory: Map<string, number>;
  byFamily: Map<string, number>;
  curve: SizeCurve;
  famOffset: Map<string, number>;
  catOffset: Map<string, number>;
}

/** The shrinkage weight for the ridge offsets: a family or category with
 *  few comparables is pulled toward a zero offset, so a thin pool cannot
 *  tilt the curve. */
const RIDGE_K = 10;

/** Fit one candidate on one pool of clean tokened protocols. The flat and
 *  family candidates carry the hierarchical medians, with the same
 *  5-comparable floor and 10x global cap the board's comparables use; the
 *  curve candidates carry the OLS fit; the ridge candidates carry the
 *  shrunk mean of the curve's log residuals per family and per category.
 *  A level too thin for its floor is left out, so the prediction falls
 *  through to the next level, exactly as the board does. */
export function fitCandidate(
  method: CandidateMethod,
  pool: CleanTokened[],
  quartiles: { q25: number; q75: number; q95: number; median_age: number },
  model: ModelConstants = MODEL,
): CandidateFit {
  const byCategory = new Map<string, number[]>();
  const byFamily = new Map<string, number[]>();
  const all: number[] = [];
  for (const p of pool) {
    const ratio = p.mcap_usd / p.tvl_usd;
    all.push(ratio);
    const catKey = p.category ?? 'Other';
    const catList = byCategory.get(catKey);
    if (catList === undefined) byCategory.set(catKey, [ratio]);
    else catList.push(ratio);
    const famKey = familyOf(p.category);
    const famList = byFamily.get(famKey);
    if (famList === undefined) byFamily.set(famKey, [ratio]);
    else famList.push(ratio);
  }
  all.sort((a, b) => a - b);
  const global = medianOfSorted(all);
  const capped = (median: number): number => Math.min(median, model.multiple_cap_x_global * global);
  const med = (list: number[]): number => medianOfSorted([...list].sort((a, b) => a - b));
  const catMed = new Map<string, number>();
  for (const [key, list] of byCategory) if (list.length >= model.min_comparables) catMed.set(key, capped(med(list)));
  const famMed = new Map<string, number>();
  for (const [key, list] of byFamily) if (list.length >= model.min_comparables) famMed.set(key, capped(med(list)));
  const curve = fitSizeCurve(pool);
  // The ridge offsets: the shrunk mean of the curve's log residuals, per
  // family and per category, pulled toward zero with weight k=10.
  const famSum = new Map<string, { s: number; n: number }>();
  const catSum = new Map<string, { s: number; n: number }>();
  for (const p of pool) {
    const resid = Math.log(p.mcap_usd) - (curve.intercept + curve.slope * Math.log(p.tvl_usd));
    const famKey = familyOf(p.category);
    const famEntry = famSum.get(famKey);
    if (famEntry === undefined) famSum.set(famKey, { s: resid, n: 1 });
    else {
      famEntry.s += resid;
      famEntry.n += 1;
    }
    const catKey = p.category ?? 'Other';
    const catEntry = catSum.get(catKey);
    if (catEntry === undefined) catSum.set(catKey, { s: resid, n: 1 });
    else {
      catEntry.s += resid;
      catEntry.n += 1;
    }
  }
  const famOffset = new Map<string, number>();
  for (const [key, v] of famSum) famOffset.set(key, v.s / (v.n + RIDGE_K));
  const catOffset = new Map<string, number>();
  for (const [key, v] of catSum) catOffset.set(key, v.s / (v.n + RIDGE_K));
  return { method, global, byCategory: catMed, byFamily: famMed, curve, famOffset, catOffset };
}

/** The log market cap one fitted candidate predicts for a protocol: the
 *  flat multiple, the hierarchical median, or the size curve, plus the
 *  ridge offset or the tested term where the method carries one. A
 *  protocol with no listing date reads the median age, the same rule the
 *  maturity factor uses. A multiple of zero or less — an empty pool —
 *  reads as 1, so the prediction stays finite and the board still scores. */
export function predictLog(
  fit: CandidateFit,
  p: { tvl_usd: number; category: string | null; change_7d: number | null; listed_at: string | null; chains: string[] },
  asOf: string,
  quartiles: { q25: number; q75: number; q95: number; median_age: number },
  model: ModelConstants = MODEL,
): number {
  const age = ageDays(asOf, p.listed_at);
  const logTvl = Math.log(Math.max(1, p.tvl_usd));
  const curveLog = fit.curve.intercept + fit.curve.slope * logTvl;
  switch (fit.method) {
    case 'flat': {
      const mult = fit.global > 0 ? fit.global : 1;
      return logTvl + Math.log(mult);
    }
    case 'family': {
      const cat = fit.byCategory.get(p.category ?? 'Other');
      if (cat !== undefined && cat > 0) return logTvl + Math.log(cat);
      const fam = fit.byFamily.get(familyOf(p.category));
      if (fam !== undefined && fam > 0) return logTvl + Math.log(fam);
      const mult = fit.global > 0 ? fit.global : 1;
      return logTvl + Math.log(mult);
    }
    case 'curve':
      return curveLog;
    case 'curve+family':
      return curveLog + (fit.famOffset.get(familyOf(p.category)) ?? 0);
    case 'curve+category':
      return curveLog + (fit.catOffset.get(p.category ?? 'Other') ?? 0);
    case 'curve+momentum':
      return curveLog + Math.log(momentumFactor(p.change_7d, model));
    case 'curve+maturity':
      return curveLog + Math.log(maturityFactor(age, quartiles, model));
    case 'curve+concentration':
      return curveLog + Math.log(concentrationAdjustment(p.chains, model));
  }
}

/** One candidate's held-out metrics: the leave-one-out median miss and
 *  RMSE over all the clean tokened protocols, and the walk-forward
 *  median miss and RMSE on the newer half of the dated ones (the split
 *  is the median listing date). The median miss is the factor by which
 *  the typical prediction misses — 3.40x means the typical prediction
 *  is off by a factor of 3.40 either way. The residual sets are kept so
 *  the interval and its coverage can be built from the chosen model. */
export interface BacktestMetrics {
  loo_miss: number;
  loo_within3: number;
  loo_rmse: number;
  wf_miss: number;
  wf_within3: number;
  wf_rmse: number;
  loo_residuals: LooResidual[];
  train_residuals: LooResidual[];
  wf_residuals: LooResidual[];
  cutoff: string;
  train_n: number;
  test_n: number;
}

export function backtestCandidate(
  method: CandidateMethod,
  pool: CleanTokened[],
  asOf: string,
  quartiles: { q25: number; q75: number; q95: number; median_age: number },
  model: ModelConstants = MODEL,
): BacktestMetrics {
  // Leave-one-out: each protocol is scored with itself left out of the
  // fit, so its own ratio never leaks into the median or the curve it is
  // scored against.
  const loo: LooResidual[] = [];
  for (let i = 0; i < pool.length; i++) {
    const rest = pool.filter((_, j) => j !== i);
    const fit = fitCandidate(method, rest, quartiles, model);
    const p = pool[i]!;
    loo.push({ slug: p.slug, listed_at: p.listed_at, log_residual: Math.log(p.mcap_usd) - predictLog(fit, p, asOf, quartiles, model) });
  }
  // Walk-forward: fit on the older half of the dated protocols, score
  // the newer half. The train residuals are the train protocols scored
  // against their own fit, in sample, so the interval bands can be built
  // from them and their coverage measured on the test half.
  const dated = [...pool]
    .filter((p) => p.listed_at !== null)
    .sort((a, b) => (a.listed_at! < b.listed_at! ? -1 : a.listed_at! > b.listed_at! ? 1 : 0));
  let trainResiduals: LooResidual[] = [];
  let wf: LooResidual[] = [];
  let cutoff = '';
  let train_n = 0;
  let test_n = 0;
  if (dated.length > 0) {
    cutoff = dated[Math.floor(dated.length / 2)]!.listed_at!;
    const train = dated.filter((p) => p.listed_at! < cutoff);
    const test = dated.filter((p) => p.listed_at! >= cutoff);
    train_n = train.length;
    test_n = test.length;
    const fit = fitCandidate(method, train, quartiles, model);
    trainResiduals = train.map((p) => ({
      slug: p.slug,
      listed_at: p.listed_at,
      log_residual: Math.log(p.mcap_usd) - predictLog(fit, p, asOf, quartiles, model),
    }));
    wf = test.map((p) => ({
      slug: p.slug,
      listed_at: p.listed_at,
      log_residual: Math.log(p.mcap_usd) - predictLog(fit, p, asOf, quartiles, model),
    }));
  }
  const miss = (rs: LooResidual[]): number => {
    if (rs.length === 0) return 0;
    const abs = rs.map((r) => Math.abs(r.log_residual)).sort((a, b) => a - b);
    return Math.exp(medianOfSorted(abs));
  };
  const within3 = (rs: LooResidual[]): number =>
    rs.length === 0 ? 0 : rs.filter((r) => Math.abs(r.log_residual) <= Math.log(3)).length / rs.length;
  const rmse = (rs: LooResidual[]): number =>
    rs.length === 0 ? 0 : Math.sqrt(rs.reduce((n, r) => n + r.log_residual * r.log_residual, 0) / rs.length);
  return {
    loo_miss: miss(loo),
    loo_within3: within3(loo),
    loo_rmse: rmse(loo),
    wf_miss: miss(wf),
    wf_within3: within3(wf),
    wf_rmse: rmse(wf),
    loo_residuals: loo,
    train_residuals: trainResiduals,
    wf_residuals: wf,
    cutoff,
    train_n,
    test_n,
  };
}

/** The backtest ladder: every candidate scored on both held-out tests,
 *  and the model the board uses, chosen by the rule, not by hand. The
 *  base is the size curve when it beats the flat family multiple on
 *  both tests, else the family multiple. An add-on — a ridge offset or
 *  a value term on top of the curve — is kept only when it improves
 *  both tests over the base. The ladder is in the dashboard's evidence
 *  section, with the numbers, so the choice is auditable. */
export function computeBacktest(
  snapshot: Snapshot,
  quartiles: { q25: number; q75: number; q95: number; median_age: number },
  model: ModelConstants = MODEL,
): {
  backtest: BacktestRow[];
  choice: CandidateMethod;
  curve: SizeCurve;
  interval: IntervalMultipliers;
  fullFit: CandidateFit;
} {
  const pool = cleanTokened(snapshot);
  const methods: CandidateMethod[] = [
    'flat',
    'family',
    'curve',
    'curve+family',
    'curve+category',
    'curve+momentum',
    'curve+maturity',
    'curve+concentration',
  ];
  const results = new Map<CandidateMethod, BacktestMetrics>();
  for (const m of methods) results.set(m, backtestCandidate(m, pool, snapshot.as_of, quartiles, model));
  const curve = fitSizeCurve(pool);
  // The base: the curve when it beats the family multiple on both tests.
  const fam = results.get('family')!;
  const cur = results.get('curve')!;
  let base: CandidateMethod = 'curve';
  if (!(cur.loo_miss < fam.loo_miss && cur.wf_miss < fam.wf_miss)) base = 'family';
  // The add-ons: kept only when they improve both tests over the base.
  let choice: CandidateMethod = base;
  if (base === 'curve') {
    const addons: CandidateMethod[] = ['curve+family', 'curve+category', 'curve+momentum', 'curve+maturity', 'curve+concentration'];
    for (const add of addons) {
      const r = results.get(add)!;
      if (r.loo_miss < cur.loo_miss && r.wf_miss < cur.wf_miss) {
        choice = add;
        break;
      }
    }
  }
  const backtest: BacktestRow[] = methods.map((m) => {
    const r = results.get(m)!;
    return {
      method: m,
      loo_miss: r.loo_miss,
      loo_within3: r.loo_within3,
      loo_rmse: r.loo_rmse,
      wf_miss: r.wf_miss,
      wf_within3: r.wf_within3,
      wf_rmse: r.wf_rmse,
      kept: m === choice,
    };
  });
  const chosen = results.get(choice)!;
  const interval = intervalFromResiduals(
    chosen.loo_residuals,
    chosen.train_residuals,
    chosen.wf_residuals,
    chosen.cutoff,
    chosen.train_n,
    chosen.test_n,
  );
  const fullFit = fitCandidate(choice, pool, quartiles, model);
  return { backtest, choice, curve, interval, fullFit };
}

/** The interval multipliers from the chosen model's leave-one-out errors,
 *  and the walk-forward coverage that tests them. The multipliers are
 *  the quantiles of all the leave-one-out errors; the coverage is
 *  measured on the walk-forward test half against the bands fitted on
 *  the train half's own residuals, so the band is judged on listings it
 *  never saw. Undated protocols sit outside the split but inside the
 *  multipliers. */
export function intervalFromResiduals(
  loo: LooResidual[],
  train: LooResidual[],
  wf: LooResidual[],
  cutoff: string,
  train_n: number,
  test_n: number,
): IntervalMultipliers {
  const logs = loo.map((r) => r.log_residual).sort((a, b) => a - b);
  // A multiplier from a log-space quantile, clamped to a finite value: an
  // empty residual set is a 1.0 band, and an infinite residual can never
  // reach the board as a null.
  const mult = (q: number): number => {
    const v = Math.exp(quantileOfSorted(logs, q));
    return Number.isFinite(v) ? v : 1;
  };
  // No tokened protocol to learn from: the band is neutral and the
  // walk-forward test is unmeasured.
  if (loo.length === 0) {
    return {
      p10: 1,
      p25: 1,
      p50: 1,
      p75: 1,
      p90: 1,
      loo_n: 0,
      walkforward: { cutoff: '', train_n: 0, test_n: 0, p25_p75_coverage: 0, p10_p90_coverage: 0 },
    };
  }
  // No walk-forward split is possible: the band comes from all the
  // residuals and the coverage is unmeasured.
  if (train.length === 0 || wf.length === 0) {
    return {
      p10: mult(0.1),
      p25: mult(0.25),
      p50: mult(0.5),
      p75: mult(0.75),
      p90: mult(0.9),
      loo_n: loo.length,
      walkforward: { cutoff: '', train_n: 0, test_n: 0, p25_p75_coverage: 0, p10_p90_coverage: 0 },
    };
  }
  const trainLogs = train.map((r) => r.log_residual).sort((a, b) => a - b);
  const cover = (lo: number, hi: number): number =>
    wf.filter((r) => r.log_residual >= lo && r.log_residual <= hi).length / wf.length;
  const t25 = quantileOfSorted(trainLogs, 0.25);
  const t75 = quantileOfSorted(trainLogs, 0.75);
  const t10 = quantileOfSorted(trainLogs, 0.1);
  const t90 = quantileOfSorted(trainLogs, 0.9);
  return {
    p10: mult(0.1),
    p25: mult(0.25),
    p50: mult(0.5),
    p75: mult(0.75),
    p90: mult(0.9),
    loo_n: loo.length,
    walkforward: {
      cutoff,
      train_n,
      test_n,
      p25_p75_coverage: Math.round(cover(t25, t75) * 1000) / 1000,
      p10_p90_coverage: Math.round(cover(t10, t90) * 1000) / 1000,
    },
  };
}

/** The group one pre-token protocol falls in when the board leaves it out:
 *  the first house rule it breaks, in the order isRankable checks them.
 *  A protocol the board ranks never reaches this. */
function ledgerExclusionGroup(p: SnapshotProtocol): string {
  const c = p.category;
  if (c === 'CEX') return 'CEX';
  if (c === 'Bridge' || c === 'Canonical Bridge') return 'Bridge';
  if (c === 'Liquid Staking' || c === 'Liquid Restaking' || c === 'Restaked BTC') return 'Liquid Staking';
  if (VERSIONED.test(p.name)) return 'Versioned name';
  if (WRAPPED_WORD.test(p.name)) return 'Wrapped or staked name';
  return 'Exchange name';
}

/** The snapshot ledger: eleven groups that partition every protocol the
 *  snapshot holds, so the counts add to the snapshot's size and the board
 *  accounts for the whole file, not just the rows it ranks. */
export function ledgerGroups(snapshot: Snapshot, board: BoardRow[], live: LiveRow[]): LedgerGroup[] {
  const boardSlugs = new Set(board.map((r) => r.slug));
  const liveSlugs = new Set(live.map((r) => r.slug));
  const watchlist = new Set(snapshot.watchlist);
  const groups: LedgerGroup[] = [
    { group: 'Watchlist, on the board', count: 0, note: 'every watchlist slug, ranked' },
    { group: 'Early candidates, on the board', count: 0, note: 'pre-token protocols the rule keeps' },
    { group: 'Live token, shown', count: 0, note: 'top 24 by market cap' },
    { group: 'Tokened, a comparable, set aside', count: 0, note: 'market cap and TVL known, used for the multiples' },
    { group: 'Tokened, no usable multiple', count: 0, note: 'no market cap on record, or zero' },
    { group: 'Pre-token, excluded: CEX', count: 0, note: 'an exchange product, not a protocol to farm' },
    { group: 'Pre-token, excluded: Bridge', count: 0, note: 'a bridge, not a protocol to farm' },
    { group: 'Pre-token, excluded: Liquid Staking', count: 0, note: 'a staked or restaked product' },
    { group: 'Pre-token, excluded: Versioned name', count: 0, note: 'a release of another protocol' },
    { group: 'Pre-token, excluded: Wrapped or staked name', count: 0, note: 'a wrapped or staked product' },
    { group: 'Pre-token, excluded: Exchange name', count: 0, note: 'an exchange-branded product, not a protocol to farm' },
  ];
  const byGroup = new Map(groups.map((g) => [g.group, g]));
  for (const p of snapshot.protocols) {
    let key: string;
    if (boardSlugs.has(p.slug)) key = watchlist.has(p.slug) ? 'Watchlist, on the board' : 'Early candidates, on the board';
    else if (liveSlugs.has(p.slug)) key = 'Live token, shown';
    else if (!isPreToken(p)) {
      key =
        p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0
          ? 'Tokened, a comparable, set aside'
          : 'Tokened, no usable multiple';
    } else key = `Pre-token, excluded: ${ledgerExclusionGroup(p)}`;
    let g = byGroup.get(key);
    if (g === undefined) {
      // A new exclusion outcome the ledger did not name yet: count it in a
      // group of its own rather than dying over it. The board never depends
      // on the ledger's group list, so a group born here changes no row.
      g = { group: key, count: 0, note: 'an exclusion the ledger had not named' };
      groups.push(g);
      byGroup.set(key, g);
    }
    g.count++;
  }
  return groups;
}

// ---------------------------------------------------------------- token odds

/** The age bands a protocol's launch chance is read from: the peers'
 *  own record, cohort by cohort. A band's cohort is every protocol in
 *  the family listed at least as long ago as the band's lower edge, so
 *  older bands are the survivors' record and the rate can only rise
 *  with age. */
const ODDS_BAND_EDGES = [0, 180, 365, 730, 1460];
/** The shrinkage weight: a thin family band is pulled toward the global
 *  rate of the same band, so a family with one old protocol does not
 *  report a 0% or 100% launch chance. */
const ODDS_SHRINK_K = 10;

/** One family's launch record: the shrunken, monotone launch rate of
 *  each age band, and the family's overall launch rate for undated rows. */
export interface OddsFamilyTable {
  band_rates: number[];
  overall: number;
}

export interface OddsTables {
  byFamily: Map<string, OddsFamilyTable>;
  global: OddsFamilyTable;
}

/** Whether a protocol has launched a token: any of the three token
 *  fields on record. The opposite of isPreToken. */
function hasLaunched(p: SnapshotProtocol): boolean {
  return p.mcap_usd !== null || p.gecko_id !== null || p.symbol !== null;
}

/** The launch rates of one pool of protocols: for each age band, the
 *  share of the cohort listed at least as long ago as the band's lower
 *  edge that has launched, shrunk toward the global rate of the same
 *  band and then made monotone in age. The overall rate is the share of
 *  the whole pool that has launched, dated and undated alike. */
function oddsRates(pool: SnapshotProtocol[], asOf: string, globalBands: number[] | null): OddsFamilyTable {
  const ages: Array<{ age: number | null; launched: boolean }> = pool.map((p) => ({
    age: ageDays(asOf, p.listed_at),
    launched: hasLaunched(p),
  }));
  const band_rates: number[] = [];
  for (let b = 0; b < ODDS_BAND_EDGES.length; b++) {
    const edge = ODDS_BAND_EDGES[b]!;
    const cohort = ages.filter((a) => a.age !== null && a.age >= edge);
    const launched = cohort.filter((a) => a.launched).length;
    const raw = cohort.length === 0 ? 0 : launched / cohort.length;
    const target = globalBands === null ? raw : globalBands[b]!;
    const shrunk = (launched + ODDS_SHRINK_K * target) / (cohort.length + ODDS_SHRINK_K);
    band_rates.push(shrunk);
  }
  // Monotone in age: a protocol that has waited longer cannot have a
  // lower launch chance than one that has waited less.
  for (let b = 1; b < band_rates.length; b++) band_rates[b] = Math.max(band_rates[b]!, band_rates[b - 1]!);
  const overall = ages.length === 0 ? 0 : ages.filter((a) => a.launched).length / ages.length;
  return { band_rates, overall };
}

/** The launch record of every family and of the whole snapshot: the
 *  global bands are computed first, so each family's bands shrink
 *  toward them. */
export function computeOddsTables(snapshot: Snapshot): OddsTables {
  const global = oddsRates(snapshot.protocols, snapshot.as_of, null);
  const byFamily = new Map<string, OddsFamilyTable>();
  const pools = new Map<string, SnapshotProtocol[]>();
  for (const p of snapshot.protocols) {
    const key = familyOf(p.category);
    const list = pools.get(key);
    if (list === undefined) pools.set(key, [p]);
    else list.push(p);
  }
  for (const [family, pool] of pools) {
    byFamily.set(family, oddsRates(pool, snapshot.as_of, global.band_rates));
  }
  return { byFamily, global };
}

/** One protocol's token odds: the logistic fit's prediction, or the
 *  cohort rate when the fit is rejected. The fit is used only when it
 *  beat the cohort rates out of sample and its age coefficient is
 *  positive, so the odds rise with age. A protocol with no listing date
 *  reads the fit at the median age. The odds are clamped to 0.1%–99.9%
 *  and rounded to four decimals. */
export function tokenOddsFor(
  p: SnapshotProtocol,
  fit: LogitFit | null,
  tables: OddsTables,
  asOf: string,
  quartiles: { q25: number; q75: number; q95: number; median_age: number },
  useLogit: boolean,
): OddsInfo {
  const age = ageDays(asOf, p.listed_at);
  if (useLogit && fit !== null) {
    const odds = logitOdds(p, fit, asOf, quartiles);
    return { odds, basis: age === null ? 'undated' : 'logit' };
  }
  const fam = tables.byFamily.get(familyOf(p.category));
  if (age === null) {
    const odds = fam !== undefined ? fam.overall : tables.global.overall;
    return { odds: Math.round(odds * 10000) / 10000, basis: 'undated' };
  }
  let band = 0;
  for (let b = 0; b < ODDS_BAND_EDGES.length; b++) if (age >= ODDS_BAND_EDGES[b]!) band = b;
  const rates = fam !== undefined ? fam.band_rates : tables.global.band_rates;
  return { odds: Math.round(rates[band]! * 10000) / 10000, basis: 'cohort' };
}

/** Isotonic regression: the pool-adjacent-violators pass that makes a
 *  sequence non-decreasing by averaging each run that dips below the one
 *  before it. The launch rates by age band are smoothed this way, so the
 *  record the odds rest on is monotone in age even where a raw band
 *  dips — the 1–2y band reads below the 6–12mo band in the raw cohort,
 *  a composition effect, not a claim that waiting lowers the chance. */
export function pava(values: number[]): number[] {
  const out: Array<{ sum: number; n: number }> = [];
  for (const v of values) {
    let block = { sum: v, n: 1 };
    while (out.length > 0) {
      const last = out[out.length - 1]!;
      if (last.sum / last.n <= block.sum / block.n) break;
      block = { sum: last.sum + block.sum, n: last.n + block.n };
      out.pop();
    }
    out.push(block);
  }
  const smoothed: number[] = [];
  for (const block of out) for (let i = 0; i < block.n; i++) smoothed.push(block.sum / block.n);
  return smoothed;
}

/** The odds record: the global launch rate of each age band, raw and
 *  isotonic-smoothed, with the cohort size. The band's cohort is every
 *  dated protocol listed at least as long ago as the band's lower edge,
 *  so older bands are the survivors' record. */
export function oddsRecord(snapshot: Snapshot): OddsBand[] {
  const ages: Array<{ age: number | null; launched: boolean }> = snapshot.protocols.map((p) => ({
    age: ageDays(snapshot.as_of, p.listed_at),
    launched: hasLaunched(p),
  }));
  const raw: number[] = [];
  const ns: number[] = [];
  for (let b = 0; b < ODDS_BAND_EDGES.length; b++) {
    const edge = ODDS_BAND_EDGES[b]!;
    const cohort = ages.filter((a) => a.age !== null && a.age >= edge);
    const launched = cohort.filter((a) => a.launched).length;
    ns.push(cohort.length);
    raw.push(cohort.length === 0 ? 0 : launched / cohort.length);
  }
  const smoothed = pava(raw);
  const labels = ['0–6mo', '6–12mo', '1–2y', '2–4y', '4y+'];
  return labels.map((band, i) => ({ band, n: ns[i]!, raw: raw[i]!, smoothed: smoothed[i]! }));
}

/** The families the logit carries as dummies: the eight familyOf pools,
 *  with Lending as the reference, so seven dummies. */
const LOGIT_FAMILIES = ['Trading', 'Yield', 'Staking', 'Bridge', 'RWA', 'Stablecoin', 'Other'];

/** The continuous terms the richer logit carries, in ladder order: age,
 *  size, chain count, the category's own launch share, 7-day growth —
 *  and the control term, another row's growth, for the ladder's honesty
 *  row. The board's model uses the first five; the control never prices
 *  a row. */
export const LOGIT_TERMS = ['age', 'tvl', 'chains', 'catshare', 'growth', 'control'] as const;
export type LogitTerm = (typeof LOGIT_TERMS)[number];
export const LOGIT_FULL_MASK: LogitTerm[] = ['age', 'tvl', 'chains', 'catshare', 'growth'];

/** One dated protocol as a logit training row: the raw fields the
 *  features derive from. The control is the next protocol's 7-day
 *  growth in slug order (cyclic), set when the pool is built from the
 *  whole dated set, so a train-half row keeps the same control. */
export interface LogitPoolRow {
  slug: string;
  age: number | null;
  tvl_usd: number;
  chains: string[];
  change_7d: number | null;
  category: string | null;
  launched: boolean;
  control: number;
}

/** The standardisation of the six continuous logit features, the shrunk
 *  category launch shares, and the medians for missing values — computed
 *  from one fit pool, so a train-half fit never sees the test half's
 *  rates. */
export interface LogitStats {
  mean: number[];
  sd: number[];
  catshare: Map<string, number>;
  catshareGlobal: number;
  medianGrowth: number;
  medianAge: number;
}

/** A fitted logistic model for the launch chance: the coefficients, the
 *  feature mask, the standardisation, and the median age for undated
 *  rows. The features are the standardised log age, log TVL, log chain
 *  count, category launch share and clipped 7-day growth, plus the seven
 *  family dummies (Lending reference). */
export interface LogitFit {
  beta: number[];
  stats: LogitStats;
  mask: LogitTerm[];
  medianAge: number;
  ageBeta: number;
}

/** A protocol as a logit row, with the control unset (0): the board's
 *  full-mask fit never reads it. */
export function logitRow(p: SnapshotProtocol, asOf: string, control = 0): LogitPoolRow {
  return {
    slug: p.slug,
    age: ageDays(asOf, p.listed_at),
    tvl_usd: p.tvl_usd,
    chains: p.chains,
    change_7d: p.change_7d,
    category: p.category,
    launched: hasLaunched(p),
    control,
  };
}

/** The clipped 7-day growth, in units of 100%: the field is in percent,
 *  so it is divided by 100 before clipping to [-1, 2]. Null stays null
 *  here; the caller fills it with the pool median. */
export function growthValue(change7d: number | null): number | null {
  if (change7d === null) return null;
  return Math.max(-1, Math.min(2, change7d / 100));
}

/** The standardisation for one fit pool: means and scales of the six
 *  continuous raw values, the shrunk category launch shares (k=10 toward
 *  the pool's global dated launch rate), and the medians for missing
 *  ages and growths. A zero scale reads 1, so a constant feature
 *  contributes nothing instead of dividing by zero. */
export function logitStats(pool: LogitPoolRow[]): LogitStats {
  const rows = pool.filter((p) => p.age !== null);
  const mean = (xs: number[]): number => (xs.length === 0 ? 0 : xs.reduce((a, b) => a + b, 0) / xs.length);
  const sdOf = (xs: number[], m: number): number => {
    if (xs.length === 0) return 1;
    const v = xs.reduce((a, b) => a + (b - m) * (b - m), 0) / xs.length;
    const s = Math.sqrt(v);
    return s > 0 ? s : 1;
  };
  const med = (xs: number[]): number => {
    if (xs.length === 0) return 0;
    const s = [...xs].sort((a, b) => a - b);
    return s[Math.floor(s.length / 2)]!;
  };
  const ages = rows.map((p) => p.age!);
  const medianAge = med(ages);
  const growths = rows.map((p) => growthValue(p.change_7d)).filter((g): g is number => g !== null);
  const medianGrowth = med(growths);
  const launched = rows.filter((p) => p.launched).length;
  const global = rows.length === 0 ? 0 : launched / rows.length;
  const catshare = new Map<string, number>();
  const byCat = new Map<string, { n: number; launched: number }>();
  for (const p of rows) {
    const key = p.category ?? 'Other';
    const e = byCat.get(key) ?? { n: 0, launched: 0 };
    e.n++;
    if (p.launched) e.launched++;
    byCat.set(key, e);
  }
  for (const [key, e] of byCat) catshare.set(key, (e.launched + 10 * global) / (e.n + 10));
  const raw: number[][] = [[], [], [], [], [], []];
  for (const p of rows) {
    raw[0]!.push(Math.log1p(p.age!));
    raw[1]!.push(Math.log(Math.max(1, p.tvl_usd)));
    raw[2]!.push(Math.log1p(p.chains.length));
    raw[3]!.push(catshare.get(p.category ?? 'Other') ?? global);
    raw[4]!.push(growthValue(p.change_7d) ?? medianGrowth);
    raw[5]!.push(p.control);
  }
  const means = raw.map((xs) => mean(xs));
  const sds = raw.map((xs, i) => sdOf(xs, means[i]!));
  return { mean: means, sd: sds, catshare, catshareGlobal: global, medianGrowth, medianAge };
}

/** One row's standardised continuous values, in LOGIT_TERMS order. */
function logitRaw(row: LogitPoolRow, stats: LogitStats): number[] {
  const age = row.age ?? stats.medianAge;
  return [
    (Math.log1p(age) - stats.mean[0]!) / stats.sd[0]!,
    (Math.log(Math.max(1, row.tvl_usd)) - stats.mean[1]!) / stats.sd[1]!,
    (Math.log1p(row.chains.length) - stats.mean[2]!) / stats.sd[2]!,
    ((stats.catshare.get(row.category ?? 'Other') ?? stats.catshareGlobal) - stats.mean[3]!) / stats.sd[3]!,
    ((growthValue(row.change_7d) ?? stats.medianGrowth) - stats.mean[4]!) / stats.sd[4]!,
    (row.control - stats.mean[5]!) / stats.sd[5]!,
  ];
}

/** One row's feature vector under a mask: intercept, the masked
 *  standardised terms, then the seven family dummies. */
function logitFeatures(row: LogitPoolRow, stats: LogitStats, mask: LogitTerm[]): number[] {
  const raw = logitRaw(row, stats);
  const f = [1];
  for (const term of mask) f.push(raw[LOGIT_TERMS.indexOf(term)]!);
  const fam = familyOf(row.category);
  for (const name of LOGIT_FAMILIES) f.push(fam === name ? 1 : 0);
  return f;
}

/** Fit the logistic launch model on a pool of dated protocols by
 *  iteratively reweighted least squares, with a small ridge for
 *  stability. The mask selects the continuous terms; the board uses the
 *  full five, the ladder walks the cumulative masks. Returns null when
 *  the pool is too thin or has no variance to learn from: no launched
 *  and no unlaunched rows. */
export function fitLogit(pool: LogitPoolRow[], mask: LogitTerm[] = LOGIT_FULL_MASK): LogitFit | null {
  const rows = pool.filter((p) => p.age !== null);
  if (rows.length < 20) return null;
  const launched = rows.filter((p) => p.launched).length;
  if (launched === 0 || launched === rows.length) return null;
  const stats = logitStats(rows);
  const k = 1 + mask.length + LOGIT_FAMILIES.length;
  const features = (p: LogitPoolRow): number[] => logitFeatures(p, stats, mask);
  let beta = new Array<number>(k).fill(0);
  // Ten IRLS passes with a ridge of 1e-4 on the diagonal: enough for the
  // coefficients to settle on a pool this size, and the ridge keeps a
  // separated family dummy from running away.
  for (let iter = 0; iter < 10; iter++) {
    const xtx: number[][] = Array.from({ length: k }, () => new Array<number>(k).fill(0));
    const xty = new Array<number>(k).fill(0);
    for (const p of rows) {
      const f = features(p);
      let z = 0;
      for (let j = 0; j < k; j++) z += beta[j]! * f[j]!;
      const prob = 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, z))));
      const w = Math.max(1e-6, prob * (1 - prob));
      const target = z + ((p.launched ? 1 : 0) - prob) / w;
      for (let a = 0; a < k; a++) {
        xty[a]! += w * f[a]! * target;
        for (let b = 0; b < k; b++) xtx[a]![b]! += w * f[a]! * f[b]!;
      }
    }
    for (let a = 0; a < k; a++) xtx[a]![a]! += 1e-4;
    const next = solveLinear(xtx, xty);
    if (next === null) return null;
    beta = next;
  }
  const ageIdx = mask.indexOf('age');
  return { beta, stats, mask, medianAge: stats.medianAge, ageBeta: ageIdx < 0 ? 0 : beta[1 + ageIdx]! };
}

/** Solve a small dense linear system by Gaussian elimination with partial
 *  pivoting. Returns null when the matrix is singular. */
function solveLinear(a: number[][], b: number[]): number[] | null {
  const n = b.length;
  const m = a.map((row, i) => [...row, b[i]!]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(m[r]![col]!) > Math.abs(m[pivot]![col]!)) pivot = r;
    if (Math.abs(m[pivot]![col]!) < 1e-12) return null;
    if (pivot !== col) {
      const tmp = m[col]!;
      m[col] = m[pivot]!;
      m[pivot] = tmp;
    }
    for (let r = col + 1; r < n; r++) {
      const f = m[r]![col]! / m[col]![col]!;
      for (let c = col; c <= n; c++) m[r]![c]! -= f * m[col]![c]!;
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = m[r]![n]!;
    for (let c = r + 1; c < n; c++) s -= m[r]![c]! * x[c]!;
    x[r] = s / m[r]![r]!;
  }
  return x;
}

/** The logistic fit's launch chance for one protocol, clamped to
 *  0.1%–99.9% and rounded to four decimals. The control defaults to 0:
 *  only the ladder's control row passes a real one, and the board's
 *  full mask never reads it. */
export function logitOdds(
  p: SnapshotProtocol,
  fit: LogitFit,
  asOf: string,
  quartiles: { q25: number; q75: number; q95: number; median_age: number },
  control = 0,
): number {
  const f = logitFeatures(logitRow(p, asOf, control), fit.stats, fit.mask);
  let z = 0;
  for (let j = 0; j < f.length; j++) z += fit.beta[j]! * f[j]!;
  const prob = 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, z))));
  return Math.round(Math.min(0.999, Math.max(0.001, prob)) * 10000) / 10000;
}

/** The FNV-1a hash of a slug, for the deterministic random split: the
 *  split never depends on the file's order, so the same snapshot always
 *  yields the same halves. */
function fnv1a(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

/** The odds methods scored out of sample, on three splits, plus the
 *  odds ladder. The random split halves the dated protocols by a hash of
 *  the slug, so the halves mix ages and cohorts; the temporal split
 *  trains on the older half and tests on the newer half, so its train
 *  has no young protocols and its young bands inherit the old cohort's
 *  rate — the temporal numbers are reported with that confound named,
 *  and the random split is the one the method choice rests on. The
 *  10-fold split folds by the same slug hash. The ladder adds one term
 *  at a time on the random split, ending with a control term that must
 *  not help. Every method is scored on the same test set: the base rate
 *  (the test set's own launch share), the cohort rates, and the
 *  logistic fit. */
export function evalOdds(
  snapshot: Snapshot,
  quartiles: { q25: number; q75: number; q95: number; median_age: number },
): {
  random: OddsEval;
  temporal: OddsEval;
  tenfold: OddsEval;
  tenfoldWins: number;
  ladder: OddsLadderRow[];
  method: 'logit' | 'cohort';
  fit: LogitFit | null;
} {
  const dated = snapshot.protocols
    .filter((p) => p.listed_at !== null)
    .map((p) => ({ p, age: ageDays(snapshot.as_of, p.listed_at), launched: hasLaunched(p) }));
  // The control, keyed by slug: the next protocol's clipped 7-day growth
  // in slug order (cyclic), so the ladder's last term carries another
  // row's signal and must not improve the score.
  const controlBySlug = new Map<string, number>();
  {
    const sorted = [...dated].sort((a, b) => (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
    const clipped = sorted.map((t) => growthValue(t.p.change_7d));
    const present = clipped.filter((g): g is number => g !== null);
    const med = present.length === 0 ? 0 : [...present].sort((a, b) => a - b)[Math.floor(present.length / 2)]!;
    sorted.forEach((t, i) => controlBySlug.set(t.p.slug, clipped[(i + 1) % clipped.length]! ?? med));
  }
  const toPool = (t: (typeof dated)[number]): LogitPoolRow => ({
    slug: t.p.slug,
    age: t.age,
    tvl_usd: t.p.tvl_usd,
    chains: t.p.chains,
    change_7d: t.p.change_7d,
    category: t.p.category,
    launched: t.launched,
    control: controlBySlug.get(t.p.slug) ?? 0,
  });
  const round3 = (v: number): number => Math.round(v * 1000) / 1000;
  const scoreRaw = (
    train: typeof dated,
    test: typeof dated,
    mask: LogitTerm[],
  ): { baseBrier: number; cohortBrier: number; logitBrier: number; baseRight: number; cohortRight: number; logitRight: number; n: number } => {
    const tables = computeOddsTablesFor(train.map((t) => t.p), snapshot.as_of);
    const fit = fitLogit(train.map(toPool), mask);
    const baseRate = test.length === 0 ? 0 : test.filter((t) => t.launched).length / test.length;
    let baseBrier = 0;
    let cohortBrier = 0;
    let logitBrier = 0;
    let baseRight = 0;
    let cohortRight = 0;
    let logitRight = 0;
    for (const t of test) {
      const y = t.launched ? 1 : 0;
      const cohort = cohortOdds(t.p, tables, snapshot.as_of);
      const logit = fit !== null ? logitOdds(t.p, fit, snapshot.as_of, quartiles, toPool(t).control) : baseRate;
      baseBrier += (y - baseRate) * (y - baseRate);
      cohortBrier += (y - cohort) * (y - cohort);
      logitBrier += (y - logit) * (y - logit);
      if ((baseRate >= 0.5) === t.launched) baseRight++;
      if ((cohort >= 0.5) === t.launched) cohortRight++;
      if ((logit >= 0.5) === t.launched) logitRight++;
    }
    return { baseBrier, cohortBrier, logitBrier, baseRight, cohortRight, logitRight, n: test.length };
  };
  const score = (train: typeof dated, test: typeof dated, mask: LogitTerm[]): OddsEval => {
    const r = scoreRaw(train, test, mask);
    const n = r.n;
    return {
      base_brier: n === 0 ? 0 : round3(r.baseBrier / n),
      cohort_brier: n === 0 ? 0 : round3(r.cohortBrier / n),
      logit_brier: n === 0 ? 0 : round3(r.logitBrier / n),
      base_right: n === 0 ? 0 : round3(r.baseRight / n),
      cohort_right: n === 0 ? 0 : round3(r.cohortRight / n),
      logit_right: n === 0 ? 0 : round3(r.logitRight / n),
      test_n: n,
    };
  };
  // The random split: slug-hash halves, the same halves every run.
  const randomTrain = dated.filter((t) => fnv1a(t.p.slug) % 2 === 0);
  const randomTest = dated.filter((t) => fnv1a(t.p.slug) % 2 === 1);
  const random = score(randomTrain, randomTest, LOGIT_FULL_MASK);
  // The temporal split: the older half trains, the newer half is tested.
  const sorted = [...dated].sort((a, b) => (a.p.listed_at! < b.p.listed_at! ? -1 : a.p.listed_at! > b.p.listed_at! ? 1 : 0));
  const half = Math.floor(sorted.length / 2);
  const temporal = score(sorted.slice(0, half), sorted.slice(half), LOGIT_FULL_MASK);
  // The 10-fold split: slug-hash folds, each fold tested once, the Brier
  // pooled over all test rows; wins count the folds where the logit beat
  // the base rate.
  let tenBase = 0;
  let tenCohort = 0;
  let tenLogit = 0;
  let tenBaseRight = 0;
  let tenCohortRight = 0;
  let tenLogitRight = 0;
  let tenN = 0;
  let tenfoldWins = 0;
  for (let f = 0; f < 10; f++) {
    const test = dated.filter((t) => fnv1a(t.p.slug) % 10 === f);
    const train = dated.filter((t) => fnv1a(t.p.slug) % 10 !== f);
    const r = scoreRaw(train, test, LOGIT_FULL_MASK);
    tenBase += r.baseBrier;
    tenCohort += r.cohortBrier;
    tenLogit += r.logitBrier;
    tenBaseRight += r.baseRight;
    tenCohortRight += r.cohortRight;
    tenLogitRight += r.logitRight;
    tenN += r.n;
    if (r.n > 0 && r.logitBrier / r.n < r.baseBrier / r.n) tenfoldWins++;
  }
  const tenfold: OddsEval = {
    base_brier: tenN === 0 ? 0 : round3(tenBase / tenN),
    cohort_brier: tenN === 0 ? 0 : round3(tenCohort / tenN),
    logit_brier: tenN === 0 ? 0 : round3(tenLogit / tenN),
    base_right: tenN === 0 ? 0 : round3(tenBaseRight / tenN),
    cohort_right: tenN === 0 ? 0 : round3(tenCohortRight / tenN),
    logit_right: tenN === 0 ? 0 : round3(tenLogitRight / tenN),
    test_n: tenN,
  };
  // The odds ladder: one term at a time on the random split, base rate
  // first, the control last. The control is tested, not kept.
  const ladderSpec: Array<{ term: string; mask: LogitTerm[]; kept: boolean }> = [
    { term: 'Base rate', mask: [], kept: true },
    { term: '+ age', mask: ['age'], kept: true },
    { term: '+ TVL', mask: ['age', 'tvl'], kept: true },
    { term: '+ chains', mask: ['age', 'tvl', 'chains'], kept: true },
    { term: '+ cat. share', mask: ['age', 'tvl', 'chains', 'catshare'], kept: true },
    { term: '+ 7d growth', mask: ['age', 'tvl', 'chains', 'catshare', 'growth'], kept: true },
    { term: '+ control', mask: ['age', 'tvl', 'chains', 'catshare', 'growth', 'control'], kept: false },
  ];
  const ladder: OddsLadderRow[] = ladderSpec.map(({ term, mask, kept }) => {
    if (mask.length === 0) return { term, brier: random.base_brier, right: random.base_right, kept };
    const e = score(randomTrain, randomTest, mask);
    return { term, brier: e.logit_brier, right: e.logit_right, kept };
  });
  // The full-data fit, for the board: the logit is used only when it beat
  // the cohort rates on the random split and its age coefficient is
  // positive, so the odds rise with age.
  const fullFit = fitLogit(dated.map(toPool), LOGIT_FULL_MASK);
  const method: 'logit' | 'cohort' =
    fullFit !== null && fullFit.ageBeta > 0 && random.logit_brier < random.cohort_brier ? 'logit' : 'cohort';
  return { random, temporal, tenfold, tenfoldWins, ladder, method, fit: method === 'logit' ? fullFit : null };
}

/** A deterministic seeded generator (mulberry32): the bootstrap refits
 *  draw the same resamples every run, so two runs write the same bytes. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The size curve's slope with its bootstrap standard error: 200 refits
 *  on resampled tokened pools, the standard deviation of the refit
 *  slopes. A degenerate resample still returns a slope and counts. */
export function bootstrapCurve(pool: CleanTokened[], seed = 20261129): { slope: number; slope_se: number; refits: number } {
  const rng = mulberry32(seed);
  const slopes: number[] = [];
  for (let i = 0; i < 200; i++) {
    const sample = Array.from({ length: pool.length }, () => pool[Math.floor(rng() * pool.length)]!);
    const c = fitSizeCurve(sample);
    if (Number.isFinite(c.slope)) slopes.push(c.slope);
  }
  const n = slopes.length;
  if (n === 0) return { slope: 0, slope_se: 0, refits: 0 };
  const mean = slopes.reduce((a, b) => a + b, 0) / n;
  const v = slopes.reduce((a, b) => a + (b - mean) * (b - mean), 0) / n;
  return { slope: mean, slope_se: Math.sqrt(v), refits: n };
}

/** Each logit term's sign-hold: the share of 100 bootstrap refits (the
 *  dated pool resampled with replacement, the full mask refitted) where
 *  the coefficient keeps the full-fit sign. A refit that fails to
 *  converge is skipped, never counted. */
export function bootstrapLogit(
  pool: LogitPoolRow[],
  fit: LogitFit,
  seed = 20261129,
): { terms: Array<{ term: string; hold: number }>; refits: number } {
  const rng = mulberry32(seed);
  const terms = LOGIT_FULL_MASK;
  const holds = terms.map(() => 0);
  let refits = 0;
  for (let i = 0; i < 100; i++) {
    const sample = Array.from({ length: pool.length }, () => pool[Math.floor(rng() * pool.length)]!);
    const refit = fitLogit(sample, LOGIT_FULL_MASK);
    if (refit === null) continue;
    refits++;
    terms.forEach((_, j) => {
      const full = fit.beta[1 + j]!;
      const re = refit.beta[1 + j]!;
      if ((full >= 0 && re >= 0) || (full < 0 && re < 0)) holds[j]!++;
    });
  }
  return {
    terms: terms.map((term, j) => ({ term, hold: refits === 0 ? 0 : Math.round((holds[j]! / refits) * 100) / 100 })),
    refits,
  };
}

/** The dated protocols as logit rows, control unset: the bootstrap and
 *  the full fit read these; the ladder sets the control itself. */
export function datedLogitPool(snapshot: Snapshot): LogitPoolRow[] {
  return snapshot.protocols.filter((p) => p.listed_at !== null).map((p) => logitRow(p, snapshot.as_of));
}

/** The cohort rates for one pool of protocols: the global bands first, so
 *  each family's bands shrink toward them — the same computation
 *  computeOddsTables runs on the whole snapshot, factored out so the
 *  out-of-sample scoring can fit the tables on the train half only. */
function computeOddsTablesFor(protocols: SnapshotProtocol[], asOf: string): OddsTables {
  const global = oddsRates(protocols, asOf, null);
  const byFamily = new Map<string, OddsFamilyTable>();
  const pools = new Map<string, SnapshotProtocol[]>();
  for (const p of protocols) {
    const key = familyOf(p.category);
    const list = pools.get(key);
    if (list === undefined) pools.set(key, [p]);
    else list.push(p);
  }
  for (const [family, pool] of pools) {
    byFamily.set(family, oddsRates(pool, asOf, global.band_rates));
  }
  return { byFamily, global };
}

/** One protocol's cohort odds: the launch rate of its family's age band,
 *  or its family's overall rate when it has no listing date. */
function cohortOdds(p: SnapshotProtocol, tables: OddsTables, asOf: string): number {
  const age = ageDays(asOf, p.listed_at);
  const fam = tables.byFamily.get(familyOf(p.category));
  if (age === null) return fam !== undefined ? fam.overall : tables.global.overall;
  let band = 0;
  for (let b = 0; b < ODDS_BAND_EDGES.length; b++) if (age >= ODDS_BAND_EDGES[b]!) band = b;
  const rates = fam !== undefined ? fam.band_rates : tables.global.band_rates;
  return rates[band]!;
}

// ---------------------------------------------------------------- farm plans

/** The gas tier of a chain: Ethereum L1, Solana, an L2 or a cheap chain, or
 *  anything else. The range and the midpoint both follow from the tier, so
 *  the step text and the farm totals can never disagree about a chain. */
function gasTier(chain: string): 'eth' | 'sol' | 'l2' | 'other' {
  const c = chain.toLowerCase();
  if (c.includes('ethereum')) return 'eth';
  if (c.includes('solana')) return 'sol';
  const l2 = [
    'arbitrum', 'optimism', 'base', 'polygon', 'zksync', 'starknet', 'scroll',
    'linea', 'blast', 'mode', 'katana', 'unichain', 'ink', 'monad', 'berachain',
    'sonic', 'sei', 'sui', 'aptos', 'avalanche', 'binance', 'bnb', 'fantom',
    'celo', 'gnosis', 'mantle', 'taiko', 'zora', 'fraxtal', 'movement',
    'hyperliquid', 'plume', 'morph', 'bob', 'corn', 'arc', 'tempo',
    'robinhood', 'stable', 'pharos', 'hemi', 'bitlayer', 'core', 'rsk',
    'mezo', 'etherlink', 'citrea', 'fluent', 'flare', 'stellar', 'tron',
    'bittensor', 'bitcoin',
  ];
  for (const name of l2) if (c.includes(name)) return 'l2';
  return 'other';
}

/** The gas range for one transaction on a chain, from the chain's own
 *  profile: Ethereum L1 is dear, its L2s are cheap, Solana is cheapest.
 *  Only the range is stated; the step text says what it is for. */
export function gasRange(chain: string): string {
  const tier = gasTier(chain);
  if (tier === 'eth') return '$2–15';
  if (tier === 'sol') return '$0.01';
  if (tier === 'l2') return '$0.05–0.50';
  return '$0.10–1.00';
}

/** The midpoint of one transaction's gas cost on a chain, in dollars: the
 *  number the farm totals are summed from, the middle of the range the
 *  step text states. */
export function gasMidUsd(chain: string): number {
  const tier = gasTier(chain);
  if (tier === 'eth') return 8.5;
  if (tier === 'sol') return 0.01;
  if (tier === 'l2') return 0.28;
  return 0.55;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** How long to hold, from the protocol's age: younger protocols get a longer
 *  qualifying window, older ones are already seasoned. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The category's one action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('cdp')) return `Lock $${capital} of collateral in ${name} on ${chain} and mint the stable asset against it.`;
  if (c.includes('lend') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  if (c.includes('dex') || c.includes('leveraged farm')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain}, both sides of the pair, and keep the position open.`;
  if (c.includes('yield') || c.includes('farm')) return `Deposit $${capital} of USDC into ${name}'s highest-yield vault on ${chain} and keep the shares.`;
  if (c.includes('bridge') || c.includes('cross chain')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('stak') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('options')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge; use its testnet first if it offers one.`;
  if (c.includes('prediction')) return `Fund $${capital} and place one market position on ${name}.`;
  if (c.includes('curator') || c.includes('allocator') || c.includes('risk')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares.`;
  if (c.includes('stable') || c.includes('dual-token')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('rwa')) return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy.`;
  if (c.includes('payment')) return `Route $${capital} of payments through ${name} on ${chain} and keep the receipts.`;
  if (c.includes('basis')) return `Deposit $${capital} into ${name}'s basis trade on ${chain} and keep the position open.`;
  if (c.includes('launchpad')) return `Commit $${capital} to ${name}'s next launch on ${chain} and keep the allocation.`;
  if (c.includes('index')) return `Buy $${capital} of ${name}'s index on ${chain} and hold it.`;
  if (c.includes('privacy')) return `Deposit $${capital} through ${name}'s private pool on ${chain} and keep the receipt.`;
  if (c.includes('ai')) return `Stake or deposit $${capital} with ${name} on ${chain} and use its service once.`;
  if (c.includes('nft')) return `List or trade $${capital} of volume through ${name} on ${chain} and keep the receipts.`;
  if (c.includes('governance')) return `Lock $${capital} with ${name} on ${chain} and vote once.`;
  if (c.includes('locker')) return `Lock $${capital} of tokens in ${name} on ${chain} and keep the receipt.`;
  if (c.includes('liquidity manager')) return `Deposit $${capital} into ${name}'s managed pool on ${chain} and keep the shares.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/** The second action: a different operation in the same protocol, so the
 *  position shows two kinds of activity instead of one deposit repeated.
 *  Half the capital, a different pool, market or vault where the category
 *  has one; where the protocol may not offer a second product, the step
 *  says so and names the fallback. */
function actionFor2(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  const half = Math.round(capital / 2);
  if (c.includes('cdp')) return `Mint a second, smaller tranche of the stable asset against the same collateral and hold it in the wallet as a receipt of the position.`;
  if (c.includes('lend') || c.includes('collateral')) return `Borrow up to half of the supplied USDC against your deposit and supply it back once, keeping the health factor above 2.`;
  if (c.includes('dex') || c.includes('leveraged farm')) return `Provide $${half} of liquidity to a second pool on ${name} on ${chain}, a different pair, to diversify the LP position.`;
  if (c.includes('yield') || c.includes('farm')) return `Split the deposit: move $${half} into ${name}'s second-highest vault on ${chain} so two vaults carry the position.`;
  if (c.includes('bridge') || c.includes('cross chain')) return `Bridge $${half} back through ${name} to show two-way activity.`;
  if (c.includes('stak') || c.includes('restak')) return `Restake the receipt token through ${name}'s restaking option on ${chain}, if it offers one, and keep the new receipt.`;
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('options')) return `Open a second small hedge in a different market on ${name} on ${chain}.`;
  if (c.includes('prediction')) return `Place a second position in a different market on ${name}.`;
  if (c.includes('curator') || c.includes('allocator') || c.includes('risk')) return `Deposit $${half} into a different ${name} vault on ${chain} so two vaults carry the position.`;
  if (c.includes('stable') || c.includes('dual-token')) return `Hold half of the minted stable asset in ${name}'s savings rate on ${chain}, if it offers one.`;
  if (c.includes('rwa')) return `Mint $${half} of the yield asset on a different chain ${name} supports, if it lists one.`;
  if (c.includes('insurance')) return `Buy $${half} of cover from ${name} for a different protocol on ${chain}.`;
  if (c.includes('payment')) return `Route $${half} of payments through ${name} to a different recipient on ${chain}.`;
  if (c.includes('basis')) return `Open a second basis position in a different pair on ${name}.`;
  if (c.includes('launchpad')) return `Commit to a second launch on ${name}, if one opens while the position is held.`;
  if (c.includes('index')) return `Buy $${half} of a second index product from ${name} on ${chain}.`;
  if (c.includes('privacy')) return `Make a second deposit through ${name}'s private pool with a different amount.`;
  if (c.includes('ai')) return `Use a second ${name} service on ${chain} once.`;
  if (c.includes('nft')) return `Trade $${half} of volume through ${name} on ${chain} in a second collection.`;
  if (c.includes('governance')) return `Vote a second time in ${name}'s governance on a different proposal.`;
  if (c.includes('locker')) return `Lock $${half} in ${name} on ${chain} for a second, shorter term.`;
  if (c.includes('liquidity manager')) return `Deposit $${half} into a second managed pool on ${name} on ${chain}.`;
  return `Repeat the main action with $${half} in a second pool or vault on ${chain} through ${name}.`;
}

/** The weekly action's example, in the category's own words, so the
 *  recurring step names an operation the protocol actually has. */
function weeklyVerb(p: SnapshotProtocol): string {
  const c = (p.category ?? '').toLowerCase();
  if (c.includes('cdp')) return 'a mint, a repayment or a vote';
  if (c.includes('lend') || c.includes('collateral')) return 'a supply, a borrow or a vote';
  if (c.includes('dex') || c.includes('leveraged farm')) return 'a swap or an LP adjustment';
  if (c.includes('yield') || c.includes('farm')) return 'a deposit or a claim';
  if (c.includes('bridge') || c.includes('cross chain')) return 'a bridge in either direction';
  if (c.includes('stak') || c.includes('restak')) return 'a stake or a restake';
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('options')) return 'a hedge adjustment';
  if (c.includes('prediction')) return 'a market position';
  if (c.includes('curator') || c.includes('allocator') || c.includes('risk')) return 'a deposit or a rebalance';
  if (c.includes('stable') || c.includes('dual-token')) return 'a mint or a deposit';
  if (c.includes('rwa')) return 'a mint or a hold check';
  if (c.includes('insurance')) return 'a cover renewal';
  if (c.includes('payment')) return 'a payment';
  if (c.includes('basis')) return 'a basis position adjustment';
  if (c.includes('launchpad')) return 'a launch commitment';
  if (c.includes('index')) return 'a buy or a hold check';
  if (c.includes('privacy')) return 'a deposit';
  if (c.includes('ai')) return 'a service use';
  if (c.includes('nft')) return 'a trade';
  if (c.includes('governance')) return 'a vote';
  if (c.includes('locker')) return 'a lock check';
  if (c.includes('liquidity manager')) return 'a deposit or a rebalance';
  return 'a deposit, a borrow, a swap or a vote';
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/**
 * A protocol's setup: two steps every farm starts with, shown as their
 * own block in the dashboard so the plan itself can start at the first
 * action. The steps are derived from the protocol's own record (chains)
 * and the scenario ticket, never from a hand-written list of names.
 */
export function setupSteps(p: SnapshotProtocol, ticket: number = FARM_TICKET_USD): FarmStep[] {
  const chain = chainOf(p);
  const capital = ticket;
  const gas = gasRange(chain);
  const isL1 = chain.toLowerCase().includes('ethereum');
  return [
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.`,
      cost: `about ${gas} of gas for the first transaction`,
      time: '5 minutes',
    },
    isL1
      ? {
          text: `Fund the wallet with $${capital} of USDC on Ethereum and keep a little ETH for gas.`,
          cost: `$${capital} of capital and about ${gas} of gas`,
          time: '15 minutes to set up',
        }
      : {
          text: `Bridge $${capital} of USDC from Ethereum to ${chain} using the official bridge, and keep a little of the chain's gas token for fees.`,
          cost: `$${capital} of capital and about $2–4 of gas`,
          time: 'about 15 minutes',
        },
  ];
}

/**
 * A protocol's farm plan: six steps, each an action with a cost and a
 * time. Two different actions in the protocol, one recurring action, the
 * hold, the claim and the log. The plan is derived from the protocol's
 * own record (category, chains and age) and the scenario ticket, never
 * from a hand-written list of names.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null, ticket: number = FARM_TICKET_USD): FarmStep[] {
  const chain = chainOf(p);
  const capital = ticket;
  const hold = holdDaysFor(age);
  const gas = gasRange(chain);
  return [
    {
      text: actionFor(p, capital, chain),
      cost: `$${capital} of capital and about ${gas} of gas`,
      time: '15 minutes to set up',
    },
    {
      text: actionFor2(p, capital, chain),
      cost: `about ${gas} of gas`,
      time: '15 minutes to set up',
    },
    {
      text: `Make one qualifying action each week on ${p.name}, such as ${weeklyVerb(p)}.`,
      cost: `about ${gas} of gas a week`,
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: `Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  ];
}

/** A farm's costed totals under one scenario, summed from the plan's own
 *  steps: the capital at risk (the scenario ticket), the gas fees (one
 *  transaction to fund, one per action, one per week, at the chain's
 *  midpoint gas price), the farmer's active hours (the step times added
 *  up), the expected gross (the odds times the launch value times the
 *  drop share times the ticket's pro-rata share of TVL), the T-bill cost
 *  of the ticket over the hold, the expected gain (gross minus fees
 *  minus the T-bill cost), and the net per active hour. The gain and the
 *  net can be negative: a farm that loses money says so. The hold is the
 *  scenario's horizon where one is set, else the plan's own hold. */
export interface FarmTotals {
  capital: number;
  fees: number;
  hours: number;
  gross: number;
  tbill_cost: number;
  expected_gain: number;
  net_per_hour: number;
}

export function farmTotals(
  p: SnapshotProtocol,
  age: number | null,
  odds: number,
  launch: number,
  scenario: FarmScenario = FARM_SCENARIO_DEFAULT,
): FarmTotals {
  const chain = chainOf(p);
  const capital = scenario.ticket_usd;
  const gas = gasMidUsd(chain);
  const hold = scenario.horizon_days ?? holdDaysFor(age);
  const weeks = Math.ceil(hold / 7);
  // One transaction to fund, one per action, one per week. The fund is a
  // bridge from Ethereum when the chain is not Ethereum L1, at the $2–4
  // the setup step states (midpoint $3); every other transaction runs on
  // the chain itself, at its midpoint gas price.
  const isL1 = chain.toLowerCase().includes('ethereum');
  const fund = isL1 ? gas : 3;
  const fees = Math.round(((2 + weeks) * gas + fund) * 100) / 100;
  // The step times added up: 5 + 15 + 15 + 15 minutes to set up, 10 a
  // week, 10 to claim, 5 to log.
  const hours = Math.round(((65 + 10 * weeks) / 60) * 100) / 100;
  const gross = Math.round(odds * launch * scenario.drop_share * (capital / p.tvl_usd) * 100) / 100;
  const tbill_cost = Math.round(capital * scenario.tbill_rate * (hold / 365) * 100) / 100;
  const expected_gain = Math.round((gross - fees - tbill_cost) * 100) / 100;
  const net_per_hour = Math.round((expected_gain / hours) * 100) / 100;
  return { capital, fees, hours, gross, tbill_cost, expected_gain, net_per_hour };
}

/** The verdict from the expected net per hour: Farm now when it beats
 *  the hurdle, Skip when it is negative, Watch in between. The thresholds
 *  are the rule in VERDICT_RULE, stated on the dashboard. */
export function verdictFor(net_per_hour: number): Verdict {
  if (net_per_hour >= VERDICT_RULE.farm_now_per_hour) return 'Farm now';
  if (net_per_hour < VERDICT_RULE.skip_below_per_hour) return 'Skip';
  return 'Watch';
}

/** The single decisive reason behind a verdict: the expected net per
 *  hour, and the gross, fees and T-bill cost it is made of, with the
 *  scenario that produced it. */
export function verdictReason(odds: number, totals: FarmTotals, scenario: FarmScenario = FARM_SCENARIO_DEFAULT): string {
  const pct = Math.round(odds * 100);
  const net =
    totals.net_per_hour < 0 ? `-$${Math.abs(totals.net_per_hour).toFixed(2)}` : `$${totals.net_per_hour.toFixed(2)}`;
  return `Expected net ${net}/h · gross $${totals.gross.toFixed(2)} − fees $${totals.fees.toFixed(2)} − T-bill $${totals.tbill_cost.toFixed(2)} · odds ${pct}% · ticket $${totals.capital}, ${Math.round(scenario.drop_share * 100)}% drop share.`;
}

// ---------------------------------------------------------------- the board

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** The protocols the board ranks, strongest first, with ranks 1..n. The
 *  board ranks by expected value: the chosen model's launch value times
 *  the token odds, both shown as columns. The interval around each
 *  implied value comes from the chosen model's own leave-one-out errors:
 *  the P25–P75 band of those errors, applied to the row's implied value.
 *  The rank range is the rank the row would hold at the edges of its
 *  P10–P90 interval. The interval never moves a rank or a value: it is
 *  a second number on the same row. Each row carries its token odds and
 *  its costed farm totals under the default scenario. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const quartiles = ageQuartiles(snapshot);
  const backtestResult = computeBacktest(snapshot, quartiles, model);
  const oddsEval = evalOdds(snapshot, quartiles);
  return buildBoardInner(snapshot, model, backtestResult, oddsEval);
}

function buildBoardInner(
  snapshot: Snapshot,
  model: ModelConstants,
  backtestResult: ReturnType<typeof computeBacktest>,
  oddsEval: ReturnType<typeof evalOdds>,
): BoardRow[] {
  const quartiles = ageQuartiles(snapshot);
  const { interval, fullFit } = backtestResult;
  const oddsTables = computeOddsTables(snapshot);
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug, even one the snapshot no longer carries.
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: every other pre-token protocol the rule keeps, at any
  // TVL the file holds. Never a replacement for a watchlist row.
  for (const p of snapshot.protocols) {
    if (!chosen.has(p.slug) && isRankable(p)) chosen.set(p.slug, p);
  }

  const scored = [...chosen.values()].map((p) => {
    const age = ageDays(snapshot.as_of, p.listed_at);
    // The launch value under the chosen model: the size curve, plus the
    // ridge offset or term where the backtest kept one. On this snapshot
    // the backtest keeps the curve alone, so the launch is the curve's
    // reading at the row's TVL.
    const launch = Math.min(
      model.value_ceiling,
      Math.max(model.value_floor, Math.round(Math.exp(predictLog(fullFit, p, snapshot.as_of, quartiles, model)))),
    );
    const odds = tokenOddsFor(p, oddsEval.fit, oddsTables, snapshot.as_of, quartiles, oddsEval.method === 'logit');
    const implied = Math.min(model.value_ceiling, Math.max(model.value_floor, Math.round(launch * odds.odds)));
    const totals = farmTotals(p, age, odds.odds, launch);
    return { p, age, launch, odds, implied, totals };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  // The rank range: the rank the row would hold at the edges of its
  // P10–P90 interval, counted off the sorted implied values. The range
  // is clamped to the board: a value below every row's implied value
  // ranks last, not one past the end.
  const implieds = scored.map((s) => s.implied);
  const rankAt = (value: number): number => {
    let count = 0;
    for (const v of implieds) if (v > value) count++;
    return Math.min(implieds.length, count + 1);
  };
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token' as const,
    age_days: s.age,
    launch_value_usd: s.launch,
    implied_value_usd: s.implied,
    interval_low_usd: Math.round(s.implied * interval.p25),
    interval_high_usd: Math.round(s.implied * interval.p75),
    rank_range_low: rankAt(s.implied * interval.p90),
    rank_range_high: rankAt(s.implied * interval.p10),
    token_odds: s.odds.odds,
    odds_basis: s.odds.basis,
    model: {
      multiple: Math.round((s.launch / s.p.tvl_usd) * 10000) / 10000,
      comparables: backtestResult.curve.n,
      comparables_level: 'curve' as const,
      used_global_multiple: false,
      momentum: 1,
      maturity: 1,
      concentration: 1,
      age_days: s.age,
    },
    verdict: verdictFor(s.totals.net_per_hour),
    verdict_reason: verdictReason(s.odds.odds, s.totals),
    farm_capital_usd: s.totals.capital,
    farm_fees_usd: s.totals.fees,
    farm_hours: s.totals.hours,
    farm_net_per_hour_usd: s.totals.net_per_hour,
    farm_expected_gain_usd: s.totals.expected_gain,
    farm_gross_usd: s.totals.gross,
    farm_tbill_cost_usd: s.totals.tbill_cost,
    setup_steps: setupSteps(s.p).map(stepText),
    farm_steps: farmSteps(s.p, s.age).map(stepText),
  }));
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX' && p.mcap_usd !== null && p.mcap_usd > 0)
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** A board row's compact form for zz-data.js; the page regenerates the farm
 *  plan from these inputs with the same derivation. */
export function radarRow(row: BoardRow, watchlist: Set<string>): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    launch_value_usd: row.launch_value_usd,
    implied_value_usd: row.implied_value_usd,
    interval_low_usd: row.interval_low_usd,
    interval_high_usd: row.interval_high_usd,
    rank_range_low: row.rank_range_low,
    rank_range_high: row.rank_range_high,
    token_odds: row.token_odds,
    odds_basis: row.odds_basis,
    multiple: row.model.multiple,
    comparables: row.model.comparables,
    comparables_level: row.model.comparables_level,
    used_global_multiple: row.model.used_global_multiple,
    momentum: row.model.momentum,
    maturity: row.model.maturity,
    concentration: row.model.concentration,
    farm_capital_usd: row.farm_capital_usd,
    farm_fees_usd: row.farm_fees_usd,
    farm_hours: row.farm_hours,
    farm_net_per_hour_usd: row.farm_net_per_hour_usd,
    farm_expected_gain_usd: row.farm_expected_gain_usd,
    farm_gross_usd: row.farm_gross_usd,
    farm_tbill_cost_usd: row.farm_tbill_cost_usd,
    verdict: row.verdict,
    verdict_reason: row.verdict_reason,
    watchlist: watchlist.has(row.slug),
  };
}

/** The seal: the FNV-1a hash of the board's compact rows as JSON, so the
 *  page can recompute it from its own data and show the table and the
 *  program agree. */
export function sealFor(rows: RadarRow[]): string {
  return fnv1a(JSON.stringify(rows)).toString(16).padStart(8, '0');
}

/** Everything the dashboard renders, from the snapshot. The backtest and
 *  the odds evaluation run once here and are shared with the board, so
 *  the page's ladder, Brier table and verdicts are the same numbers the
 *  board was built from. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const comps = computeComparables(snapshot);
  const quartiles = ageQuartiles(snapshot);
  const backtestResult = computeBacktest(snapshot, quartiles, model);
  const oddsEval = evalOdds(snapshot, quartiles);
  const board = buildBoardInner(snapshot, model, backtestResult, oddsEval);
  const live = liveRows(snapshot);
  const interval = backtestResult.interval;
  const ledger = ledgerGroups(snapshot, board, live);
  const ledgerTotal = ledger.reduce((n, g) => n + g.count, 0);
  if (ledgerTotal !== snapshot.protocols.length) {
    // The ledger partitions by construction, so a mismatch is a warning
    // about the books, never a reason to throw the board away.
    process.stderr.write(
      `token radar: WARNING: ledger totals ${ledgerTotal}, snapshot holds ${snapshot.protocols.length} — continuing anyway\n`,
    );
  }
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const verdict_counts = { 'Farm now': 0, Watch: 0, Skip: 0 };
  for (const r of board) {
    verdict_counts[r.verdict]++;
  }
  const rows = board.map((r) => radarRow(r, new Set(snapshot.watchlist)));
  const trades: TradeRow[] = cleanTokened(snapshot)
    .sort((a, b) => b.tvl_usd - a.tvl_usd)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      ratio: Math.round((p.mcap_usd / p.tvl_usd) * 10000) / 10000,
    }));
  // The bootstrap summaries, deterministic seeds: the curve's slope
  // standard error over 200 refits, and each logit term's sign-hold over
  // 100 refits. A rejected logit leaves the holds at zero.
  const curveBoot = bootstrapCurve(cleanTokened(snapshot));
  const logitBoot =
    oddsEval.fit !== null
      ? bootstrapLogit(datedLogitPool(snapshot), oddsEval.fit)
      : { terms: LOGIT_FULL_MASK.map((term) => ({ term, hold: 0 })), refits: 0 };
  const bootstrap: BootstrapSummary = {
    curve_slope: backtestResult.curve.slope,
    curve_slope_se: curveBoot.slope_se,
    curve_refits: curveBoot.refits,
    logit_terms: logitBoot.terms,
    logit_refits: logitBoot.refits,
  };
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    size_curve: backtestResult.curve,
    backtest: backtestResult.backtest,
    odds_eval_random: oddsEval.random,
    odds_eval_temporal: oddsEval.temporal,
    odds_eval_10fold: oddsEval.tenfold,
    odds_10fold_wins: oddsEval.tenfoldWins,
    odds_ladder: oddsEval.ladder,
    bootstrap,
    odds_method: oddsEval.method,
    odds_record: oddsRecord(snapshot),
    farm_scenario: FARM_SCENARIO_DEFAULT,
    trades,
    seal: sealFor(rows),
    global_multiple: comps.global,
    comparables: Object.fromEntries(
      [...comps.byCategory.entries()].map(([k, v]) => [k, { count: v.count, median: v.multiple }]),
    ),
    families: Object.fromEntries(
      [...comps.byFamily.entries()].map(([k, v]) => [k, { count: v.count, median: v.multiple }]),
    ),
    age_quartiles: quartiles,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    median_implied_value: medianOfSorted(board.map((r) => r.implied_value_usd).sort((a, b) => a - b)),
    median_token_odds: medianOfSorted(board.map((r) => r.token_odds).sort((a, b) => a - b)),
    level_counts: { curve: board.length },
    verdict_counts,
    verdict_rule: VERDICT_RULE,
    interval,
    ledger: { groups: ledger, total: ledgerTotal },
    rows,
    live,
  };
  return { board, radar };
}

/** The snapshot out of a file's text. One bad protocol must never kill the
 *  whole file, and a malformed header must never either: bad rows are
 *  skipped with one warning, and the header fields fall back to
 *  deterministic values (no wall clock, no randomness), so a snapshot the
 *  kit draw happened not to contain still yields a board. A file that is
 *  not JSON at all, or not a JSON object, is still refused: there is
 *  nothing to score then, and main.ts writes the fallback outputs. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  const rawProtocols = Array.isArray(o.protocols) ? o.protocols : [];
  const protocols: SnapshotProtocol[] = [];
  let skipped = 0;
  for (const v of rawProtocols) {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) {
      skipped++;
      continue;
    }
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      skipped++;
      continue;
    }
    protocols.push({
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    });
  }
  if (skipped > 0) {
    process.stderr.write(`token radar: WARNING: skipped ${skipped} protocol${skipped === 1 ? '' : 's'} with no usable slug/name/TVL\n`);
  }
  let asOf = '2026-11-14';
  if (typeof o.as_of === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) asOf = o.as_of;
  else {
    let latest: string | null = null;
    for (const p of protocols) if (p.listed_at !== null && (latest === null || p.listed_at > latest)) latest = p.listed_at;
    if (latest !== null) asOf = latest;
  }
  const source = typeof o.source === 'string' ? o.source : '';
  const floorUsd =
    typeof o.floor_usd === 'number' && Number.isSafeInteger(o.floor_usd) && o.floor_usd > 0 ? o.floor_usd : 50_000_000;
  const watchlist = Array.isArray(o.watchlist) ? o.watchlist.filter((s): s is string => typeof s === 'string') : [];
  return { as_of: asOf, source, floor_usd: floorUsd, protocols, watchlist };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  if (board.length < 100 || board.length > 4000) return `board holds ${board.length} rows, outside 100..4000`;
  const slugs = new Set(board.map((r) => r.slug));
  if (slugs.size !== board.length) return 'board repeats a slug';
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0 || r.implied_value_usd > MODEL.value_ceiling) {
      return `${r.slug} has implied value ${r.implied_value_usd}`;
    }
    if (!Number.isSafeInteger(r.launch_value_usd) || r.launch_value_usd <= 0 || r.launch_value_usd > MODEL.value_ceiling) {
      return `${r.slug} has launch value ${r.launch_value_usd}`;
    }
    if (r.launch_value_usd < MODEL.value_floor || r.implied_value_usd < MODEL.value_floor) {
      return `${r.slug} sits below the $${MODEL.value_floor} floor`;
    }
    if (!(r.rank_range_low >= 1) || !(r.rank_range_low <= r.rank) || !(r.rank_range_high >= r.rank) || !(r.rank_range_high <= board.length)) {
      return `${r.slug} has rank range ${r.rank_range_low}–${r.rank_range_high} around rank ${r.rank}`;
    }
    if (typeof r.name !== 'string' || r.name.length === 0) return `${r.slug} has no name`;
    if (!(r.token_odds >= 0) || !(r.token_odds <= 1)) return `${r.slug} has token odds ${r.token_odds}`;
    if (!(r.farm_hours > 0) || !(r.farm_fees_usd >= 0)) return `${r.slug} has farm totals ${r.farm_fees_usd}/${r.farm_hours}`;
    if (!Number.isFinite(r.farm_net_per_hour_usd) || !Number.isFinite(r.farm_expected_gain_usd)) {
      return `${r.slug} has non-finite farm economics`;
    }
    if (r.setup_steps.length !== 2) return `${r.slug} has ${r.setup_steps.length} setup steps`;
    for (const s of r.setup_steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a setup step of ${s.length} characters`;
  }
  return null;
}

/** A compact data file: the dashboard's whole dataset as one script, one
 *  line, no fetch and no network. It is written as dashboard/zz-data.js so
 *  it sorts last in the dossier's text and is the only file cut. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
