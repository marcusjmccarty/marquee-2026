# Performance checks

The comparison uses the same browser and GitHub Pages host. The test page substitutes memory storage for both browser storage APIs, so its watched actions and sample lists do not change saved user data.

## Release 17 scrolling and startup

The browser comparison used a 1,210 × 790 frame with 1,200 results. Starting at the grid, scroll down 23 rows in half-row steps, then reverse, allowing two animation frames per position. The figures below are medians of five warm runs per version with alternating test order. The initial run of each version was excluded. The two versions used the same catalog and poster hosts.

| Measurement over 93 positions | Release 16 | Release 17 |
| --- | ---: | ---: |
| Total JavaScript time in the grid update function | 131.7 ms | 39.2 ms |
| 95th percentile grid update | 4.2 ms | 1.6 ms |
| Bounding rectangle reads during grid updates | 835 | 0 |
| Previously seen cards built again | 85 | 45 |
| 95th percentile frame interval, averaged over two frames | 17.1 ms | 17.15 ms |
| First poster request after navigation | 37 ms | 30 ms |
| Full catalog ready | 176 ms | 181 ms |

The grid update now spends about 70% less time in JavaScript. Frame intervals were similar. The browser still needs time to paint and decode images. The measurement counts calls to getBoundingClientRect inside renderWindow. Initial sizing and resize still measure geometry.

The first row of images is preloaded. The default order can show 120 films while catalog packets load, up from 15. The extra rows cost about 19 KB gzipped. Full catalog timing varied across warm runs. The 5 ms median difference was small relative to the variation. After these measurements the extra rows were made asynchronous and packet decompression was moved earlier. The grid code was unchanged. The test suite covers early and late arrivals, restored positions, and the changeover to the full results.

On a 390-pixel viewport the grid kept 30 cards mounted during deep browsing. Opening My Lists and returning restored the same visible movies at the same coordinates. Switching the target, starring a movie and visiting a different list preserved the selected target.

## Previous comparison through release 16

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
