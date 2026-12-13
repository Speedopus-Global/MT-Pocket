import { useState, useEffect, useRef, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { optimizeCloudinaryUrl } from '../lib/utils';
import { connectChatSocket, getChatSocket } from '../lib/Socket';
import {
  Send, Loader2, Check, CheckCheck, RefreshCw, MessageCircle, ChevronLeft,
  Paperclip, Image as ImageIcon, FileText, MoreVertical, Edit2, Trash2, Smile, X, Download, AlertCircle, MessageSquare
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '../components/ui/avatar';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { motion, AnimatePresence } from 'framer-motion';

const PAGE_SIZE = 30;
const COMMON_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];

function getSenderId(sender) {
  if (!sender) return '';
  if (typeof sender === 'object') {
    return String(sender._id || sender.id || '');
  }
  return String(sender);
}

function formatChatDay(dateString) {
  if (!dateString) return '';
  const date = new Date(dateString);
  if (isNaN(date.getTime())) return '';
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const msgDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diffDays = Math.round((today - msgDate) / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) {
    return date.toLocaleDateString([], { weekday: 'long' });
  }
  return date.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
}

function formatConversationListTime(dateString) {
  if (!dateString) return '';
  const date = new Date(dateString);
  if (isNaN(date.getTime())) return '';
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const msgDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diffDays = Math.round((today - msgDate) / (1000 * 60 * 60 * 24));

  if (diffDays === 0) {
    return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true });
  }
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) {
    return date.toLocaleDateString([], { weekday: 'short' });
  }
  return date.toLocaleDateString([], { day: '2-digit', month: '2-digit', year: '2-digit' });
}

function formatLastSeenWhatsApp(lastActiveAt) {
  if (!lastActiveAt) return 'offline';
  const date = new Date(lastActiveAt);
  if (isNaN(date.getTime())) return 'offline';
  const now = new Date();
  const diffMin = (now.getTime() - date.getTime()) / 60000;
  if (diffMin < 1) return 'last seen just now';
  if (diffMin < 5) return 'last seen moments ago';

  const timeStr = date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true });
  const dayStr = formatChatDay(lastActiveAt);

  if (dayStr === 'Today') return `last seen today at ${timeStr}`;
  if (dayStr === 'Yesterday') return `last seen yesterday at ${timeStr}`;
  if (['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].includes(dayStr)) {
    return `last seen ${dayStr} at ${timeStr}`;
  }
  return `last seen on ${date.toLocaleDateString([], { day: 'numeric', month: 'short' })} at ${timeStr}`;
}

