import Logo from './Logo.jsx';

/** Shared frame for signup / login / verify. */
export default function AuthShell({ title, subtitle, children, footer }) {
  return (
    <main className="mx-auto grid min-h-screen w-full max-w-md content-center px-5 py-10">
      <Logo className="mb-10" />
      <h1 className="text-3xl font-extrabold tracking-tight">{title}</h1>
      {subtitle && <p className="mt-2 text-mute">{subtitle}</p>}
      <div className="mt-8">{children}</div>
      {footer && <p className="mt-8 text-sm text-mute">{footer}</p>}
    </main>
  );
}
