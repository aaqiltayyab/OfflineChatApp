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
    memberIds: Array.isArray(convo?.memberIds)
        ? convo.memberIds
        : [],
    createdAt: convo?.createdAt || Date.now(),

    // NEW
    unreadCount:
        Number.isFinite(Number(convo?.unreadCount))
            ? Number(convo.unreadCount)
            : 0,

    messages: Array.isArray(convo?.messages)
        ? convo.messages
            .map(normalizeMessage)
            .slice(-MAX_MESSAGES)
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
            const stored =
                await AsyncStorage.getItem(
                    CONVERSATIONS_KEY,
                );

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
                conversations[id] =
                    normalizeConversation(
                        id,
                        parsed[id],
                    );
            });

            set({
                conversations,
                isLoaded: true,
            });
        } catch (error) {
            console.error(
                "Failed to load chat:",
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
            await AsyncStorage.setItem(
                CONVERSATIONS_KEY,
                JSON.stringify(
                    get().conversations,
                ),
            );
        } catch (error) {
            console.error(
                "Failed to persist conversations:",
                error,
            );
        }
    },

    /* ============================================================
       ENSURE
    ============================================================ */

    ensureConversation: (
        id,
        meta = {},
    ) => {
        if (!id) return null;

        const current =
            get().conversations;

        const existing = current[id];

        if (existing) {
            const updated = {
                ...existing,

                type:
                    meta.type ||
                    existing.type ||
                    "direct",

                name:
                    meta.name ||
                    existing.name ||
                    "Chat",

                memberIds:
                    Array.isArray(
                        meta.memberIds,
                    )
                        ? meta.memberIds
                        : existing.memberIds ||
                        [],

                unreadCount:
                    Number.isFinite(
                        Number(
                            existing.unreadCount,
                        ),
                    )
                        ? Number(
                            existing.unreadCount,
                        )
                        : 0,

                messages:
                    Array.isArray(
                        existing.messages,
                    )
                        ? existing.messages
                        : [],

                createdAt:
                    existing.createdAt ||
                    meta.createdAt ||
                    Date.now(),
            };

            const changed =
                updated.type !==
                existing.type ||
                updated.name !==
                existing.name ||
                JSON.stringify(
                    updated.memberIds,
                ) !==
                JSON.stringify(
                    existing.memberIds,
                );

            if (changed) {
                set({
                    conversations: {
                        ...current,
                        [id]: updated,
                    },
                });

                get().persist();
            }

            return updated;
        }

        const convo =
            normalizeConversation(id, {
                type:
                    meta.type ||
                    "direct",
                name:
                    meta.name ||
                    "Chat",
                memberIds:
                    meta.memberIds || [],
                createdAt:
                    meta.createdAt ||
                    Date.now(),
                unreadCount: 0,
                messages: [],
            });

        set({
            conversations: {
                ...current,
                [id]: convo,
            },
        });

        get().persist();

        return convo;
    },

    /* ============================================================
       ACTIVE CHAT
    ============================================================ */

    setActiveConversation: (id) => {
        set({
            activeConversationId: id,
        });
    },

    /* ============================================================
       MARK READ
    ============================================================ */

    markConversationRead: async (
        conversationId,
    ) => {
        if (!conversationId) return;

        const conversations = {
            ...get().conversations,
        };

        const convo =
            conversations[
            conversationId
            ];

        if (!convo) return;

        if (
            Number(convo.unreadCount || 0) ===
            0
        ) {
            return;
        }

        conversations[
            conversationId
        ] = {
            ...convo,
            unreadCount: 0,
        };

        set({
            conversations,
        });

        await get().persist();
    },

    /* ============================================================
       ADD MESSAGE

       Incoming message:
       unreadCount +1 only if chat is not active.

       Own message:
       unread count does NOT increase.
    ============================================================ */

    addMessage: async (
        conversationId,
        message,
        meta = {},
    ) => {
        try {
            if (!conversationId) return;

            const newMessage =
                normalizeMessage(message);

            if (!newMessage.text) return;

            const conversations = {
                ...get().conversations,
            };

            const existing =
                conversations[
                conversationId
                ] ||
                normalizeConversation(
                    conversationId,
                    {
                        type:
                            meta.type ||
                            "direct",
                        name:
                            meta.name ||
                            "Chat",
                        memberIds:
                            meta.memberIds ||
                            [],
                    },
                );

            if (
                existing.messages.some(
                    (m) =>
                        m.id ===
                        newMessage.id,
                )
            ) {
                return;
            }

            const updatedMessages = [
                ...existing.messages,
                newMessage,
            ].slice(-MAX_MESSAGES);

            const isIncoming =
                newMessage.sender !== "me";

            const isCurrentConversation =
                get()
                    .activeConversationId ===
                conversationId;

            let unreadCount =
                Number(
                    existing.unreadCount ||
                    0,
                );

            if (
                isIncoming &&
                !isCurrentConversation
            ) {
                unreadCount += 1;
            }

            conversations[
                conversationId
            ] = {
                ...existing,

                type:
                    meta.type ||
                    existing.type ||
                    "direct",

                name:
                    meta.name ||
                    existing.name ||
                    "Chat",

                memberIds:
                    Array.isArray(
                        meta.memberIds,
                    )
                        ? meta.memberIds
                        : existing.memberIds ||
                        [],

                unreadCount,

                messages:
                    updatedMessages,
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
       MESSAGE STATUS
    ============================================================ */

    updateMessageStatus: async (
        conversationId,
        messageId,
        status,
    ) => {
        const conversations = {
            ...get().conversations,
        };

        const convo =
            conversations[
            conversationId
            ];

        if (!convo) return;

        conversations[
            conversationId
        ] = {
            ...convo,

            messages:
                convo.messages.map(
                    (m) =>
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

    getMessages: (
        conversationId,
    ) => {
        return (
            get().conversations[
                conversationId
            ]?.messages || []
        );
    },

    /* ============================================================
       TOTAL UNREAD
    ============================================================ */

    getTotalUnread: () => {
        return Object.values(
            get().conversations,
        ).reduce(
            (total, convo) =>
                total +
                Number(
                    convo?.unreadCount || 0,
                ),
            0,
        );
    },

    /* ============================================================
       CONNECTION
    ============================================================ */

    setConnectionStatus: (
        connected,
    ) => {
        set({
            connectionStatus:
                connected
                    ? "online"
                    : "offline",
        });
    },

    /* ============================================================
       CLEAR
    ============================================================ */

    clearConversation: async (
        conversationId,
    ) => {
        const conversations = {
            ...get().conversations,
        };

        if (
            conversations[
            conversationId
            ]
        ) {
            conversations[
                conversationId
            ] = {
                ...conversations[
                conversationId
                ],
                messages: [],
                unreadCount: 0,
            };
        }

        set({
            conversations,
        });

        await get().persist();
    },

    deleteConversation: async (
        conversationId,
    ) => {
        const conversations = {
            ...get().conversations,
        };

        if (
            !conversations[
            conversationId
            ]
        ) {
            return;
        }

        delete conversations[
            conversationId
        ];

        set({
            conversations,
        });

        await get().persist();
    },

    clearAll: async () => {
        set({
            conversations: {},
        });

        await AsyncStorage.removeItem(
            CONVERSATIONS_KEY,
        );
    },

    /* ============================================================
       GROUP
    ============================================================ */

    updateGroupName: async (
        groupId,
        newName,
    ) => {
        const conversations = {
            ...get().conversations,
        };

        if (
            conversations[groupId]
        ) {
            conversations[groupId] = {
                ...conversations[
                groupId
                ],
                name: newName,
            };

            set({
                conversations,
            });

            await get().persist();
        }
    },

    updateGroupSettings:
        async (
            groupId,
            settings,
        ) => {
            const conversations = {
                ...get().conversations,
            };

            if (
                conversations[groupId]
            ) {
                conversations[
                    groupId
                ] = {
                    ...conversations[
                    groupId
                    ],
                    settings: {
                        ...conversations[
                            groupId
                        ].settings,
                        ...settings,
                    },
                };

                set({
                    conversations,
                });

                await get().persist();
            }
        },

    addMembersToGroup:
        async (
            groupId,
            newMemberIds,
        ) => {
            const conversations = {
                ...get().conversations,
            };

            if (
                conversations[groupId]
            ) {
                const currentMembers =
                    conversations[
                        groupId
                    ].memberIds || [];

                const updatedMembers = [
                    ...new Set([
                        ...currentMembers,
                        ...newMemberIds,
                    ]),
                ];

                conversations[
                    groupId
                ] = {
                    ...conversations[
                    groupId
                    ],
                    memberIds:
                        updatedMembers,
                };

                set({
                    conversations,
                });

                await get().persist();
            }
        },
}));
