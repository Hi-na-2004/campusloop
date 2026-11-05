import Spinner from './Spinner.jsx';

const variants = {
  primary: 'bg-lamp text-night hover:bg-[#ffc872] disabled:bg-lamp/40',
  ghost: 'border border-line text-chalk hover:bg-dusk disabled:opacity-50',
  danger: 'bg-ember text-night hover:bg-[#ff8a8a] disabled:opacity-50',
  quiet: 'text-mute hover:text-chalk disabled:opacity-50',
};

export default function Button({ variant = 'primary', loading = false, disabled, className = '', children, ...props }) {
  return (
    <button
      className={`inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 font-semibold transition-colors disabled:cursor-not-allowed ${variants[variant]} ${className}`}
      disabled={disabled || loading}
      {...props}
    >
      {loading && <Spinner size={16} />}
      {children}
    </button>
  );
}
