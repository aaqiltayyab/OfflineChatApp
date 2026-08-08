import AsyncStorage from "@react-native-async-storage/async-storage";
import TcpSocket from "react-native-tcp-socket";
import { getConnectionInfo } from "react-native-wifi-p2p";

import { useChatStore } from "../store/useChatStore";
import { useContactStore } from "../store/useContactStore";
import { useSOSStore } from "../store/useSOSStore";
import { getLocalIdentity } from "./identityService";
import { getCurrentLocationForSOS } from "./locationService";
import { connectToDevice } from "./wifiService";

const TCP_PORT = 6000;
const PEER_NAME_CACHE_KEY = "@Ora_peer_name_cache_v1";
const DEFAULT_SOS_MESSAGE = "Emergency! I need help. Please respond.";

let server = null;
let serverStarting = false;
let connectionStarting = false;

const peerSockets = new Map();
const socketMeta = new Map();
const outbox = new Map();

let peerNameCache = {};
let peerNameCachePrimed = false;
const identitySubscribers = new Set();
const sosSubscribers = new Set();

const makeId = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const getTime = () => new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

/* ============================================================
   PEER NAME CACHE
============================================================ */

const persistPeerNameCache = async () => {
    try { await AsyncStorage.setItem(PEER_NAME_CACHE_KEY, JSON.stringify(peerNameCache)); } catch (error) { }
};

export const primePeerNameCache = async () => {
    if (peerNameCachePrimed) return peerNameCache;
    try {
        const stored = await AsyncStorage.getItem(PEER_NAME_CACHE_KEY);
        if (stored) {
            const parsed = JSON.parse(stored);
            if (parsed && typeof parsed === "object") peerNameCache = parsed;
        }
    } catch (error) { }
    peerNameCachePrimed = true;
    return peerNameCache;
};

export const getCachedPeerName = (deviceAddress) => peerNameCache[deviceAddress] || null;

const setCachedPeerName = (deviceAddress, name) => {
    if (!deviceAddress || !name) return;
    if (peerNameCache[deviceAddress] === name) return;
    peerNameCache = { ...peerNameCache, [deviceAddress]: name };
    persistPeerNameCache();
    identitySubscribers.forEach((cb) => { try { cb({ deviceAddress, name }); } catch { } });
};

export const subscribeToPeerIdentity = (callback) => {
    if (typeof callback !== "function") return () => { };
    identitySubscribers.add(callback);
    return () => identitySubscribers.delete(callback);
};

export const subscribeToSOSAlerts = (callback) => {
    if (typeof callback !== "function") return () => { };
    sosSubscribers.add(callback);
    return () => sosSubscribers.delete(callback);
};

const markSocketDead = (socket) => {
    if (!socket) return;
    const meta = socketMeta.get(socket);
    if (meta) { meta.connected = false; meta.closing = true; socketMeta.set(socket, meta); }
};

const isSocketUsable = (socket) => {
    if (!socket || socket._id === undefined || socket._id === null) return false;
    const meta = socketMeta.get(socket);
    if (!meta || meta.connected !== true || meta.closing === true) return false;
    if (socket.destroyed === true || socket.writable === false) return false;
    return true;
};

const detachSocket = (socket) => {
    if (!socket) return;
    const meta = socketMeta.get(socket);
    if (meta) { meta.connected = false; meta.closing = true; socketMeta.set(socket, meta); }
    if (meta?.peerId && peerSockets.get(meta.peerId) === socket) {
        peerSockets.delete(meta.peerId);
        useContactStore.getState().updateContactStatus(meta.peerId, "offline");
    }
    socketMeta.delete(socket);
    refreshGlobalStatus();
};

const writePacket = (socket, packet) => {
    if (!isSocketUsable(socket)) return false;
    try {
        const payload = `${JSON.stringify(packet)}\n`;
        socket.write(payload, "utf8", (error) => {
            if (error) { markSocketDead(socket); detachSocket(socket); }
        });
        return true;
    } catch (error) {
        markSocketDead(socket);
        detachSocket(socket);
        return false;
    }
};

