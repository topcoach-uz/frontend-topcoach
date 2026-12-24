// Local QA harness. Vite's build never reaches it: it is not a build input.
// It mounts the real site header and product pages, without the app's router,
// analytics or sign-in. Every API answer comes from smoke.cjs.
// Imports from src are relative because the `src/*` alias only covers files in src.
import { createRoot } from 'react-dom/client';
import { createMemoryRouter, Navigate, Outlet, RouterProvider, type RouteObject } from 'react-router-dom';
import AntdProvider from '../../src/lib/antd';
import ReduxProvider from '../../src/lib/redux';
import i18n from '../../src/lib/i18n';
import { store } from '../../src/app/store';
import { login } from '../../src/app/slices/authSlice';
import { changeTheme } from '../../src/app/slices/layoutSlice';
import Header from '../../src/components/layouts/components/header';
import layout from '../../src/components/layouts/main/main.module.scss';
import '../../src/lib/dayjs';
import '../../src/styles/global.scss';

const views: Record<string, () => Promise<{ start: string; route: RouteObject }>> = {
  counselor: () => import('./counselor.tsx'),
  student: () => import('./student.tsx'),
};

// MainLayout without its footer and catalogue prefetching.
function SiteFrame() {
  return (
    <div className={layout.main}>
      <Header />
      <Outlet />
    </div>
  );
}

async function start() {
  const name = new URLSearchParams(window.location.search).get('view') ?? '';
  if (!views[name]) throw new Error(`Unknown QA view "${name}". Use ?view=counselor or ?view=student.`);

  // Signed in with empty tokens: no Authorization header and no chat socket.
  store.dispatch(login({ access: '', refresh: '' }));
  store.dispatch(changeTheme('light'));
  if (!i18n.isInitialized) {
    await new Promise<void>((resolve) => { i18n.on('initialized', () => resolve()); });
  }

  const view = await views[name]();
  const letter = new URLSearchParams(window.location.search).get('letter');
  const entry = name === 'student' && letter ? view.start + '?letter=' + encodeURIComponent(letter) : view.start;
  const router = createMemoryRouter([{
    element: <SiteFrame />,
    // Other product links are real but lead back here.
    children: [view.route, { path: '*', element: <Navigate to={view.start} replace /> }],
  }], { initialEntries: [entry] });

  createRoot(document.getElementById('root')!).render(
    <ReduxProvider>
      <AntdProvider>
        <RouterProvider router={router} />
      </AntdProvider>
    </ReduxProvider>,
  );
}

void start();
