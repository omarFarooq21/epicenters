# Epicenters

Interactive world map and replay of newly registered scientific publications. The timeline groups actual Crossref DOI registration timestamps. These can lag publication, and typically resolve to seconds. Millisecond intervals show only the precision supplied by the source.

## Public agent access

The [read-only MCP server](mcp-server/README.md) runs the same Radar and Intelligence logic as the website. Use it with a local agent or a separately deployed HTTP Worker. [Momentum and limitations](MOMENTUM.md) explains the checks, tradeoffs and reproducible evaluation.

## Publication filters

The map, research feed, CSV and publication samples open with **Selected journals only** and **Hide arXiv** enabled. Click **List** to browse the [1,000 selected journals](JOURNALS.md) by title, ISSN or field. Choose a title to map up to a year of publications. When present, ISSNs take priority over normalized full titles and explicit aliases. Unknown titles and preprints are hidden in selected mode. Selection combines citation measures, field quotas and editorial seats. It cannot establish peer review of an individual paper. Turn off the journal restriction for other venues. Turn off both controls to include identifiable arXiv records. Your selection persists locally. The precomputed Radar and Intelligence counts still cover all source records.

[Biomechanics](https://preview.epicenterslabs.com/#journals?q=biomechanics) and [anatomy](https://preview.epicenterslabs.com/#journals?q=anatomy) include a dated, mapped sample. Other journal views request OpenAlex pages on demand. The journal map uses publication dates and runs separately from the registration timeline. Agents can use `get_journals` to find the corresponding map links.

## Working with the terminal

* The map opens still, with a 24-hour window for new visitors. Its 72 twenty-minute bars end at the next UTC boundary after the most recent loaded registration. Each view reflects loaded records only. Use Timeline to see exact bounds, change the interval or choose 6 hours and press Play. Closing Timeline stops replay.
* Choose Selected journals to change sources or review the list. Selected journals only and Hide arXiv are both on by default. Switch both off to include arXiv.
* While this tab is visible, the browser checks for registrations every five minutes by default. Background batches wait for Show updates. Use Refresh for an immediate check, or Map options to change the frequency or switch to manual.
* Click a marker to see papers from one city. Click a title to view its mapped author, location source and DOI. Save a paper there, or use the feed bookmark to review saved work.
* Filters support topic estimates, publication dates, location, institution, author, publisher, venue, DOI search, type and excluded terms. Save common presets locally. Map options includes a CSV export of the filtered feed.
* The time controls jump to adjacent records, scrub through registrations, and change playback speed. History shows the latest loaded timestamp first. It defaults to the preceding six hours and shows registrations newest first. Edit the UTC range to retrieve older records. All loaded displays the full local archive. The map shows the currently visible interval.
* Keyboard shortcuts include / for search, F for expanded map, Space to play or pause with Timeline open and Escape to close the current selection.

## Breakout Radar

[Explore Radar](https://preview.epicenterslabs.com/#radar) to compare publication share across fields. Shortlist starts with sustained growth and includes the highest ranked 5% of eligible topics. Discovery covers 60% for broader searches. Both preserve all sustained signals. Select Sustained for the strict filter or All spikes to include single-period surges. The global list is formed before search and field filters. [Methods and measured tradeoffs](MOMENTUM.md) explain the replay.

### Cite or reuse a field report

The [Epicenters Labs research trends directory](https://epicenterslabs.com/radar/#fields) groups 4,516 OpenAlex topics into 26 fields. Open a report such as [computer science](https://epicenterslabs.com/radar/computer-science/) or [energy](https://epicenterslabs.com/radar/energy/) to download 12 consecutive 90-day publication counts per topic. Use the topic permalink, snapshot date and period dates when citing results. The live radar can be newer than these reports.

GitHub Actions refreshes Radar at 08:41 UTC and Intelligence at 04:17 UTC. Set the repository Actions secret `OPENALEX_API_KEY` for authenticated collection. Only the collection steps receive it. The terminal and MCP read public snapshots without credentials. Radar collects 36 complete 30-day windows, then sums adjacent triples into 12 quarters. Keep the 14-day indexing gap when comparing editions.

The institutional breakdown and emerging phrases use up to 100 papers per window. Counts in the trend chart cover the full OpenAlex query. A daily snapshot on the `radar-data` branch contains precomputed samples for the highest ranked topics. Other samples load on demand. The interface displays the edition date when using the bundled copy. All three scheduled workflows require a public repository and use standard Ubuntu runners.

## Time controls

Choose registration, publication, first observation on this device or the most recent metadata deposit reported by Crossref. Publication dates need a full year, month and day and support daily or coarser bins. The date selection excludes records that lack that timestamp. Intervals include their starting instant and exclude their ending instant in UTC. All loaded covers the local archive, which can have gaps. History requests use DOI registration dates.

## Intelligence

Visit [Intelligence](https://preview.epicenterslabs.com/#intelligence) to follow a topic, organization, domain or saved search. GitHub Pages stores watches in this browser. The in-app daily brief shows recent samples and comparisons for your watchlist. Clear a watch with the × button. The public site has no billing or email delivery.

The daily workflow is scheduled for 04:17 UTC. It publishes a small index to the separate `intelligence-data` branch. Thirty-five topics use OpenAlex title matches by publication date, GitHub non-fork creation by topic tag and distinct Hacker News links with 10+ points by submission date. Counts compare the last two complete 14-day periods. A rise requires at least 25% growth and three additional items to reach at least five, a gain of at least twice the square root of the combined counts, and support from a sample with diverse contributors. A source dominated by one contributor is marked for review. The highest tier requires multiple qualifying sources. Two periods establish a change in activity but cannot measure acceleration. Totals can move as sources catch up. Details and organization profiles use sampled records. Topic overlap alone does not establish a connection between a repository and a paper.

**Live search** in Intelligence covers queries outside the 35 scheduled themes. Local keyword matches and cached first pages appear as soon as available. Semantic ranking runs in small batches. One leading match per kind appears first, followed by the remaining results in relevance order. Use the source filters to see a single list.

Press Enter to search immediately or pause for 350 ms. Live mode sends normalized terms and relevant variants to OpenAlex, GitHub, Hacker News via Algolia and Hugging Face without browser credentials or a bundled API key. Crossref is the backup for papers. Switch off **Live search** before entering sensitive terms to search locally. First pages are reused in memory for up to five minutes. Each provider can finish or fail independently. Watchlist previews stay local until you open a query. Links to searches can include the term in the URL fragment.

Papers can be from any year and need no mapped affiliation. Use **Search more papers** to retrieve another page. Blogs and articles include Rising, featured links from the publisher list, edition samples and live discussion links. GitHub repositories and Hugging Face models, datasets and Spaces match by topic. The Hub search requests up to 12 items per resource type and checks search words or aliases locally. Inspect the original resource before assuming it implements a paper. Journal filters, missing metadata, source limits and network delays can affect results. Discovery never changes trend scores.

### Blog preferences

A typed search that settles for 1.2 seconds or is submitted explicitly can suggest a broad category when a matching paper supports it. Topics are inferred with a small English vocabulary, so ambiguous or niche searches may produce no category. The browser stores category weights and update days. It does not save raw queries for personalization. The weight halves every week, caps at five and expires 30 days after the last signal. Related Rising posts can get up to an 8% lift. Hides, evidence filters, publisher limits and explicit negative votes take precedence. Top 250 ranks stay unchanged.

**Blogs → Rising now** shows the inferred categories. Clear them or switch off **Use paper searches** to delete them and stop learning. Explicit votes and saved watches have separate controls. A short list of matching articles from the current search can appear for five minutes in the open app alongside recommendations from cached editions. Blog personalization runs entirely in this browser. Settings are separate per browser and site.

The browser downloads quantized [Potion Base 8M](https://huggingface.co/minishlab/potion-base-8M) weights on demand. See the [bundled MIT license](public/potion8-license.txt). Local 256-dimensional embeddings rerank candidate titles and repository descriptions. The index searches all loaded eligible registrations with keywords, with embeddings for roughly the newest 5,000, current samples and live pages. Reviewed aliases retain additional query terms. For example, “multiple antenna” also searches MIMO with a wireless context check. Keyword and alias matches work without the model. Matched OpenAlex topics link to Radar when present in the current atlas.

## Data flow

The client checks Crossref while open, with automatic refresh every five minutes by default. It includes journal articles, conference proceedings articles and posted content with author affiliations. On a cold start a compact overview of the 16 December 2026 snapshot shows the first 18 selected journal papers and matching map and chart totals. A worker hydrates the archive and checks for new registrations. The world view uses simplified outlines and downloads the detailed map on zoom. Automatic updates use a ten-minute overlap and a six-hour catch-up window, follow API cursors and deduplicate by DOI. The browser skips scheduled checks in hidden tabs and waits until the next check is due after a fresh reload. After a long absence use History to fill earlier gaps. A history request can fetch earlier periods without a fixed cutoff. Select Stop to cancel a long import. Incomplete retrieval can leave gaps.

IndexedDB keeps the papers on the current device. Reopening reads a time index for the latest 24 hours. Previous, All loaded, longer intervals and History can load earlier stored records. Preferences, bookmarks and named views use local storage. Browser storage, available memory, network interruptions, API limits and indexing delays affect coverage. No fixed row cap applies. Data is fetched on demand and while the tab is open. No account secrets or private data are bundled.

Each DOI maps once, to the first author affiliation with a resolvable ROR identifier, city and country, US city and state, or institution name. Coordinates approximate institutional locations. Unmatched records are omitted. The local directory is a subset, so some papers are missed or mislocated. Topics are estimated with keyword matching on paper titles and venue names.

## Sources and licenses

* [Crossref REST API](https://www.crossref.org/documentation/retrieve-metadata/rest-api/) supplies publication metadata.
* [OpenAlex](https://openalex.org/) institution metadata (CC0) includes ROR identifiers, city names and coordinates. The lookup covers 9,000 institutions ordered by work count.
* [GeoNames](https://www.geonames.org/) cities15000 data ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)) has been filtered, normalized, indexed by city, country and US state, and combined with institution locations.
* Map geometry was adapted from [Natural Earth](https://www.naturalearthdata.com/) public-domain 1:50m country polygons and lakes.
* IBM Plex licenses are in the public directory.

## Development and GitHub Pages

Use Node.js 24 and run the following in the repository root.

```sh
npm ci
npm test
npm run check
npm run dev
```

Run `node scripts/evaluate-radar.mjs` to replay the bundled Radar edition. Run `npm run build` to regenerate the static site in `docs`. It also rebuilds the compressed data, opening overview, simplified map and content-hashed worker. Run `npm run prebuild` after changing those inputs during development. Test with `npm run preview`. Commit source and the rebuilt docs folder together. The Pages publishing source is the docs folder of main. The static build uses relative asset URLs and queries Crossref directly over HTTPS. Only public web assets belong in docs.
