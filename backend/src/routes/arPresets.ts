import { Hono } from 'hono';
import { DRUM_PADS } from '@sounde/shared';

export interface ArModeMenuPreset {
  id: 'cordas' | 'acordes' | 'bateria';
  route: string;
  label: string;
  createsStrings: boolean;
  description: string;
  leftHandMenu: Array<{ id: string; label: string; hint: string }>;
  rightHandMenu: Array<{ id: string; label: string; hint: string }>;
}

const AR_MODE_PRESETS: ArModeMenuPreset[] = [
  {
    id: 'cordas',
    route: '/ar/cordas',
    label: 'Cordas AR',
    createsStrings: true,
    description: 'Crie cordas neon no ar com pinça nas duas mãos e toque cruzando com o indicador.',
    leftHandMenu: [
      { id: 'sustain', label: 'Sustain', hint: 'Prolonga vibração das cordas' },
      { id: 'scale', label: 'Escala', hint: 'Trava afinamento por escala' },
      { id: 'thickness', label: 'Espessura', hint: 'Fina, média ou grossa' },
      { id: 'clear', label: 'Apagar', hint: 'Remove todas as cordas no ar' },
    ],
    rightHandMenu: [
      { id: 'instrument', label: 'Instrumento', hint: 'Cordas, piano, synth ou guitarra' },
      { id: 'ambience', label: 'Fundo', hint: 'Chuva, brisa, mar, vinil ou cosmos' },
      { id: 'volume', label: 'Volume', hint: 'Controle contínuo 0–100%' },
      { id: 'skeleton', label: 'Esqueleto', hint: 'Exibir/ocultar landmarks da mão' },
    ],
  },
  {
    id: 'acordes',
    route: '/ar/acordes',
    label: 'Acordes AR',
    createsStrings: false,
    description: 'Toque acordes completos por gestos sem criar cordas: esquerda define grau, direita define voicing.',
    leftHandMenu: [
      { id: 'transposeDown', label: 'Tom -1', hint: 'Desce meio tom' },
      { id: 'transposeUp', label: 'Tom +1', hint: 'Sobe meio tom' },
      { id: 'sustain', label: 'Sustain', hint: 'Segura acorde por mais tempo' },
      { id: 'skeleton', label: 'Esqueleto', hint: 'Exibir/ocultar landmarks' },
    ],
    rightHandMenu: [
      { id: 'voicingAuto', label: 'Auto', hint: 'Dedos da mão direita escolhem o voicing' },
      { id: 'voicingMajor', label: 'Maior', hint: 'Trava em acorde maior' },
      { id: 'voicingMinor', label: 'Menor', hint: 'Trava em acorde menor' },
      { id: 'voicingMaj7', label: 'Maj7', hint: 'Trava em sétima maior' },
    ],
  },
  {
    id: 'bateria',
    route: '/ar/bateria',
    label: 'Bateria AR',
    createsStrings: false,
    description: 'Baquetas neon nas duas mãos com pads flutuantes de resposta dinâmica por velocidade.',
    leftHandMenu: [
      { id: 'muteKick', label: 'Kick', hint: 'Ativa/silencia bumbo' },
      { id: 'muteSnare', label: 'Snare', hint: 'Ativa/silencia caixa' },
      { id: 'muteHihat', label: 'Hi-Hat', hint: 'Ativa/silencia chimbal' },
      { id: 'resetPads', label: 'Reset', hint: 'Limpa energia dos pads' },
    ],
    rightHandMenu: [
      { id: 'stickShort', label: 'Curta', hint: 'Baqueta compacta (mobile)' },
      { id: 'stickNormal', label: 'Normal', hint: 'Alcance equilibrado' },
      { id: 'stickLong', label: 'Longa', hint: 'Alcance amplo para palco' },
      { id: 'volume', label: 'Volume', hint: 'Nível da bateria' },
    ],
  },
];

export function createArPresetsRouter() {
  return new Hono()
    .get('/', (c) => {
      return c.json({
        modes: AR_MODE_PRESETS,
        drumPads: DRUM_PADS,
      });
    })
    .get('/:mode', (c) => {
      const mode = c.req.param('mode');
      const preset = AR_MODE_PRESETS.find((m) => m.id === mode);
      if (!preset) {
        return c.json({ error: `Modo AR "${mode}" não encontrado.` }, 404);
      }
      return c.json({ mode: preset, drumPads: mode === 'bateria' ? DRUM_PADS : [] });
    });
}