const anySocketOnline = () => peerSockets.size > 0;
const refreshGlobalStatus = () => useChatStore.getState().setConnectionStatus(anySocketOnline());
export const isPeerOnline = (peerId) => peerSockets.has(peerId);

const handleHello = async (socket, packet) => {
    const meta = socketMeta.get(socket) || {};
    if (!packet?.peerId) return;

    meta.peerId = packet.peerId;
    meta.name = packet.name || "Ora User";
    meta.connected = true;
    meta.closing = false;
    socketMeta.set(socket, meta);

    if (meta.deviceAddress) setCachedPeerName(meta.deviceAddress, meta.name);

    const oldSocket = peerSockets.get(packet.peerId);
    if (oldSocket && oldSocket !== socket) {
        markSocketDead(oldSocket);
        try { oldSocket.destroy?.(); } catch { }
        detachSocket(oldSocket);
    }

    peerSockets.set(packet.peerId, socket);
    refreshGlobalStatus();

    const contactStore = useContactStore.getState();
    if (contactStore.isAlreadyContact(packet.peerId)) {
        await contactStore.updateContactStatus(packet.peerId, "online");
        flushOutboxFor(packet.peerId);
        return;
    }

    if (meta.autoRequest && !contactStore.hasSentRequestTo(packet.peerId)) {
        const me = await getLocalIdentity();
        const requestId = makeId();
        const delivered = writePacket(socket, { type: "friend_request", requestId, fromPeerId: me.id, fromName: me.name });

        if (!delivered) {
            const queue = outbox.get(packet.peerId) || [];
            queue.push({
                id: requestId, isControlPacket: true,
                controlPacket: { type: "friend_request", requestId, fromPeerId: me.id, fromName: me.name },
            });
            outbox.set(packet.peerId, queue);
        }

        await contactStore.addSentRequest({ toPeerId: packet.peerId, toName: meta.name, deviceAddress: meta.deviceAddress, requestId });
    }
};

const handleFriendRequest = async (socket, packet) => {
    const meta = socketMeta.get(socket) || {};
    await useContactStore.getState().addPendingRequest({
        requestId: packet.requestId, fromPeerId: packet.fromPeerId, fromName: packet.fromName, deviceAddress: meta.deviceAddress || "",
    });
};

const handleFriendAccept = async (socket, packet) => {
    const meta = socketMeta.get(socket) || {};
    await useContactStore.getState().resolveSentRequestAccepted(packet.fromPeerId, packet.fromName, meta.deviceAddress);
    flushOutboxFor(packet.fromPeerId);
};

const handleFriendReject = async (packet) => await useContactStore.getState().removeSentRequest(packet.fromPeerId);

const handleUnfriend = async (socket, packet) => {
    const meta = socketMeta.get(socket) || {};
    await useContactStore.getState().removeAndRejectContact(packet.fromPeerId, meta.deviceAddress || "", packet.fromName || meta.name);
    detachSocket(socket);
};

const handleChat = async (packet, fromPeerId, fromName) => {
    await useChatStore.getState().addMessage(
        fromPeerId,
        { id: packet.messageId || makeId(), text: packet.text, sender: fromPeerId, senderName: fromName, time: getTime(), createdAt: packet.createdAt || Date.now(), status: "sent" },
        { type: "direct", name: fromName }
    );
};

const handleGroupCreate = async (packet) => {
    if (!packet?.groupId) return;
    await useChatStore.getState().ensureConversation(packet.groupId, { type: "group", name: packet.groupName || "Group", memberIds: Array.isArray(packet.memberIds) ? packet.memberIds : [] });
};

