# Movie data

The numbered catalog files are an edited selection from [The Ultimate 1Million Movies Dataset (TMDB + IMDb)](https://www.kaggle.com/datasets/alanvourch/tmdb-movies-daily-updates) by Alan Vourch, published on Kaggle under the [Apache License, Version 2.0](LICENSE.txt). This edition uses the December 13, 2026 snapshot.

The selection retains a subset of movie facts, removes duplicate IDs, normalizes missing fields, compresses genre and poster references, and rounds scores. Selection favors films with substantial voting activity, reported grosses or popularity, with additional coverage for early cinema and 2026 releases. Popularity and valid IDs are from the [TMDB daily movie export](https://developer.themoviedb.org/docs/daily-id-exports) dated December 13, 2026. The catalog excludes entries flagged as adult or video in that export. A film can be missing, misclassified or have incomplete reporting.

The American films filter uses production countries from the same dataset. The file american.js identifies 31,564 titles with “United States” or “United States of America” among their credits. The match uses the catalog’s TMDB IDs with IMDb IDs or matching poster paths for older calendar entries. The worldwide view includes titles without country data. A US theatrical screening by itself does not determine a film’s origin. The default US catalog includes these productions and all titles in the US opening index, adding 1,631 entries. The American productions only setting uses the original country filter.

Information courtesy of [IMDb](https://www.imdb.com/). This product uses the TMDB API but is not endorsed or certified by TMDB. Posters, marks and underlying source materials belong to their respective owners.

The original 2026 U.S. and Canadian theatrical index is kept separately in films.js. Its release dates and critic scores come from the sources listed in the [project notes](../README.md).

## Critic scores

The scores0.js through scores2.js files contain an extract of [Wikidata](https://www.wikidata.org/wiki/Wikidata:Licensing) structured data under [CC0](https://creativecommons.org/publicdomain/zero/1.0/). These scores supplement the original calendar on the December 13, 2026 catalog. They are dated observations and can differ from current values.

Records join by IMDb ID (P345). Review scores (P444) must name the source (P447) and scoring method (P459). For Rotten Tomatoes (Q105584) only Tomatometer (Q108403393) percentages are accepted. For Metacritic (Q150248) only Metascore (Q106515043) values out of 100 are accepted. Each source uses the latest available date (P585) through the snapshot, excluding conflicting values at the same date. The original calendar's existing scores take precedence. No audience score is substituted for a missing critic score. Movie links use P1258 and P1712 where available.

The compact arrays hold Tomatometer, Metascore, Rotten Tomatoes movie slug and Metacritic movie slug, with unused trailing fields omitted. Regenerate the starter grid after updating these files.

Files in catalog/fast are generated gzip-compressed JSON versions of the same catalog and scores. The fast loader retains the original storage keys and divides records by US production credits. The same sources and licenses apply to both representations.

## US theatrical openings

The selective opening index records a single US theatrical date per matched film. It is independent of the American production filter. Domestic box office sources may include Canada. Dates can differ from festival premieres, international debuts or the later wide opening. The index does not show current theater availability. It covers 9,705 catalog entries and has gaps, especially for early and independent films.

The original calendar supplies 2026 wide and limited releases. Reissues, events and carryovers cannot qualify as a new 2026 opening. Older titles are excluded when the original release predates the calendar year by more than one year. Earlier runs are indexed separately, including the original dates of films that returned in 2026.

Historical dates were matched on normalized film title and proximity to the original release. Multiple nearby candidates were excluded. Sources include [domestic movie budgets and grosses](https://github.com/learn-co-curriculum/dsc-phase-2-project-v3), [Box Office Mojo theater counts and releases](https://github.com/AdamCanady/boxofficemojo), [annual domestic charts](https://github.com/PeneLoopy/BUA_400_Demo), [weekend openings](https://github.com/MSeleka/CISC5380-Python-Project), [The Numbers theatrical releases](https://github.com/aarushgoyal06/movieanalyzer), and [domestic sales](https://github.com/nbiish/GVSU-spring2024). Some earlier US productions with reported grosses use [Rotten Tomatoes original release dates](https://github.com/harryroper96/rotten_tomatoes) close to the catalog date when an opening chart was unavailable. These are estimates. Data matches and dates may contain errors.

The script openings.js groups numeric film ordinals by date. When updating the catalog, remap those ordinals by stable film key before publishing. The check.cjs script verifies uniqueness, representative original openings, the 2026 release types and a fingerprint of the indexed keys.
