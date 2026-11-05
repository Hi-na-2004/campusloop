import { Route, Routes, useLocation } from 'react-router-dom';
import { GuestRoute, ProtectedRoute } from './components/ProtectedRoute.jsx';
import IncomingCallModal from './components/IncomingCallModal.jsx';
import { useAuth } from './context/AuthContext.jsx';
import Landing from './pages/Landing.jsx';
import Signup from './pages/Signup.jsx';
import VerifyOtp from './pages/VerifyOtp.jsx';
import Login from './pages/Login.jsx';
import Home from './pages/Home.jsx';
import Friends from './pages/Friends.jsx';
import Messages from './pages/Messages.jsx';
import VideoChat from './pages/VideoChat.jsx';
import NotFound from './pages/NotFound.jsx';

/** key=location.key remounts the call screen when a new call is accepted while already on /chat. */
function ChatRoute() {
  const location = useLocation();
  return <VideoChat key={location.key} />;
}

export default function App() {
  const { user } = useAuth();
  return (
    <>
      {user && <IncomingCallModal />}
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/signup" element={<GuestRoute><Signup /></GuestRoute>} />
        <Route path="/login" element={<GuestRoute><Login /></GuestRoute>} />
        <Route path="/verify" element={<VerifyOtp />} />
        <Route path="/home" element={<ProtectedRoute><Home /></ProtectedRoute>} />
        <Route path="/friends" element={<ProtectedRoute><Friends /></ProtectedRoute>} />
        <Route path="/messages" element={<ProtectedRoute><Messages /></ProtectedRoute>} />
        <Route path="/messages/:friendId" element={<ProtectedRoute><Messages /></ProtectedRoute>} />
        <Route path="/chat" element={<ProtectedRoute><ChatRoute /></ProtectedRoute>} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </>
  );
}
