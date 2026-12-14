# Movies

[Open the movie grid](https://marcusjmccarty.github.io/marquee-2026/)

The homepage shows five posters across on desktop. Open **All Years** to choose a release year, browse by category, sort the grid or combine filters. Search finds titles, alternate titles and directors. Press `/` to focus search.

- The **gear** opens Settings. The default catalog includes 31,564 films with production credits in the United States, including international co-productions. Select **All films** for the worldwide catalog. This setting applies to discovery and the Add films search. Your saved films always stay accessible.
- The **star** adds to the active list. The single list menu in the banner shows the active name, or **My lists** if you have no lists. Select a name to send stars there, choose **Open** to visit a list, or use **New list** or **View all lists**. Opening a list also makes it active. With no lists yet, the first star asks for a name and adds the movie. Tap the star again to remove the film from that list. Rated and reviewed films have a confirmation step. Earlier rankings are preserved as an editable **Saved picks** list.
- The **bookmark** saves to Watchlist and the **eye** toggles Watched. Both work independently of the active list.
- Choose **View all lists** to manage your lists. Drag a poster or use the yellow number to set a position. On touchscreens, drag the number. **Review** adds a note and an optional score out of 10. **Lists & reviews** on the film details lets you add it to another list with a separate review.
- Each view and each individual list remembers its search, filters, ordering and scroll position. Browser Back, Forward and reload work too. **All Years** opens the filters. **Clear all** resets the current view.
- Lists, ratings, reviews, settings and browsing state stay in the current browser profile for this site. Opening a local file and visiting the hosted site use separate storage. Clearing site data removes these records.

## Catalog

This edition includes 67,267 entries across 141 years. Every year from 1887 to 2026 is represented, along with a single earlier film from 1874. Coverage is selective. The [catalog notice](catalog/NOTICE.md) describes the sources and changes.

**Top rated** weights IMDb ratings using 25,000 prior votes at 6.5. **Top 250 of all time** restricts the same calculation to the top 250 eligible titles in the selected catalog. This is an independent list. The separate IMDb sort orders the reported ratings directly. **Most popular** uses TMDB's December 13, 2026 popularity snapshot. **Box office** uses reported worldwide grosses in nominal USD, with missing values last. The metadata is a snapshot. Some figures may be missing or change.

The 2026 theaters filter retains the original US and Canadian calendar and its release types, first listed dates, reissues, filmed performances and earlier carryovers. Its primary calendar sources include [The Numbers](https://www.the-numbers.com/movies/release-schedule/2026) and [Box Office Mojo](https://www.boxofficemojo.com/year/2026/). Additional references include [FilmDraft](https://filmdraft.co/charts?all=1&chart=imdb&season=2026), [Movie Auditor](https://movieauditor.org/), [Rotten Tomatoes](https://www.rottentomatoes.com/), [Metacritic](https://www.metacritic.com/), Wikipedia, Cinemeta and [TMDB metadata](https://www.kaggle.com/datasets/asaniczka/tmdb-movies-dataset-2023-930k-movies). Posters load on demand from TMDB, MetaHub and distributors. Information courtesy of [IMDb](https://www.imdb.com/). This product uses the TMDB API but is not endorsed or certified by TMDB.

## Maintenance

GitHub Pages publishes the root of main without a build. Run `node check.cjs` to check data integrity and syntax. With jsdom available, run `node test-ui.cjs` and `node test-navigation.cjs` to exercise the interface and navigation without loading external posters.

The first screen uses a small set of real rows from both default views. The browser starts the remaining catalog scripts in parallel after the initial grid, then processes them in order. The app preserves the displayed posters when the full catalog is ready. Search and saved views that need additional records wait for the full catalog.

After changing the movie data or catalog merge, run **node build-front.cjs** to refresh catalog/front.js. Run **node build-front.cjs --check** to verify the starter rows are in sync. Bump the asset versions in index.html on deployment when changing these assets.

The numbered catalog scripts contain tuples of TMDB ID, title, date, poster basename, IMDb numeric string, popularity, worldwide gross, runtime in minutes, genre bit mask, director, IMDb rating in tenths, rating count and optional alternate title. The first file defines the genre order. The original calendar remains in films.js. The join in merge.js preserves the original watchlist keys and uses IDs for other titles. When replacing the snapshot, update the script list, file count, production-country keys and coverage notes together.
