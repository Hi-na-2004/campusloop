import { Link } from 'react-router-dom';
import Logo from '../components/Logo.jsx';
import Button from '../components/Button.jsx';
import DemoButton from '../components/DemoButton.jsx';
import { useAuth } from '../context/AuthContext.jsx';

function HeroVisual() {
  return (
    <div className="relative mx-auto aspect-[4/5] w-full max-w-sm" aria-hidden="true">
      <div className="absolute inset-x-0 top-0 h-[62%] overflow-hidden rounded-3xl border border-line bg-gradient-to-br from-[#3a2f8f] to-[#5b3a9c]">
        <div className="absolute bottom-0 left-1/2 h-[70%] w-[46%] -translate-x-1/2 rounded-t-full bg-night/50" />
        <div className="absolute left-1/2 top-[22%] h-[26%] w-[22%] -translate-x-1/2 rounded-full bg-night/50" />
      </div>
      <div className="absolute inset-x-6 bottom-0 h-[52%] overflow-hidden rounded-3xl border-2 border-lamp bg-gradient-to-br from-[#1f5a73] to-[#2c7a76] shadow-2xl">
        <div className="absolute bottom-0 left-1/2 h-[68%] w-[50%] -translate-x-1/2 rounded-t-full bg-night/45" />
        <div className="absolute left-1/2 top-[20%] h-[28%] w-[24%] -translate-x-1/2 rounded-full bg-night/45" />
      </div>
      <p className="absolute -left-2 top-[55%] z-10 rounded-2xl rounded-bl-md bg-chalk px-4 py-2 text-sm font-medium text-night shadow-xl">
        Wait, you are in my hostel block?
      </p>
    </div>
  );
}

const steps = [
  ['Sign up with your college email', 'We only accept approved college domains, and confirm it with a 6-digit code.'],
  ['Press Start', 'You are paired with another student who is online right now.'],
  ['Talk, or skip', 'Chat by video and text. Not feeling it? Skip to the next person.'],
];

export default function Landing() {
  const { user } = useAuth();
  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <Logo />
        <nav className="flex items-center gap-2">
          {user ? (
            <Link to="/home"><Button className="px-4 py-2">Open app</Button></Link>
          ) : (
            <>
              <Link to="/login"><Button variant="quiet" className="px-4 py-2">Log in</Button></Link>
              <Link to="/signup"><Button className="px-4 py-2">Sign up</Button></Link>
            </>
          )}
        </nav>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 pb-20 pt-8 md:grid-cols-2 md:pt-16">
          <div>
            <h1 className="text-5xl font-extrabold leading-[1.02] tracking-tight sm:text-6xl lg:text-7xl">
              Meet someone new from another corner of campus.
            </h1>
            <p className="mt-6 max-w-md text-lg text-mute">
              Random video chat that only verified college students can enter. No strangers from the open internet.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to={user ? '/home' : '/signup'}>
                <Button className="px-7 py-3.5 text-lg">{user ? 'Start chatting' : 'Join with your college email'}</Button>
              </Link>
              {!user && (
                <Link to="/login"><Button variant="ghost" className="px-7 py-3.5 text-lg">I have an account</Button></Link>
              )}
            </div>
            {!user && <DemoButton className="mt-3 px-7 py-3.5 text-lg" withHint />}
          </div>
          <HeroVisual />
        </section>

        <section className="border-y border-line bg-dusk/60">
          <ol className="mx-auto grid max-w-6xl gap-8 px-5 py-14 md:grid-cols-3">
            {steps.map(([title, body], i) => (
              <li key={title}>
                <span className="font-display text-4xl font-extrabold text-lamp">{i + 1}</span>
                <h2 className="mt-2 text-xl font-bold">{title}</h2>
                <p className="mt-2 max-w-xs text-mute">{body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-16">
          <h2 className="max-w-xl text-3xl font-extrabold tracking-tight">Safety is part of how it works</h2>
          <p className="mt-4 max-w-2xl text-mute">
            Every account is tied to a verified college inbox. You can report anyone you were matched with, and an
            account reported by three different people is banned automatically. Leave or skip at any moment.
          </p>
        </section>
      </main>

      <footer className="border-t border-line px-5 py-8 text-center text-sm text-mute">
        CampusLoop is for college students. Be kind, and keep it clean.
      </footer>
    </div>
  );
}
