// lib/socket-context.tsx  (hoặc app/socket-context.tsx nếu dùng app router)
'use client';

import { useAuthStore } from '@/stores/useAuthStore';
import { useOnlineStatusStore } from '@/stores/useOnlineStatusStore';
import { useAiStore } from '@/stores/useAiStore';
import { createContext, useContext, useEffect, useState, ReactNode, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import { toast } from 'sonner';
import { Box, Typography, Avatar } from '@mui/material';
import { useRouter } from 'next/navigation';

interface SocketContextType {
  socket: Socket | null;
  socketChat: Socket | null; // Alias for socket (for clarity)
  isConnected: boolean;
  socketRelationship: Socket | null;
  socketReaction: Socket | null;
  socketCall: Socket | null;
  socketNotification: Socket | null;
}

type SocketSender = {
  _id?: string;
  username?: string;
  firstName?: string;
  lastName?: string;
  avatar?: string;
};

type ToastNotification = {
  type?: string;
  message?: string;
  postId?: string;
  groupId?: string | { _id?: string };
  senderId?: string | SocketSender;
};

const SocketContext = createContext<SocketContextType>({
  socket: null,
  socketChat: null,
  isConnected: false,
  socketRelationship: null,
  socketReaction: null,
  socketCall: null,
  socketNotification: null,
});

export const useSocket = () => useContext(SocketContext);

export const SocketProvider = ({ children }: { children: ReactNode }) => {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [socketCall, setSocketCall] = useState<Socket | null>(null);
  const [socketRelationship, setSocketRelationship] = useState<Socket | null>(null);
  const [socketReaction, setSocketReaction] = useState<Socket | null>(null);
  const [socketNotification, setSocketNotification] = useState<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const { user, loginNonce, logout: authLogout } = useAuthStore();
  const router = useRouter();

  // Track if online status listener is already setup
  const onlineListenerSetup = useRef(false);

  useEffect(() => {
    let isMounted = true;
    const userId = user?.id;

    if (!userId) {
      return;
    }

    console.log("🔌 Creating sockets with userId:", userId, "nonce:", loginNonce);

    // Chat socket
    const socketIo = io(process.env.NEXT_PUBLIC_SOCKET_URL + "/chat", {
      query: { userId, loginNonce: loginNonce || '' },
      transports: ["websocket"],
      reconnection: true,
    });
    const socketCallIo = io(process.env.NEXT_PUBLIC_SOCKET_URL + "/call", {
      query: { userId, loginNonce: loginNonce || '' },
      autoConnect: false,
      transports: ["websocket"],
      reconnection: true,
    });

    // Relationship socket
    const socketRelationshipIo = io(process.env.NEXT_PUBLIC_SOCKET_URL + "/relationship", {
      query: { userId, loginNonce: loginNonce || '' },
      transports: ["websocket"],
      reconnection: true,
    });

    // Reaction socket
    const socketReactionIo = io(process.env.NEXT_PUBLIC_SOCKET_URL + "/reaction", {
      query: { userId, loginNonce: loginNonce || '' },
      transports: ["websocket"],
      reconnection: true,
    });
    
    // Notification socket
    const socketNotificationIo = io(process.env.NEXT_PUBLIC_SOCKET_URL + "/notifications", {
      query: { userId, loginNonce: loginNonce || '' },
      transports: ["websocket"],
      reconnection: true,
    });
    
    socketCallIo.connect();
    queueMicrotask(() => {
      if (!isMounted) return;
      setSocketCall(socketCallIo);
    });

    // Event handlers
    socketIo.on("connect", () => {
      console.log("💬 Chat socket connected:", socketIo.id);
      setIsConnected(true);

      // Setup online status listeners ONCE, but always refresh online users list
      if (!onlineListenerSetup.current) {
        onlineListenerSetup.current = true;
        setupOnlineStatusListeners(socketIo);
      } else {
        // On reconnect, refresh online users list
        refreshOnlineUsers(socketIo);
      }
    });

    socketIo.on("disconnect", () => {
      console.log("💬 Chat socket disconnected");
      setIsConnected(false);
    });

    // Global AI thinking state handlers
    socketIo.on("ai_task:start", (data: { conversationId: string }) => {
      useAiStore.getState().setThinking(data.conversationId, true);
    });

    socketIo.on("ai_task:end", (data: { conversationId: string }) => {
      useAiStore.getState().setThinking(data.conversationId, false);
    });

    // AI streaming token handlers
    socketIo.on("ai_stream:token", (data: { conversationId: string; streamId: string; token: string; done: boolean }) => {
      if (data.done) {
        useAiStore.getState().finishStream(data.conversationId);
      } else if (data.token) {
        useAiStore.getState().appendToken(data.conversationId, data.streamId, data.token);
      }
    });

    socketIo.on("ai_stream:complete", (data: { conversationId: string; streamId: string; message: unknown }) => {
      useAiStore.getState().clearStream(data.conversationId);
    });

    // Listen for force-logout from server (another device logged in)
    socketIo.on("session:force-logout", (data: { reason: string; newNonce?: string }) => {
      // If same nonce → this is our own session reconnecting, ignore
      const myNonce = useAuthStore.getState().loginNonce;
      if (data.newNonce && data.newNonce === myNonce) {
        console.log("🔄 Ignoring force-logout (same nonce, reconnect)");
        return;
      }

      console.log("🚨 Force logout:", data.reason);

      // 1. Clear auth state (Zustand + localStorage)
      authLogout();

      // 2. Delete httpOnly cookies via Next.js API route
      fetch("/api/auth/session", { method: "DELETE" }).catch(() => { });

      // 3. Also clear JS-accessible cookies directly
      document.cookie = "accessToken=; path=/; max-age=0";
      document.cookie = "sessionId=; path=/; max-age=0";

      // 4. Disconnect all sockets immediately
      socketIo.disconnect();
      socketCallIo.disconnect();
      socketRelationshipIo.disconnect();
      socketReactionIo.disconnect();
      socketNotificationIo.disconnect();

      // 5. Show notification and redirect
      toast.error(data.reason || "Tài khoản đã được đăng nhập trên thiết bị khác.");
      router.push("/auth/login");
    });

    socketRelationshipIo.on("connect", () => {
      console.log("👥 Relationship socket connected:", socketRelationshipIo.id);
    });

    socketRelationshipIo.on("disconnect", () => {
      console.log("👥 Relationship socket disconnected");
    });

    socketRelationshipIo.on("friend:new_request", (data: { message: string, sender: SocketSender }) => {
      toast.custom((t) => (
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            p: 1.5,
            bgcolor: 'background.paper',
            color: 'text.primary',
            borderRadius: '12px',
            boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
            minWidth: '320px',
            maxWidth: '360px',
            cursor: 'pointer',
            transition: 'all 0.2s',
            border: '1px solid',
            borderColor: 'divider',
            '&:hover': { bgcolor: 'action.hover' }
          }}
          onClick={() => {
            toast.dismiss(t);
            router.push('/friends');
          }}
        >
          <Avatar src={data.sender?.avatar || ''} sx={{ width: 44, height: 44, mr: 1.5 }} />
          <Box sx={{ flex: 1 }}>
            <Typography sx={{ fontSize: '14px', lineHeight: 1.4 }}>
              <Box component="span" sx={{ fontWeight: 600 }}>{data.sender?.firstName} {data.sender?.lastName}</Box> đã gửi cho bạn một lời mời kết bạn.
            </Typography>
          </Box>
        </Box>
      ), { duration: 4000 });
    });

    socketRelationshipIo.on("friend:request_accepted", (data: { message: string, sender: SocketSender }) => {
      toast.custom((t) => (
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            p: 1.5,
            bgcolor: 'background.paper',
            color: 'text.primary',
            borderRadius: '12px',
            boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
            minWidth: '320px',
            maxWidth: '360px',
            cursor: 'pointer',
            transition: 'all 0.2s',
            border: '1px solid',
            borderColor: 'divider',
            '&:hover': { bgcolor: 'action.hover' }
          }}
          onClick={() => {
            toast.dismiss(t);
            router.push(`/profile/${data.sender?.username || ''}`);
          }}
        >
          <Avatar src={data.sender?.avatar || ''} sx={{ width: 44, height: 44, mr: 1.5 }} />
          <Box sx={{ flex: 1 }}>
            <Typography sx={{ fontSize: '14px', lineHeight: 1.4 }}>
              <Box component="span" sx={{ fontWeight: 600 }}>{data.sender?.firstName} {data.sender?.lastName}</Box> đã chấp nhận lời mời kết bạn của bạn.
            </Typography>
          </Box>
        </Box>
      ), { duration: 4000 });
    });

    socketReactionIo.on("connect", () => {
      console.log("❤️ Reaction socket connected:", socketReactionIo.id);
    });

    socketReactionIo.on("disconnect", () => {
      console.log("❤️ Reaction socket disconnected");
    });
    
    socketNotificationIo.on("connect", () => {
      console.log("🔔 Notification socket connected:", socketNotificationIo.id);
    });
    
    socketNotificationIo.on("disconnect", () => {
      console.log("🔔 Notification socket disconnected");
    });

    // Listen for new notifications to show global toast
    socketNotificationIo.on("newNotification", (notification: ToastNotification) => {
        // Show popup toast
        toast.custom((t) => (
            <Box
                sx={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    p: 1.5,
                    bgcolor: 'background.paper',
                    color: 'text.primary',
                    borderRadius: '12px',
                    boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
                    minWidth: '320px',
                    maxWidth: '360px',
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                    border: '1px solid',
                    borderColor: 'divider',
                    '&:hover': { bgcolor: 'action.hover' },
                    mt: 6
                }}
                onClick={() => {
                    toast.dismiss(t);
                    if (notification.groupId) {
                      const groupPath = typeof notification.groupId === 'string'
                        ? notification.groupId
                        : notification.groupId?._id || '';
                      router.push(`/groups/${groupPath}`);
                    } else if (notification.postId) {
                        let actionStr = '';
                        if (notification.type === 'POST_COMMENTED' || notification.type === 'COMMENT_REPLIED') {
                            actionStr = '&action=comment';
                        } else if (notification.type === 'POST_REACTED' || notification.type === 'COMMENT_REACTED') {
                            actionStr = '&action=react';
                        }
                        router.push(`/?postId=${notification.postId}${actionStr}`);
                    } else if (
                        (notification.type === "FRIEND_REQUEST" || notification.type === "FRIEND_ACCEPTED") &&
                        notification.senderId
                    ) {
                        const sender = notification.senderId;
                        const senderPath = typeof sender === 'string'
                          ? sender
                          : sender?.username || sender?._id || '';
                        router.push(`/profile/${senderPath}`);
                    }
                }}
            >
                <Box sx={{ position: 'relative', mr: 1.5 }}>
                    <Avatar
                      src={typeof notification.senderId === 'object' ? notification.senderId?.avatar || '' : ''}
                      sx={{ width: 44, height: 44 }}
                    />
                </Box>
                <Box sx={{ flex: 1 }}>
                    <Typography sx={{ fontSize: '14px', lineHeight: 1.4, mb: 0.5 }}>
                        {notification.message || 'Bạn có thông báo mới'}
                    </Typography>
                    <Typography sx={{ fontSize: '12px', color: 'primary.main', fontWeight: 500 }}>
                        Vừa xong
                    </Typography>
                </Box>
            </Box>
        ), { duration: 4000 });
    });

    queueMicrotask(() => {
      if (!isMounted) return;
      setSocket(socketIo);
      setSocketRelationship(socketRelationshipIo);
      setSocketReaction(socketReactionIo);
      setSocketNotification(socketNotificationIo);
    });

    return () => {
      isMounted = false;
      console.log("🧹 Cleanup sockets");
      onlineListenerSetup.current = false;
      socketIo.disconnect();
      socketRelationshipIo.disconnect();
      socketReactionIo.disconnect();
      socketCallIo.disconnect();
      socketNotificationIo.disconnect();
    };
  }, [authLogout, router, user?.id, loginNonce]);


  return (
    <SocketContext.Provider value={{ socket, socketChat: socket, isConnected, socketRelationship, socketReaction, socketCall, socketNotification }}>
      {children}
    </SocketContext.Provider>
  );
};

// Centralized online status listeners - runs ONCE
function setupOnlineStatusListeners(socket: Socket) {
  console.log("🟢 Setting up online status listeners (once)");

  // Listen for user online
  socket.on('user:online', (data: { userId: string; status: string }) => {
    useOnlineStatusStore.getState().updateFromSocket({ userId: data.userId, status: data.status });
  });

  // Listen for user offline
  socket.on('user:offline', (data: { userId: string; status: string; lastActive?: Date }) => {
    useOnlineStatusStore.getState().updateFromSocket({ userId: data.userId, status: data.status, lastActive: data.lastActive });
  });

  // Request current online users list
  refreshOnlineUsers(socket);
}

// Refresh online users list (called on connect/reconnect)
function refreshOnlineUsers(socket: Socket) {
  socket.emit('users:online', {}, (response: { onlineUsers: string[] }) => {
    if (response?.onlineUsers) {
      useOnlineStatusStore.getState().setOnlineUsers(response.onlineUsers);
    }
  });
}