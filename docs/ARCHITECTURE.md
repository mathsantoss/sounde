# Arquitetura — Sounde Studio

O **Sounde Studio** utiliza uma arquitetura de **monorepo desacoplado por motores**, permitindo que cada domínio evolua de forma independente ou seja extraído para repositórios separados no futuro.

## Estrutura de Pastas

```text
sounde/
├── packages/
│   ├── shared/          # @sounde/shared — Contratos Zod, matemática de espectro, escalas, acordes e presets
│   ├── audio-engine/    # @sounde/audio-engine — Motor Web Audio independente (Karplus-Strong, harmônicos, drones, bateria, ambiência, WAV)
│   └── ar-engine/       # @sounde/ar-engine — Motor de visão computacional e gestos AR (MediaPipe, OneEuroFilter, modos isolados)
├── backend/             # @sounde/backend — API Hono + TypeScript + Zod + persistência atômica
├── frontend/            # @sounde/frontend — React 19 + Vite 6 + Tailwind v4 + shadcn/ui + React Router (mobile-first)
├── docs/                # Documentação técnica detalhada
└── scripts/dev.mjs      # Sobe backend (3001) e frontend (5173) juntos
```

## Fronteiras de Dependência (Zero Acoplamento)

| Pacote | Pode importar de | **Proibido** importar de |
| --- | --- | --- |
| `@sounde/shared` | `zod` | DOM, Node, React, `@sounde/*` |
| `@sounde/audio-engine` | `@sounde/shared`, Web Audio API | React, Zustand, MediaPipe, `backend`, `frontend` |
| `@sounde/ar-engine` | `@sounde/shared`, `@mediapipe/tasks-vision` | React, Zustand, Web Audio, `backend`, `frontend` |
| `@sounde/backend` | `@sounde/shared`, Hono, Node APIs | React, DOM, `audio-engine`, `ar-engine`, `frontend` |
| `@sounde/frontend` | `@sounde/shared`, `@sounde/audio-engine`, `@sounde/ar-engine` | internals de `backend/src/repositories` |

## Fluxo de Dados

```mermaid
flowchart LR
  FE["frontend (React 19 + shadcn/ui)"] --> AUDIO["@sounde/audio-engine"]
  FE --> AR["@sounde/ar-engine"]
  FE -->|"HTTP /api/*"| BE["backend (Hono)"]
  AUDIO --> SHARED["@sounde/shared"]
  AR --> SHARED
  BE --> SHARED
```

## Rotas do Frontend (Mobile-First)

| Rota | Página | Descrição |
| --- | --- | --- |
| `/` | `StudioStagePage` | Palco principal de cordas neon (desktop cockpit + mobile bottom nav) |
| `/instrumentos` | `InstrumentsPage` | Violão Aço, Clássico, Guitarra Single/Humbucker e Baixo (ex-modal "Braço") |
| `/cenas` | `ScenesPage` | Biblioteca, criação, importação e exportação JSON de cenas |
| `/ar` | `ArHubPage` | Hub para escolha do recurso de câmera AR |
| `/ar/cordas` | `ArStringsPage` | Criação e execução de cordas neon no ar |
| `/ar/acordes` | `ArChordsPage` | Acordes por gestos (**sem criação de cordas**) |
| `/ar/bateria` | `ArDrumsPage` | Bateria virtual neon com baquetas e pads |

## Gerenciamento de Estado (Zustand Slices)

Em `frontend/src/store/slices/`:
- `uiSlice.ts` — painéis laterais, tab mobile, estados de overlay
- `stringsSlice.ts` — CRUD, reordenação, acoplamento físico (Mersenne), pluck/strum
- `masterSlice.ts` — volume, reverb, delay, drive, filtro, ambiência, instrumento
- `fretboardSlice.ts` — instrumento de braço ativo e músicas reais
- `scenesSlice.ts` — sync API/localStorage, load/save/import/reset
- `autoPlayerSlice.ts` — player automático de trilhas em loop
