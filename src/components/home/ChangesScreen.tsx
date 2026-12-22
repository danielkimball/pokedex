/** What's different since the save before this one. */

import { Link } from 'react-router-dom';
import { SPECIES } from '../../core/constants/species';
import { defaultSpriteUrl } from '../../core/constants/games';
import type { DiffChange, DiffResult } from '../../core/diff/diff-types';
import { isNickname } from '../../core/dex/mon-facts';
import { useAppStore } from '../../state/store';
import { Empty } from '../kit/kit';
import { TitleBar } from '../shell/TitleBar';
import '../hunt/hunt.css';

const GROUPS: [keyof DiffResult, string][] = [
  ['newCatches', 'Caught'], ['evolved', 'Evolved'], ['leveledUp', 'Leveled up'], ['tradedIn', 'Traded in'],
  ['tradedOut', 'Traded away'], ['released', 'Gone'], ['moved', 'Moved'],
];

export function ChangesScreen() {
  const diff = useAppStore(s => s.lastDiff);
  const groups = diff ? GROUPS.map(([key, title]) => [title, diff[key] as DiffChange[]] as const).filter(([, list]) => list.length) : [];
  return (
    <div className="hunt">
      <TitleBar title="Since your last save" />
      {groups.length === 0 && <Empty title="No changes to show"><p>Update a game and what’s new appears here.</p></Empty>}
      {groups.map(([title, list]) => (
        <section key={title}>
          <h2 className="section-title">{title}<small>{list.length}</small></h2>
          <ul className="card rows">
            {list.map((c, i) => (
              <li key={i}><Link to={`/dex/${c.pokemon.species}`}>
                <img className="sprite" src={defaultSpriteUrl(c.pokemon.species)} alt="" width={50} height={50} loading="lazy" />
                <span><b>{nameOf(c)}</b><small>{detail(c)}</small></span>
              </Link></li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function nameOf({ pokemon }: DiffChange): string {
  if (pokemon.isEgg) return 'Egg';
  return isNickname(pokemon.nickname, pokemon.species) ? pokemon.nickname : SPECIES[pokemon.species];
}

function detail(c: DiffChange): string {
  const level = c.pokemon.battleStats?.level;
  const before = c.previousPokemon?.battleStats?.level;
  if (c.type === 'evolved' && c.previousPokemon) return `From ${SPECIES[c.previousPokemon.species]} · ${c.location}`;
  if (c.type === 'leveled_up' && level && before) return `Lv ${before} to ${level} · ${c.location}`;
  if (c.type === 'moved' && c.previousLocation) return `${c.previousLocation} to ${c.location}`;
  return level ? `Lv ${level} · ${c.location}` : c.location;
}
