import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Toaster } from '@/components/ui/sonner';
import { StudioStagePage } from '@/pages/StudioStagePage';

const InstrumentsPage = lazy(() =>
  import('@/pages/InstrumentsPage').then((m) => ({ default: m.InstrumentsPage })),
);
const ScenesPage = lazy(() =>
  import('@/pages/ScenesPage').then((m) => ({ default: m.ScenesPage })),
);
const ArHubPage = lazy(() =>
  import('@/pages/ArHubPage').then((m) => ({ default: m.ArHubPage })),
);
const ArStringsPage = lazy(() =>
  import('@/pages/ArStringsPage').then((m) => ({ default: m.ArStringsPage })),
);
const ArChordsPage = lazy(() =>
  import('@/pages/ArChordsPage').then((m) => ({ default: m.ArChordsPage })),
);
const ArDrumsPage = lazy(() =>
  import('@/pages/ArDrumsPage').then((m) => ({ default: m.ArDrumsPage })),
);
const SoundLabPage = lazy(() =>
  import('@/pages/SoundLabPage').then((m) => ({ default: m.SoundLabPage })),
);
const ComposerPage = lazy(() =>
  import('@/pages/ComposerPage').then((m) => ({ default: m.ComposerPage })),
);
const PrismSynthPage = lazy(() =>
  import('@/pages/PrismSynthPage').then((m) => ({ default: m.PrismSynthPage })),
);

function RouteFallback() {
  return (
    <div className="flex h-[100dvh] w-screen items-center justify-center bg-background font-mono-tech text-xs text-muted-foreground">
      Carregando...
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route path="/" element={<StudioStagePage />} />
          <Route path="/instrumentos" element={<InstrumentsPage />} />
          <Route path="/cenas" element={<ScenesPage />} />
          <Route path="/lab" element={<SoundLabPage />} />
          <Route path="/composer" element={<ComposerPage />} />
          <Route path="/prism" element={<PrismSynthPage />} />

          {/* Clean primary routes: /gestos/* */}
          <Route path="/gestos" element={<ArHubPage />} />
          <Route path="/gestos/cordas" element={<ArStringsPage />} />
          <Route path="/gestos/synth" element={<ArChordsPage />} />
          <Route path="/gestos/bateria" element={<ArDrumsPage />} />

          {/* Legacy redirects from /ar/* */}
          <Route path="/ar" element={<Navigate to="/gestos" replace />} />
          <Route path="/ar/cordas" element={<Navigate to="/gestos/cordas" replace />} />
          <Route path="/ar/acordes" element={<Navigate to="/gestos/synth" replace />} />
          <Route path="/ar/bateria" element={<Navigate to="/gestos/bateria" replace />} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
      <Toaster />
    </BrowserRouter>
  );
}