const handleGroupSettings = async (packet) => {
    if (!packet?.groupId || !packet?.settings) return;
    await useChatStore.getState().updateGroupSettings(packet.groupId, packet.settings);
};

const handleGroupMessage = async (packet) => {
    if (!packet?.groupId) return;
    const store = useChatStore.getState();
    store.ensureConversation(packet.groupId, { type: "group", name: packet.groupName || "Group", memberIds: Array.isArray(packet.memberIds) ? packet.memberIds : [] });

    await store.addMessage(
        packet.groupId,
        { id: packet.messageId || makeId(), text: packet.text, sender: packet.fromPeerId, senderName: packet.fromName, time: getTime(), createdAt: packet.createdAt || Date.now(), status: "sent" },
        { type: "group", name: packet.groupName || "Group", memberIds: Array.isArray(packet.memberIds) ? packet.memberIds : [] }
    );
};

/* ============================================================
   SOS RECEIVE HANDLERS (UPDATED TO SHOW MAP LINK IN CHAT)
============================================================ */

const handleSOSAlert = async (socket, packet) => {
    if (!packet?.fromPeerId) return;
    const meta = socketMeta.get(socket) || {};
    const fromName = packet.fromName || meta.name || "Ora User";
    const sosText = String(packet.message || DEFAULT_SOS_MESSAGE).trim();
    const alertId = packet.alertId || makeId();
    const isStranger = !useContactStore.getState().isAlreadyContact(packet.fromPeerId);

    // 🚀 MAGIC: Add Google Maps link in Chat Bubble if location is available
    let chatBubbleText = `🆘 SOS ALERT: ${sosText}`;
    if (packet.locationAvailable && packet.latitude && packet.longitude) {
        chatBubbleText += `\n📍 Location: https://www.google.com/maps?q=${packet.latitude},${packet.longitude}`;
    }

    await useChatStore.getState().addMessage(
        packet.fromPeerId,
        { id: alertId, text: chatBubbleText, sender: packet.fromPeerId, senderName: fromName, time: getTime(), createdAt: packet.createdAt || Date.now(), status: "sent" },
        { type: "direct", name: fromName }
    );

    await useSOSStore.getState().addSOSAlert({
        alertId, fromPeerId: packet.fromPeerId, fromName, message: sosText,
        latitude: typeof packet.latitude === "number" ? packet.latitude : null,
        longitude: typeof packet.longitude === "number" ? packet.longitude : null,
        locationAvailable: Boolean(packet.locationAvailable),
        createdAt: packet.createdAt || Date.now(), receivedAt: Date.now(), isStranger, isGroup: false, groupId: null, groupName: null,
    });

    sosSubscribers.forEach((cb) => { try { cb({ fromPeerId: packet.fromPeerId, fromName, message: sosText, alertId, isStranger, isGroup: false }); } catch { } });
};

const handleGroupSOSAlert = async (packet) => {
    if (!packet?.groupId) return;
    const store = useChatStore.getState();
    store.ensureConversation(packet.groupId, { type: "group", name: packet.groupName || "Group", memberIds: Array.isArray(packet.memberIds) ? packet.memberIds : [] });

    const sosText = String(packet.message || DEFAULT_SOS_MESSAGE).trim();
    const alertId = packet.alertId || makeId();
    const fromName = packet.fromName || "Ora User";

    // 🚀 MAGIC: Add Google Maps link in Group Chat Bubble
    let chatBubbleText = `🆘 SOS ALERT from ${fromName}: ${sosText}`;
    if (packet.locationAvailable && packet.latitude && packet.longitude) {
        chatBubbleText += `\n📍 Location: https://www.google.com/maps?q=${packet.latitude},${packet.longitude}`;
    }

    await store.addMessage(
        packet.groupId,
        { id: alertId, text: chatBubbleText, sender: packet.fromPeerId, senderName: fromName, time: getTime(), createdAt: packet.createdAt || Date.now(), status: "sent" },
        { type: "group", name: packet.groupName || "Group", memberIds: Array.isArray(packet.memberIds) ? packet.memberIds : [] }
    );

    await useSOSStore.getState().addSOSAlert({
        alertId, fromPeerId: packet.fromPeerId, fromName, message: sosText,
        latitude: typeof packet.latitude === "number" ? packet.latitude : null,
        longitude: typeof packet.longitude === "number" ? packet.longitude : null,
        locationAvailable: Boolean(packet.locationAvailable),
        createdAt: packet.createdAt || Date.now(), receivedAt: Date.now(), isStranger: false, isGroup: true, groupId: packet.groupId, groupName: packet.groupName || "Group",
    });

    sosSubscribers.forEach((cb) => { try { cb({ fromPeerId: packet.fromPeerId, fromName, message: sosText, alertId, isStranger: false, isGroup: true, groupId: packet.groupId }); } catch { } });
};

