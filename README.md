# token-radar-01

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/kaiakenal93-arch/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/kaiakenal93-arch/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Token Radar ranks 198 pre-token protocols by expected launch value — what a launch would be worth, times the odds it launches. The launch value comes from a size curve fitted on our own snapshot: ln(mcap) = 6.96 + 0.52·ln(TVL) over the 128 tokens that trade (R² 0.19). The curve was kept only because it wins on both held-out tests: leave-one-out median miss 3.40× against 4.88× for the family multiple and 5.07× for a flat multiple, and walk-forward 3.01× against 5.29× for both. Ridge-shrunk family offsets on top of the curve were tested and dropped — they lose on leave-one-out. Token odds come from a five-feature logistic fit on age, TVL, chain count, category token share and 7-day growth, plus family dummies, Brier-scored held-out: 0.222 on a random split against 0.236 for cohort rates and 0.249 for the base rate, 0.213 on 10-fold cross-validation (winning 10 of 10 folds), 64% called right. A control term — the next protocol's growth, which must not help — is shown on the ladder and not kept: it leaves Brier at 0.222. Bootstrap sign-holds: age 100%, TVL 99%, chains 99%, category share 100%, growth 100% (100 refits); size-curve slope 0.52 ± 0.09 (200 refits). Each row also carries a costed farm verdict at the default $2,000 ticket and 10% drop share — expected net per hour is the expected pro-rata slice minus fees minus the T-bill cost of the capital, divided by the hours, and it can be negative: Farm now 13, Watch 85, Skip 100 at the $25/h hurdle. A six-step farm plan with a two-step setup is generated from each row's own figures, and the dashboard's scenario controls (ticket, drop share, horizon, T-bill rate) recompute every verdict live. The watchlist is the floor, never the ceiling: 40/40 watchlist protocols covered, and 158 early candidates found below the $50M floor. The dashboard recomputes every number on the page, so what you see is what board.json carries. The cover frame (`?cover`) puts the whole argument — check strip, KPI strip, formula, both evidence ladders, scatter and the top 10 rows — on one 1024×1024 frame.

## Screenshots

The four screenshots in `screenshots/` are the dashboard itself, captured in a real browser: `1-board.jpg` is the cover frame at 1024×1024 (`?cover`) — check strip, KPI strip with the odds Brier, formula, both evidence ladders, scatter and the top 10 rows, all on one frame; `2-detail.jpg` is the Veda detail view (rank 1) with the expected-value walk, the farm totals, the setup block and the farm plan; `3-trades.jpg` is the Token trades tab — the 128 tokened protocols the size curve is fitted on; and `4-filtered.jpg` is the board with the Farm now lane selected (13 rows). Each one is a real state of the page, reachable from its own URL hash.

## Run it

```sh
MAKEFUN_OUTPUT_DIR=out node main.ts --input input/snapshot.json
```

Node 22 or later. The program reads the sealed DefiLlama snapshot of 2026-11-14, scores all 758 protocols, and writes `out/board.json`, `out/dashboard/` and `out/dossier.json`. Two runs write byte-identical output.

---

Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards
