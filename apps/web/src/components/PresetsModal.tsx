import { useState } from 'react';
import { StudioSceneSchema, frequencyToNeonHex } from '@sounde/shared';
import { Download, Save, Trash2, Upload, X } from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';

export function PresetsModal() {
  const presetsOpen = useStudioStore((s) => s.presetsOpen);
  const scenes = useStudioStore((s) => s.scenes);
  const activeSceneId = useStudioStore((s) => s.activeSceneId);
  const strings = useStudioStore((s) => s.strings);
  const master = useStudioStore((s) => s.master);
  const setPresetsOpen = useStudioStore((s) => s.setPresetsOpen);
  const loadScene = useStudioStore((s) => s.loadScene);
  const saveCurrentScene = useStudioStore((s) => s.saveCurrentScene);
  const removeSavedScene = useStudioStore((s) => s.removeSavedScene);
  const importScene = useStudioStore((s) => s.importScene);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  if (!presetsOpen) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    const source = await saveCurrentScene(name || `Cena ${new Date().toLocaleTimeString()}`, description);
    setSaving(false);
    setName('');
    setDescription('');
    setFeedback(
      source === 'api'
        ? 'Cena salva no backend Hono com sucesso.'
        : 'Backend offline — cena salva localmente no navegador.',
    );
  };

  const handleExport = () => {
    const payload = {
      id: `export-${Date.now()}`,
      name: name || 'Sounde Scene Export',
      description,
      category: 'custom',
      strings,
      master,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      builtIn: false,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sounde-scene-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = StudioSceneSchema.safeParse(JSON.parse(String(reader.result)));
        if (!parsed.success) {
          setFeedback('Arquivo JSON inválido para uma cena Sounde.');
          return;
        }
        importScene(parsed.data);
      } catch {
        setFeedback('Erro ao ler arquivo JSON.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={() => setPresetsOpen(false)}
    >
      <div
        className="glass-panel flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0a0e1d]/95 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div>
            <h2 className="font-display text-base font-bold text-white">Biblioteca de Cenas</h2>
            <p className="text-xs text-slate-400">
              Presets nativos de espectro e cenas personalizadas sincronizadas via API
            </p>
          </div>
          <button
            onClick={() => setPresetsOpen(false)}
            className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Save current scene form */}
        <form onSubmit={handleSave} className="border-b border-white/10 bg-white/[0.02] px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              placeholder="Nome da cena atual..."
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="flex-1 min-w-[160px] rounded-lg border border-white/10 bg-black/40 px-3 py-1.5 text-xs text-white placeholder:text-slate-500 outline-none focus:border-cyan-400/50"
            />
            <input
              type="text"
              placeholder="Descrição opcional"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="flex-1 min-w-[160px] rounded-lg border border-white/10 bg-black/40 px-3 py-1.5 text-xs text-white placeholder:text-slate-500 outline-none focus:border-cyan-400/50"
            />
            <button
              type="submit"
              disabled={saving}
              className="flex cursor-pointer items-center gap-1.5 rounded-lg bg-gradient-to-r from-cyan-400 to-emerald-400 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:brightness-110 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? 'Salvando...' : 'Salvar'}
            </button>
            <button
              type="button"
              onClick={handleExport}
              className="flex cursor-pointer items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-white/10"
              title="Exportar cena como JSON"
            >
              <Download className="h-3.5 w-3.5" />
            </button>
            <label
              className="flex cursor-pointer items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-white/10"
              title="Importar JSON"
            >
              <Upload className="h-3.5 w-3.5" />
              <input type="file" accept="application/json" className="hidden" onChange={handleImport} />
            </label>
          </div>
          {feedback && <p className="mt-2 text-[11px] text-cyan-300">{feedback}</p>}
        </form>

        {/* Grid of scenes */}
        <div className="studio-scroll grid flex-1 grid-cols-1 gap-3 overflow-y-auto p-5 sm:grid-cols-2">
          {scenes.map((scene) => {
            const isActive = scene.id === activeSceneId;
            return (
              <div
                key={scene.id}
                onClick={() => loadScene(scene)}
                className={`group flex cursor-pointer flex-col justify-between rounded-xl border p-3.5 transition ${
                  isActive
                    ? 'border-cyan-400/55 bg-cyan-400/10'
                    : 'border-white/10 bg-white/[0.03] hover:border-white/25 hover:bg-white/[0.06]'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-display text-sm font-semibold text-white">{scene.name}</h3>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        {scene.description || `${scene.strings.length} cordas configuradas`}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full border border-white/10 bg-black/40 px-2 py-0.5 text-[9px] uppercase tracking-wider text-slate-300">
                      {scene.builtIn ? scene.category : 'custom'}
                    </span>
                  </div>

                  {/* Visual preview bars of the scene's neon strings */}
                  <div className="mt-3 space-y-1">
                    {scene.strings.slice(0, 6).map((s) => {
                      const c =
                        s.colorMode === 'custom' ? s.customColor : frequencyToNeonHex(s.frequency);
                      return (
                        <div key={s.id} className="flex justify-center">
                          <div
                            className="h-[2px] rounded-full"
                            style={{
                              width: `${Math.round(s.lengthRatio * 100)}%`,
                              backgroundColor: c,
                              boxShadow: `0 0 6px ${c}`,
                            }}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between text-[10px] text-slate-400">
                  <span className="font-mono-tech">{scene.strings.length} cordas</span>
                  {!scene.builtIn && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        void removeSavedScene(scene.id);
                      }}
                      className="cursor-pointer rounded p-1 text-slate-500 hover:bg-rose-500/20 hover:text-rose-300"
                      title="Excluir cena salva"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
