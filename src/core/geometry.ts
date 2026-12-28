import { z } from 'zod';

export const rectSchema = z.object({
  x: z.number(),
  y: z.number(),
  width: z.number(),
  height: z.number(),
});
export type Rect = z.infer<typeof rectSchema>;

/** What an overlay window needs to know about the monitor it lives on (all values in DIP). */
export const overlayDisplaySchema = z.object({
  displayId: z.number(),
  bounds: rectSchema,
  workArea: rectSchema,
  scaleFactor: z.number().positive(),
  primary: z.boolean(),
  /** A full-screen app fills this monitor: the animals hide. */
  hidden: z.boolean().optional(),
});
export type OverlayDisplay = z.infer<typeof overlayDisplaySchema>;
