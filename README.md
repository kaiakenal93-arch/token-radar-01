# token-radar-01

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/kaiakenal93-arch/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/kaiakenal93-arch/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Token Radar ranks 198 pre-token protocols by expected launch value — what a launch would be worth, times the odds it launches. The launch value comes from a size curve fitted on our own snapshot: ln(mcap) = 6.96 + 0.52·ln(TVL) over the 128 tokens that trade (R² 0.19). The curve was kept only because it wins on both held-out tests: leave-one-out median miss 3.40× against 4.88× for the family multiple and 5.07× for a flat multiple, and walk-forward 3.01× against 5.29× for both. Ridge-shrunk family offsets on top of the curve were tested and dropped — they lose on leave-one-out. Token odds come from a logistic fit on age, TVL and family, Brier-scored held-out: 0.226 on a random split against 0.232 for cohort rates and 0.249 for the base rate, 64% called right. Each row also carries a costed farm verdict at the default $2,000 ticket and 10% drop share — expected net per hour is the expected pro-rata slice minus fees minus the T-bill cost of the capital, divided by the hours, and it can be negative: Farm now 17, Watch 90, Skip 91 at the $25/h hurdle. A six-step farm plan with a two-step setup is generated from each row's own figures, and the dashboard's scenario controls (ticket, drop share, horizon, T-bill rate) recompute every verdict live. The watchlist is the floor, never the ceiling: 40/40 watchlist protocols covered, and 158 early candidates found below the $50M floor. The dashboard recomputes every number on the page, so what you see is what board.json carries.

## Screenshots

The four screenshots in `screenshots/` are the dashboard itself, captured at 1440×900: `1-board.jpg` is the board sorted by expected value, with the integrity strip, the three verdict lanes and the evidence ladder; `2-detail.jpg` is the Steakhouse Financial detail view with the expected-value walk, the farm totals, the setup block and the farm plan; `3-trades.jpg` is the Token trades tab — the 128 tokened protocols the size curve is fitted on; and `4-filtered.jpg` is the board with the Farm now lane selected (17 rows). Each one is a real state of the page, reachable from its own URL hash.

## Run it

```sh
MAKEFUN_OUTPUT_DIR=out node main.ts --input input/snapshot.json
```

Node 22 or later. The program reads the sealed DefiLlama snapshot of 2026-11-14, scores all 758 protocols, and writes `out/board.json`, `out/dashboard/` and `out/dossier.json`. Two runs write byte-identical output.

---

Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards
