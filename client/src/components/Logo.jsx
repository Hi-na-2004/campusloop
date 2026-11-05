import { Link } from 'react-router-dom';

export default function Logo({ to = '/', className = '' }) {
  return (
    <Link to={to} className={`inline-flex items-center gap-2 font-display text-xl font-extrabold tracking-tight ${className}`}>
      <svg width="26" height="26" viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="34" fill="none" stroke="#FFB84D" strokeWidth="14" />
        <circle cx="50" cy="16" r="9" fill="#EFEBFF" />
      </svg>
      CampusLoop
    </Link>
  );
}
