# Performance checks

The comparison uses the same browser and GitHub Pages host. The test page substitutes memory storage for both browser storage APIs, so its watched actions and sample lists do not change saved user data.

## Browser measurements

These are the second run of each version, after both sets of assets had been loaded. Times include two animation frames after the action. They are observations from this test environment.

| Operation | Previous | Updated |
| --- | ---: | ---: |
| First contentful paint | 76 ms | 80 ms |
| Catalog ready | 169 ms | 141 ms |
| First title search | 34 ms | 46 ms |
| Combined year/month/theatrical filter | 33 ms | 36 ms |
| US A–Z sorting | 67 ms | 32 ms |
| Restore 1,200 catalog results | 373 ms | 34 ms |
| Search after deep browsing | 52 ms | 33 ms |
| Worldwide A–Z sorting | 129 ms | 27 ms |
| First match of 1,000 imported IMDb IDs | 172 ms | 32 ms |
| Elements after deep restoration | 28,483 | 1,081 |
| Poster images after deep scrolling | 1,200 | 70 |

The first browser pass measured 383 ms versus 33 ms for deep restoration, 150 ms versus 29 ms for worldwide A–Z sorting, and 143 ms versus 47 ms for matching. Filtering and ordinary first searches remain in roughly the same range. First paint shows no meaningful improvement in the warm comparison.

The first load of the new assets took 1.31 seconds to finish the catalog. Its first paint was 616 ms. The previous version was already cached, so that pair cannot establish a cold-load improvement. Network conditions and poster hosts affect actual load times.

An additional six alternating Node/jsdom trials measured median worldwide sorting at 121.7 ms versus 32.0 ms, and ID matching at 140.6 ms versus 41.9 ms. The simulated DOM does not enable the windowed grid. Its catalog decoding increased from 72 ms to 113 ms with the compact representation and merged packets. Browser measurements are the relevant check for visible rendering and scrolling.

## Changes checked

- Nearby catalog rows are mounted while total scroll height is preserved. Watchlist and Watched use the same mechanism. Variable-height ranked reviews keep their existing layout.
- Scroll anchors survive view changes, screen-width changes and browser history. Focused poster controls stay mounted.
- A–Z order is calculated during the build. Filtered sorts work on matching results.
- Compact catalog fields preserve every original movie record, ID, rating, opening and order. Decoded packets are merged in rank order.
- Import ID maps are built separately from title matching. Recognized IDs avoid downloading the worldwide group.
- Font subsets are hosted with the site. The main font is 28,496 bytes. The IMDb subset is 2,800 bytes. Fallback lettering is loaded separately.
- List overview images use 154-pixel posters. Film details reuse the cached thumbnail while the larger image loads.
- Watched, bookmark and star updates locate the existing poster directly. Unchanged navigation state skips redundant storage writes.

## Reproducing

Install the pinned development dependencies with npm install, then run npm test. Run node build-front.cjs --check to check packed data and starter rows. The browser comparison is at qa/benchmark.html. It compares the previous release to the initial performance revision. Later fixes include resize anchoring, cached dialog previews and IMDb-ID search.

The suite covers all 67,267 source records, combined filters, list reviews and rankings, import/export round trips, storage errors, deep navigation, grid limits and responsive restoration.
