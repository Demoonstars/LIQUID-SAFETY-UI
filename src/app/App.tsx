import { HashRouter, Link, Route, Routes } from 'react-router-dom';
import { AppShell } from '@/components/AppShell';
import { ExperienceStageBridge } from '@/components/ExperienceStageBridge';
import { PreloaderOverlay } from '@/components/PreloaderOverlay';
import { AppStateProvider } from '@/core/state/AppStateContext';
import { AssessmentPage } from '@/pages/AssessmentPage';
import { CoursePage } from '@/pages/CoursePage';
import { DirectionPage } from '@/pages/DirectionPage';
import { HomePage } from '@/pages/HomePage';
import { LessonPage } from '@/pages/LessonPage';
import { ProfilePage, SettingsPage } from '@/pages/SettingsAndProfilePages';
import { SimulatorPage } from '@/pages/SimulatorPage';

function NotFoundPage() {
  return (
    <section className="reading-surface stack-md">
      <h1>Страница не найдена</h1>
      <p className="muted">
        Возможно, ссылка устарела или раздел ещё не опубликован.
      </p>
      <div>
        <Link to="/" className="btn btn-primary">
          Вернуться в Центр знаний
        </Link>
      </div>
    </section>
  );
}

export function App() {
  return (
    <AppStateProvider>
      <HashRouter>
        <ExperienceStageBridge />
        <PreloaderOverlay />

        <AppShell>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/directions/:directionSlug" element={<DirectionPage />} />
            <Route path="/courses/:courseSlug" element={<CoursePage />} />
            <Route
              path="/courses/:courseSlug/lessons/:lessonSlug"
              element={<LessonPage />}
            />
            <Route path="/simulators/:scenarioSlug" element={<SimulatorPage />} />
            <Route path="/tests/:testSlug" element={<AssessmentPage />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </AppShell>
      </HashRouter>
    </AppStateProvider>
  );
}
