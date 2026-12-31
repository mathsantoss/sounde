import { AUTO_AUDIO_TRACKS } from '@sounde/shared';
import { CloudRain, Music2, Pause, Play, Repeat, Sparkles, Wind } from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';

export function AutoAudioPanel() {
  const activeTrackId = useStudioStore((s) => s.activeTrackId);
  const autoPlaying = useStudioStore((s) => s.autoPlaying);
  const autoVolume = useStudioStore((s) => s.autoVolume);
  const autoLoop = useStudioStore((s) => s.autoLoop);
  const autoProgress = useStudioStore((s) => s.autoProgress);
  const autoPlaySpeed = useStudioStore((s) => s.master.autoPlaySpeed);
  const playTrack = useStudioStore((s) => s.playTrack);
  const stopTrack = useStudioStore((s) => s.stopTrack);
  const setAutoVolume = useStudioStore((s) => s.setAutoVolume);
  const setAutoLoop = useStudioStore((s) => s.setAutoLoop);
  const setAutoSpeed = useStudioStore((s) => s.setAutoSpeed);

  const activeTrack =
    AUTO_AUDIO_TRACKS.find((t) => t.id === activeTrackId) ?? AUTO_AUDIO_TRACKS[0];

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-white/10 px-4 py-3">
        <div className="flex items-center gap-2">
          <Music2 className="h-4 w-4 text-cyan-300" />
          <h2 className="font-display text-xs font-semibold uppercase tracking-wider text-slate-100">
            Áudios Prontos
          </h2>
        </div>
        <p className="mt-1 text-[11px] text-slate-400">
          Trilhas generativas 100% no navegador (zero banda no servidor) — as cordas vibram junto!
        </p>
      </div>

      {/* Controls for current track */}
      <div className="border-b border-white/10 bg-black/25 p-3.5 space-y-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => (autoPlaying ? stopTrack() : void playTrack(activeTrack, false))}
            aria-label={autoPlaying ? 'Pausar áudio automático' : 'Tocar áudio automático'}
            className="flex min-h-[40px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg text-xs font-semibold text-slate-950 transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
            style={{
              backgroundColor: activeTrack.color,
              boxShadow: autoPlaying ? `0 0 18px ${activeTrack.color}70` : 'none',
            }}
          >
            {autoPlaying ? (
              <>
                <Pause className="h-4 w-4 fill-current" />
                Pausar {activeTrack.name}
              </>
            ) : (
              <>
                <Play className="h-4 w-4 fill-current" />
                Tocar {activeTrack.name}
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setAutoLoop(!autoLoop)}
            aria-label={autoLoop ? 'Desativar loop' : 'Ativar loop'}
            title="Loop contínuo"
            className={`flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 ${
              autoLoop
                ? 'border-cyan-400/50 bg-cyan-400/18 text-cyan-200'
                : 'border-white/10 bg-white/5 text-slate-400 hover:bg-white/10'
            }`}
          >
            <Repeat className="h-4 w-4" />
          </button>
        </div>

        {/* Loop progress */}
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full transition-[width] duration-75"
            style={{
              width: `${Math.round(autoProgress * 100)}%`,
              backgroundColor: activeTrack.color,
              boxShadow: `0 0 8px ${activeTrack.color}`,
            }}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px]">
              <span className="text-slate-400">Volume</span>
              <span className="font-mono-tech text-slate-200">{Math.round(autoVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={autoVolume}
              style={{ '--slider-accent': activeTrack.color } as React.CSSProperties}
              onChange={(e) => setAutoVolume(Number(e.target.value))}
              className="studio-slider"
              aria-label="Volume do áudio automático"
            />
          </div>
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px]">
              <span className="text-slate-400">Velocidade</span>
              <span className="font-mono-tech text-slate-200">{autoPlaySpeed.toFixed(1)}×</span>
            </div>
            <input
              type="range"
              min={0.5}
              max={2.0}
              step={0.1}
              value={autoPlaySpeed}
              style={{ '--slider-accent': activeTrack.color } as React.CSSProperties}
              onChange={(e) => setAutoSpeed(Number(e.target.value))}
              className="studio-slider"
              aria-label="Velocidade da reprodução"
            />
          </div>
        </div>
      </div>

      {/* Track cards */}
      <div className="studio-scroll flex-1 space-y-2 overflow-y-auto p-3">
        {AUTO_AUDIO_TRACKS.map((track) => {
          const isSelected = track.id === activeTrackId;
          const isCurrentPlaying = isSelected && autoPlaying;

          return (
            <button
              key={track.id}
              type="button"
              onClick={() => {
                if (isCurrentPlaying) stopTrack();
                else void playTrack(track, true);
              }}
              className={`flex w-full cursor-pointer items-start gap-3 rounded-xl border p-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 ${
                isCurrentPlaying
                  ? 'border-white/30 bg-white/10'
                  : isSelected
                    ? 'border-white/20 bg-white/[0.06]'
                    : 'border-white/[0.07] bg-white/[0.025] hover:border-white/20 hover:bg-white/[0.05]'
              }`}
              style={
                isCurrentPlaying
                  ? { borderColor: `${track.color}88`, boxShadow: `0 0 18px ${track.color}25` }
                  : undefined
              }
            >
              <div
                className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border"
                style={{
                  borderColor: `${track.color}70`,
                  backgroundColor: `${track.color}1c`,
                  color: track.color,
                }}
              >
                {isCurrentPlaying ? (
                  <Pause className="h-4 w-4 fill-current" />
                ) : (
                  <Play className="h-4 w-4 fill-current" />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-display text-sm font-semibold text-white">
                    {track.name}
                  </span>
                  <span className="shrink-0 rounded bg-white/10 px-1.5 py-0.5 font-mono-tech text-[10px] text-slate-300">
                    {track.bpm} BPM
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] leading-snug text-slate-400">
                  {track.description}
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[10px] text-slate-400">
                  <span className="flex items-center gap-1" style={{ color: track.color }}>
                    <Sparkles className="h-2.5 w-2.5" />
                    {track.mood}
                  </span>
                  <span>·</span>
                  <span className="font-mono-tech">{track.referencePitch} Hz</span>
                  {track.ambience !== 'none' ? (
                    <>
                      <span>·</span>
                      <span className="flex items-center gap-1">
                        {track.ambience === 'rain' ? (
                          <CloudRain className="h-2.5 w-2.5" />
                        ) : (
                          <Wind className="h-2.5 w-2.5" />
                        )}
                        {track.ambience === 'rain' ? 'Chuva' : 'Brisa'}
                      </span>
                    </>
                  ) : null}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