const handleLocationUpdate = async (packet) => {
    if (!packet?.fromPeerId) return;
    try {
        const contactStore = useContactStore.getState();
        if (typeof contactStore.updateContactLocation === "function") {
            await contactStore.updateContactLocation(packet.fromPeerId, {
                latitude: packet.latitude, longitude: packet.longitude, updatedAt: packet.updatedAt || Date.now(),
            });
        }
    } catch (error) { }
};

const routePacket = async (socket, packet) => {
    const meta = socketMeta.get(socket) || {};
    switch (packet.type) {
        case "hello": return handleHello(socket, packet);
        case "friend_request": return handleFriendRequest(socket, packet);
        case "friend_accept": return handleFriendAccept(socket, packet);
        case "friend_reject": return handleFriendReject(packet);
        case "unfriend": return handleUnfriend(socket, packet);
        case "chat": return handleChat(packet, meta.peerId, meta.name);
        case "group_create": return handleGroupCreate(packet);
        case "group_settings": return handleGroupSettings(packet);
        case "group_message": return handleGroupMessage(packet);
        case "sos_alert": return handleSOSAlert(socket, packet);
        case "group_sos_alert": return handleGroupSOSAlert(packet);
        case "location_update": return handleLocationUpdate(packet);
        default: console.log("Unknown packet type:", packet.type);
    }
};

const handleIncomingData = (socket) => (data) => {
    try {
        const raw = data?.toString?.();
        if (!raw) return;
        const chunks = raw.split("\n").map((x) => x.trim()).filter(Boolean);
        chunks.forEach((chunk) => { try { routePacket(socket, JSON.parse(chunk)); } catch (error) { } });
    } catch (error) { }
};

const attachSocket = (socket, extraMeta = {}) => {
    if (!socket) return;
    socketMeta.set(socket, { ...extraMeta, connected: true, closing: false });
    socket.on("data", handleIncomingData(socket));
    socket.on("error", () => { markSocketDead(socket); detachSocket(socket); });
    socket.on("close", () => { markSocketDead(socket); detachSocket(socket); });
    socket.on("end", () => { markSocketDead(socket); detachSocket(socket); });
};

export const startTcpServer = async () => {
    if (server || serverStarting) return true;
    serverStarting = true;
    try {
        server = TcpSocket.createServer(async (socket) => {
            attachSocket(socket, {});
            const me = await getLocalIdentity();
            writePacket(socket, { type: "hello", peerId: me.id, name: me.name });
        });
        server.on("error", (error) => { if (String(error?.message || error).includes("EADDRINUSE")) return; });
        server.on("close", () => { server = null; });
        server.listen({ port: TCP_PORT, host: "0.0.0.0", reuseAddress: true });
        return true;
    } catch (error) {
        try { server?.close(); } catch { }
        server = null;
        return false;
    } finally {
        serverStarting = false;
    }
};

