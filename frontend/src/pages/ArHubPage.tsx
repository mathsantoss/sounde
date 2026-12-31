import { Link } from 'react-router-dom';
import { ArrowLeft, Camera, Drum, Hand, Music2, Sparkles } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

const AR_MODES = [
  {
    id: 'cordas',
    to: '/gestos/cordas',
    title: 'Cordas por Gestos',
    badge: 'Cria cordas',
    accent: '#00e5ff',
    icon: Sparkles,
    description:
      'Use pinça com as duas mãos para esticar e fixar cordas neon no ar. Cruzando com o indicador você toca com velocidade dinâmica.',
    leftMenu: 'Sustain, Escala, Espessura, Apagar',
    rightMenu: 'Instrumento, Fundo, Volume, Esqueleto',
  },
  {
    id: 'acordes',
    to: '/gestos/synth',
    title: 'Gesture Synth',
    badge: 'Sem cordas',
    accent: '#c84bff',
    icon: Music2,
    description:
      'Toque acordes completos imediatamente com gestos. A mão esquerda define o grau da escala e a direita controla voicing e oitava.',
    leftMenu: 'Tom -/+, Sustain, Esqueleto',
    rightMenu: 'Voicing (Auto/Maior/Menor/Maj7), Instrumento, Volume',
  },
  {
    id: 'bateria',
    to: '/gestos/bateria',
    title: 'Bateria por Gestos',
    badge: 'Baquetas neon',
    accent: '#00f59b',
    icon: Drum,
    description:
      'Segure baquetas luminosas virtuais nas duas mãos e acerte pads flutuantes com resposta real à velocidade do movimento.',
    leftMenu: 'Mute Kick/Snare/Hi-Hat, Reset Pads',
    rightMenu: 'Alcance da Baqueta, Volume',
  },
] as const;

export function ArHubPage() {
  return (
    <div className="flex h-[100dvh] w-screen flex-col overflow-hidden bg-background text-foreground">
      <header className="glass-panel flex h-14 shrink-0 items-center justify-between gap-2 border-x-0 border-t-0 px-3 pt-[env(safe-area-inset-top)] sm:px-5">
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon-sm" asChild aria-label="Voltar ao palco">
            <Link to="/">
              <ArrowLeft />
            </Link>
          </Button>
          <Camera className="size-4 text-fuchsia-300" />
          <h1 className="font-display text-sm font-bold sm:text-base">Estúdio AR</h1>
        </div>
        <Badge variant="outline" className="font-mono-tech">
          3 modos separados
        </Badge>
      </header>

      <main className="studio-scroll flex-1 overflow-y-auto px-4 py-6 pb-[max(2rem,env(safe-area-inset-bottom))] sm:px-6">
        <div className="mx-auto flex max-w-5xl flex-col gap-5">
          <div className="flex flex-col gap-1">
            <h2 className="font-display text-xl font-bold text-white sm:text-2xl">
              Escolha um recurso de câmera AR
            </h2>
            <p className="text-xs text-muted-foreground sm:text-sm">
              Cada modo roda em uma rota independente com menus virtuais próprios para mão esquerda
              e mão direita.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {AR_MODES.map((mode) => {
              const Icon = mode.icon;
              return (
                <Card
                  key={mode.id}
                  className="border-white/12 transition-[border-color,transform] duration-150 hover:border-white/30"
                >
                  <CardHeader>
                    <div className="flex items-center justify-between gap-2">
                      <div
                        className="flex size-10 items-center justify-center rounded-xl border"
                        style={{
                          borderColor: `${mode.accent}66`,
                          backgroundColor: `${mode.accent}18`,
                          color: mode.accent,
                        }}
                      >
                        <Icon className="size-5" />
                      </div>
                      <Badge variant="secondary">{mode.badge}</Badge>
                    </div>
                    <CardTitle className="mt-2 text-base">{mode.title}</CardTitle>
                    <CardDescription className="leading-relaxed">{mode.description}</CardDescription>
                  </CardHeader>

                  <CardContent className="flex flex-col gap-2 text-[11px]">
                    <div className="flex items-start gap-2 rounded-lg border border-cyan-400/20 bg-cyan-400/5 p-2">
                      <Hand className="mt-0.5 size-3.5 shrink-0 -scale-x-100 text-cyan-300" />
                      <div>
                        <span className="font-semibold text-cyan-200">Mão Esq.: </span>
                        <span className="text-slate-300">{mode.leftMenu}</span>
                      </div>
                    </div>
                    <div className="flex items-start gap-2 rounded-lg border border-fuchsia-400/20 bg-fuchsia-400/5 p-2">
                      <Hand className="mt-0.5 size-3.5 shrink-0 text-fuchsia-300" />
                      <div>
                        <span className="font-semibold text-fuchsia-200">Mão Dir.: </span>
                        <span className="text-slate-300">{mode.rightMenu}</span>
                      </div>
                    </div>
                  </CardContent>

                  <CardFooter>
                    <Button asChild size="lg" className="w-full" variant="glow">
                      <Link to={mode.to}>Abrir {mode.title}</Link>
                    </Button>
                  </CardFooter>
                </Card>
              );
            })}
          </div>
        </div>
      </main>
    </div>
  );
}
