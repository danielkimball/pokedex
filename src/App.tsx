import type { ComponentType } from 'react';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { PokedexShell } from './components/layout/PokedexShell';
import { HomeScreen } from './components/screens/HomeScreen';
import { useInitializeApp } from './hooks/usePokedexRegistry';

/**
 * Every screen except Home is its own chunk. The Dex entry alone pulls ~1 MB of
 * HGSS encounter + learnset tables, so nothing heavy ships with the first paint.
 */
function screen<M>(load: () => Promise<M>, pick: (module: M) => ComponentType) {
  return async () => ({ Component: pick(await load()) });
}

const router = createBrowserRouter([
  {
    path: '/',
    element: <PokedexShell />,
    children: [
      { index: true, element: <HomeScreen /> },
      { path: 'dex', lazy: screen(() => import('./components/screens/PokedexListScreen'), m => m.PokedexListScreen) },
      { path: 'dex/:number', lazy: screen(() => import('./components/screens/DexEntryScreen'), m => m.DexEntryScreen) },
      { path: 'platinum', lazy: screen(() => import('./components/screens/PlatinumGuideScreen'), m => m.PlatinumGuideScreen) },
      { path: 'items', lazy: screen(() => import('./components/screens/ItemsScreen'), m => m.ItemsScreen) },
      { path: 'saves', lazy: screen(() => import('./components/screens/SaveManagerScreen'), m => m.SaveManagerScreen) },
      { path: 'saves/:id/boxes', lazy: screen(() => import('./components/screens/BoxViewScreen'), m => m.BoxViewScreen) },
      { path: 'saves/:id/party', lazy: screen(() => import('./components/screens/PartyViewScreen'), m => m.PartyViewScreen) },
      { path: 'saves/:id/export', lazy: screen(() => import('./components/screens/ExportScreen'), m => m.ExportScreen) },
      { path: 'home', lazy: screen(() => import('./components/screens/PokemonHomeScreen'), m => m.PokemonHomeScreen) },
      { path: 'diff', lazy: screen(() => import('./components/screens/DiffResultScreen'), m => m.DiffResultScreen) },
    ],
  },
]);

export default function App() {
  useInitializeApp();
  return <RouterProvider router={router} />;
}