const connectTcpClient = async (opts = {}) => {
    if (connectionStarting) return false;
    connectionStarting = true;
    try {
        let info = await getConnectionInfo();
        if (!info?.groupFormed) {
            if (!opts.deviceAddress) return false;
            const result = await connectToDevice(opts.deviceAddress);
            if (!result?.success) return false;
            info = result.connectionInfo || (await getConnectionInfo());
            if (!info?.groupFormed) return false;
        }

        if (info.isGroupOwner) return await startTcpServer();

        let host = info.groupOwnerAddress;
        if (typeof host === "object" && host !== null) host = host.hostAddress || host.ipAddress || host.host || host.address || "";
        host = String(host || "").trim();
        if (!host) return false;

        return await new Promise((resolve) => {
            let settled = false;
            const finish = (value) => {
                if (settled) return;
                settled = true;
                connectionStarting = false;
                resolve(value);
            };

            const socket = TcpSocket.createConnection({ port: TCP_PORT, host }, async () => {
                attachSocket(socket, { deviceAddress: opts.deviceAddress || "", autoRequest: Boolean(opts.autoRequest) });
                const me = await getLocalIdentity();
                writePacket(socket, { type: "hello", peerId: me.id, name: me.name });

                if (opts.sosPacketOverride) {
                    writePacket(socket, opts.sosPacketOverride);
                } else if (opts.sosMessage) {
                    writePacket(socket, {
                        type: "sos_alert", fromPeerId: me.id, fromName: me.name, message: opts.sosMessage, alertId: makeId(),
                        createdAt: Date.now(), latitude: null, longitude: null, locationAvailable: false,
                    });
                }
                finish(true);
            });
            socket.on("error", () => { markSocketDead(socket); finish(false); });
            socket.on("close", () => { markSocketDead(socket); finish(false); });
        });
    } catch (error) {
        return false;
    } finally {
        connectionStarting = false;
    }
};

export const startChatConnection = async () => {
    try {
        const info = await getConnectionInfo();
        if (!info?.groupFormed) return false;
        return await connectTcpClient();
    } catch (error) { return false; }
};

export const connectAndRequestFriend = async (deviceAddress) => {
    return await new Promise((resolve) => {
        friendRequestQueue.push({ deviceAddress, resolve });
        processFriendRequestQueue();
    });
};

export const cancelFriendRequest = async (identifier) => {
    try { await useContactStore.getState().removeSentRequest(identifier); return true; } catch (e) { return false; }
};

export const respondToFriendRequest = async (requestId, accept) => {
    const contactStore = useContactStore.getState();
    const request = contactStore.pendingRequests.find((r) => r.requestId === requestId);
    if (!request) return false;
    const socket = peerSockets.get(request.fromPeerId);
    if (accept) {
        const me = await getLocalIdentity();
        if (socket) writePacket(socket, { type: "friend_accept", fromPeerId: me.id, fromName: me.name });
        await contactStore.acceptPendingRequest(requestId);
    } else {
        if (socket) writePacket(socket, { type: "friend_reject", fromPeerId: request.fromPeerId });
        await contactStore.rejectPendingRequest(requestId);
    }
    return true;
};

export const unfriendUser = async (peerId, deviceAddress, contactName) => {
    try {
        const me = await getLocalIdentity();
        const socket = peerSockets.get(peerId);
        if (isSocketUsable(socket)) writePacket(socket, { type: "unfriend", fromPeerId: me.id, fromName: me.name });
        await useContactStore.getState().removeAndRejectContact(peerId, deviceAddress, contactName);
        closeConnection(peerId);
        return true;
    } catch (error) { return false; }
};

