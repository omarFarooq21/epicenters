# The 1,000 selected journals

**2026 review · 2025 is the last complete publication year.** We select across 26 [OpenAlex fields](https://api.openalex.org/fields) and keep five multidisciplinary titles separate. This is a field-balanced research directory. It does not certify peer review, rank individual papers or claim that citation counts measure quality.

## What a visitor sees

* The main map starts with the latest loaded day of **Crossref DOI registrations**. Select **Selected journals → List (1,000)** to search by journal, field or ISSN. An ISSN from Crossref takes precedence over a normalized full title. With no valid serial we use the exact title or a known alias. Historical records can lack identifiers. No publisher or keyword can qualify a paper.
* Choose a journal to open a separate **publication** map. This looks back 12 months in OpenAlex. The query requires a DOI, a primary source in the selection, an article or review, an institution and no known retraction. Each DOI maps once, at the first ROR organization in author order found in our 9,000-institution directory. Dates are UTC. A mapped affiliation can differ from the research site.
* Journal views check 100 records per page, newest publication date first. Load more to extend coverage up to OpenAlex’s 10,000-record page limit. Search filters only what has loaded. The count checked can exceed the number mapped. Index changes during paging may shift results. The browser sends source IDs and dates to OpenAlex without a secret. Its shared anonymous quota can run out.
* [Biomechanics](https://preview.epicenterslabs.com/#journals?q=biomechanics) and [anatomy](https://preview.epicenterslabs.com/#journals?q=anatomy) have a precomputed sample for 20 December 2025 through 19 December 2026. We checked 2,000 records and mapped 1,918 distinct DOIs. The two groups contain 1,081 and 837 respectively. The **Check latest papers** action starts live paging in place of that dated sample. The counts reflect venue membership, including interdisciplinary papers.
* A main-map query matching up to 12 journal titles offers the journal view directly. Topic-wide Radar and Intelligence counts remain independent. Publication samples still depend on source metadata. The MCP tool `get_journals` returns the selection, provenance and links.

## Selection procedure

1. Download OpenAlex journal sources with an ISSN, CWTS core flag and more than 100 lifetime works. Supplement the pool with the existing *Genes & Development* record by ISSN. Deduplicate by source ID. This produced 30,163 sources. Require a linking ISSN, title, topics and no suspected hijacking flag. New additions must have at least ten works in 2025 and some output in 2026. This leaves 23,221 candidates.
2. Sum the counts for each field in the source’s returned top topics and use the largest total. Resolve ties by lower numeric field ID. Review generalists and obvious misclassifications explicitly in [the ranking code](scripts/journal-ranking.mjs). Field labels approximate the main subject. A multidisciplinary journal can cover many additional areas.
3. Compute a tied midrank percentile within each field for each of the first four measures below. Keep up to 180 per field by this subtotal, plus reserved titles. Measure metadata coverage using two grouped OpenAlex works requests per batch of up to 90 of these 4,144 finalists. This two-stage screen saves requests and can miss titles near the cutoff.

| Measure | Points | Calculation |
| --- | ---: | --- |
| Recent impact | 40 | Percentile of OpenAlex two-year mean citedness at collection |
| Established influence | 20 | Percentile of journal h-index at collection |
| Citation flow | 20 | Percentile of citations received in 2025, including citations to older works |
| Publication consistency | 10 | Percentile of smallest divided by largest annual output in 2023–25 |
| Metadata coverage | 10 | Fraction of 2025 articles and reviews with a DOI and at least one institution, excluding known retractions |

A missing metric or zero denominator contributes a raw value of zero. Ties in scores resolve by OpenAlex source ID. We use field-relative journal metrics. We do not calculate paper-level field-weighted citation impact.

4. Retain the [138 original titles](data/journal-baseline.json) for continuity, including titles with incomplete OpenAlex activity. Reserve six biomechanics and six anatomy journals by ISSN. Fill the other **850 seats** by score. Give each field at least 20 seats including its reserved titles. Allocate the rest one at a time to the field maximizing the square root of eligible 2025 output divided by one plus seats above its floor. Skip duplicate source IDs, normalized names and overlapping ISSNs.
5. The selected sources yielded 599,710 records with DOI and institution metadata out of 611,295 eligible 2025 articles and reviews. That measures completeness **within OpenAlex**. It is neither research recall nor a count of geocoded papers. Coverage varies by field, language, publisher and time. The shortlist favors established journals. New, local, non-English, conference-led and book-led research can be missed. Broaden the map filters when appropriate.

## Release and operations

| Cadence | What changes |
| --- | --- |
| As visitors browse | Crossref refreshes registrations. OpenAlex supplies journal publication pages on request. No server-side full paper mirror. |
| Daily data commits | Keep Radar, Intelligence and Rising on their current schedules. No journal reranking or catalogue copies. |
| At a reviewed release | Refresh the optional specialist sample with `npm run journals:sample`. Check the date range, duplicate count and representation of all 12 titles. |
| Annually | Collect fresh inputs, review corrections and quota changes, rebuild both sites from one catalogue revision. |

Run `npm run journals:check` offline to reproduce the checked-in selection using [the compact review input](data/journal-review.json.gz). It retains eligible source IDs, identifiers, assigned fields, raw metrics, annual counts and finalist coverage. Original topic lists and ineligible rows stay out of Git. The database changes over time, so a fresh API collection can differ.

For a new review, use Node 24 and a fresh cache outside the repository. Supply the last completed calendar year after there is enough current-year activity. The collector can use a server-side `OPENALEX_API_KEY`. Never insert it into browser configuration.

```sh
npm run journals:collect -- ../annual-review-2027 2026
cp ../annual-review-2027/review.json.gz data/journal-review.json.gz
npm run journals:build
npm run journals:check
npm run journals:sample
npm run build
npm run check
npm test
```

Review the added and removed ISSNs, per-field counts, activity exceptions and sample dates before publishing. Update this report. Release the catalogue, sample and regenerated Pages output together. Revert that release together if checks fail. Preserve historical editions with their original selection.

Metadata from [OpenAlex](https://openalex.org/) is available under CC0. See [OpenAlex sources](https://api.openalex.org/sources) and [Crossref REST](https://www.crossref.org/documentation/retrieve-metadata/rest-api/).
