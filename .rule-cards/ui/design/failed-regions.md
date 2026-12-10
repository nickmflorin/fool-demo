<!-- Generated from .rule-library/ui/design/failed-regions.md by `yarn rules:build` — edit the library file, never this one. Rule body: 6f570ee30cbd -->

# Failed Regions

A failure replaces only the regions it stops. An error message never sits over one region with
another region blank beside it, at any width, whether the failure came from the server or the
client.

## Decide From What the Other Regions Still Have
- **Which outcome applies is a design decision for each page.**
- **A blank region beside a message is never an outcome.**
- **A region that collapses away is not a blank**, provided the layout closes up with no hole where it was, as `errorElement={null}` does for secondary content.
- **A region that can render except for one part keeps its shape.**

## Place the Message Where the Failure Stops
- **In place**: the message fills the failed region's own box, so the layout around it holds still.
- **Above**: the boundary sits on the nearest ancestor of every region the failure empties, above the split or the grid, and that ancestor draws no split or grid.

Full rule: .rule-library/ui/design/failed-regions.md
