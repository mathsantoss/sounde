# Sistema AR — `@sounde/ar-engine`

O motor de realidade aumentada foi totalmente extraído para `packages/ar-engine` (`@sounde/ar-engine`), sem qualquer dependência de React, Zustand ou Web Audio.

## Módulos

- `HandTrackingController.ts` — wrapper do MediaPipe `HandLandmarker` com fallback GPU → CPU
- `oneEuroFilter.ts` — suavização adaptativa de landmarks sem lag em movimentos rápidos
- `pinchStateMachine.ts` — histerese, cooldown de 250 ms, `DwellTimer`, `isFist`, `isOpenPalm`, `isPeaceSign`
- `arGeometry.ts` — transformação `object-cover` espelhada para alinhar câmera e canvas
- `geometry.ts` — interseção exata de segmentos (`segmentsIntersect`) e curva não-linear de velocidade (`velocityCurve`)

## Motores por Recurso (`packages/ar-engine/src/modes/`)

### 1. Cordas AR (`/ar/cordas` — `ArStringsEngine`)
- **Cria cordas?** Sim (pinça nas duas mãos).
- **Menu Mão Esquerda:** Sustain, Escala, Espessura, Apagar Tudo.
- **Menu Mão Direita:** Instrumento, Fundo/Ambiência, Esqueleto, Volume.

### 2. Acordes AR (`/ar/acordes` — `ArChordsEngine`)
- **Cria cordas?** **Não.**
- **Gestos:** mão esquerda escolhe o grau da escala (1–5 dedos); mão direita define o voicing (Maior / Menor / Maj7 / Dom7) e a oitava pela altura.
- **Menu Mão Esquerda:** Tom `-1`, Tom `+1`, Sustain, Esqueleto.
- **Menu Mão Direita:** Trava de Voicing (`Auto`, `Major`, `Minor`, `Maj7`), Timbre, Volume.

### 3. Bateria AR (`/ar/bateria` — `ArDrumsEngine`)
- **Cria cordas?** **Não.**
- **Gestos:** baquetas neon nas duas mãos; colisão dinâmica contra pads flutuantes.
- **Menu Mão Esquerda:** Mute individual de `Kick`, `Snare`, `Hi-Hat`, Reset Pads.
- **Menu Mão Direita:** Alcance da baqueta (`Curta`, `Normal`, `Longa`), Esqueleto, Volume.

## Mobile-First
No desktop/landscape os menus ficam ancorados nas laterais sem cobrir o centro. Em mobile portrait, o componente `DualHandVirtualMenu` recolhe ambos os menus em abas inferiores (**Mão Esq.** / **Mão Dir.**) respeitando `env(safe-area-inset-bottom)`.
