import { GameHeader } from '../../components/ui.jsx';
import { gameInfo, rewardInfo } from '../../lib/labels.js';

/** End screen of a minigame played for a card: the winner learns it in secret. */
export default function CardResult({ mg, children }) {
  const reward = rewardInfo(mg);
  const game = gameInfo(mg);
  return (
    <GameHeader tone={mg.iWon ? 'red' : 'paper'} icon={mg.iWon ? reward?.icon : game.icon} kicker={game.name} title={mg.iWon ? 'Wygrywasz!' : 'Koniec gry'}>
      {mg.iWon ? (
        <p className="font-mono text-sm">
          Zdobywasz <b>{reward?.name}</b>. Znajdziesz ją w zakładce Akta. Nikt nie wie, że ją masz.
        </p>
      ) : (
        <p className="font-mono text-sm text-ink/70">{children} Karta trafiła do kogoś innego…</p>
      )}
      <p className="font-mono text-[11px] mt-3 opacity-55">Czekamy, aż host zamknie mini-grę.</p>
    </GameHeader>
  );
}
