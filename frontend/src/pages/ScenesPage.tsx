import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { StudioSceneSchema, frequencyToNeonHex } from '@sounde/shared';
import { ArrowLeft, Download, FolderOpen, Save, Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { useStudioStore } from '@/store/useStudioStore';

export function ScenesPage() {
  const navigate = useNavigate();
  const scenes = useStudioStore((s) => s.scenes);
  const activeSceneId = useStudioStore((s) => s.activeSceneId);
  const strings = useStudioStore((s) => s.strings);
  const master = useStudioStore((s) => s.master);
  const loadScene = useStudioStore((s) => s.loadScene);
  const saveCurrentScene = useStudioStore((s) => s.saveCurrentScene);
  const removeSavedScene = useStudioStore((s) => s.removeSavedScene);
  const importScene = useStudioStore((s) => s.importScene);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const source = await saveCurrentScene(name || `Cena ${new Date().toLocaleTimeString()}`, description);
    setSaving(false);
    setName('');
    setDescription('');
    toast.success(
      source === 'api' ? 'Cena salva na nuvem com sucesso.' : 'Cena salva neste dispositivo.',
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
    toast.success('JSON exportado.');
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = StudioSceneSchema.safeParse(JSON.parse(String(reader.result)));
        if (!parsed.success) {
          toast.error('Arquivo JSON inválido para uma cena Sounde.');
          return;
        }
        importScene(parsed.data);
        toast.success(`Cena "${parsed.data.name}" importada.`);
        navigate('/');
      } catch {
        toast.error('Erro ao ler arquivo JSON.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="flex h-[100dvh] w-screen flex-col overflow-hidden bg-background text-foreground">
      <header className="glass-panel flex h-14 shrink-0 items-center justify-between gap-2 border-x-0 border-t-0 px-3 pt-[env(safe-area-inset-top)] sm:px-5">
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon-sm" asChild aria-label="Voltar ao palco">
            <Link to="/">
              <ArrowLeft />
            </Link>
          </Button>
          <FolderOpen className="size-4 text-cyan-300" />
          <h1 className="font-display text-sm font-bold sm:text-base">Biblioteca de Cenas</h1>
        </div>
        <Badge variant="outline" className="font-mono-tech">
          {scenes.length} cenas
        </Badge>
      </header>

      <main className="studio-scroll flex-1 overflow-y-auto p-4 pb-[max(2rem,env(safe-area-inset-bottom))] sm:p-6">
        <div className="mx-auto flex max-w-4xl flex-col gap-5">
          <Card>
            <CardHeader>
              <CardTitle>Salvar configuração atual</CardTitle>
              <CardDescription>
                Persiste no backend Hono quando online, ou automaticamente neste dispositivo.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSave} className="flex flex-wrap items-center gap-2">
                <Input
                  placeholder="Nome da cena atual..."
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="min-w-[180px] flex-1"
                />
                <Input
                  placeholder="Descrição opcional"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="min-w-[180px] flex-1"
                />
                <Button type="submit" disabled={saving}>
                  <Save data-icon="inline-start" />
                  {saving ? 'Salvando...' : 'Salvar'}
                </Button>
                <Button type="button" variant="outline" size="icon" onClick={handleExport} title="Exportar JSON">
                  <Download />
                </Button>
                <Button type="button" variant="outline" size="icon" asChild title="Importar JSON">
                  <label className="cursor-pointer">
                    <Upload />
                    <input type="file" accept="application/json" className="hidden" onChange={handleImport} />
                  </label>
                </Button>
              </form>
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {scenes.map((scene) => {
              const isActive = scene.id === activeSceneId;
              return (
                <button
                  type="button"
                  key={scene.id}
                  onClick={() => {
                    loadScene(scene);
                    toast.success(`Cena "${scene.name}" carregada.`);
                    navigate('/');
                  }}
                  className={cn(
                    'flex cursor-pointer flex-col justify-between gap-3 rounded-xl border p-4 text-left transition-colors',
                    isActive
                      ? 'border-primary/55 bg-primary/10'
                      : 'border-border bg-card hover:border-white/25 hover:bg-white/[0.06]',
                  )}
                >
                  <div className="flex flex-col gap-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="font-display truncate text-sm font-semibold text-white">
                          {scene.name}
                        </h3>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          {scene.description || `${scene.strings.length} cordas configuradas`}
                        </p>
                      </div>
                      <Badge variant="secondary">{scene.builtIn ? scene.category : 'custom'}</Badge>
                    </div>

                    <div className="flex flex-col gap-1 pt-1">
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

                  <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                    <span className="font-mono-tech">{scene.strings.length} cordas</span>
                    {!scene.builtIn ? (
                      <span
                        role="button"
                        tabIndex={0}
                        onClick={(e) => {
                          e.stopPropagation();
                          void removeSavedScene(scene.id);
                          toast.success('Cena removida.');
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.stopPropagation();
                            void removeSavedScene(scene.id);
                          }
                        }}
                        className="rounded p-1 text-slate-500 hover:bg-rose-500/20 hover:text-rose-300"
                        title="Excluir cena salva"
                      >
                        <Trash2 className="size-3.5" />
                      </span>
                    ) : null}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </main>
    </div>
  );
}
