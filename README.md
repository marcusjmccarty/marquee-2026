# Marquee 2026

[Open the theatrical calendar](https://marcusjmccarty.github.io/marquee-2026/)

A static poster grid for the 2026 US and Canadian theatrical market. Browse in chronological order, choose a month, search a title or director, or sort by any rating. The bookmark control saves a watchlist in the current browser. No sign-in, cookies or API keys are needed.

## What counts

The snapshot covers dated theatrical openings, including limited engagements, filmed performances, and reissues. Each title appears once. A subsequent wide expansion changes the release type and leaves the initial listed date in place. Films reported in the 2026 domestic box office that opened in earlier years have their own Carryovers section. The December 13 snapshot separates later scheduled releases. Schedules, artwork availability and scores can change.

Primary calendars and charts include [The Numbers](https://www.the-numbers.com/movies/release-schedule/2026) and [Box Office Mojo](https://www.boxofficemojo.com/year/2026/). This is a best-effort personal index. Local, festival-only and undated exhibitions may be missing. A date on a release schedule cannot establish that every planned screening took place.

## Ratings and artwork

- IMDb user ratings use the 10-point scale. Information courtesy of [IMDb](https://www.imdb.com/).
- [Rotten Tomatoes](https://www.rottentomatoes.com/) shows the Tomatometer percentage of positive critic reviews.
- [Metacritic](https://www.metacritic.com/) provides the 100-point critic Metascore.
- Other reference sources include [FilmDraft](https://filmdraft.co/charts?all=1&chart=imdb&season=2026), [Movie Auditor](https://movieauditor.org/), Wikipedia, Cinemeta, and [TMDB film metadata](https://www.kaggle.com/datasets/asaniczka/tmdb-movies-dataset-2023-930k-movies). Where an exact review link is unavailable, the score opens a title search on the relevant service.
- Posters are loaded on demand from TMDB, MetaHub, distributors and other film publicity sources. Images and brand marks belong to their owners. This independent, noncommercial project is not endorsed or certified by TMDB or any rating service.

Missing values appear as dashes. Each available rating is independent. A missing rating is never treated as zero. A title card appears when there is no usable poster.

## Maintenance

GitHub Pages publishes the repository root on main. The site runs without a build or an external database. Open index.html in a browser for a local preview. Run `node check.cjs` for the data and file checks.

The reviewed snapshot is in films.js, with one JSON object per line. Keys t, d and k are title, listed release date and release category. Fields i, r and m hold IMDb, Tomatometer and Metascore. Other optional fields include an alternate title, director, runtime, genres, poster reference, IMDb title ID and review link slug. Keep the cutoff in app.js and the date filter in index.html consistent when preparing a new edition.