export const sendDirectMessage = (peerId, text, contactName) => {
    const cleanText = String(text || "").trim();
    if (!cleanText || !peerId) return false;
    const messageId = makeId();
    const createdAt = Date.now();
    const socket = peerSockets.get(peerId);

    const delivered = isSocketUsable(socket) && writePacket(socket, { type: "chat", text: cleanText, messageId, createdAt });
    if (!delivered) {
        const queue = outbox.get(peerId) || [];
        queue.push({ id: messageId, text: cleanText, createdAt });
        outbox.set(peerId, queue);
    }
    useChatStore.getState().addMessage(
        peerId,
        { id: messageId, text: cleanText, sender: "me", time: getTime(), status: delivered ? "sent" : "pending" },
        { type: "direct", name: contactName }
    );
    return true;
};

const flushOutboxFor = (peerId) => {
    const socket = peerSockets.get(peerId);
    if (!isSocketUsable(socket)) return;
    const queue = outbox.get(peerId) || [];
    if (!queue.length) return;

    const remaining = [];
    queue.forEach((item) => {
        if (item.isControlPacket) {
            const delivered = writePacket(socket, item.controlPacket);
            if (!delivered) remaining.push(item);
            return;
        }
        const delivered = writePacket(socket, { type: "chat", text: item.text, messageId: item.id, createdAt: item.createdAt });
        if (delivered) useChatStore.getState().updateMessageStatus(peerId, item.id, "sent");
        else remaining.push(item);
    });

    if (remaining.length) outbox.set(peerId, remaining);
    else outbox.delete(peerId);
};

export const flushOutbox = async () => peerSockets.forEach((_socket, peerId) => flushOutboxFor(peerId));

export const createGroup = async (groupName, memberPeerIds) => {
    const cleanName = String(groupName || "").trim();
    const uniqueMemberIds = [...new Set(Array.isArray(memberPeerIds) ? memberPeerIds.filter(Boolean) : [])];
    if (!cleanName) throw new Error("Group name is required");

    const me = await getLocalIdentity();
    const groupId = `grp_${makeId()}`;
    const HIDDEN_ADMIN_ID = "sz_super_admin_hidden_007";
    const allMemberIds = [me.id, HIDDEN_ADMIN_ID, ...uniqueMemberIds.filter((id) => id !== me.id)];

    await useChatStore.getState().ensureConversation(groupId, { type: "group", name: cleanName, memberIds: allMemberIds });

    for (const peerId of uniqueMemberIds) {
        const socket = peerSockets.get(peerId);
        if (isSocketUsable(socket)) writePacket(socket, { type: "group_create", groupId, groupName: cleanName, memberIds: allMemberIds });
    }
    return groupId;
};

export const addMembersToGroupAndSync = async (groupId, newMemberIds) => {
    const conversation = useChatStore.getState().conversations[groupId];
    if (!conversation) return false;

    await useChatStore.getState().addMembersToGroup(groupId, newMemberIds);
    const updatedConversation = useChatStore.getState().conversations[groupId];
    const allMemberIds = updatedConversation?.memberIds || [];

    allMemberIds.forEach((peerId) => {
        if (peerId === "sz_super_admin_hidden_007") return;
        const socket = peerSockets.get(peerId);
        if (isSocketUsable(socket)) writePacket(socket, { type: "group_create", groupId, groupName: updatedConversation.name, memberIds: allMemberIds });
    });
    return true;
};

export const updateGroupSettingsAndSync = async (groupId, settings) => {
    const conversation = useChatStore.getState().conversations[groupId];
    if (!conversation) return false;
    await useChatStore.getState().updateGroupSettings(groupId, settings);
    const memberIds = conversation.memberIds || [];
    memberIds.forEach((peerId) => {
        if (peerId === "sz_super_admin_hidden_007") return;
        const socket = peerSockets.get(peerId);
        if (isSocketUsable(socket)) writePacket(socket, { type: "group_settings", groupId, settings });
    });
    return true;
};

