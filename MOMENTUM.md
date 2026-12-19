# What Epicenters can tell you

Use **Radar** to shortlist research topics whose share of publishing activity has stayed high. Use **Intelligence** to check whether a related phrase also appears more often in papers, new repositories or technical discussions. Inspect the dates, authors and actual papers before making decisions.

An agent can run those checks against the same edition for thousands of topics, reproduce the arithmetic, and show its sources. An open-ended prompt does not specify a universe of topics, a time cutoff, or a rule for counting misses. This project has no controlled comparison with a particular AI model.

## Choose a review list

The open-source terminal, Labs and MCP use the same [ranking and replay](lib/radar.ts). Shortlist is the default. Choose Sustained for strong evidence over two quarters. Use Discovery for broad searches when you can investigate many false positives. A selection alone does not establish growth.

A **hit** means that a topic’s share of its field in the following 90 days reached 120% of its baseline. Precision measures hits per pick. Recall measures the fraction of all eligible hits found. The [bundled December 18, 2026 edition](public/radar-seed.bin) covers 4,516 topics across 26 fields. Its 36 newly collected 30-day counts per topic reproduced every original 90-day count. Seven historical cutoffs produced 29,973 eligible topic-period cases, including 2,939 hits.

| Screen | Picks | Hits | Precision | Recall | Hits using raw growth at the same list size |
| --- | ---: | ---: | ---: | ---: | ---: |
| Sustained | 95 | 75 | 78.9% | 2.6% | 30 |
| All spikes including sustained | 392 | 189 | 48.2% | 6.4% | — |
| Shortlist | 1,503 | 586 | 39.0% | 19.9% | 379 |
| Discovery | 17,986 | 2,588 | 14.4% | 88.1% | 2,130 |

Discovery returned 15,398 false positives. Most of the recall gain comes from reviewing more topics. At the same workload, Discovery found 458 additional hits compared with ranking by raw growth. Removing the 30-day input alone reduced Shortlist hits from 586 to 561 and Discovery hits from 2,588 to 2,560.

We explored scoring rules on the first four cutoffs. The final three produced 319 hits in 645 Shortlist picks and 1,265 hits in 7,717 Discovery picks out of 1,427 eligible hits. These are exploratory retrospective checks. The index is revised, histories overlap, topics recur and earlier work used this history. A prospective result requires waiting for new data.

Run `node scripts/evaluate-radar.mjs` with Node 24 to reproduce the table. Optionally supply the path to another compressed edition. The interactive terminals prefer the latest daily edition. Static Labs pages show their edition date.

## How the ranking works

1. Count DOI-bearing articles and preprints by OpenAlex primary topic and publication date. Exclude known retractions. Allow 14 days for indexing. Require five works per prior quarter and ten in the preceding quarter.
2. Pool all four prior 90-day periods. Divide topic volume by total field volume for the baseline share. Expected works equal this share times the latest field volume. A lift is the period’s share divided by baseline share, minus one.
3. Put sustained signals first. A spike needs at least 30 current works, a gain of 10 works and 15%, a lift of 25% and a gain of three estimated noise units over expected volume. The noise estimate uses the larger of count variance and historical variation with an allowance for baseline uncertainty. Sustained growth also requires a preceding lift of 10%.
4. Rank within the sustained and remaining eligible groups by distance from the 20% target. Weight current lift at 60%, the lift 360 days before the **forecast** quarter at 30%, and the latest 30 days at 10%. The last month deliberately overlaps the quarter. Missing monthly counts shift its weight to the current quarter. Divide weighted lift minus 0.20 by the square root of the sum of inverse expected works and the mean of the four squared historical lifts. This score measures distance in estimated noise units. It is not a forecast probability.
5. Shortlist takes the first 5% of eligible cases and Discovery takes 60%, rounding up and always retaining all sustained signals. Sample warnings help assess individual results without changing rank. Raw growth comparisons use exactly the same number of picks at each cutoff.

Every 90 days the collector freezes predictions and targets for all eligible topics. It checks the following 90 complete days, starting the next day. The first outcome is available after 105 days including indexing. It retains up to 12 checkpoints, distinguishing missed editions and taxonomy changes. Older checkpoints without an eligible denominator are excluded from forward recall.

## What can fool the screen?

- **Late indexing and batches.** A conference issue or bulk upload can move many records together. The largest raw jump on December 18 was German History and Society, from 63 to 5,600 works. In its sample, 96 of 100 sampled works shared one date. A concentration warning calls for investigating the underlying records.
- **What got counted.** Field share can rise when other topics shrink. A publication can appear as both preprint and article. Each work has a single primary topic. Interdisciplinary work, changing topic labels, annual cycles and differences between fields can distort comparisons.
- **Sparse checks.** Radar inspects up to 100 papers per sampled period. In this edition only 5 of the 29 sustained signals had precomputed samples. The website can request more on demand. The agent reports missing evidence explicitly. Even the broadly distributed sample for Complexity and Algorithms in Graphs had 87 of 100 DOIs from arXiv or Zenodo. A broad sample cannot guarantee peer review or diversity across the full set. Journal filters change visible examples only.
- **Short-term attention.** Intelligence compares two 14-day periods for 35 curated topics. Its checks require a large increase relative to count noise and enough attributable examples across contributors. Samples favor relevant papers, starred repositories and popular links. A name can refer to multiple people and several accounts can belong to one organization. In the [December 18 edition](https://raw.githubusercontent.com/omarFarooq21/epicenters/e54c7c98f6f5f2a60cae85a5dc70dc2a0b12f543/public/intelligence.json), neuromorphic computing rose from 27 to 83 papers, but 27 of 28 recent examples shared the same first-author name. It merits review. Two periods cannot demonstrate acceleration.
- **Different clocks.** Radar uses publication dates. The map uses Crossref DOI registrations and the first resolvable affiliation. Hacker News counts use submission dates. The map can miss or misplace work. A marker does not establish where a discovery happened.
- **Interpretation.** Neither growth nor online attention demonstrates scientific quality, novelty, customer demand, or investment returns. Noise thresholds are screening rules. Thousands of comparisons can produce chance extremes.

To test a prompt directly, record its ranked topic IDs on the same day, using the same universe and number of picks. Freeze its predictions before outcomes are available. Compare both sets on the identical future window and record missed cases as well as hits.
