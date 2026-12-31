import { useState } from 'react';
import { AUTO_AUDIO_TRACKS, REAL_SONGS } from '@sounde/shared';
import {
  CloudRain,
  Disc3,
  Music2,
  Orbit,
  Pause,
  Play,
  Repeat,
  Sparkles,
  VolumeX,
  Waves,
  Wind,
} from 'lucide-react';
import type { AmbienceType } from '@sounde/audio-engine';
import { useStudioStore } from '../store/useStudioStore';

const AMBIENCE_OPTIONS: Array<{
  id: AmbienceType;
  label: string;
  color: string;
  icon: typeof Wind;
}> = [
  { id: 'none', label: 'Off', color: '#94a3b8', icon: VolumeX },
  { id: 'rain', label: 'Chuva', color: '#4d7cff', icon: CloudRain },
  { id: 'wind', label: 'Brisa', color: '#00e5ff', icon: Wind },
  { id: 'ocean', label: 'Mar', color: '#00f59b', icon: Waves },
  { id: 'vinyl', label: 'Vinil', color: '#ffbe0b', icon: Disc3 },
  { id: 'cosmos', label: 'Cosmos', color: '#b84dff', icon: Orbit },
];

export function AutoAudioPanel() {
  const [section, setSection] = useState<'ambient' | 'songs'>('ambient');
  const activeTrackId = useStudioStore((s) => s.activeTrackId);
  const autoPlaying = useStudioStore((s) => s.autoPlaying);
  const autoVolume = useStudioStore((s) => s.autoVolume);
  const autoLoop = useStudioStore((s) => s.autoLoop);
  const autoProgress = useStudioStore((s) => s.autoProgress);
  const autoPlaySpeed = useStudioStore((s) => s.master.autoPlaySpeed);
  const ambienceType = useStudioStore((s) => s.ambienceType);
  const ambienceVolume = useStudioStore((s) => s.ambienceVolume);
  const ambienceFollowPreset = useStudioStore((s) => s.ambienceFollowPreset);
  const playTrack = useStudioStore((s) => s.playTrack);
  const loadRealSong = useStudioStore((s) => s.loadRealSong);
  const stopTrack = useStudioStore((s) => s.stopTrack);
  const setAutoVolume = useStudioStore((s) => s.setAutoVolume);
  const setAutoLoop = useStudioStore((s) => s.setAutoLoop);
  const setAutoSpeed = useStudioStore((s) => s.setAutoSpeed);
  const setAmbienceType = useStudioStore((s) => s.setAmbienceType);
  const setAmbienceVolume = useStudioStore((s) => s.setAmbienceVolume);
  const setAmbienceFollowPreset = useStudioStore((s) => s.setAmbienceFollowPreset);

  const activeTrack =
    AUTO_AUDIO_TRACKS.find((t) => t.id === activeTrackId) ??
    REAL_SONGS.find((t) => t.id === activeTrackId) ??
    AUTO_AUDIO_TRACKS[0];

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
          Escolha uma trilha ambiente em loop para tocar automaticamente enquanto você improvisa nas cordas.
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

      {/* Creative Background Ambience Effects */}
      <div className="border-b border-white/10 bg-white/[0.02] p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-300">
            Efeitos de Fundo
          </span>
          <button
            type="button"
            onClick={() => setAmbienceFollowPreset(!ambienceFollowPreset)}
            title="Quando desligado, o fundo não muda automaticamente ao trocar de trilha"
            className={`cursor-pointer rounded border px-1.5 py-0.5 text-[9px] font-medium transition ${
              ambienceFollowPreset
                ? 'border-cyan-400/45 bg-cyan-400/15 text-cyan-200'
                : 'border-white/10 bg-white/5 text-slate-400'
            }`}
          >
            {ambienceFollowPreset ? 'Seguir trilha: ON' : 'Manual'}
          </button>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {AMBIENCE_OPTIONS.map(({ id, label, color, icon: Icon }) => {
            const active = ambienceType === id;
            return (
              <button
                type="button"
                key={id}
                onClick={() => setAmbienceType(id)}
                className={`flex min-h-[32px] cursor-pointer items-center justify-center gap-1 rounded-md border text-[10px] font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 ${
                  active
                    ? 'border-white/35 bg-white/14 text-white'
                    : 'border-white/10 bg-white/[0.03] text-slate-400 hover:bg-white/10'
                }`}
                style={
                  active
                    ? { borderColor: `${color}99`, color, boxShadow: `0 0 12px ${color}30` }
                    : undefined
                }
              >
                <Icon className="h-3 w-3" />
                {label}
              </button>
            );
          })}
        </div>

        <div
          className={`flex flex-col gap-1 pt-0.5 transition-opacity ${
            ambienceType === 'none' ? 'pointer-events-none opacity-40' : 'opacity-100'
          }`}
        >
          <div className="flex items-center justify-between text-[10px]">
            <span className="text-slate-400">Volume do fundo</span>
            <span className="font-mono-tech text-slate-200">
              {Math.round(ambienceVolume * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            disabled={ambienceType === 'none'}
            value={ambienceVolume}
            style={
              {
                '--slider-accent':
                  AMBIENCE_OPTIONS.find((o) => o.id === ambienceType)?.color ?? '#00e5ff',
              } as React.CSSProperties
            }
            onChange={(e) => setAmbienceVolume(Number(e.target.value))}
            className="studio-slider"
            aria-label="Volume do efeito de fundo"
          />
        </div>
      </div>

      {/* Section switcher: Ambient tracks vs Real songs */}
      <div className="flex gap-1 border-b border-white/10 p-2">
        <button
          type="button"
          onClick={() => setSection('ambient')}
          className={`flex-1 cursor-pointer rounded-md py-1.5 text-[11px] font-semibold transition ${
            section === 'ambient'
              ? 'bg-white/14 text-white'
              : 'text-slate-400 hover:bg-white/5'
          }`}
        >
          Trilhas ({AUTO_AUDIO_TRACKS.length})
        </button>
        <button
          type="button"
          onClick={() => setSection('songs')}
          className={`flex-1 cursor-pointer rounded-md py-1.5 text-[11px] font-semibold transition ${
            section === 'songs'
              ? 'bg-white/14 text-white'
              : 'text-slate-400 hover:bg-white/5'
          }`}
        >
          Músicas Reais ({REAL_SONGS.length})
        </button>
      </div>

      {/* Track / Song cards */}
      <div className="studio-scroll flex-1 space-y-2 overflow-y-auto p-3">
        {section === 'songs'
          ? REAL_SONGS.map((song) => {
              const isCurrentPlaying = song.id === activeTrackId && autoPlaying;
              return (
                <div
                  key={song.id}
                  className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3 space-y-2 transition hover:border-white/20"
                  style={
                    isCurrentPlaying
                      ? { borderColor: `${song.color}88`, boxShadow: `0 0 18px ${song.color}25` }
                      : undefined
                  }
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-display text-sm font-semibold text-white">
                        {song.name}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {song.composer} · {song.keySignature} · {song.bpm} BPM
                      </div>
                    </div>
                    <span
                      className="rounded bg-white/10 px-1.5 py-0.5 font-mono-tech text-[9.5px]"
                      style={{ color: song.color }}
                    >
                      {song.stringFrequencies.length} notas
                    </span>
                  </div>
                  <p className="text-[11px] leading-snug text-slate-400">{song.description}</p>
                  <div className="flex gap-1.5 pt-0.5">
                    <button
                      type="button"
                      onClick={() => void loadRealSong(song, false)}
                      className="flex-1 cursor-pointer rounded-md border border-white/15 bg-white/5 py-1.5 text-[10px] font-medium text-slate-200 hover:bg-white/10"
                    >
                      Carregar Cordas
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        isCurrentPlaying ? stopTrack() : void loadRealSong(song, true)
                      }
                      className="flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-md py-1.5 text-[10px] font-semibold text-slate-950 transition hover:brightness-110"
                      style={{ backgroundColor: song.color }}
                    >
                      {isCurrentPlaying ? (
                        <>
                          <Pause className="h-3 w-3 fill-current" /> Pausar
                        </>
                      ) : (
                        <>
                          <Play className="h-3 w-3 fill-current" /> Tocar Loop
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })
          : AUTO_AUDIO_TRACKS.map((track) => {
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