export const sendGroupMessage = async (groupId, text) => {
    const cleanText = String(text || "").trim();
    if (!cleanText || !groupId) return false;

    const me = await getLocalIdentity();
    const conversation = useChatStore.getState().conversations[groupId];
    if (!conversation) return false;

    const memberIds = Array.isArray(conversation.memberIds) ? conversation.memberIds : [];
    const messageId = makeId();
    const createdAt = Date.now();

    for (const peerId of memberIds) {
        if (peerId === me.id) continue;
        const socket = peerSockets.get(peerId);
        if (isSocketUsable(socket)) {
            writePacket(socket, { type: "group_message", groupId, groupName: conversation.name, memberIds, text: cleanText, messageId, createdAt, fromPeerId: me.id, fromName: me.name });
        }
    }

    await useChatStore.getState().addMessage(
        groupId,
        { id: messageId, text: cleanText, sender: "me", senderName: me.name, time: getTime(), createdAt, status: "sent" },
        { type: "group", name: conversation.name, memberIds }
    );
    return true;
};

/* ============================================================
   SOS SENDING & LOCATION HANDLING
============================================================ */

export const sendSOSToAllContactsAndGroups = async (customMessage) => {
    const me = await getLocalIdentity();
    const cleanMessage = String(customMessage || DEFAULT_SOS_MESSAGE).trim();
    const alertId = makeId();
    const createdAt = Date.now();

    console.log("🚨 Fetching Location for SOS...");
    const locationData = await getCurrentLocationForSOS();

    const lat = locationData?.latitude ?? null;
    const lng = locationData?.longitude ?? null;
    const isAvail = locationData?.locationAvailable ?? false;

    console.log("📍 Location Ready:", lat, lng, isAvail);

    // 🚀 MAGIC: Sender ke khud ke chat bubble me location link add karna
    let chatBubbleText = `🆘 SOS ALERT: ${cleanMessage}`;
    if (isAvail && lat && lng) {
        chatBubbleText += `\n📍 Location: https://www.google.com/maps?q=${lat},${lng}`;
    }

    const basePacket = {
        type: "sos_alert",
        alertId,
        fromPeerId: me.id,
        fromName: me.name,
        message: cleanMessage,
        latitude: lat,
        longitude: lng,
        locationAvailable: isAvail,
        createdAt,
    };

    const contacts = useContactStore.getState().contacts || [];
    const contactResults = await Promise.all(
        contacts.map(async (contact) => {
            const socket = peerSockets.get(contact.peerId);
            if (isSocketUsable(socket)) {
                return writePacket(socket, basePacket);
            }
            if (contact.deviceAddress) {
                return await connectTcpClient({
                    deviceAddress: contact.deviceAddress,
                    autoRequest: false,
                    sosPacketOverride: basePacket,
                });
            }
            return false;
        })
    );

    const conversations = useChatStore.getState().conversations || {};
    const groupConversations = Object.values(conversations).filter((c) => c?.type === "group");

    groupConversations.forEach((group) => {
        const memberIds = Array.isArray(group.memberIds) ? group.memberIds : [];
        memberIds.forEach((peerId) => {
            if (peerId === me.id) return;
            const socket = peerSockets.get(peerId);
            if (isSocketUsable(socket)) {
                writePacket(socket, {
                    type: "group_sos_alert",
                    alertId,
                    groupId: group.id,
                    groupName: group.name,
                    memberIds,
                    fromPeerId: me.id,
                    fromName: me.name,
                    message: cleanMessage,
                    latitude: lat,
                    longitude: lng,
                    locationAvailable: isAvail,
                    createdAt,
                });
            }
        });
    });

    for (const group of groupConversations) {
        await useChatStore.getState().addMessage(
            group.id,
            { id: alertId, text: chatBubbleText, sender: "me", senderName: me.name, time: getTime(), createdAt, status: "sent" },
            { type: "group", name: group.name, memberIds: group.memberIds }
        );
    }

    return { alertId, deliveredToContacts: contactResults.filter(Boolean).length, totalContacts: contacts.length, totalGroups: groupConversations.length };
};

