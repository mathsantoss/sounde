# Motor de Áudio — `@sounde/audio-engine`

Pacote independente de síntese em tempo real baseado em **Web Audio API**, sem dependências de React ou Zustand.

## Componentes

- `AudioEngine.ts` — façade principal, grafo master (filtro low-pass, waveshaper drive, compressor, reverb convolucional, delay estéreo com feedback, analyser FFT/time-domain)
- `worklets/karplus-processor.js` — `AudioWorklet` físico Karplus-Strong para cordas dedilhadas realistas
- `karplusFallback.ts` — cache de buffers Karplus-Strong para browsers sem suporte a worklet
- `ambienceEngine.ts` — texturas contínuas (chuva, brisa, mar, vinil, cosmos)
- `droneManager.ts` — sustentação infinita/drones com atualização suave de frequência
- `drumEngine.ts` — síntese percussiva para os pads de bateria AR
- `AutoPlayerEngine.ts` — agendador de loops rítmicos desacoplado da árvore React
- `wavRecorder.ts` — gravador PCM 16-bit estéreo `.wav` (`MasterWavRecorder`)

## Desbloqueio Mobile
`sharedAudioEngine.unlockSync(master)` executa dentro do gesto síncrono do usuário (criando o contexto, tocando buffer silencioso de 1 sample e chamando `resume()`), corrigindo o bloqueio de áudio inicial no iOS Safari e Android Chrome.
