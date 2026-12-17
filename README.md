# Epicenters

Interactive world map and replay of newly registered scientific publications. The timeline groups actual Crossref DOI registration timestamps. These can lag publication, and typically resolve to seconds. Millisecond intervals show only the precision supplied by the source.

## Working with the terminal

* Both chart bars and automatic refresh default to five minutes. Choose another bar width in Activity, or set a custom interval from milliseconds to days. Refresh timing is independent. Use the footer selector to change it or switch to manual.
* Click a marker to see papers from one city. Click a title to view its mapped author, location source and DOI. Save a paper there, or use the feed bookmark to review saved work.
* Filters support topic estimates, publication dates, location, institution, author, publisher, venue, DOI search, type and excluded terms. Save common presets locally. The CSV button exports the filtered feed.
* The time controls jump to adjacent records, scrub through registrations, and change playback speed. History retrieves older UTC ranges. All displays the full loaded archive. The map shows the currently visible interval.
* Keyboard shortcuts include / for search, F for expanded map, Space to pause and Escape to clear a selection.

## Data flow

The client checks Crossref while open, with automatic refresh every five minutes by default. It includes journal articles, conference proceedings articles and posted content with author affiliations. On first load the client displays a bundled snapshot from 16 December 2026 and requests a six-hour window. It follows API cursors to retrieve subsequent pages, overlaps refreshes to catch delayed additions and deduplicates by DOI. A history request can fetch earlier periods without a fixed cutoff. Select Stop to cancel a long import. Incomplete retrieval can leave gaps.

IndexedDB keeps the papers on the current device. Preferences, bookmarks and named views use local storage. Browser storage, available memory, network interruptions, API limits and indexing delays affect coverage. No fixed row cap applies. Data is fetched on demand and while the tab is open. No account secrets or private data are bundled.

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

Run `npm run build` to regenerate the static site in `docs`. Test with `npm run preview`. Commit source and the rebuilt docs folder together. The Pages publishing source is the docs folder of main. The static build uses relative asset URLs and queries Crossref directly over HTTPS. Only public web assets belong in docs.
