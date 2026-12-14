# Movies

[Open the movie grid](https://marcusjmccarty.github.io/marquee-2026/)

The homepage shows five posters across on desktop. Open **All Years** for three vertical columns of years, categories and filters. Small screens use three tabs. American films start in 1890. The worldwide catalog has eight films from earlier years. Personal views show the years in those collections. The banner and poster controls follow the same order, Watchlist, Watched and the active list. Search finds titles, alternate titles and directors. Press `/` to focus search.

- The **gear** opens Settings. The default catalog includes 31,564 films with production credits in the United States, including international co-productions. Select **All films** for the worldwide catalog. This setting applies to the main grid. **Add films** returns there with your list active. Your saved films always stay accessible.
- The **star** adds to the active list. The single list menu in the banner shows the active name, or **My List** if you have no lists. A checkmark shows the destination, and a search box appears with six or more lists. Use the arrow keys to move between rows and actions. Select a name to send stars there, choose **Open** to visit a list, or use **New list** or **View all lists**. Opening a list also makes it active. With no lists yet, the first star asks for a name and adds the movie. Tap the star again to remove the film from that list. Rated and reviewed films have a confirmation step. Earlier rankings are preserved as an editable **Saved picks** list.
- The **bookmark** saves to Watchlist and the **eye** toggles Watched. Both work independently of the active list.
- Choose **View all lists** to manage your lists. Drag a poster or use the yellow number to set a position. On touchscreens, drag the number. In a ranked list, the number sits at the top left and the release date moves to the bottom left. **Rate & review** adds a note and an optional score from 0.5 to 10. The left half of each star gives half a point. Arrow keys work too. Open a poster to review the same movie separately in another list.
- Each view and each individual list remembers its search, filters, ordering and scroll position. Browser Back, Forward and reload work too. **All Years** opens the filters. **Clear all** resets the current view.
- Lists, ratings, reviews, settings and browsing state stay in the current browser profile for this site. Opening a local file and visiting the hosted site use separate storage. Clearing site data removes these records.

## Moving your lists

Open **Import / Export** in the active list menu or in Settings. Choose **Preview import** before saving. There is no account or background sync.

- Paste a shared list link, movie links from IMDb, TMDB or Letterboxd, or one title and year per line like The Matrix (1999). You can select movies on another page and copy them directly. The preview reports skipped movies and duplicates. It never imports automatically.
- A public IMDb or Letterboxd list or watchlist URL sends that page address to [Jina Reader](https://jina.ai/reader/) when you preview. Only known public paths and page numbers are used. The returned page can be incomplete or unavailable. Compare the count and order. Use **Load next page** when the page includes a link to the following page of the same list. If a Letterboxd title has several possible releases, select the correct year in the preview. Copy the movies directly for private or blocked pages. Copied movies and shared site links are processed locally.
- **Copy list link** shares the name and ordered films. Check **Include my ratings** to add the scores. Anyone with the link can read it. Reviews are excluded. Very long links can be truncated by messaging apps.
- **Copy for IMDb** formats a ranking with [links in an IMDb list description](https://help.imdb.com/article/imdb/track-movies-tv/how-do-i-create-a-link-in-one-of-my-descriptions/GFC4688CN69BSF4M). Paste it in the description of an IMDb list. Use **Add individual movies** for direct links and IDs to create entries in the IMDb editor. The site does not access your IMDb account.

### Backups & CSV

Expand this section for local files. Files are read on this device.

- **Download full backup** saves every list and its order, active list, ratings, reviews, Watchlist and Watched in JSON. Choose this file on another device and review the totals before restoring. Watchlist and Watched merge without duplicates. An identical list is skipped and a different list with the same name gets a numbered copy. Browsing preferences stay on the device.
- The file picker accepts IMDb CSV, [Letterboxd CSV](https://letterboxd.com/about/importing-data/) or ZIP, CSV with TMDB movie IDs, and Trakt JSON arrays containing movie details. For a Letterboxd ZIP choose one file at a time. For ratings and reviews together choose reviews.csv where available. For CSV use UTF-8 with an IMDb ID, TMDB ID, or title and release year. Personal scores use the Your Rating, Rating10 or MyRating10 columns on a ten-point scale. Letterboxd Rating values convert from five stars. The preview shows example scores.
- Matching checks the worldwide catalog. Ambiguous title-year matches and unknown IDs are skipped. Save the unmatched titles from the preview for manual review. The first occurrence of each film in list order is kept. Multiple diary entries, dates, tags and rewatch counts are outside the list model.
- Import to a **new list** for ordered movies with notes and scores. You can mark those movies watched at the same time. Choosing **Watchlist** or **Watched** alone saves membership only.
- **Full CSV** contains the list, film IDs, reviews and exact ratings. Letterboxd and IMDb-style CSV exports round half points to a whole point out of ten. The IMDb-style file is for interoperability with tools that read IMDb export columns. Keep the JSON backup as the original copy.

## Catalog

This edition includes 67,267 entries across 141 years. Every year from 1887 to 2026 is represented, along with a single earlier film from 1874. Coverage is selective. The [catalog notice](catalog/NOTICE.md) describes the sources and changes.

**Top rated** weights IMDb ratings using 25,000 prior votes at 6.5. **Top 250 of all time** restricts the same calculation to the top 250 eligible titles in the selected catalog. This is an independent list. The separate IMDb sort orders the reported ratings directly. **Most popular** uses TMDB's December 13, 2026 popularity snapshot. **Box office** uses reported worldwide grosses in nominal USD, with missing values last. The metadata is a snapshot. There are 23,264 Tomatometer scores and 10,557 Metascores. Use **Ratings → All three** to see titles with both critic scores and an IMDb rating. Some figures may be missing or change.

The 2026 theaters filter retains the original US and Canadian calendar and its release types, first listed dates, reissues, filmed performances and earlier carryovers. Its primary calendar sources include [The Numbers](https://www.the-numbers.com/movies/release-schedule/2026) and [Box Office Mojo](https://www.boxofficemojo.com/year/2026/). Additional references include [FilmDraft](https://filmdraft.co/charts?all=1&chart=imdb&season=2026), [Movie Auditor](https://movieauditor.org/), [Rotten Tomatoes](https://www.rottentomatoes.com/), [Metacritic](https://www.metacritic.com/), Wikipedia, Cinemeta and [TMDB metadata](https://www.kaggle.com/datasets/asaniczka/tmdb-movies-dataset-2023-930k-movies). Posters load on demand from TMDB, MetaHub and distributors. Information courtesy of [IMDb](https://www.imdb.com/). This product uses the TMDB API but is not endorsed or certified by TMDB.

## Maintenance

GitHub Pages publishes the root of main without a build. Run `node check.cjs` to check data integrity and syntax. With jsdom available, run `node test-ui.cjs`, `node test-navigation.cjs`, `node test-transfer.cjs` and `node test-links.cjs` to exercise the interface and navigation without loading external posters.

Only two scripts start on page load. The transfer tool loads on demand. Up to three recent grids are retained, each with at most 300 posters. The first screen renders 15 real films and adds more rows as the reader scrolls. On the hosted site, browsers with gzip streaming support fetch pre-ranked compressed files from catalog/fast in parallel. The default American catalog uses 2.68 MB of compressed film data. The other 3.35 MB loads on demand for worldwide browsing, saved items outside the US set, global charts in saved views and file transfers. Content hashes let the browser reuse unchanged files. Existing posters stay in place as data arrives. Opening index.html locally, an unsupported browser or a failed compressed download uses the original catalog scripts.

With Node 22 or newer and jsdom, run **node test-fast.cjs** to check the compressed HTTP loader against the source records, their order, saved films and the transition between scopes.

After changing the movie data or catalog merge, run **node build-front.cjs** to refresh catalog/front.js and its compressed files in catalog/fast. After editing app.js, navigation.js, lists.js or catalog/front.js, run **node build-start.cjs** to regenerate start.js. Publish the generated files alongside the code. Run **node build-front.cjs --check** to verify the starter rows are in sync. Bump the asset versions in index.html on deployment when changing these assets.

The numbered catalog scripts contain tuples of TMDB ID, title, date, poster basename, IMDb numeric string, popularity, worldwide gross, runtime in minutes, genre bit mask, director, IMDb rating in tenths, rating count and optional alternate title. The first file defines the genre order. The original calendar remains in films.js. The join in merge.js preserves the original watchlist keys and uses IDs for other titles. When replacing the snapshot, update the script list, file count, production-country keys and coverage notes together.
