import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar.jsx';
import Avatar from '../components/Avatar.jsx';
import Button from '../components/Button.jsx';
import Icon from '../components/Icons.jsx';
import { useFriends } from '../context/FriendsContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

const TABS = ['Friends', 'Requests', 'Add'];

export default function Friends() {
  const navigate = useNavigate();
  const toast = useToast();
  const { friends, incoming, outgoing, loaded, sendRequest, acceptRequest, removeRequest, removeFriend } = useFriends();
  const [tab, setTab] = useState('Friends');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);

  const call = (f) => {
    if (!f.online) return toast.info(`${f.name} is offline right now.`);
    navigate('/chat', { state: { mode: 'call', friendId: f.id, name: f.name } });
  };

  const add = async (e) => {
    e.preventDefault();
    setBusy(true);
    const ok = await sendRequest({ email: email.trim() });
    setBusy(false);
    if (ok) setEmail('');
  };

  const onlineCount = friends.filter((f) => f.online).length;

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="mx-auto max-w-3xl px-5 pb-16">
        <div role="tablist" className="mb-6 flex gap-2 border-b border-line">
          {TABS.map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={`-mb-px border-b-2 px-4 py-3 text-sm font-semibold ${tab === t ? 'border-lamp text-chalk' : 'border-transparent text-mute hover:text-chalk'}`}
            >
              {t}
              {t === 'Requests' && incoming.length > 0 && (
                <span className="ml-1.5 inline-grid h-5 min-w-5 place-items-center rounded-full bg-lamp px-1 text-xs font-bold text-night">{incoming.length}</span>
              )}
            </button>
          ))}
        </div>

        {tab === 'Friends' && (
          <section>
            {!loaded ? (
              <p className="text-mute">Loading your friends…</p>
            ) : friends.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-line p-8 text-center">
                <h2 className="text-xl font-bold">No friends yet</h2>
                <p className="mx-auto mt-2 max-w-sm text-mute">
                  Meet someone in a random chat and tap “Add friend”, or add a classmate by their college email.
                </p>
                <div className="mt-5 flex justify-center gap-3">
                  <Link to="/chat"><Button>Start a random chat</Button></Link>
                  <Button variant="ghost" onClick={() => setTab('Add')}>Add by email</Button>
                </div>
              </div>
            ) : (
              <>
                <p className="mb-3 text-sm text-mute">{onlineCount} of {friends.length} online</p>
                <ul className="space-y-2">
                  {friends.map((f) => (
                    <li key={f.id} className="flex items-center gap-3 rounded-2xl border border-line bg-dusk p-3">
                      <Avatar name={f.name} online={f.online} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold">{f.name}</p>
                        <p className="truncate text-sm text-mute">{f.online ? 'Online' : 'Offline'}{f.bio ? ` · ${f.bio}` : ''}</p>
                      </div>
                      <button type="button" onClick={() => call(f)} disabled={!f.online} aria-label={`Call ${f.name}`} title={f.online ? 'Video call' : 'Offline'}
                        className="grid h-10 w-10 place-items-center rounded-full bg-ok text-night disabled:bg-line disabled:text-mute">
                        <Icon name="phone" size={18} />
                      </button>
                      <Link to={`/messages/${f.id}`} aria-label={`Message ${f.name}`} title="Message"
                        className="grid h-10 w-10 place-items-center rounded-full bg-line hover:bg-[#443f85]">
                        <Icon name="chat" size={18} />
                      </Link>
                      <button type="button" aria-label={`Remove ${f.name}`} title="Remove friend"
                        onClick={() => window.confirm(`Remove ${f.name} from your friends?`) && removeFriend(f.id)}
                        className="grid h-10 w-10 place-items-center rounded-full text-mute hover:text-ember">
                        <Icon name="close" size={18} />
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
        )}

        {tab === 'Requests' && (
          <section className="space-y-8">
            <div>
              <h2 className="mb-3 text-lg font-bold">Received</h2>
              {incoming.length === 0 ? <p className="text-mute">No pending requests.</p> : (
                <ul className="space-y-2">
                  {incoming.map((r) => (
                    <li key={r.id} className="flex items-center gap-3 rounded-2xl border border-line bg-dusk p-3">
                      <Avatar name={r.user.name} />
                      <p className="min-w-0 flex-1 truncate font-semibold">{r.user.name}</p>
                      <Button className="px-4 py-2 text-sm" onClick={() => acceptRequest(r.id)}>Accept</Button>
                      <Button variant="ghost" className="px-4 py-2 text-sm" onClick={() => removeRequest(r.id)}>Decline</Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <h2 className="mb-3 text-lg font-bold">Sent</h2>
              {outgoing.length === 0 ? <p className="text-mute">You have no outgoing requests.</p> : (
                <ul className="space-y-2">
                  {outgoing.map((r) => (
                    <li key={r.id} className="flex items-center gap-3 rounded-2xl border border-line bg-dusk p-3">
                      <Avatar name={r.user.name} />
                      <p className="min-w-0 flex-1 truncate font-semibold">{r.user.name}</p>
                      <span className="text-sm text-mute">Waiting</span>
                      <Button variant="ghost" className="px-4 py-2 text-sm" onClick={() => removeRequest(r.id)}>Cancel</Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        )}

        {tab === 'Add' && (
          <form onSubmit={add} className="max-w-md space-y-4">
            <div>
              <label htmlFor="friend-email" className="label">Their college email</label>
              <input id="friend-email" type="email" className="field" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="classmate@college.edu" required />
              <p className="mt-1.5 text-xs text-mute">They need a verified CampusLoop account. If they already asked you, you become friends instantly.</p>
            </div>
            <Button type="submit" loading={busy} disabled={!email.trim()}>Send friend request</Button>
          </form>
        )}
      </main>
    </div>
  );
}
