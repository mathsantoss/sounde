import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import {
  FRETBOARD_INSTRUMENTS,
  INSTRUMENT_OPTIONS,
  SYNTH_STYLE_OPTIONS,
} from '@sounde/shared';

export function createInstrumentsRouter() {
  return new Hono()
    .get('/', (c) => {
      return c.json({
        fretboardInstruments: FRETBOARD_INSTRUMENTS,
        stageInstruments: INSTRUMENT_OPTIONS,
        synthStyles: SYNTH_STYLE_OPTIONS,
      });
    })
    .get('/:id', (c) => {
      const id = c.req.param('id');
      const instrument = FRETBOARD_INSTRUMENTS.find((item) => item.id === id);
      if (!instrument) {
        throw new HTTPException(404, { message: `Instrumento "${id}" não encontrado.` });
      }
      return c.json({ instrument });
    });
}
