# Sounde — Neon Spectrum String Studio

Aplicação web modular em **React 19 + TypeScript + Vite 6 + Tailwind CSS v4 + Zustand** com backend **Hono + TypeScript + Zod**, projetada para criar, personalizar e tocar cordas com efeitos neon ao longo de todo o espectro audível (**20 Hz – 20 kHz**).

## Arquitetura Modular (Monorepo)

```text
sounde/
├── packages/
│   └── shared/          # Contratos Zod, tipos, matemática do espectro e presets nativos
├── apps/
│   ├── api/             # Backend Hono + TypeScript (routes -> services -> repositories)
│   └── web/             # Frontend React 19 + Tailwind v4 + Web Audio + Canvas 2D
│       └── src/
│           ├── modules/
│           │   ├── audio/     # AudioEngine (Karplus-Strong, harmônica, drones, reverb, delay, FFT)
│           │   ├── physics/   # StringPhysics (ondas estacionárias amortecidas e partículas)
│           │   ├── renderer/  # NeonStringRenderer (Canvas HiDPI, bloom neon, FFT e osciloscópio)
│           │   ├── events/    # StudioEventBus desacoplado da árvore React
│           │   └── api/       # Cliente HTTP tipado com fallback automático para localStorage
│           ├── store/         # Zustand store (estado isolado do loop 60fps)
│           └── components/    # UI modular (TopBar, StringListPanel, StringStage, StringInspector, MasterRack, PresetsModal)
```

## Recursos Principais

- **Cordas neon interativas**: clique ou arraste (strum) diretamente sobre as cordas para tocá-las.
- **Todo o espectro audível (20 Hz – 20 kHz)**: escala logarítmica, identificação automática de nota/oitava/cents e banda espectral (Sub-Bass até Brilliance).
- **Tamanho, espessura e brilho ajustáveis**: varie o comprimento visual de cada corda, espessura, intensidade de glow neon e cor automática do espectro ou personalizada.
- **Síntese em tempo real (Web Audio API)**:
  - Algoritmo físico **Karplus-Strong** (corda dedilhada real)
  - Síntese **Harmônica** aditiva (sobretons individuais)
  - Formas de onda clássicas (`sine`, `triangle`, `sawtooth`, `square`)
  - Modo **Sustain/Drone**, **Solo**, **Mute**, **Reverb** convolucional, **Delay** estéreo e **Filtro Low-Pass**.
- **Backend Hono + Persistência**: salve, carregue e exclua cenas personalizadas em `/api/scenes` (com fallback transparente para `localStorage` caso a API esteja offline), além de exportação/importação JSON e endpoint `/api/spectrum/harmonics`.

## Como Executar

```bash
npm install
npm run build
npm run dev       # Sobe Backend (3001) + Frontend (5173) juntos no mesmo terminal
```

## Testes & Verificação

```bash
npm run typecheck
npm run test
npm run build
```
