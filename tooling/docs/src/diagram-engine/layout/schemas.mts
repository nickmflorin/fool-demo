import { z } from 'zod';

const DagrePointSchema = z.object({ x: z.number(), y: z.number() });

/**
 * Defines a node's box as dagre returns it, with `x` and `y` at the box's centre.
 */
export const DagreBoxSchema = z.object({
  height: z.number(),
  width: z.number(),
  x: z.number(),
  y: z.number(),
});

/**
 * Defines an edge's route and label position as dagre returns them, refused where the label has no
 * position.
 */
export const DagreEdgeSchema = z.object({
  points: z.tuple([DagrePointSchema, DagrePointSchema]).rest(DagrePointSchema),
  x: z.number(),
  y: z.number(),
});

/**
 * Defines an unlabelled edge's route and label position as dagre returns them, with the route's
 * first point standing in where the label has no position.
 *
 * Before layout, dagre adds the label offset to one dimension of the measured label: the width in a
 * top-to-bottom or bottom-to-top layout, and the height in a left-to-right or right-to-left one. It
 * gives the edge a label position only when the padded width and height are both above zero, so an
 * edge with an empty label may come back with none.
 */
export const DagreUnlabelledEdgeSchema = DagreEdgeSchema.partial({ x: true, y: true }).transform(
  ({ points, x = points[0].x, y = points[0].y }) => ({ points, x, y }),
);

export const DagreExtentSchema = z.object({ height: z.number(), width: z.number() });
