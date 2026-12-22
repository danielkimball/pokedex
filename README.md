# Pokedex

A phone Pokédex fed by your own Gen 1 to 4 save files: a living dex with where to catch what's missing, every Pokémon as an authentic trading card with its real stats, and HOME storage between games.

- **Living project status (start new sessions here):** [STATUS.md](./STATUS.md)
- `npm run dev` → https://localhost:5173 · `npm test` · `npm run lint` · `npm run typecheck` · `npm run build`
- Data generators: `npm run data:dex`, `data:items`, `data:platinum`, `data:cards -- <cache folder>`
- Tests against real saves: put them in `game_saves/` (ignored by Git) or `POKEDEX_SAVES=<folder> npm test`
