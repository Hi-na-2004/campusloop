import { useCallback, useEffect, useRef, useState } from 'react';
import { ICE_SERVERS } from '../lib/config.js';

const describeMediaError = (err) => {
  switch (err?.name) {
    case 'NotAllowedError':
      return 'Camera and microphone access is blocked. Allow access in your browser settings, then try again.';
    case 'NotFoundError':
      return 'No camera or microphone was found on this device.';
    case 'NotReadableError':
      return 'Your camera is being used by another app. Close it and try again.';
    default:
      return err?.message || 'Could not start your camera.';
  }
};

/**
 * Owns local media and the single RTCPeerConnection for the current partner.
 *
 * Roles are fixed by the server's `initiator` flag, so there is never "glare" (both sides
 * offering at once): the initiator creates the offer, the other side only answers.
 * The server attaches the pairing roomId and drops signaling from ex-partners, so this hook
 * does not need to filter stale messages itself.
 */
export function useWebRTC(socket) {
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [connectionState, setConnectionState] = useState('idle'); // idle | new | connecting | connected | disconnected | failed
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [mediaError, setMediaError] = useState(null);

  const pcRef = useRef(null);
  const localRef = useRef(null);
  const pendingIce = useRef([]); // candidates that arrived before the remote description
  const mediaGen = useRef(0); // invalidates getUserMedia calls that finish after stopMedia()

  const startMedia = useCallback(async () => {
    const gen = ++mediaGen.current;
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Camera access needs HTTPS (or localhost). Open the site over HTTPS.');
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      if (gen !== mediaGen.current) {
        stream.getTracks().forEach((t) => t.stop()); // unmounted while the permission prompt was open
        return null;
      }
      localRef.current = stream;
      setLocalStream(stream);
      setMicOn(true);
      setCamOn(true);
      setMediaError(null);
      return stream;
    } catch (err) {
      if (gen === mediaGen.current) setMediaError(describeMediaError(err));
      return null;
    }
  }, []);

  const stopMedia = useCallback(() => {
    mediaGen.current += 1;
    localRef.current?.getTracks().forEach((t) => t.stop());
    localRef.current = null;
    setLocalStream(null);
  }, []);

  const closePeer = useCallback(() => {
    const pc = pcRef.current;
    if (pc) {
      pc.onicecandidate = null;
      pc.ontrack = null;
      pc.onconnectionstatechange = null;
      try {
        pc.close();
      } catch {
        /* already closed */
      }
      pcRef.current = null;
    }
    pendingIce.current = [];
    setRemoteStream(null);
    setConnectionState('idle');
  }, []);

  const createPeer = useCallback(() => {
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    const local = localRef.current;
    local?.getTracks().forEach((track) => pc.addTrack(track, local));

    pc.onicecandidate = (e) => {
      if (e.candidate) socket.emit('ice-candidate', { candidate: e.candidate.toJSON() });
    };
    pc.ontrack = (e) => setRemoteStream(e.streams[0] ?? new MediaStream([e.track]));
    pc.onconnectionstatechange = () => setConnectionState(pc.connectionState);

    pcRef.current = pc;
    setConnectionState('connecting');
    return pc;
  }, [socket]);

  const flushPendingIce = useCallback(async (pc) => {
    const queued = pendingIce.current;
    pendingIce.current = [];
    for (const candidate of queued) {
      try {
        await pc.addIceCandidate(candidate);
      } catch (err) {
        console.warn('addIceCandidate failed', err);
      }
    }
  }, []);

  /** Called on `matched`. The initiator makes the offer; the other side waits for it. */
  const beginCall = useCallback(
    async ({ initiator }) => {
      try {
        // An early `offer` may already have created the connection: reuse it.
        const pc = pcRef.current ?? createPeer();
        if (!initiator) return;
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        socket.emit('offer', { sdp: { type: offer.type, sdp: offer.sdp } });
      } catch (err) {
        console.error('beginCall failed', err);
        setConnectionState('failed');
      }
    },
    [socket, createPeer]
  );

  // Signaling listeners. Removed on cleanup so nothing leaks across re-renders / unmounts.
  useEffect(() => {
    if (!socket) return undefined;

    const onOffer = async ({ sdp }) => {
      try {
        const pc = pcRef.current ?? createPeer();
        await pc.setRemoteDescription(sdp);
        await flushPendingIce(pc);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit('answer', { sdp: { type: answer.type, sdp: answer.sdp } });
      } catch (err) {
        console.error('handling offer failed', err);
        setConnectionState('failed');
      }
    };

    const onAnswer = async ({ sdp }) => {
      const pc = pcRef.current;
      if (!pc) return;
      try {
        await pc.setRemoteDescription(sdp);
        await flushPendingIce(pc);
      } catch (err) {
        console.error('handling answer failed', err);
        setConnectionState('failed');
      }
    };

    const onIce = async ({ candidate }) => {
      const pc = pcRef.current;
      if (!pc || !pc.remoteDescription) {
        pendingIce.current.push(candidate);
        return;
      }
      try {
        await pc.addIceCandidate(candidate);
      } catch (err) {
        console.warn('addIceCandidate failed', err);
      }
    };

    socket.on('offer', onOffer);
    socket.on('answer', onAnswer);
    socket.on('ice-candidate', onIce);
    return () => {
      socket.off('offer', onOffer);
      socket.off('answer', onAnswer);
      socket.off('ice-candidate', onIce);
    };
  }, [socket, createPeer, flushPendingIce]);

  const toggleMic = useCallback(() => {
    const tracks = localRef.current?.getAudioTracks() ?? [];
    if (!tracks.length) return;
    const next = !tracks[0].enabled;
    tracks.forEach((t) => (t.enabled = next));
    setMicOn(next);
  }, []);

  const toggleCamera = useCallback(() => {
    const tracks = localRef.current?.getVideoTracks() ?? [];
    if (!tracks.length) return;
    const next = !tracks[0].enabled;
    tracks.forEach((t) => (t.enabled = next));
    setCamOn(next);
  }, []);

  return {
    localStream,
    remoteStream,
    connectionState,
    micOn,
    camOn,
    mediaError,
    startMedia,
    stopMedia,
    beginCall,
    closePeer,
    toggleMic,
    toggleCamera,
  };
}
