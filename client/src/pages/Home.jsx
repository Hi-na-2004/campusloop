import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api, { errorMessage } from '../lib/api.js';
import Navbar from '../components/Navbar.jsx';
import Avatar from '../components/Avatar.jsx';
import Button from '../components/Button.jsx';
import Icon from '../components/Icons.jsx';
import { useFriends } from '../context/FriendsContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useSocket } from '../context/SocketContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

export default function Home() {
  const { user, token, setSession } = useAuth();
  const { connected } = useSocket();
  const navigate = useNavigate();
  const { friends } = useFriends();
  const onlineFriends = friends.filter((f) => f.online);
  const toast = useToast();
  const [name, setName] = useState(user.name);
  const [bio, setBio] = useState(user.bio || '');
  const [saving, setSaving] = useState(false);
  const dirty = name.trim() !== user.name || bio.trim() !== (user.bio || '');

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { data } = await api.patch('/users/me', { name, bio });
      setSession(data.user, token);
      toast.success('Profile saved.');
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="mx-auto grid max-w-5xl gap-6 px-5 pb-16 md:grid-cols-5">
        <section className="rounded-3xl border border-line bg-dusk p-7 md:col-span-3 md:p-10">
          <h1 className="text-4xl font-extrabold tracking-tight">Hi {user.name.split(' ')[0]}, who is online?</h1>
          <p className="mt-3 max-w-md text-mute">
            Press Start and we will pair you with another verified student. Your browser will ask for camera and microphone access.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-4">
            <Link to="/chat">
              <Button className="px-9 py-4 text-lg" disabled={!connected}>Start</Button>
            </Link>
            <span className="flex items-center gap-2 text-sm text-mute">
              <span className={`h-2.5 w-2.5 rounded-full ${connected ? 'bg-ok' : 'animate-pulse bg-lamp'}`} />
              {connected ? 'Connected' : 'Connecting to the server…'}
            </span>
          </div>
          <ul className="mt-8 space-y-2 text-sm text-mute">
            <li>Be respectful. Reports from three different people ban an account.</li>
            <li>Use headphones to avoid echo.</li>
            <li>Skip any time you are not comfortable.</li>
          </ul>
        </section>

        <section className="rounded-3xl border border-line bg-dusk p-7 md:col-span-3">
          <div className="flex items-baseline justify-between">
            <h2 className="text-xl font-bold">Friends online</h2>
            <Link to="/friends" className="text-sm font-semibold text-lamp">All friends</Link>
          </div>
          {onlineFriends.length === 0 ? (
            <p className="mt-3 text-sm text-mute">
              {friends.length === 0 ? 'Add friends from a random chat or by email to call them directly.' : 'None of your friends are online right now.'}
            </p>
          ) : (
            <ul className="mt-4 grid gap-2 sm:grid-cols-2">
              {onlineFriends.slice(0, 6).map((f) => (
                <li key={f.id} className="flex items-center gap-3 rounded-2xl bg-deep p-3">
                  <Avatar name={f.name} online />
                  <span className="min-w-0 flex-1 truncate font-semibold">{f.name}</span>
                  <button type="button" aria-label={`Call ${f.name}`} onClick={() => navigate('/chat', { state: { mode: 'call', friendId: f.id, name: f.name } })}
                    className="grid h-10 w-10 place-items-center rounded-full bg-ok text-night">
                    <Icon name="phone" size={18} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <form onSubmit={save} className="space-y-4 rounded-3xl border border-line bg-dusk p-7 md:col-span-2">
          <h2 className="text-xl font-bold">Your profile</h2>
          <p className="text-sm text-mute">{user.email}</p>
          <div>
            <label htmlFor="name" className="label">Name</label>
            <input id="name" className="field" value={name} onChange={(e) => setName(e.target.value)} minLength={2} maxLength={60} required />
          </div>
          <div>
            <label htmlFor="bio" className="label">About you</label>
            <textarea id="bio" rows={3} className="field resize-none" value={bio} onChange={(e) => setBio(e.target.value)} maxLength={280} placeholder="Course, hobbies, favourite canteen item" />
          </div>
          <Button type="submit" variant="ghost" loading={saving} disabled={!dirty} className="w-full">Save profile</Button>
        </form>
      </main>
    </div>
  );
}
