import { NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useFriends } from '../context/FriendsContext.jsx';
import Button from './Button.jsx';
import Logo from './Logo.jsx';

function Badge({ n }) {
  if (!n) return null;
  return <span className="ml-1.5 inline-grid h-5 min-w-5 place-items-center rounded-full bg-lamp px-1 text-xs font-bold text-night">{n}</span>;
}

const linkClass = ({ isActive }) =>
  `rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${isActive ? 'bg-dusk text-chalk' : 'text-mute hover:text-chalk'}`;

export default function Navbar() {
  const { user, logout } = useAuth();
  const { incoming, unreadTotal } = useFriends();
  return (
    <header className="mx-auto w-full max-w-5xl px-5 py-4">
      <div className="flex items-center justify-between">
        <Logo to="/home" />
        <div className="flex items-center gap-3">
          <span className="hidden text-sm text-mute sm:inline">{user?.name}</span>
          <Button variant="ghost" className="px-4 py-2 text-sm" onClick={logout}>Log out</Button>
        </div>
      </div>
      <nav className="mt-3 flex gap-1" aria-label="Main">
        <NavLink to="/home" className={linkClass}>Home</NavLink>
        <NavLink to="/friends" className={linkClass}>Friends<Badge n={incoming.length} /></NavLink>
        <NavLink to="/messages" className={linkClass}>Messages<Badge n={unreadTotal} /></NavLink>
      </nav>
    </header>
  );
}