function formatFileSize(bytes) {
  if (!bytes) return '';
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(0)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

export default function Chat({ initialConversationId = null }) {
  const { user, accessToken } = useAuth();
  const currentUserId = String(user?.id || user?._id || '');

  const [searchParams, setSearchParams] = useSearchParams();
  const urlConversationId = initialConversationId ?? searchParams.get('conversationId');

  const [conversations, setConversations] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [activeId, setActiveId] = useState(urlConversationId);
  const [activeTab, setActiveTab] = useState('direct'); // 'direct' | 'requests'
  const [messages, setMessages] = useState([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [otherTyping, setOtherTyping] = useState(false);
  const [presence, setPresence] = useState({});

  // Editing state
  const [editingMessage, setEditingMessage] = useState(null);
  const [activeMenuMessageId, setActiveMenuMessageId] = useState(null);
  const [reactionPickerMessageId, setReactionPickerMessageId] = useState(null);
  const [selectedMobileMsg, setSelectedMobileMsg] = useState(null);
  const [deleteWarningMsgId, setDeleteWarningMsgId] = useState(null);

  // Image preview modal
  const [previewImage, setPreviewImage] = useState(null);

  const scrollRef = useRef(null);
  const bottomRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const longPressTimerRef = useRef(null);
  const socketRef = useRef(null);
  const activeIdRef = useRef(null);
  const fileInputRef = useRef(null);
  const imageInputRef = useRef(null);

  useEffect(() => { activeIdRef.current = activeId; }, [activeId]);

  const isPendingRequest = useCallback((c) => {
    return Boolean(c.isRequest && String(c.requestedBy) !== currentUserId && c.requestStatus === 'pending');
  }, [currentUserId]);

  const directList = conversations.filter((c) => !isPendingRequest(c));
  const requestsList = conversations.filter(isPendingRequest);
  const pendingRequestsCount = requestsList.length;

  const displayList = activeTab === 'requests' ? requestsList : directList;

  useEffect(() => {
    if (urlConversationId && conversations.length) {
      const found = conversations.find((c) => String(c.conversationId) === String(urlConversationId));
      if (found && isPendingRequest(found)) {
        setActiveTab('requests');
      }
    }
  }, [urlConversationId, conversations, isPendingRequest]);

  const handleAcceptRequest = async (conversationId) => {
    try {
      await api.acceptChatRequest(conversationId, accessToken);
      setConversations((prev) =>
        prev.map((c) =>
          c.conversationId === conversationId
            ? { ...c, isRequest: false, requestStatus: 'accepted' }
            : c
        )
      );
      setActiveTab('direct');
    } catch (err) {
      console.error('Failed to accept request', err);
    }
  };

  const handleDeclineRequest = async (conversationId) => {
    try {
      await api.declineChatRequest(conversationId, accessToken);
      setConversations((prev) => prev.filter((c) => c.conversationId !== conversationId));
      if (activeId === conversationId) {
        setActiveId(null);
        setSearchParams({}, { replace: true });
      }
    } catch (err) {
      console.error('Failed to decline request', err);
    }
  };

  const activeConversation = conversations.find((c) => c.conversationId === activeId);

  // ── Socket bootstrap ──────────────────────────────────────────────────
  useEffect(() => {
    if (!accessToken) return;
    let socket = getChatSocket();
    if (!socket || !socket.connected) socket = connectChatSocket(accessToken);
    socketRef.current = socket;

    const onNewMessage = (msg) => {
      const msgSenderId = getSenderId(msg.senderId);
      const msgNormalized = { ...msg, senderId: msgSenderId };

      let preview = msg.text;
      if (!preview && msg.mediaUrl) {
        preview = msg.mediaType === 'image' ? '📷 Photo' : `📎 ${msg.fileName || 'Attachment'}`;
      }

      setConversations((prev) => prev.map((c) => (
        String(c.conversationId) === String(msg.conversationId)
          ? { ...c, lastMessagePreview: preview, lastMessageAt: msg.createdAt }
          : c
      )));

      if (String(msg.conversationId) === activeIdRef.current) {
        setMessages((prev) => {
          const realId = String(msg._id);
          if (prev.some((m) => String(m._id) === realId)) return prev;
          const withoutTemp = prev.filter((m) => {
            if (!String(m._id).startsWith('temp-')) return true;
            return m.text !== msg.text || getSenderId(m.senderId) !== msgSenderId;
          });
          return [...withoutTemp, msgNormalized];
        });
        if (msgSenderId !== currentUserId) {
          socket?.emit('mark_read', { conversationId: msg.conversationId });
        }
      }
    };

    const onConversationUpdated = (data) => {
      setConversations((prev) => prev.map((c) => (
        String(c.conversationId) === String(data.conversationId)
          ? {
              ...c,
              lastMessagePreview: data.lastMessagePreview,
              lastMessageAt: data.lastMessageAt,
              unreadCount: String(data.conversationId) === activeIdRef.current ? c.unreadCount : (c.unreadCount || 0) + 1,
            }
          : c
      )));
    };

    const onMessageEdited = ({ messageId, text, isEdited, editedAt }) => {
      setMessages((prev) => prev.map((m) => (
        String(m._id) === String(messageId) ? { ...m, text, isEdited, editedAt } : m
      )));
    };

    const onMessageReacted = ({ messageId, reactions }) => {
      setMessages((prev) => prev.map((m) => (
        String(m._id) === String(messageId) ? { ...m, reactions } : m
      )));
    };

    const onPresence = ({ userId, online, lastActiveAt }) => {
      const uid = String(userId);
      setPresence((prev) => ({
        ...prev,
        [uid]: { online, lastActiveAt: lastActiveAt ?? prev[uid]?.lastActiveAt ?? null },
      }));
    };

    const onTyping = ({ userId, isTyping }) => {
      if (String(userId) !== currentUserId) setOtherTyping(isTyping);
    };

    const onReadReceipt = ({ conversationId, readAt }) => {
      if (String(conversationId) !== activeIdRef.current) return;
      setMessages((prev) => prev.map((m) => (
        getSenderId(m.senderId) === currentUserId ? { ...m, status: 'read', readAt } : m
      )));
    };

    // Re-join active conversation on reconnect
    const onReconnect = () => {
      if (activeIdRef.current) {
        socket?.emit('join_conversation', { conversationId: activeIdRef.current });
      }
    };

    socket?.on('new_message', onNewMessage);
    socket?.on('conversation_updated', onConversationUpdated);
    socket?.on('message_edited', onMessageEdited);
    socket?.on('message_reacted', onMessageReacted);
    socket?.on('presence', onPresence);
    socket?.on('typing', onTyping);
    socket?.on('read_receipt', onReadReceipt);
    socket?.on('connect', onReconnect);

    return () => {
      socket?.off('new_message', onNewMessage);
      socket?.off('conversation_updated', onConversationUpdated);
      socket?.off('message_edited', onMessageEdited);
      socket?.off('message_reacted', onMessageReacted);
      socket?.off('presence', onPresence);
      socket?.off('typing', onTyping);
      socket?.off('read_receipt', onReadReceipt);
      socket?.off('connect', onReconnect);
    };
  }, [accessToken, currentUserId]);

  // ── Conversation list ────────────────────────────────────────────────
  useEffect(() => {
    if (!accessToken) return;
    setLoadingList(true);
    api.getChatConversations(accessToken)
      .then(setConversations)
      .finally(() => setLoadingList(false));
  }, [accessToken]);

  // ── Open a thread ────────────────────────────────────────────────────
  const openConversation = useCallback(async (conversationId, updateUrl = true) => {
    setActiveId(conversationId);
    setMessages([]);
    setHasMore(true);
    setOtherTyping(false);
    setEditingMessage(null);
    setActiveMenuMessageId(null);
    setReactionPickerMessageId(null);
    setDeleteWarningMsgId(null);
    setLoadingMessages(true);

    if (updateUrl) setSearchParams({ conversationId }, { replace: true });

    socketRef.current?.emit('join_conversation', { conversationId });

    try {
      const history = await api.getChatMessages(conversationId, {}, accessToken);
      setMessages(history);
      setHasMore(history.length === PAGE_SIZE);
      setConversations((prev) => prev.map((c) => (
        c.conversationId === conversationId ? { ...c, unreadCount: 0 } : c
      )));
      socketRef.current?.emit('mark_read', { conversationId });
    } finally {
      setLoadingMessages(false);
    }
  }, [accessToken, setSearchParams]);

  useEffect(() => {
    if (urlConversationId && urlConversationId !== activeIdRef.current) {
      openConversation(urlConversationId, false);
    }
  }, [urlConversationId, openConversation]);

  // Auto-scroll strictly within message container
  useEffect(() => {
    if (!loadingMessages) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, loadingMessages]);

  // Close menus on outside click
  useEffect(() => {
    const handleGlobalClick = () => {
      setActiveMenuMessageId(null);
      setReactionPickerMessageId(null);
    };
    window.addEventListener('click', handleGlobalClick);
    return () => window.removeEventListener('click', handleGlobalClick);
  }, []);

  // ── Load earlier messages ────────────────────────────────────────────
  const loadOlder = async () => {
    if (!activeId || !messages.length) return;
    setLoadingOlder(true);
    const container = scrollRef.current;
    const prevHeight = container?.scrollHeight ?? 0;
    try {
      const older = await api.getChatMessages(activeId, { before: messages[0]._id }, accessToken);
      setHasMore(older.length === PAGE_SIZE);
      setMessages((prev) => [...older, ...prev]);
      requestAnimationFrame(() => {
        if (container) container.scrollTop = container.scrollHeight - prevHeight;
      });
    } finally {
      setLoadingOlder(false);
    }
  };

  // ── Typing ───────────────────────────────────────────────────────────
  const stopTyping = () => {
    if (activeId) socketRef.current?.emit('typing', { conversationId: activeId, isTyping: false });
    clearTimeout(typingTimeoutRef.current);
  };

  const handleDraftChange = (e) => {
    setDraft(e.target.value);
    if (!activeId) return;
    socketRef.current?.emit('typing', { conversationId: activeId, isTyping: true });
    clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(stopTyping, 1500);
  };

  // ── Send text with Instant Optimistic UI + Socket/REST resilience ───
  const send = async () => {
    const text = draft.trim();
    if (!text || !activeId || sending) return;

    if (editingMessage) {
      submitEdit();
      return;
    }

    setSending(true);
    setDraft('');
    stopTyping();

    const tempId = `temp-${Date.now()}`;
    const optimisticMsg = {
      _id: tempId,
      conversationId: activeId,
      senderId: currentUserId,
      text,
      status: 'sent',
      createdAt: new Date().toISOString(),
      reactions: [],
      deletedFor: [],
    };

    setMessages((prev) => [...prev, optimisticMsg]);

    try {
      const socket = socketRef.current;
      if (socket && socket.connected) {
        let settled = false;
        const ackTimeout = setTimeout(async () => {
          if (settled) return;
          settled = true;
          try {
            const saved = await api.sendChatMessage(activeId, { text }, accessToken);
            setMessages((prev) => prev.map((m) => m._id === tempId ? saved : m));
          } catch (e) {
            setMessages((prev) => prev.filter((m) => m._id !== tempId));
            alert('Failed to deliver message: ' + (e.message || 'Please check your connection'));
          }
        }, 6000);

        socket.emit('send_message', { conversationId: activeId, text }, (ack) => {
          if (settled) return;
          settled = true;
          clearTimeout(ackTimeout);

          if (ack?.error) {
            setMessages((prev) => prev.filter((m) => m._id !== tempId));
            alert('Failed to deliver message: ' + ack.error);
            return;
          }
          if (ack?.message) {
            setMessages((prev) => prev.map((m) => m._id === tempId ? ack.message : m));
          } else if (ack?.messageId) {
            setMessages((prev) => prev.map((m) => m._id === tempId ? { ...m, _id: ack.messageId } : m));
          }
        });
      } else {
        const saved = await api.sendChatMessage(activeId, { text }, accessToken);
        setMessages((prev) => prev.map((m) => m._id === tempId ? saved : m));
      }
    } catch (err) {
      console.error('Send message error:', err);
      setMessages((prev) => prev.filter((m) => m._id !== tempId));
      alert('Failed to deliver message: ' + (err.message || 'Please check your connection'));
    } finally {
      setSending(false);
    }
  };

  // ── File & Image Upload ──────────────────────────────────────────────
  const handleFileUpload = async (e, type) => {
    const file = e.target.files?.[0];
    if (!file || !activeId) return;
    setUploadingMedia(true);
    try {
      const uploadRes = await api.uploadChatMedia(file, accessToken);
      const payload = {
        text: draft.trim() || undefined,
        mediaUrl: uploadRes.mediaUrl,
        mediaType: uploadRes.mediaType,
        fileName: uploadRes.fileName,
        fileSize: uploadRes.fileSize,
      };

      const socket = socketRef.current;
      if (socket && socket.connected) {
        socket.emit('send_message', { conversationId: activeId, ...payload });
      } else {
        const saved = await api.sendChatMessage(activeId, payload, accessToken);
        setMessages((prev) => [...prev, saved]);
      }
      setDraft('');
    } catch (err) {
      console.error('Failed to upload file:', err);
      alert('Upload failed: ' + (err.message || 'Please check file format and size'));
    } finally {
      setUploadingMedia(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
      if (imageInputRef.current) imageInputRef.current.value = '';
    }
  };

  // ── Reaction Handler ─────────────────────────────────────────────────
  const handleReact = (messageId, emoji, e) => {
    e?.stopPropagation();
    socketRef.current?.emit('react_message', { conversationId: activeId, messageId, emoji });
    setReactionPickerMessageId(null);
    setActiveMenuMessageId(null);
  };

  // ── Edit Handler ─────────────────────────────────────────────────────
  const startEdit = (msg, e) => {
    e?.stopPropagation();
    const createdTime = new Date(msg.createdAt).getTime();
    const elapsedMinutes = (Date.now() - createdTime) / 60000;
    if (elapsedMinutes > 15) {
      alert('Messages can only be edited within 15 minutes of sending.');
      return;
    }
    setEditingMessage({ id: msg._id, text: msg.text });
    setDraft(msg.text);
    setActiveMenuMessageId(null);
  };

  const cancelEdit = () => {
    setEditingMessage(null);
    setDraft('');
  };

  const submitEdit = async () => {
    if (!editingMessage || !draft.trim()) return;
    try {
      const socket = socketRef.current;
      if (socket && socket.connected) {
        socket.emit('edit_message', { conversationId: activeId, messageId: editingMessage.id, text: draft.trim() });
      } else {
        const updated = await api.editChatMessage(editingMessage.id, draft.trim(), accessToken);
        setMessages((prev) => prev.map((m) => m._id === editingMessage.id ? updated : m));
      }
    } catch (err) {
      alert(err.message || 'Failed to edit message');
    } finally {
      setEditingMessage(null);
      setDraft('');
    }
  };

  // ── Delete for me Handler ────────────────────────────────────────────
  const confirmDeleteForMe = async (messageId) => {
    if (!messageId) return;
    try {
      const socket = socketRef.current;
      if (socket && socket.connected) {
        socket.emit('delete_for_me', { conversationId: activeId, messageId });
      } else {
        await api.deleteChatMessageForMe(messageId, accessToken);
      }
      setMessages((prev) => prev.filter((m) => String(m._id) !== String(messageId)));
    } catch (err) {
      console.error('Failed to delete for me:', err);
    } finally {
      setDeleteWarningMsgId(null);
      setActiveMenuMessageId(null);
      setSelectedMobileMsg(null);
    }
  };

  // ── Long Press Mobile Handlers ─────────────────────────────────────────
  const handleTouchStart = (msg) => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
    }
    longPressTimerRef.current = setTimeout(() => {
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        try { navigator.vibrate(40); } catch (_) {}
      }
      setSelectedMobileMsg(msg);
    }, 450);
  };

  const handleTouchEnd = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  // Mobile back button
  const backToList = () => {
    setActiveId(null);
    setSearchParams({}, { replace: true });
  };

  return (
    <div className="h-[calc(100dvh-5.5rem)] sm:h-[calc(100vh-7rem)] max-h-[900px] w-full flex rounded-2xl border border-border/80 bg-card overflow-hidden shadow-xs">
      {/* ── Hidden File Inputs ───────────────────────────────────────── */}
      <input
        type="file"
        ref={imageInputRef}
        accept="image/*"
        onChange={(e) => handleFileUpload(e, 'image')}
        className="hidden"
      />
      <input
        type="file"
        ref={fileInputRef}
        accept=".pdf,.doc,.docx,.xls,.xlsx,.txt,.zip"
        onChange={(e) => handleFileUpload(e, 'file')}
        className="hidden"
      />

      {/* ── Conversation list (Fixed column with internal scrolling) ── */}
      <div className={`w-full sm:w-80 md:w-96 shrink-0 border-r border-border/70 flex flex-col h-full overflow-hidden bg-card/60 ${activeId ? 'hidden sm:flex' : 'flex'}`}>
        <div className="p-3.5 border-b border-border/70 bg-card shrink-0 space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <h2 className="font-extrabold text-lg text-foreground tracking-tight">Messages</h2>
          </div>
          <div className="grid grid-cols-2 gap-1 p-1 bg-muted/40 rounded-xl border border-border/60">
            <button
              onClick={() => setActiveTab('direct')}
              className={`py-1.5 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                activeTab === 'direct'
                  ? 'bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <span>Direct</span>
            </button>
            <button
              onClick={() => setActiveTab('requests')}
              className={`py-1.5 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                activeTab === 'requests'
                  ? 'bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <span>Requests</span>
              {pendingRequestsCount > 0 && (
                <span className="px-1.5 py-0.2 bg-primary text-primary-foreground text-[10px] font-extrabold rounded-full">
                  {pendingRequestsCount}
                </span>
              )}
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto min-h-0 divide-y divide-border/30">
          {loadingList ? (
            <div className="flex justify-center py-12">
              <Loader2 className="animate-spin text-primary" size={22} />
            </div>
          ) : displayList.length === 0 ? (
            <div className="text-center py-16 px-4 text-muted-foreground">
              <MessageCircle size={32} className="mx-auto mb-2 opacity-40" />
              <p className="text-sm font-semibold">
                {activeTab === 'requests' ? 'No pending message requests' : 'No active conversations.'}
              </p>
              <p className="text-xs text-muted-foreground/70 mt-1">
                {activeTab === 'requests'
                  ? 'Inquiries from the marketplace will appear here.'
                  : 'Connect with borrowers or lenders from the Marketplace.'}
              </p>
            </div>
          ) : (
            <div>
              {displayList.map((c) => {
                const other = c.otherParticipant;
                const otherId = getSenderId(other);
                const isOnline = otherId ? (presence[otherId]?.online ?? false) : false;
                const isSelected = activeId === c.conversationId;
                return (
                  <button
                    key={c.conversationId}
                    onClick={() => openConversation(c.conversationId)}
                    className={`w-full flex items-center gap-3.5 px-4 py-3.5 text-left transition-colors cursor-pointer ${
                      isSelected ? 'bg-primary/10 border-l-4 border-primary pl-3' : 'hover:bg-muted/40'
                    }`}
                  >
                    <div className="relative shrink-0">
                      <Avatar className="w-12 h-12 border border-border">
                        <AvatarImage src={other?.avatarUrl} className="object-cover" />
                        <AvatarFallback className="font-bold text-sm bg-primary/10 text-primary">
                          {other?.fullName?.[0]?.toUpperCase() ?? 'U'}
                        </AvatarFallback>
                      </Avatar>
                      {isOnline && (
                        <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-500 ring-2 ring-card" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm text-foreground truncate">{other?.fullName || 'User'}</span>
                        {c.lastMessageAt && (
                          <span className="text-[11px] text-muted-foreground shrink-0 font-medium">
                            {formatConversationListTime(c.lastMessageAt)}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-1">
                        <span className="text-xs text-muted-foreground truncate max-w-[180px]">
                          {c.lastMessagePreview || 'Say hello 👋'}
                        </span>
                        {c.unreadCount > 0 && (
                          <span className="text-[10px] font-bold bg-primary text-primary-foreground rounded-full px-2 py-0.5 shrink-0">
                            {c.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ── Thread (Fixed column with isolated message scrolling) ───── */}
      <div className={`flex-1 flex flex-col h-full overflow-hidden bg-background/50 ${activeId ? 'flex' : 'hidden sm:flex'}`}>
        {!activeConversation ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-muted-foreground">
            <div className="w-16 h-16 rounded-full bg-primary/10 text-primary flex items-center justify-center mb-4">
              <MessageCircle size={32} />
            </div>
            <h3 className="font-bold text-foreground text-lg mb-1">MT Pocket Peer Messaging</h3>
            <p className="text-xs max-w-sm">Select a conversation on the left to negotiate terms, share verified details, or message your lending partner.</p>
          </div>
        ) : (
          <>
            {/* Header (Shrink-0, never scrolls) */}
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-border/70 bg-card z-10 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  onClick={backToList}
                  className="sm:hidden p-1.5 -ml-2 text-muted-foreground hover:text-foreground rounded-lg cursor-pointer"
                  aria-label="Back to conversations"
                >
                  <ChevronLeft size={20} />
                </button>
                <div className="relative shrink-0">
                  <Avatar className="w-10 h-10 border border-border">
                    <AvatarImage src={activeConversation.otherParticipant?.avatarUrl} className="object-cover" />
                    <AvatarFallback className="font-bold bg-primary/10 text-primary">
                      {activeConversation.otherParticipant?.fullName?.[0]?.toUpperCase() ?? 'U'}
                    </AvatarFallback>
                  </Avatar>
                  {(() => {
                    const otherUid = getSenderId(activeConversation.otherParticipant);
                    return otherUid && presence[otherUid]?.online ? (
                      <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-card" />
                    ) : null;
                  })()}
                </div>
                <div className="min-w-0">
                  <p className="font-bold text-sm text-foreground truncate">
                    {activeConversation.otherParticipant?.fullName || 'User'}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {(() => {
                      const otherUid = getSenderId(activeConversation.otherParticipant);
                      if (otherTyping) {
                        return <span className="text-primary font-semibold animate-pulse">typing…</span>;
                      }
                      if (otherUid && presence[otherUid]?.online) {
                        return <span className="text-emerald-600 font-semibold">online</span>;
                      }
                      const lastActive = (otherUid && presence[otherUid]?.lastActiveAt) ?? activeConversation.otherParticipant?.lastActiveAt;
                      return formatLastSeenWhatsApp(lastActive);
                    })()}
                  </p>
                </div>
              </div>

              {activeConversation.loanRequest && (
                <div className="hidden md:flex items-center gap-2 bg-muted/40 px-3 py-1.5 rounded-xl text-xs text-muted-foreground border border-border/50">
                  <span>{activeConversation.loanRequest.listingType === 'lend' ? 'Loan Offer:' : 'Loan Request:'}</span>
                  <span className="font-bold text-foreground">₹{activeConversation.loanRequest.amount?.toLocaleString()}</span>
                  <span className="capitalize px-1.5 py-0.2 bg-primary/10 text-primary rounded-md text-[10px] font-bold">
                    {activeConversation.loanRequest.category}
                  </span>
                </div>
              )}
            </div>

            {/* Inquiry Request Action Banner */}
            {isPendingRequest(activeConversation) && (
              <div className="bg-primary/5 border-b border-primary/20 px-4 py-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-primary/10 text-primary shrink-0">
                    <MessageSquare size={16} />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-foreground flex items-center gap-2">
                      <span>Marketplace Inquiry Request</span>
                      {activeConversation.loanRequest && (
                        <span className="text-[10px] bg-primary/10 text-primary px-2 py-0.5 rounded-full font-extrabold">
                          ₹{activeConversation.loanRequest.amount?.toLocaleString()} · {activeConversation.loanRequest.category}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      This user inquired about your listing. Accept to enable direct messaging.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <button
                    onClick={() => handleDeclineRequest(activeConversation.conversationId)}
                    className="flex-1 sm:flex-initial px-3 py-1.5 rounded-xl border border-destructive/30 text-destructive text-xs font-bold hover:bg-destructive/10 transition-colors cursor-pointer"
                  >
                    Decline
                  </button>
                  <button
                    onClick={() => handleAcceptRequest(activeConversation.conversationId)}
                    className="flex-1 sm:flex-initial px-4 py-1.5 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:bg-primary/90 transition-colors cursor-pointer shadow-xs"
                  >
                    Accept
                  </button>
                </div>
              </div>
            )}

            {/* Dedicated Isolated Message History Scroll Area */}
            <div className="flex-1 overflow-y-auto min-h-0 px-3 sm:px-6 py-4 space-y-3" ref={scrollRef}>
              {hasMore && messages.length > 0 && (
                <div className="flex justify-center mb-4">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={loadOlder}
                    disabled={loadingOlder}
                    className="text-xs rounded-full px-4 h-8 bg-card shadow-2xs cursor-pointer"
                  >
                    {loadingOlder ? (
                      <Loader2 size={13} className="animate-spin mr-1.5" />
                    ) : (
                      <RefreshCw size={13} className="mr-1.5" />
                    )}
                    Load earlier messages
                  </Button>
                </div>
              )}

              {loadingMessages ? (
                <div className="flex justify-center py-16">
                  <Loader2 className="animate-spin text-primary" size={24} />
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {messages.map((m, idx) => {
                    const msgSenderId = getSenderId(m.senderId);
                    const isMine = currentUserId && msgSenderId === currentUserId;
                    const canEdit = isMine && (Date.now() - new Date(m.createdAt).getTime()) <= 15 * 60 * 1000;

                    // Day Divider Logic
                    const prevMsg = messages[idx - 1];
                    const currentDay = formatChatDay(m.createdAt);
                    const prevDay = prevMsg ? formatChatDay(prevMsg.createdAt) : null;
                    const showDayDivider = currentDay !== prevDay;

                    return (
                      <div key={m._id || idx} className="flex flex-col">
                        {/* WhatsApp-Style Centered Day Chip */}
                        {showDayDivider && (
                          <div className="flex justify-center my-3">
                            <span className="bg-card/90 text-muted-foreground border border-border/70 text-[11px] font-bold px-3 py-1 rounded-lg shadow-2xs uppercase tracking-wider">
                              {currentDay}
                            </span>
                          </div>
                        )}

                        <div className={`group relative flex items-end gap-1.5 ${isMine ? 'justify-end' : 'justify-start'}`}>
                          {/* Hover action menu trigger */}
                          <div className={`relative opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1 ${isMine ? 'order-first' : 'order-last'}`}>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setReactionPickerMessageId(reactionPickerMessageId === m._id ? null : m._id);
                                setActiveMenuMessageId(null);
                              }}
                              className="p-1 rounded-full text-muted-foreground hover:text-foreground hover:bg-muted/80 transition-colors cursor-pointer"
                              title="React"
                            >
                              <Smile size={16} />
                            </button>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveMenuMessageId(activeMenuMessageId === m._id ? null : m._id);
                                setReactionPickerMessageId(null);
                              }}
                              className="p-1 rounded-full text-muted-foreground hover:text-foreground hover:bg-muted/80 transition-colors cursor-pointer"
                              title="More options"
                            >
                              <MoreVertical size={16} />
                            </button>

                            {/* Emoji Reaction Quick Bar */}
                            <AnimatePresence>
                              {reactionPickerMessageId === m._id && (
                                <motion.div
                                  initial={{ opacity: 0, scale: 0.9, y: 10 }}
                                  animate={{ opacity: 1, scale: 1, y: 0 }}
                                  exit={{ opacity: 0, scale: 0.9 }}
                                  className="absolute bottom-full mb-1 z-30 bg-card border border-border rounded-full shadow-lg p-1 flex items-center gap-1"
                                >
                                  {COMMON_EMOJIS.map((emoji) => (
                                    <button
                                      key={emoji}
                                      onClick={(e) => handleReact(m._id, emoji, e)}
                                      className="p-1.5 hover:scale-125 transition-transform text-base cursor-pointer"
                                    >
                                      {emoji}
                                    </button>
                                  ))}
                                </motion.div>
                              )}
                            </AnimatePresence>

                            {/* Dropdown Options */}
                            <AnimatePresence>
                              {activeMenuMessageId === m._id && (
                                <motion.div
                                  initial={{ opacity: 0, scale: 0.95, y: 5 }}
                                  animate={{ opacity: 1, scale: 1, y: 0 }}
                                  exit={{ opacity: 0, scale: 0.95 }}
                                  className={`absolute bottom-full mb-1 z-30 w-36 rounded-xl border border-border bg-card shadow-xl p-1 text-xs ${
                                    isMine ? 'right-0' : 'left-0'
                                  }`}
                                >
                                  {canEdit && (
                                    <button
                                      onClick={(e) => startEdit(m, e)}
                                      className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-foreground hover:bg-muted font-medium transition-colors cursor-pointer"
                                    >
                                      <Edit2 size={13} />
                                      <span>Edit (15m)</span>
                                    </button>
                                  )}
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setActiveMenuMessageId(null);
                                      setDeleteWarningMsgId(m._id);
                                    }}
                                    className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-destructive hover:bg-destructive/10 font-medium transition-colors cursor-pointer"
                                  >
                                    <Trash2 size={13} />
                                    <span>Delete for me</span>
                                  </button>
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>

                          {/* Message Bubble Container */}
                          <div
                            onTouchStart={() => handleTouchStart(m)}
                            onTouchEnd={handleTouchEnd}
                            onTouchMove={handleTouchEnd}
                            onTouchCancel={handleTouchEnd}
                            onContextMenu={(e) => {
                              if ('ontouchstart' in window || navigator.maxTouchPoints > 0) {
                                e.preventDefault();
                                setSelectedMobileMsg(m);
                              }
                            }}
                            className={`relative max-w-[85%] sm:max-w-[70%] rounded-2xl px-4 py-2.5 text-sm shadow-2xs select-none sm:select-text ${
                              isMine
                                ? 'bg-primary text-primary-foreground rounded-br-xs'
                                : 'bg-card text-foreground rounded-bl-xs border border-border/60'
                            }`}
                          >
                            {/* Attached Photo */}
                            {m.mediaUrl && m.mediaType === 'image' && (
                              <div className="mb-2 overflow-hidden rounded-xl bg-black/10">
                                <img
                                  src={optimizeCloudinaryUrl(m.mediaUrl, 800)}
                                  alt="Attachment"
                                  loading="lazy"
                                  decoding="async"
                                  onClick={() => setPreviewImage(m.mediaUrl)}
                                  className="max-h-72 w-full object-cover rounded-xl cursor-pointer hover:opacity-95 transition-opacity"
                                />
                              </div>
                            )}

                            {/* Attached Document/File */}
                            {m.mediaUrl && m.mediaType === 'file' && (
                              <a
                                href={m.mediaUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className={`flex items-center gap-3 p-3 rounded-xl mb-2 transition-all ${
                                  isMine
                                    ? 'bg-primary-foreground/15 hover:bg-primary-foreground/20 text-primary-foreground'
                                    : 'bg-muted/70 hover:bg-muted text-foreground'
                                }`}
                              >
                                <div className="p-2 rounded-lg bg-primary/20 text-primary shrink-0">
                                  <FileText size={20} />
                                </div>
                                <div className="min-w-0 flex-1">
                                  <p className="font-bold text-xs truncate">{m.fileName || 'Document File'}</p>
                                  {m.fileSize && (
                                    <p className="text-[10px] opacity-75">{formatFileSize(m.fileSize)}</p>
                                  )}
                                </div>
                                <Download size={16} className="shrink-0 opacity-70" />
                              </a>
                            )}

                            {/* Text Content */}
                            {m.text && (
                              <p className="whitespace-pre-wrap break-words leading-relaxed">{m.text}</p>
                            )}

                            {/* Timestamp + Status + Edited Tag */}
                            <div
                              className={`flex items-center gap-1.5 mt-1.5 justify-end text-[10px] ${
                                isMine ? 'text-primary-foreground/75' : 'text-muted-foreground'
                              }`}
                            >
                              {m.isEdited && (
                                <span className="italic opacity-80">(edited)</span>
                              )}
                              <span>
                                {new Date(m.createdAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true })}
                              </span>
                              {isMine && (
                                m.status === 'read' ? (
                                  <CheckCheck size={14} className="text-sky-300" />
                                ) : m.status === 'delivered' ? (
                                  <CheckCheck size={14} />
                                ) : (
                                  <Check size={14} />
                                )
                              )}
                            </div>

                            {/* Reactions display pill under bubble */}
                            {m.reactions && m.reactions.length > 0 && (
                              <div
                                className={`absolute -bottom-3 flex items-center gap-1 bg-card border border-border/80 px-2 py-0.5 rounded-full shadow-xs text-xs ${
                                  isMine ? 'right-2' : 'left-2'
                                }`}
                              >
                                {Array.from(new Set(m.reactions.map((r) => r.emoji))).map((emoji) => (
                                  <span key={emoji}>{emoji}</span>
                                ))}
                                {m.reactions.length > 1 && (
                                  <span className="text-[10px] font-bold text-muted-foreground">{m.reactions.length}</span>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  <div ref={bottomRef} />
                </div>
              )}
            </div>

            {/* Editing banner */}
            {editingMessage && (
              <div className="flex items-center justify-between px-5 py-2.5 bg-amber-500/10 border-t border-amber-500/20 text-xs text-amber-700 dark:text-amber-400 shrink-0">
                <div className="flex items-center gap-2 truncate">
                  <Edit2 size={14} />
                  <span>Editing message: <strong>"{editingMessage.text}"</strong></span>
                </div>
                <button
                  onClick={cancelEdit}
                  className="p-1 hover:bg-amber-500/20 rounded-md transition-colors cursor-pointer"
                >
                  <X size={14} />
                </button>
              </div>
            )}

            {/* Bottom Composer (Shrink-0, stays firmly pinned at bottom) */}
            <div className="flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-2.5 sm:py-3 border-t border-border/70 bg-card shrink-0">
              <div className="flex items-center gap-0.5 sm:gap-1">
                <button
                  type="button"
                  disabled={uploadingMedia}
                  onClick={() => imageInputRef.current?.click()}
                  className="p-1.5 sm:p-2 rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted/70 transition-colors cursor-pointer shrink-0"
                  title="Send Photo"
                >
                  <ImageIcon size={18} className="sm:w-5 sm:h-5" />
                </button>
                <button
                  type="button"
                  disabled={uploadingMedia}
                  onClick={() => fileInputRef.current?.click()}
                  className="p-1.5 sm:p-2 rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted/70 transition-colors cursor-pointer shrink-0"
                  title="Send Document"
                >
                  <Paperclip size={18} className="sm:w-5 sm:h-5" />
                </button>
              </div>

              <div className="flex-1 min-w-0 relative">
                <Input
                  value={draft}
                  onChange={handleDraftChange}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      send();
                    }
                  }}
                  placeholder={editingMessage ? 'Edit message…' : 'Type a message…'}
                  className="w-full rounded-xl bg-background border-border/80 text-xs sm:text-sm py-2 sm:py-5 px-3 sm:px-4 focus:ring-primary h-9 sm:h-11"
                />
              </div>

              <Button
                onClick={send}
                disabled={(!draft.trim() && !uploadingMedia) || sending}
                size="icon"
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-primary text-primary-foreground hover:bg-primary/95 cursor-pointer shrink-0 shadow-xs"
              >
                {sending || uploadingMedia ? (
                  <Loader2 size={16} className="animate-spin sm:w-[18px] sm:h-[18px]" />
                ) : (
                  <Send size={16} className="sm:w-[18px] sm:h-[18px]" />
                )}
              </Button>
            </div>
          </>
        )}
      </div>

      {/* Warning Confirmation Modal for "Delete for me" */}
      <AnimatePresence>
        {deleteWarningMsgId && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
            onClick={() => setDeleteWarningMsgId(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl border border-border bg-card p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center gap-3">
                <div className="p-3 rounded-full bg-destructive/10 text-destructive">
                  <AlertCircle size={22} />
                </div>
                <div>
                  <h3 className="font-bold text-foreground text-base">Delete message?</h3>
                  <p className="text-xs text-muted-foreground mt-0.5">Delete for you only</p>
                </div>
              </div>

              <p className="text-xs text-muted-foreground leading-relaxed">
                This message will be removed from your chat view. Other participants in this conversation will still be able to see it.
              </p>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setDeleteWarningMsgId(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => confirmDeleteForMe(deleteWarningMsgId)}
                  className="px-4 py-2 rounded-xl bg-destructive text-destructive-foreground text-xs font-bold hover:bg-destructive/90 transition-colors cursor-pointer shadow-xs"
                >
                  Delete for me
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Image Preview Lightbox */}
      <AnimatePresence>
        {previewImage && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs"
            onClick={() => setPreviewImage(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className="relative max-w-4xl max-h-[90vh] overflow-hidden rounded-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                onClick={() => setPreviewImage(null)}
                className="absolute top-4 right-4 p-2 rounded-full bg-black/50 text-white hover:bg-black/80 transition-colors cursor-pointer"
              >
                <X size={20} />
              </button>
              <img src={previewImage} alt="Enlarged preview" className="max-h-[85vh] w-auto object-contain rounded-2xl" />
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Mobile Long-Press Message Action Drawer / Sheet */}
      <AnimatePresence>
        {selectedMobileMsg && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-background/80 backdrop-blur-xs"
            onClick={() => setSelectedMobileMsg(null)}
          >
            <motion.div
              initial={{ opacity: 0, y: 100 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 100 }}
              transition={{ duration: 0.22, ease: 'easeOut' }}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl border border-border bg-card shadow-2xl p-5 space-y-4"
            >
              {/* Grab bar on mobile */}
              <div className="w-10 h-1 rounded-full bg-muted-foreground/30 mx-auto sm:hidden" />

              <div className="flex items-center justify-between border-b border-border/70 pb-3">
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Message Actions</p>
                <button
                  onClick={() => setSelectedMobileMsg(null)}
                  className="p-1 rounded-lg text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              {/* Emoji Reaction Bar */}
              <div>
                <p className="text-[11px] font-semibold text-muted-foreground mb-2">React with emoji</p>
                <div className="flex items-center justify-around bg-muted/40 p-2 rounded-2xl border border-border/60">
                  {COMMON_EMOJIS.map((emoji) => (
                    <button
                      key={emoji}
                      onClick={(e) => {
                        handleReact(selectedMobileMsg._id, emoji, e);
                        setSelectedMobileMsg(null);
                      }}
                      className="text-2xl hover:scale-125 active:scale-95 transition-transform p-1 cursor-pointer"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>

              {/* Actions list */}
              <div className="space-y-1.5 pt-1">
                {currentUserId && getSenderId(selectedMobileMsg.senderId) === currentUserId &&
                  (Date.now() - new Date(selectedMobileMsg.createdAt).getTime()) <= 15 * 60 * 1000 && (
                    <button
                      onClick={(e) => {
                        startEdit(selectedMobileMsg, e);
                        setSelectedMobileMsg(null);
                      }}
                      className="w-full flex items-center gap-3 px-4 py-3 rounded-xl hover:bg-muted/80 text-foreground font-semibold text-sm transition-colors cursor-pointer"
                    >
                      <Edit2 size={16} className="text-primary" />
                      <span>Edit message (within 15m)</span>
                    </button>
                  )}

                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    const id = selectedMobileMsg._id;
                    setSelectedMobileMsg(null);
                    setDeleteWarningMsgId(id);
                  }}
                  className="w-full flex items-center gap-3 px-4 py-3 rounded-xl hover:bg-destructive/10 text-destructive font-semibold text-sm transition-colors cursor-pointer"
                >
                  <Trash2 size={16} />
                  <span>Delete for me</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}