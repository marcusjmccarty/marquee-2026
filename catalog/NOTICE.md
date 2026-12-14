# Movie data

The numbered catalog files are an edited selection from [The Ultimate 1Million Movies Dataset (TMDB + IMDb)](https://www.kaggle.com/datasets/alanvourch/tmdb-movies-daily-updates) by Alan Vourch, published on Kaggle under the [Apache License, Version 2.0](LICENSE.txt). This edition uses the December 13, 2026 snapshot.

The selection retains a subset of movie facts, removes duplicate IDs, normalizes missing fields, compresses genre and poster references, and rounds scores. Selection favors films with substantial voting activity, reported grosses or popularity, with additional coverage for early cinema and 2026 releases. Popularity and valid IDs are from the [TMDB daily movie export](https://developer.themoviedb.org/docs/daily-id-exports) dated December 13, 2026. The catalog excludes entries flagged as adult or video in that export. A film can be missing, misclassified or have incomplete reporting.

The American films filter uses production countries from the same dataset. The file american.js identifies 31,564 titles with “United States” or “United States of America” among their credits. The match uses the catalog’s TMDB IDs with IMDb IDs or matching poster paths for older calendar entries. The worldwide view includes titles without country data. A US theatrical screening by itself does not determine a film’s origin.

Information courtesy of [IMDb](https://www.imdb.com/). This product uses the TMDB API but is not endorsed or certified by TMDB. Posters, marks and underlying source materials belong to their respective owners.

The original 2026 U.S. and Canadian theatrical index is kept separately in films.js. Its release dates and critic scores come from the sources listed in the [project notes](../README.md).
