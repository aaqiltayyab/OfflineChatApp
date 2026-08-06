// import AsyncStorage from "@react-native-async-storage/async-storage";
// import { create } from "zustand";

// const CONVERSATIONS_KEY = "@safezone_conversations_v1";
// const MAX_MESSAGES = 2000;

// /*
//   conversations shape:
//   {
//     [conversationId]: {
//       id, type: "direct" | "group",
//       name, memberIds: [],
//       messages: [{ id, text, sender: "me" | peerId, time, createdAt, status }]
//     }
//   }

//   For direct chats, conversationId === the contact's peerId.
//   For group chats, conversationId === the group's id (e.g. "grp_xxx").
// */

// const normalizeMessage = (message) => ({
//     id: message?.id || `${Date.now()}-${Math.random()}`,
//     text: String(message?.text || ""),
//     sender: message?.sender || "other",
//     senderName: message?.senderName || null,
//     time:
//         message?.time ||
//         new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
//     createdAt: message?.createdAt || Date.now(),
//     status: message?.status || "sent", // "pending" | "sent"
// });

// export const useChatStore = create((set, get) => ({
//     conversations: {},
//     isLoaded: false,
//     activeConversationId: null,

//     /* current global transport status (any active socket) */
//     connectionStatus: "offline", // "online" | "offline"

//     /* ========================================================
//        LOAD
//     ======================================================== */

//     loadMessages: async () => {
//         try {
//             const stored = await AsyncStorage.getItem(CONVERSATIONS_KEY);

//             if (!stored) {
//                 set({ conversations: {}, isLoaded: true });
//                 return;
//             }

//             const parsed = JSON.parse(stored);

//             const conversations =
//                 parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};

//             Object.keys(conversations).forEach((id) => {
//                 const convo = conversations[id];

//                 conversations[id] = {
//                     ...convo,
//                     messages: Array.isArray(convo.messages)
//                         ? convo.messages.map(normalizeMessage).slice(-MAX_MESSAGES)
//                         : [],
//                 };
//             });

//             set({ conversations, isLoaded: true });
//         } catch (error) {
//             console.error("Failed to load chat:", error);
//             set({ conversations: {}, isLoaded: true });
//         }
//     },

//     persist: async () => {
//         try {
//             await AsyncStorage.setItem(
//                 CONVERSATIONS_KEY,
//                 JSON.stringify(get().conversations),
//             );
//         } catch (error) {
//             console.error("Failed to persist conversations:", error);
//         }
//     },

//     /* ========================================================
//        ENSURE CONVERSATION EXISTS
//     ======================================================== */

//     ensureConversation: (id, meta = {}) => {
//         const current = get().conversations;

//         if (current[id]) return current[id];

//         const convo = {
//             id,
//             type: meta.type || "direct",
//             name: meta.name || "Chat",
//             memberIds: meta.memberIds || [],
//             messages: [],
//         };

//         set({ conversations: { ...current, [id]: convo } });

//         return convo;
//     },

//     setActiveConversation: (id) => set({ activeConversationId: id }),

//     /* ========================================================
//        ADD MESSAGE
//     ======================================================== */

//     addMessage: async (conversationId, message, meta = {}) => {
//         try {
//             if (!conversationId) return;

//             const newMessage = normalizeMessage(message);
//             if (!newMessage.text) return;

//             const conversations = { ...get().conversations };

//             const existing =
//                 conversations[conversationId] ||
//                 {
//                     id: conversationId,
//                     type: meta.type || "direct",
//                     name: meta.name || "Chat",
//                     memberIds: meta.memberIds || [],
//                     messages: [],
//                 };

//             if (existing.messages.some((m) => m.id === newMessage.id)) {
//                 return;
//             }

//             const updatedMessages = [...existing.messages, newMessage].slice(-MAX_MESSAGES);

//             conversations[conversationId] = {
//                 ...existing,
//                 name: meta.name || existing.name,
//                 messages: updatedMessages,
//             };

//             set({ conversations });

//             await get().persist();
//         } catch (error) {
//             console.error("Failed to save message:", error);
//         }
//     },

//     updateMessageStatus: async (conversationId, messageId, status) => {
//         const conversations = { ...get().conversations };
//         const convo = conversations[conversationId];
//         if (!convo) return;

