# Sounde — Neon Spectrum String Studio (v2)

Estúdio musical interativo em **monorepo desacoplado por motores**, com interface **mobile-first** em React 19 + Tailwind v4 + shadcn/ui, API **Hono** e motores independentes de **Áudio** e **Realidade Aumentada (AR)**.

## Estrutura

```text
sounde/
├── packages/
│   ├── shared/          # @sounde/shared — Contratos Zod, espectro, escalas, acordes e presets
│   ├── audio-engine/    # @sounde/audio-engine — Web Audio, Karplus-Strong, drones, bateria e WAV
│   └── ar-engine/       # @sounde/ar-engine — MediaPipe, filtros e modos Cordas/Acordes/Bateria
├── backend/             # @sounde/backend — API Hono + Zod + persistência atômica
├── frontend/            # @sounde/frontend — React 19 + Vite 6 + shadcn/ui + React Router
└── docs/                # Documentação técnica completa
```

## Rotas Principais

- `/` — **Palco de Cordas Neon** (20 Hz – 20 kHz)
- `/instrumentos` — **Violão, Guitarra & Baixo** (braço interativo + acordes + amplificador)
- `/cenas` — **Biblioteca de Cenas** (salvar, carregar, importar e exportar JSON)
- `/ar` — **Hub AR**
- `/ar/cordas` — **Cordas AR** (pinça 2 mãos cria cordas; menus virtuais mão esquerda/direita)
- `/ar/acordes` — **Acordes AR** (gestos sem criar cordas; menus virtuais mão esquerda/direita)
- `/ar/bateria` — **Bateria AR** (baquetas neon e pads flutuantes; menus virtuais mão esquerda/direita)

## Documentação

- [Arquitetura e Fronteiras de Pacotes](docs/ARCHITECTURE.md)
- [Referência da API Hono](docs/API.md)
- [Motor AR e Menus por Mão](docs/AR_ENGINE.md)
- [Motor de Áudio](docs/AUDIO_ENGINE.md)
- [Guia de Desenvolvimento](docs/DEVELOPMENT.md)

## Como Executar

```bash
npm install
npm run build
npm run dev
```

## Verificação

```bash
npm run typecheck
npm run test
npm run build
```
