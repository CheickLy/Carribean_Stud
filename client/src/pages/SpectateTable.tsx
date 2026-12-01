import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import '../styles/SpectateTable.css';

type Seat = { name: string; bot: boolean; status: string; ante: number; net: number | null; hasCards: boolean; cards: string[] };
type View = { name: string; maxPlayers: number; roundNumber: number; phase: string; deadline: number | null; dealer: string[]; seats: Seat[] };

function PlayingCard({ card, small = false }: { card?: string; small?: boolean }) {
  if (!card) return <span className={`spectate-card spectate-card-back${small ? ' small' : ''}`} aria-label="Face-down card">♣</span>;
  const suit = card.slice(-1).toUpperCase();
  const symbol = { H: '♥', D: '♦', S: '♠', C: '♣' }[suit] ?? '♣';
  const rank = card.slice(0, -1);
  return <span className={`spectate-card${small ? ' small' : ''}${suit === 'H' || suit === 'D' ? ' red' : ''}`} aria-label={`${rank} ${symbol}`}><span>{rank}<i>{symbol}</i></span><b>{symbol}</b></span>;
}

function seatBadge(seat: Seat, complete: boolean) {
  if (complete && seat.net !== null) return seat.net > 0 ? `Won +${seat.net.toFixed(0)}` : seat.net < 0 ? `Lost ${seat.net.toFixed(0)}` : 'Push';
  if (seat.status === 'fold' || seat.status === 'timed out') return seat.status === 'fold' ? 'Folded' : 'Timed out';
  if (seat.status === 'raise') return 'Raised';
  if (seat.ante > 0) return `Ante ${seat.ante.toFixed(0)}`;
  return 'Waiting';
}

export default function SpectateTable() {
  const { lobbyId = '' } = useParams();
  const [view, setView] = useState<View | null>(null);
  const [passcode, setPasscode] = useState('');
  const [savedPasscode, setSavedPasscode] = useState('');
  const [needsPassword, setNeedsPassword] = useState(false);
  const [error, setError] = useState('');
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    let active = true;
    async function refresh() {
      try {
        const response = await fetch(`/api/lobbies/${lobbyId}/game/spectate`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(savedPasscode ? { passcode: savedPasscode } : {}) });
        const data = await response.json();
        if (!response.ok) {
          if (response.status === 403 && data.error?.includes('password')) {
            if (active) { setNeedsPassword(true); setError(savedPasscode ? 'Incorrect table password.' : ''); setView(null); }
            return;
          }
          throw new Error(data.error || 'Could not watch this table.');
        }
        if (active) { setView(data); setNeedsPassword(false); setError(''); }
      } catch (problem) { if (active) setError(problem instanceof Error ? problem.message : 'Could not watch this table.'); }
    }
    void refresh();
    const interval = window.setInterval(() => void refresh(), 3000);
    const clock = window.setInterval(() => setNow(Date.now()), 1000);
    return () => { active = false; window.clearInterval(interval); window.clearInterval(clock); };
  }, [lobbyId, savedPasscode]);

  const seconds = view?.deadline ? Math.max(0, Math.ceil((view.deadline - now) / 1000)) : null;
  const duration = view?.phase === 'betting' ? 20 : view?.phase === 'deciding' ? 30 : view?.phase === 'completed' ? 7 : 0;
  const progress = duration && seconds !== null ? Math.max(0, Math.min(100, seconds / duration * 100)) : 0;
  const phase = view?.phase === 'betting' ? 'Accepting Antes' : view?.phase === 'deciding' ? 'Players Deciding' : view?.phase === 'completed' ? seconds ? `Next hand in ${seconds}s` : 'Waiting for next hand' : 'Waiting for Players';
  const seatCount = Math.min(5, Math.max(view?.seats.length ?? 0, view?.maxPlayers ?? 5));

  return <main className="spectate-page"><div className="spectate-wrap">
    <Link className="spectate-back" to="/lobbies">← Back to tables</Link>
    <header className="spectate-header"><div><small>REEF ROYALE / LIVE TABLE</small><h1>{view?.name ?? 'Watch a table'}</h1><p>Watch the action without taking a seat.</p></div><span className="spectate-live"><i /> Spectator view</span></header>
    {needsPassword && <form className="spectate-password" onSubmit={event => { event.preventDefault(); setSavedPasscode(passcode); }}><label>Private table password<input type="password" maxLength={72} required value={passcode} onChange={event => setPasscode(event.target.value)} /></label><button type="submit">Watch table</button></form>}
    {error && <p className="spectate-error" role="alert">{error}</p>}
    {!view && !needsPassword && !error && <p>Loading table...</p>}
    {view && !needsPassword && <section className="spectate-table-card" aria-label="Current hand">
      <div className="spectate-status"><div><small>HAND {view.roundNumber || '—'}</small><h2>Live at the table</h2></div><div className="spectate-phase" role="status"><span className="spectate-phase-pill"><i />{phase}</span>{(view.phase === 'betting' || view.phase === 'deciding') && <small>{seconds ?? 0}s</small>}</div></div>
      <div className="spectate-progress" aria-hidden="true"><span style={{ width: `${progress}%` }} /></div>
      <div className="spectate-scene"><div className="spectate-felt"><div className="spectate-dealer"><span>DEALER</span><div className="spectate-cards" aria-label="Dealer cards">{view.phase === 'betting' || !view.dealer.length ? Array.from({ length: 5 }, (_, index) => <PlayingCard key={index} />) : <>{view.dealer.map((card, index) => <PlayingCard key={index} card={card} />)}{view.phase === 'deciding' && Array.from({ length: 4 }, (_, index) => <PlayingCard key={`hidden-${index}`} />)}</>}</div></div><div className="spectate-felt-mark">REEF ROYALE <span>♠</span> CARIBBEAN STUD</div></div>
        <div className={`spectate-seat-row count-${seatCount}`} aria-label="Player seats">{Array.from({ length: seatCount }, (_, index) => {
          const seat = view.seats[index];
          if (!seat) return <div className="spectate-seat open" key={index}><span className="spectate-seat-avatar">+</span><strong>Open Seat</strong></div>;
          return <div className="spectate-seat" key={index}><span className="spectate-seat-avatar">{seat.bot ? '♟' : seat.name.slice(0, 1).toUpperCase()}</span><strong title={seat.name}>{seat.name}{seat.bot ? ' · Bot' : ''}</strong><span className={`spectate-action${seat.net !== null ? seat.net > 0 ? ' won' : seat.net < 0 ? ' lost' : '' : ''}`}>{seatBadge(seat, view.phase === 'completed')}</span>{seat.hasCards && <div className="spectate-mini-cards" aria-label={view.phase === 'completed' ? `${seat.name} cards` : `${seat.name} hidden cards`}>{view.phase === 'completed' ? seat.cards.map((card, cardIndex) => <PlayingCard key={cardIndex} card={card} small />) : Array.from({ length: 5 }, (_, cardIndex) => <PlayingCard key={cardIndex} small />)}</div>}</div>;
        })}</div></div>
      <p className="spectate-note">{view.seats.length} of {view.maxPlayers} seats filled{view.seats.length > seatCount ? ` · ${view.seats.length - seatCount} more player${view.seats.length - seatCount === 1 ? '' : 's'} at the table` : ''} · Player cards stay hidden until the hand is complete.</p>
    </section>}
  </div></main>;
}
