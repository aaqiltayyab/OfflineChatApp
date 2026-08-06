import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";

const CONTACTS_KEY = "@safezone_contacts_v2";
const REQUESTS_KEY = "@safezone_requests_v2";
const SENT_KEY = "@safezone_sent_requests_v2";

/*
  Contact status values:
  "online"        -> currently connected via active TCP socket
  "offline"       -> saved contact, not connected, but seen in last WiFi scan
  "out_of_range"  -> saved contact, not seen in WiFi range at all
*/

export const useContactStore = create((set, get) => ({
    contacts: [],
    pendingRequests: [], // incoming requests waiting for MY decision
    sentRequests: [], // requests I sent, waiting for THEIR decision
    loaded: false,

    /* ========================================================
       LOAD
    ======================================================== */

    loadContacts: async () => {
        try {
            const [contactsRaw, requestsRaw, sentRaw] = await Promise.all([
                AsyncStorage.getItem(CONTACTS_KEY),
                AsyncStorage.getItem(REQUESTS_KEY),
                AsyncStorage.getItem(SENT_KEY),
            ]);

            let contacts = [];
            let pendingRequests = [];
            let sentRequests = [];

            try {
                contacts = contactsRaw ? JSON.parse(contactsRaw) : [];
            } catch {
                contacts = [];
            }

            try {
                pendingRequests = requestsRaw ? JSON.parse(requestsRaw) : [];
            } catch {
                pendingRequests = [];
            }

            try {
                sentRequests = sentRaw ? JSON.parse(sentRaw) : [];
            } catch {
                sentRequests = [];
            }

            if (!Array.isArray(contacts)) contacts = [];
            if (!Array.isArray(pendingRequests)) pendingRequests = [];
            if (!Array.isArray(sentRequests)) sentRequests = [];

            // Everyone starts as out_of_range until a scan/socket proves otherwise.
            contacts = contacts.map((c) => ({ ...c, status: "out_of_range" }));

            set({ contacts, pendingRequests, sentRequests, loaded: true });
        } catch (error) {
            console.error("Failed to load contacts:", error);

            set({
                contacts: [],
                pendingRequests: [],
                sentRequests: [],
                loaded: true,
            });
        }
    },

    /* ========================================================
       SAVE / UPSERT CONTACT (called after a request is accepted)
    ======================================================== */

    saveContact: async (contact) => {
        try {
            const current = get().contacts;

            const existingIndex = current.findIndex(
                (item) =>
                    item.peerId === contact.peerId ||
                    (contact.deviceAddress && item.deviceAddress === contact.deviceAddress),
            );

            const normalized = {
                peerId: contact.peerId,
                deviceName: contact.deviceName || "SafeZone User",
                deviceAddress: contact.deviceAddress || "",
                accepted: contact.accepted !== false,
                status: contact.status || "offline",
                lastSeen: contact.lastSeen || Date.now(),
            };

            let updated;

            if (existingIndex >= 0) {
                updated = [...current];
                updated[existingIndex] = { ...updated[existingIndex], ...normalized };
            } else {
                updated = [...current, normalized];
            }

            set({ contacts: updated });

            await AsyncStorage.setItem(CONTACTS_KEY, JSON.stringify(updated));

            return normalized;
        } catch (error) {
            console.error("saveContact error:", error);
            return null;
        }
    },

    removeContact: async (peerId) => {
        const updated = get().contacts.filter((c) => c.peerId !== peerId);

        set({ contacts: updated });

        try {
            await AsyncStorage.setItem(CONTACTS_KEY, JSON.stringify(updated));
        } catch (error) {
            console.error("removeContact error:", error);
        }
    },

    /* ========================================================
       PRESENCE
       status per contact: online / offline / out_of_range
    ======================================================== */

    updateContactStatus: async (peerId, status) => {
        if (!peerId) return;

        const current = get().contacts;

        const updated = current.map((contact) =>
            contact.peerId === peerId
                ? {
                    ...contact,
                    status,
                    lastSeen: status !== "out_of_range" ? Date.now() : contact.lastSeen,
                }
                : contact,
        );

        set({ contacts: updated });

        try {
            await AsyncStorage.setItem(CONTACTS_KEY, JSON.stringify(updated));
        } catch (error) {
            console.error("updateContactStatus error:", error);
        }
    },

    /*
      Given the latest list of devices seen in a WiFi Direct scan,
      mark saved contacts as "offline" (in range, not connected) if their
      deviceAddress shows up, otherwise "out_of_range". Never downgrades a
      contact that is currently "online" (actively connected).
    */
    syncPresenceFromScan: async (nearbyDevices) => {
        const nearbyAddresses = new Set(
            (nearbyDevices || []).map((d) => String(d?.deviceAddress || "").trim()),
        );

        const current = get().contacts;

        const updated = current.map((contact) => {
            if (contact.status === "online") return contact;

            const inRange = nearbyAddresses.has(String(contact.deviceAddress || "").trim());

            return {
                ...contact,
                status: inRange ? "offline" : "out_of_range",
            };
        });

        set({ contacts: updated });

        try {
            await AsyncStorage.setItem(CONTACTS_KEY, JSON.stringify(updated));
        } catch (error) {
            console.error("syncPresenceFromScan error:", error);
        }
    },

    /* ========================================================
       INCOMING REQUESTS (someone wants to add me)
    ======================================================== */

    addPendingRequest: async (request) => {
        try {
            const current = get().pendingRequests;

            const alreadyExists = current.some(
                (item) =>
                    item.requestId === request.requestId || item.fromPeerId === request.fromPeerId,
            );

            if (alreadyExists) return;

            const updated = [
                ...current,
                {
                    requestId: request.requestId,
                    fromPeerId: request.fromPeerId,
                    fromName: request.fromName || "SafeZone User",
                    deviceAddress: request.deviceAddress || "",
                    createdAt: request.createdAt || Date.now(),
                },
            ];

            set({ pendingRequests: updated });

            await AsyncStorage.setItem(REQUESTS_KEY, JSON.stringify(updated));
        } catch (error) {
            console.error("addPendingRequest error:", error);
        }
    },

    removePendingRequest: async (requestId) => {
        const updated = get().pendingRequests.filter(
            (request) => request.requestId !== requestId,
        );

        set({ pendingRequests: updated });

        try {
            await AsyncStorage.setItem(REQUESTS_KEY, JSON.stringify(updated));
        } catch (error) {
            console.error("removePendingRequest error:", error);
        }
    },

    acceptPendingRequest: async (requestId) => {
        const request = get().pendingRequests.find((item) => item.requestId === requestId);
        if (!request) return null;

        await get().saveContact({
            peerId: request.fromPeerId,
            deviceName: request.fromName,
            deviceAddress: request.deviceAddress,
            accepted: true,
            status: "online",
            lastSeen: Date.now(),
        });

        await get().removePendingRequest(requestId);

        return request;
    },

    rejectPendingRequest: async (requestId) => {
        await get().removePendingRequest(requestId);
    },

    /* ========================================================
       OUTGOING REQUESTS (I asked someone to add me)
    ======================================================== */

    addSentRequest: async (request) => {
        try {
            const current = get().sentRequests;

            const alreadyExists = current.some(
                (item) => item.toPeerId === request.toPeerId,
            );

            if (alreadyExists) return;

            const updated = [
                ...current,
                {
                    toPeerId: request.toPeerId,
                    toName: request.toName || "SafeZone User",
                    deviceAddress: request.deviceAddress || "",
                    createdAt: Date.now(),
                },
            ];

            set({ sentRequests: updated });

            await AsyncStorage.setItem(SENT_KEY, JSON.stringify(updated));
        } catch (error) {
            console.error("addSentRequest error:", error);
        }
    },

    removeSentRequest: async (toPeerId) => {
        const updated = get().sentRequests.filter((r) => r.toPeerId !== toPeerId);

        set({ sentRequests: updated });

        try {
            await AsyncStorage.setItem(SENT_KEY, JSON.stringify(updated));
        } catch (error) {
            console.error("removeSentRequest error:", error);
        }
    },

    // Called when the other side accepts my outgoing request.
    resolveSentRequestAccepted: async (fromPeerId, fromName, deviceAddress) => {
        await get().saveContact({
            peerId: fromPeerId,
            deviceName: fromName,
            deviceAddress,
            accepted: true,
            status: "online",
            lastSeen: Date.now(),
        });

        await get().removeSentRequest(fromPeerId);
    },

    isAlreadyContact: (peerId) => {
        return get().contacts.some((c) => c.peerId === peerId);
    },

    hasSentRequestTo: (peerId) => {
        return get().sentRequests.some((r) => r.toPeerId === peerId);
    },

    getAcceptedContact: () => {
        return get().contacts.find((contact) => contact.accepted === true) || null;
    },

    clearAllContacts: async () => {
        set({ contacts: [], pendingRequests: [], sentRequests: [] });

        await AsyncStorage.multiRemove([CONTACTS_KEY, REQUESTS_KEY, SENT_KEY]);
    },
}));