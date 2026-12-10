<!-- Rule-sync: 555abad9c391 -->

# Collection Seed Data

Seed and fixture data covers 0, 1, 5, 50 and 500 records for anything that renders a collection.

## Content

Every layout failure this module describes is invisible at the record count a developer happens to
have locally. A layout that only breaks at 500 rows, or only when a result is empty, or only when
one name is three times longer than the rest, is a layout that gets found in production by someone
who cannot reproduce it. Skewing the seed deliberately moves that discovery to the machine where the
fix is one edit away.

### What Belongs Here

This page sets which record counts seed and fixture data covers for a collection.

### What Does Not

| Not this                                | It goes here instead                                |
| --------------------------------------- | --------------------------------------------------- |
| How a list page keeps its height steady | [Content-Sized Regions](./content-sized-regions.md) |
