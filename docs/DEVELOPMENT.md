# Guia de Desenvolvimento

## Pré-requisitos
- Node.js 22+
- npm 10+

## Instalação e Execução

```bash
npm install
npm run build
npm run dev
```

Serviços locais:
- **Backend (Hono):** `http://localhost:3001`
- **Frontend (Vite):** `http://localhost:5173` (com proxy `/api` → `127.0.0.1:3001`)

## Variáveis de Ambiente (`backend`)
- `PORT` — porta do servidor HTTP (padrão `3001`)
- `CORS_ORIGIN` — origens permitidas separadas por vírgula (padrão `*` em desenvolvimento)
- `NODE_ENV` — defina `test` para silenciar logs HTTP durante testes

## Scripts Principais

```bash
npm run dev           # Backend + Frontend juntos
npm run dev:backend   # Apenas API Hono
npm run dev:frontend  # Apenas Frontend Vite
npm run typecheck     # Checagem TypeScript em todos os 5 pacotes
npm run test          # Testes unitários em shared, ar-engine, backend e frontend
npm run build         # Build completo em ordem de dependência
```

## Boas Práticas Mobile-Native Aplicadas
- `viewport-fit=cover` + `interactive-widget=resizes-content` + `env(safe-area-inset-*)`
- `100dvh` em shells de tela cheia
- `font-size: 16px` mínimo em inputs para `@media (pointer: coarse)` (evita zoom no iOS)
- `:hover` protegido por `@media (hover: hover) and (pointer: fine)`
- `overscroll-behavior: none` no root e `contain` em containers internos
- `-webkit-tap-highlight-color: transparent` e `touch-action: manipulation` em controles