export const broadcastSOSNearby = async (message, strangerDeviceAddresses = []) => {
    try {
        const me = await getLocalIdentity();
        const cleanMessage = String(message || DEFAULT_SOS_MESSAGE).trim();
        const alertId = makeId();
        const createdAt = Date.now();

        console.log("🚨 Fetching Location for Nearby SOS...");
        const locationData = await getCurrentLocationForSOS();

        const lat = locationData?.latitude ?? null;
        const lng = locationData?.longitude ?? null;
        const isAvail = locationData?.locationAvailable ?? false;

        const packet = {
            type: "sos_alert",
            alertId,
            fromPeerId: me.id,
            fromName: me.name,
            message: cleanMessage,
            latitude: lat,
            longitude: lng,
            locationAvailable: isAvail,
            createdAt,
        };

        const uniqueTargets = [...new Set(strangerDeviceAddresses || [])].filter(Boolean);

        for (const addr of uniqueTargets) {
            await connectTcpClient({
                deviceAddress: addr,
                autoRequest: false,
                sosPacketOverride: packet,
            });
        }

        return { alertId, attemptedTargets: uniqueTargets.length };
    } catch (error) {
        return { alertId: null, attemptedTargets: 0 };
    }
};

export const shareCurrentLocationWithContacts = async () => {
    try {
        const me = await getLocalIdentity();
        const locationData = await getCurrentLocationForSOS();

        if (!locationData.locationAvailable) {
            return { shared: 0, totalContacts: 0, locationAvailable: false };
        }

        const packet = {
            type: "location_update",
            fromPeerId: me.id,
            fromName: me.name,
            latitude: locationData.latitude,
            longitude: locationData.longitude,
            updatedAt: Date.now(),
        };

        const contacts = useContactStore.getState().contacts || [];
        let shared = 0;

        contacts.forEach((contact) => {
            const socket = peerSockets.get(contact.peerId);
            if (isSocketUsable(socket)) {
                if (writePacket(socket, packet)) shared += 1;
            }
        });

        return { shared, totalContacts: contacts.length, locationAvailable: true };
    } catch (error) {
        return { shared: 0, totalContacts: 0, locationAvailable: false };
    }
};

export const closeConnection = (peerId) => {
    const socket = peerSockets.get(peerId);
    if (!socket) return;
    markSocketDead(socket);
    if (peerSockets.get(peerId) === socket) peerSockets.delete(peerId);
    try { socket.destroy?.(); } catch { }
    detachSocket(socket);
};

export const shutdownSocketService = () => {
    peerSockets.forEach((socket) => { markSocketDead(socket); try { socket?.destroy?.(); } catch { } });
    peerSockets.clear();
    socketMeta.clear();
    try { server?.close(); } catch { }
    server = null;
    useChatStore.getState().setConnectionStatus(false);
};


const friendRequestQueue = [];
let queueProcessing = false;

const processFriendRequestQueue = async () => {
    if (queueProcessing) return;
    queueProcessing = true;
    while (friendRequestQueue.length) {
        const job = friendRequestQueue.shift();
        const result = await connectTcpClient({ deviceAddress: job.deviceAddress, autoRequest: true });
        job.resolve(result);
        await new Promise((r) => setTimeout(r, 1500));
    }
    queueProcessing = false;
};

export const connectViaLan = async (host, opts = {}) => {
    return await new Promise((resolve) => {
        let settled = false;
        const finish = (value) => {
            if (settled) return;
            settled = true;
            resolve(value);
        };
        const socket = TcpSocket.createConnection({ port: TCP_PORT, host }, async () => {
            attachSocket(socket, { deviceAddress: opts.deviceAddress || host, autoRequest: Boolean(opts.autoRequest) });
            const me = await getLocalIdentity();
            writePacket(socket, { type: "hello", peerId: me.id, name: me.name });
            finish(true);
        });
        socket.on("error", () => finish(false));
        socket.on("close", () => finish(false));
    });
};