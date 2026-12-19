# What Epicenters can tell you

Use **Radar** to shortlist research topics whose share of publishing activity has stayed high. Use **Intelligence** to check whether a related phrase also appears more often in papers, new repositories or technical discussions. Inspect the dates, authors and actual papers before making decisions.

An agent can run those checks against the same edition for thousands of topics, reproduce the arithmetic, and show its sources. An open-ended prompt does not specify a universe of topics, a time cutoff, or a rule for counting misses. This project has no controlled comparison with a particular AI model.

## How well did the screen work?

The [December 18, 2026 Radar edition](https://raw.githubusercontent.com/omarFarooq21/epicenters/eff39218be101b69031b290e331e031f002b3837/public/radar.bin) contained 4,516 topics across 26 fields. We replayed seven earlier cutoffs. For each topic and cutoff we froze the baseline before looking at the next period. A hit means the following 90-day share of the field was at least 20% above that baseline.

| Screen | Picks | Hits | Hit rate | Share of all 2,939 target cases found |
| --- | ---: | ---: | ---: | ---: |
| Sustained growth | 95 | 75 | 78.9% | 2.6% |
| Fastest percentage growth, same number of picks per cutoff | 95 | 30 | 31.6% | 1.0% |
| Original screen including spikes | 392 | 189 | 48.2% | 6.4% |
| All eligible cases | 29,973 | 2,939 | 9.8% | 100% |

**The tradeoff is coverage.** The stricter rule removed 183 misses and 114 hits from the original screen. Use **Include one-period spikes** for earlier, riskier leads. Search **All topics** to examine a specific field even if the screen skipped it.

The result is exploratory. The 95 picks include 87 distinct topics. One cutoff contributed 45 picks. These observations overlap in their baseline histories, and the rule was developed using this history. A newer index can revise old counts or topic assignments. Past rates cannot be read as probabilities for an individual topic.

To reproduce this table from the repo root, use Node 24 and the dated file linked above.

```sh
curl -fL https://raw.githubusercontent.com/omarFarooq21/epicenters/eff39218be101b69031b290e331e031f002b3837/public/radar.bin -o radar-2026-12-18.bin
node scripts/evaluate-radar.mjs radar-2026-12-18.bin
```

Omit the filename to use the bundled edition. The terminal and the MCP server prefer the latest daily edition, so their counts can differ.

## What counts as sustained growth?

1. Count DOI-bearing articles and preprints by OpenAlex primary topic and publication date. Exclude known retractions. Leave a 14-day gap for indexing.
2. Divide a topic’s total works across the four previous 90-day periods by all works in its field over those periods. Multiply this share by the latest field volume for the expected count.
3. Require at least 5 works in every prior period, 10 in the previous one, 30 now, a gain of at least 10 works and 15%, and a field share at least 25% above baseline. The excess must also reach three times a noise estimate based on count size, historical variation and baseline uncertainty.
4. For the sustained tier, require the preceding period’s share to be at least 10% above the same baseline. This prevents a single exceptional period from establishing sustained growth.
5. Within a tier, prioritize broad paper samples, then unchecked topics, then samples that warrant caution. Break ties by the size of the rise relative to noise. The replay scores membership, without using current samples to rank historical cases.

The forward test starts when the updated collector first runs. It records picks and exact targets every 90 days, then checks the 90 complete days starting the following day. The first outcome is available after 105 days including indexing. It retains up to 12 checkpoints in the existing public Radar snapshot. Missed editions and incompatible taxonomies are marked separately. No forward outcomes are available yet.

## What can fool the screen?

- **Late indexing and batches.** A conference issue or bulk upload can move many records together. The largest raw jump on December 18 was German History and Society, from 63 to 5,600 works. In its sample, 96 of 100 sampled works shared one date. A concentration warning calls for investigating the underlying records.
- **What got counted.** Field share can rise when other topics shrink. A publication can appear as both preprint and article. Each work has a single primary topic. Interdisciplinary work, changing topic labels, annual cycles and differences between fields can distort comparisons.
- **Sparse checks.** Radar inspects up to 100 papers per sampled period. In this edition only 5 of the 29 sustained signals had precomputed samples. The website can request more on demand. The agent reports missing evidence explicitly. Even the broadly distributed sample for Complexity and Algorithms in Graphs had 87 of 100 DOIs from arXiv or Zenodo. A broad sample cannot guarantee peer review or diversity across the full set. Journal filters change visible examples only.
- **Short-term attention.** Intelligence compares two 14-day periods for 35 curated topics. Its checks require a large increase relative to count noise and enough attributable examples across contributors. Samples favor relevant papers, starred repositories and popular links. A name can refer to multiple people and several accounts can belong to one organization. In the [December 18 edition](https://raw.githubusercontent.com/omarFarooq21/epicenters/e54c7c98f6f5f2a60cae85a5dc70dc2a0b12f543/public/intelligence.json), neuromorphic computing rose from 27 to 83 papers, but 27 of 28 recent examples shared the same first-author name. It merits review. Two periods cannot demonstrate acceleration.
- **Different clocks.** Radar uses publication dates. The map uses Crossref DOI registrations and the first resolvable affiliation. Hacker News counts use submission dates. The map can miss or misplace work. A marker does not establish where a discovery happened.
- **Interpretation.** Neither growth nor online attention demonstrates scientific quality, novelty, customer demand, or investment returns. Noise thresholds are screening rules. Thousands of comparisons can produce chance extremes.

To test a prompt directly, record its ranked topic IDs on the same day, using the same universe and number of picks. Freeze its predictions before outcomes are available. Compare both sets on the identical future window and record missed cases as well as hits.
