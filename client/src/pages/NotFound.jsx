import { Link } from 'react-router-dom';
import Button from '../components/Button.jsx';

export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center px-5 text-center">
      <div>
        <p className="font-display text-7xl font-extrabold text-lamp">404</p>
        <h1 className="mt-3 text-2xl font-bold">This page does not exist</h1>
        <p className="mt-2 text-mute">The link may be old, or the address has a typo.</p>
        <Link to="/" className="mt-6 inline-block">
          <Button>Back to CampusLoop</Button>
        </Link>
      </div>
    </main>
  );
}
