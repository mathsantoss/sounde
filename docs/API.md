# API Reference — `@sounde/backend` (Hono)

Base URL local: `http://localhost:3001` (proxy Vite em `/api`).

## Middlewares Globais (`/api/*`)

- `requestId()` — injeta ID único por requisição
- `secureHeaders()` — headers de segurança padrão (HSTS, X-Frame-Options, X-Content-Type-Options)
- `cors()` — respeita variável de ambiente `CORS_ORIGIN` (lista separada por vírgula ou `*` em dev)
- `bodyLimit({ maxSize: 512 KB })` — proteção contra payloads gigantes (retorna `413`)
- `logger()` — logs HTTP (desativado em `NODE_ENV=test`)
- `errorHandler` — tratamento estruturado de `HTTPException`, `ZodError` e erros inesperados

## Endpoints

### Saúde
- `GET /api/health` → `{ status: "ok", service: "sounde-backend", version, timestamp }`

### Cenas (`/api/scenes`)
- `GET /api/scenes` → lista cenas nativas + customizadas
- `GET /api/scenes/:id` → detalhe da cena (`404` se inexistente)
- `POST /api/scenes` → cria cena customizada (validado via `CreateScenePayloadSchema`, retorna `201`)
- `PATCH /api/scenes/:id` → atualiza cena customizada (`403` para cenas nativas)
- `DELETE /api/scenes/:id` → remove cena customizada (`403` para cenas nativas)

Persistência via `JsonFileSceneRepository` com **fila de escrita serializada e escrita atômica** (`.tmp` + `rename`).

### Espectro (`/api/spectrum`)
- `GET /api/spectrum/bands` → bandas espectrais (`20 Hz – 20 kHz`)
- `GET /api/spectrum/harmonics?fundamental=110&count=8` → série harmônica com nota, cor neon, comprimento e espessura sugeridos

### Catálogos de Domínio
- `GET /api/instruments` → instrumentos de braço, modos de palco e estilos de synth
- `GET /api/instruments/:id` → detalhe de um instrumento (`404` se inexistente)
- `GET /api/chords` → acordes abertos (`OPEN_CHORDS`) e raízes de baixo (`BASS_CHORD_ROOTS`)
- `GET /api/tracks` → trilhas ambiente (`AUTO_AUDIO_TRACKS`) + músicas reais (`REAL_SONGS`)
- `GET /api/tracks/ambient` → apenas trilhas ambiente
- `GET /api/tracks/songs` → apenas músicas reais

### Presets AR (`/api/ar/presets`)
- `GET /api/ar/presets` → lista os 3 modos independentes (`cordas`, `acordes`, `bateria`) com seus menus virtuais esquerdo/direito e `DRUM_PADS`
- `GET /api/ar/presets/:mode` → detalhe de um modo AR específico
