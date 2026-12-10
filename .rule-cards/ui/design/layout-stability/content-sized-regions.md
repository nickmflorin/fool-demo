<!-- Generated from .rule-library/ui/design/layout-stability/content-sized-regions.md by `yarn rules:build` — edit the library file, never this one. Rule body: c0a18393fef6 -->

# Content-Sized Regions

A region whose size follows its content moves whatever shares its axis as the content changes. A
page frame owns the height a collection would otherwise take, and no two content-sized regions share
an axis.

## The Page Frame Owns the Height
- **A list or table page does not grow with its rows: the frame is a column that fills the viewport, and the row region is the one part that scrolls, so the page height is the same at 0 rows and at 500.**
- **`min-h-0` on both the frame and the row region is required.**

## Regions of Unknown Size Never Compete for One Axis
- **Two siblings that both size to their content on the same axis are disallowed.**

Full rule: .rule-library/ui/design/layout-stability/content-sized-regions.md