//         conversations[conversationId] = {
//             ...convo,
//             messages: convo.messages.map((m) => (m.id === messageId ? { ...m, status } : m)),
//         };

//         set({ conversations });
//         await get().persist();
//     },

//     getMessages: (conversationId) => {
//         return get().conversations[conversationId]?.messages || [];
//     },

//     /* ========================================================
//        GLOBAL TRANSPORT STATUS (kept for backward compatibility)
//     ======================================================== */

//     setConnectionStatus: (connected) => {
//         set({ connectionStatus: connected ? "online" : "offline" });
//     },

//     /* ========================================================
//        CLEAR
//     ======================================================== */

//     clearConversation: async (conversationId) => {
//         const conversations = { ...get().conversations };

//         if (conversations[conversationId]) {
//             conversations[conversationId] = { ...conversations[conversationId], messages: [] };
//         }

//         set({ conversations });
//         await get().persist();
//     },

//     clearAll: async () => {
//         set({ conversations: {} });
//         await AsyncStorage.removeItem(CONVERSATIONS_KEY);
//     },
// }));

import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";

const CONVERSATIONS_KEY = "@safezone_conversations_v1";
const MAX_MESSAGES = 2000;

const normalizeMessage = (message) => ({
    id: message?.id || `${Date.now()}-${Math.random()}`,
    text: String(message?.text || ""),
    sender: message?.sender || "other",
    senderName: message?.senderName || null,
    time:
        message?.time ||
        new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
        }),
    createdAt: message?.createdAt || Date.now(),
    status: message?.status || "sent",
});

const normalizeConversation = (id, convo = {}) => ({
    id,
    type: convo?.type || "direct",
    name: convo?.name || "Chat",
    memberIds: Array.isArray(convo?.memberIds) ? convo.memberIds : [],
    createdAt: convo?.createdAt || Date.now(),
    messages: Array.isArray(convo?.messages)
        ? convo.messages.map(normalizeMessage).slice(-MAX_MESSAGES)
        : [],
});

