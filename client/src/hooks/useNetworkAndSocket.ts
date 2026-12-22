import { useEffect, useRef, useState } from 'react';
import { Network } from '@capacitor/network';
import { io, Socket } from 'socket.io-client';
import { ConnectionState } from '../types/platform';

const SOCKET_SERVER_URL = (import.meta.env.VITE_SOCKET_SERVER_URL as string | undefined)?.trim() || '';

export function useNetworkAndSocket(userId: string | null, accessToken: string | null) {
  const [networkOnline, setNetworkOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [socketConnected, setSocketConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const socketRef = useRef<Socket | null>(null);
  const accessTokenRef = useRef<string | null>(accessToken);

  // Keep auth token fresh for reconnects without tearing down an active match socket
  useEffect(() => {
    accessTokenRef.current = accessToken;
    if (socketRef.current && accessToken) {
      socketRef.current.auth = { token: accessToken };
    }
  }, [accessToken]);

  useEffect(() => {
    let active = true;

    void Network.getStatus()
      .then((status) => {
        if (active) setNetworkOnline(status.connected);
      })
      .catch(() => {
        // Fallback to browser navigator.onLine
      });

    const listenerPromise = Network.addListener('networkStatusChange', (status) => {
      if (active) setNetworkOnline(status.connected);
    });

    const onOnline = () => setNetworkOnline(true);
    const onOffline = () => setNetworkOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    return () => {
      active = false;
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      void listenerPromise.then((handle) => handle.remove());
    };
  }, []);

  useEffect(() => {
    if (!networkOnline || !userId || !accessTokenRef.current || !SOCKET_SERVER_URL) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      setSocketConnected(false);
      setIsConnecting(false);
      return;
    }

    setIsConnecting(true);

    // Wake free-tier server (Render/Koyeb) with a lightweight health ping
    fetch(`${SOCKET_SERVER_URL.replace(/\/$/, '')}/health`).catch(() => {
      // Socket.IO reconnection handles retries automatically
    });

    const socket = io(SOCKET_SERVER_URL, {
      auth: (cb) => {
        cb({ token: accessTokenRef.current });
      },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1500,
      reconnectionDelayMax: 6000,
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      setSocketConnected(true);
      setIsConnecting(false);
    });

    socket.on('disconnect', () => {
      setSocketConnected(false);
      setIsConnecting(true);
    });

    socket.on('connect_error', () => {
      setSocketConnected(false);
      setIsConnecting(true);
    });

    return () => {
      socket.disconnect();
      if (socketRef.current === socket) {
        socketRef.current = null;
      }
      setSocketConnected(false);
      setIsConnecting(false);
    };
  }, [networkOnline, userId]);

  let connectionState: ConnectionState = 'offline';
  if (!networkOnline || !SOCKET_SERVER_URL) {
    connectionState = 'offline';
  } else if (socketConnected) {
    connectionState = 'online';
  } else if (userId && isConnecting) {
    connectionState = 'waking';
  } else if (networkOnline && !userId) {
    connectionState = 'online';
  }

  return {
    socket: socketRef.current,
    socketConnected,
    networkOnline,
    connectionState,
    serverUrl: SOCKET_SERVER_URL,
  };
}
