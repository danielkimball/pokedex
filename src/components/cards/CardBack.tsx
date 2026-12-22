/** The other side of a card: everything the game knows about this Pokémon. */

import { SPECIES } from '../../core/constants/species';
import { NATURE_EFFECTS } from '../../core/constants/natures';
import { typesOf } from '../../core/constants/type-colors';
import {
  abilityName, computeStat, displayName, heldItemName, hiddenPower, ivPercent, monMoves, natureFactor, natureName,
  shownStats, STAT_LABEL, type StatKey,
} from '../../core/dex/mon-facts';
import { whereIs, type OwnedMon } from '../../state/collection';
import { dexNo } from '../kit/dex-no';
import { MonSprite, TypePill } from '../kit/kit';

export function CardBack({ mon }: { mon: OwnedMon }) {
  const generation = mon.generation ?? 4;
  const old = generation < 3;
  const stats = shownStats(mon);
  const nature = natureName(mon);
  const effect = NATURE_EFFECTS[mon.nature];
  const power = hiddenPower(mon);
  const best = Math.max(...stats.map(s => computeStat(mon, s)), 1);
  const evs = stats.reduce((n, s) => n + mon.evs[s], 0);
  const label = (s: StatKey) => (generation === 1 && s === 'spa' ? 'Special' : STAT_LABEL[s]);
  const gender = mon.gender === 0 ? '♂' : mon.gender === 1 ? '♀' : '';
  const facts: [string, string | null | undefined][] = [
    ['Nature', nature && (effect?.increased ? `${nature} (+${title(effect.increased)} −${title(effect.decreased)})` : nature)],
    ['Ability', abilityName(mon)],
    ['Holding', heldItemName(mon)],
    ['Hidden Power', power && `${power.type} ${power.power}`],
    ['Trainer', `${mon.otName || '?'} · ${String(mon.otId & 0xffff).padStart(5, '0')}`],
    ['Kept in', whereIs(mon)],
  ];

  if (mon.isEgg) {
    return (
      <div className="card-back card-back--egg">
        <MonSprite mon={mon} size={96} />
        <h2>Egg</h2>
        <p>Something is growing inside. Keep it in your party and walk.</p>
      </div>
    );
  }
  return (
    <div className="card-back">
      <header>
        <MonSprite mon={mon} size={72} />
        <div>
          <h2>{displayName(mon)} <span>{gender}</span>{mon.isShiny && <em aria-label="Shiny">★</em>}</h2>
          <p>#{dexNo(mon.species)} {SPECIES[mon.species]} · Lv {mon.level}</p>
          <div>{typesOf(mon.species).map(t => <TypePill key={t} type={t} />)}</div>
        </div>
      </header>
      <table>
        <thead><tr><th /><th>Stat</th><th aria-hidden /><th>{old ? 'DV' : 'IV'}</th><th>{old ? 'Exp' : 'EV'}</th></tr></thead>
        <tbody>
          {stats.map(s => {
            const value = computeStat(mon, s);
            const factor = natureFactor(mon, s);
            return (
              <tr key={s}>
                <th className={factor > 1 ? 'is-up' : factor < 1 ? 'is-down' : undefined}>{label(s)}</th>
                <td>{value}</td>
                <td><i style={{ width: `${(value / best) * 100}%` }} /></td>
                <td className={mon.ivs[s] === (old ? 15 : 31) ? 'is-perfect' : undefined}>{mon.ivs[s]}</td>
                <td>{mon.evs[s]}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="card-back__sum">
        <span><b>{ivPercent(mon)}%</b> of perfect {old ? 'DVs' : 'IVs'}</span>
        {!old && <span><b>{evs}</b>/510 EVs</span>}
      </p>
      <ul>
        {monMoves(mon).map(m => (
          <li key={m.id}>
            <TypePill type={m.type} /><b>{m.name}</b>
            <span>{m.power ? `${m.power} pow` : m.kind === 'Status' ? 'Status' : 'Varies'}{m.accuracy ? ` · ${m.accuracy}%` : ''}</span>
          </li>
        ))}
      </ul>
      <dl>
        {facts.map(([name, value]) => value && <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
      </dl>
    </div>
  );
}

const STAT_NAME: Record<string, string> = { ATK: 'Atk', DEF: 'Def', SPA: 'SpA', SPD: 'SpD', SPE: 'Spe' };
const title = (stat: string | null | undefined) => STAT_NAME[stat ?? ''] ?? stat ?? '';