export const useChatStore = create((set, get) => ({
    conversations: {},
    isLoaded: false,
    activeConversationId: null,

    connectionStatus: "offline",

    /* ============================================================
       LOAD
    ============================================================ */

    loadMessages: async () => {
        try {
            const stored = await AsyncStorage.getItem(CONVERSATIONS_KEY);

            if (!stored) {
                set({
                    conversations: {},
                    isLoaded: true,
                });
                return;
            }

            const parsed = JSON.parse(stored);

            if (
                !parsed ||
                typeof parsed !== "object" ||
                Array.isArray(parsed)
            ) {
                set({
                    conversations: {},
                    isLoaded: true,
                });
                return;
            }

            const conversations = {};

            Object.keys(parsed).forEach((id) => {
                conversations[id] = normalizeConversation(
                    id,
                    parsed[id],
                );
            });

            set({
                conversations,
                isLoaded: true,
            });

            console.log(
                "SafeZone conversations loaded:",
                Object.keys(conversations).length,
            );
        } catch (error) {
            console.error(
                "Failed to load conversations:",
                error,
            );

            set({
                conversations: {},
                isLoaded: true,
            });
        }
    },

    /* ============================================================
       PERSIST
    ============================================================ */

    persist: async () => {
        try {
            const conversations = get().conversations;

            await AsyncStorage.setItem(
                CONVERSATIONS_KEY,
                JSON.stringify(conversations),
            );

            console.log(
                "SafeZone conversations persisted:",
                Object.keys(conversations).length,
            );
        } catch (error) {
            console.error(
                "Failed to persist conversations:",
                error,
            );
        }
    },

    /* ============================================================
       ENSURE CONVERSATION
       IMPORTANT:
       This now ALSO saves to AsyncStorage.
    ============================================================ */

    ensureConversation: (id, meta = {}) => {
        if (!id) return null;

        const current = get().conversations;
        const existing = current[id];

        if (existing) {
            const updated = {
                ...existing,

                // Update metadata if new data arrives.
                type: meta.type || existing.type || "direct",
                name: meta.name || existing.name || "Chat",

                memberIds: Array.isArray(meta.memberIds)
                    ? meta.memberIds
                    : existing.memberIds || [],

                messages: Array.isArray(existing.messages)
                    ? existing.messages
                    : [],

                createdAt:
                    existing.createdAt ||
                    meta.createdAt ||
                    Date.now(),
            };

            const changed =
                updated.type !== existing.type ||
                updated.name !== existing.name ||
                JSON.stringify(updated.memberIds) !==
                JSON.stringify(existing.memberIds);

            if (changed) {
                set({
                    conversations: {
                        ...current,
                        [id]: updated,
                    },
                });

                // Persist asynchronously.
                get().persist();
            }

            return updated;
        }

        const convo = normalizeConversation(id, {
            type: meta.type || "direct",
            name: meta.name || "Chat",
            memberIds: meta.memberIds || [],
            createdAt: meta.createdAt || Date.now(),
            messages: [],
        });

        set({
            conversations: {
                ...current,
                [id]: convo,
            },
        });

        // THIS WAS THE IMPORTANT MISSING PART.
        get().persist();

        return convo;
    },

    /* ============================================================
       SET ACTIVE
    ============================================================ */

    setActiveConversation: (id) => {
        set({
            activeConversationId: id,
        });
    },

    /* ============================================================
       ADD MESSAGE
    ============================================================ */

    addMessage: async (
        conversationId,
        message,
        meta = {},
    ) => {
        try {
            if (!conversationId) return;

            const newMessage = normalizeMessage(message);

            if (!newMessage.text) return;

            const conversations = {
                ...get().conversations,
            };

            const existing =
                conversations[conversationId] ||
                normalizeConversation(conversationId, {
                    type: meta.type || "direct",
                    name: meta.name || "Chat",
                    memberIds: meta.memberIds || [],
                });

            if (
                existing.messages.some(
                    (m) => m.id === newMessage.id,
                )
            ) {
                return;
            }

            const updatedMessages = [
                ...existing.messages,
                newMessage,
            ].slice(-MAX_MESSAGES);

            conversations[conversationId] = {
                ...existing,

                type:
                    meta.type ||
                    existing.type ||
                    "direct",

                name:
                    meta.name ||
                    existing.name ||
                    "Chat",

                memberIds: Array.isArray(meta.memberIds)
                    ? meta.memberIds
                    : existing.memberIds || [],

                messages: updatedMessages,
            };

            set({
                conversations,
            });

            await get().persist();
        } catch (error) {
            console.error(
                "Failed to save message:",
                error,
            );
        }
    },

    /* ============================================================
       UPDATE MESSAGE STATUS
    ============================================================ */

    updateMessageStatus: async (
        conversationId,
        messageId,
        status,
    ) => {
        const conversations = {
            ...get().conversations,
        };

        const convo = conversations[conversationId];

        if (!convo) return;

        conversations[conversationId] = {
            ...convo,

            messages: convo.messages.map((m) =>
                m.id === messageId
                    ? {
                        ...m,
                        status,
                    }
                    : m,
            ),
        };

        set({
            conversations,
        });

        await get().persist();
    },

    /* ============================================================
       GET MESSAGES
    ============================================================ */

    getMessages: (conversationId) => {
        return (
            get().conversations[conversationId]?.messages ||
            []
        );
    },

    /* ============================================================
       GLOBAL CONNECTION STATUS
    ============================================================ */

    setConnectionStatus: (connected) => {
        set({
            connectionStatus: connected
                ? "online"
                : "offline",
        });
    },

    /* ============================================================
       CLEAR ONE
    ============================================================ */

    clearConversation: async (conversationId) => {
        const conversations = {
            ...get().conversations,
        };

        if (conversations[conversationId]) {
            conversations[conversationId] = {
                ...conversations[conversationId],
                messages: [],
            };
        }

        set({
            conversations,
        });

        await get().persist();
    },

    /* ============================================================
       DELETE CONVERSATION
       Useful for groups later.
    ============================================================ */

    deleteConversation: async (conversationId) => {
        const conversations = {
            ...get().conversations,
        };

        if (!conversations[conversationId]) {
            return;
        }

        delete conversations[conversationId];

        set({
            conversations,
        });

        await get().persist();
    },

    /* ============================================================
       CLEAR ALL
    ============================================================ */

    clearAll: async () => {
        set({
            conversations: {},
        });

        await AsyncStorage.removeItem(
            CONVERSATIONS_KEY,
        );
    },
}));