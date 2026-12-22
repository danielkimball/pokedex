import type { ComponentType } from 'react';
import { createBrowserRouter, Navigate, RouterProvider } from 'react-router-dom';
import { HomeScreen } from './components/home/HomeScreen';
import { Shell } from './components/shell/Shell';
import { StaleApp } from './components/shell/StaleApp';
import { useInitializeApp } from './hooks/useAppStart';

/** Every screen except Home is its own download, so the device shows up at once. */
function screen<M>(load: () => Promise<M>, pick: (module: M) => ComponentType) {
  return async () => ({ Component: pick(await load()) });
}

const router = createBrowserRouter([
  {
    element: <Shell />,
    errorElement: <StaleApp />,
    children: [
      { path: '/', element: <HomeScreen /> },
      { path: '/dex', lazy: screen(() => import('./components/dex/DexScreen'), m => m.DexScreen) },
      { path: '/dex/:number', lazy: screen(() => import('./components/dex/EntryScreen'), m => m.EntryScreen) },
      { path: '/cards', lazy: screen(() => import('./components/cards/CardsScreen'), m => m.CardsScreen) },
      { path: '/boxes', lazy: screen(() => import('./components/boxes/BoxesScreen'), m => m.BoxesScreen) },
      { path: '/hunt', lazy: screen(() => import('./components/hunt/HuntScreen'), m => m.HuntScreen) },
      { path: '/guide', lazy: screen(() => import('./components/guide/GuideScreen'), m => m.GuideScreen) },
      { path: '/items', lazy: screen(() => import('./components/items/ItemsScreen'), m => m.ItemsScreen) },
      { path: '/games/:id', lazy: screen(() => import('./components/games/GameScreen'), m => m.GameScreen) },
      { path: '/connections', lazy: screen(() => import('./components/games/ConnectionsScreen'), m => m.ConnectionsScreen) },
      { path: '/changes', lazy: screen(() => import('./components/home/ChangesScreen'), m => m.ChangesScreen) },
    ],
  },
  { path: '/cards/:id', errorElement: <StaleApp />, lazy: screen(() => import('./components/cards/CardViewer'), m => m.CardViewer) },
  // Addresses from the older app.
  { path: '*', element: <Navigate to="/" replace /> },
]);

export default function App() {
  useInitializeApp();
  return <RouterProvider router={router} />;
}
