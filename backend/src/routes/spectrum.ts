import { Hono } from 'hono';
import { z } from 'zod';
import {
  SPECTRUM_BANDS,
  clampFrequency,
  frequencyToNeonHex,
  frequencyToNoteInfo,
  getSpectrumBand,
  suggestedLengthForFrequency,
  suggestedThicknessForFrequency,
} from '@sounde/shared';

const HarmonicQuerySchema = z.object({
  fundamental: z.coerce.number().min(20).max(2000).default(55),
  count: z.coerce.number().int().min(1).max(16).default(8),
});

export function createSpectrumRouter() {
  return new Hono()
    .get('/bands', (c) => {
      return c.json({ bands: SPECTRUM_BANDS });
    })
    .get('/harmonics', (c) => {
      const parsed = HarmonicQuerySchema.safeParse({
        fundamental: c.req.query('fundamental'),
        count: c.req.query('count'),
      });
      if (!parsed.success) {
        return c.json({ error: 'Parâmetros inválidos.', details: parsed.error.flatten() }, 400);
      }
      const { fundamental, count } = parsed.data;
      const series = Array.from({ length: count }, (_, idx) => {
        const order = idx + 1;
        const frequency = clampFrequency(fundamental * order);
        return {
          order,
          frequency,
          note: frequencyToNoteInfo(frequency),
          band: getSpectrumBand(frequency),
          color: frequencyToNeonHex(frequency),
          lengthRatio: suggestedLengthForFrequency(frequency),
          thickness: suggestedThicknessForFrequency(frequency),
        };
      });
      return c.json({ fundamental, count, series });
    });
}
