import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";

const CONTACTS_KEY = "@Ora_contacts_v2";
const REQUESTS_KEY = "@Ora_requests_v2";
const SENT_KEY = "@Ora_sent_requests_v2";
const REJECTED_KEY = "@Ora_rejected_v2";

export const useContactStore = create((set, get) => ({
    contacts: [],
    pendingRequests: [],
    sentRequests: [],
    rejectedRequests: [],
    loaded: false,

    loadContacts: async () => {
        try {
            const [contactsRaw, requestsRaw, sentRaw, rejectedRaw] = await Promise.all([
                AsyncStorage.getItem(CONTACTS_KEY),
                AsyncStorage.getItem(REQUESTS_KEY),
                AsyncStorage.getItem(SENT_KEY),
                AsyncStorage.getItem(REJECTED_KEY),
            ]);

            let contacts = contactsRaw ? JSON.parse(contactsRaw) : [];
            let pendingRequests = requestsRaw ? JSON.parse(requestsRaw) : [];
            let sentRequests = sentRaw ? JSON.parse(sentRaw) : [];
            let rejectedRequests = rejectedRaw ? JSON.parse(rejectedRaw) : [];

            contacts = Array.isArray(contacts) ? contacts : [];
            pendingRequests = Array.isArray(pendingRequests) ? pendingRequests : [];
            sentRequests = Array.isArray(sentRequests) ? sentRequests : [];
            rejectedRequests = Array.isArray(rejectedRequests) ? rejectedRequests : [];

            contacts = contacts.map((c) => ({ ...c, status: "out_of_range" }));

            set({ contacts, pendingRequests, sentRequests, rejectedRequests, loaded: true });
        } catch (error) {
            set({ contacts: [], pendingRequests: [], sentRequests: [], rejectedRequests: [], loaded: true });
        }
    },

    saveContact: async (contact) => {
        try {
            const current = get().contacts;
            const existingIndex = current.findIndex(
                (item) => item.peerId === contact.peerId || (contact.deviceAddress && item.deviceAddress === contact.deviceAddress),
            );

            const normalized = {
                peerId: contact.peerId,
                deviceName: contact.deviceName || "Ora User",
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

            // Agar ye peer pehle Rejected list me tha aur ab dobara friend ban gaya hai,
            // to use Rejected list se hamesha ke liye hata do.
            const rejected = get().rejectedRequests;
            const stillRejected = rejected.filter(
                (r) =>
                    r.toPeerId !== normalized.peerId &&
                    r.fromPeerId !== normalized.peerId &&
                    (!normalized.deviceAddress || r.deviceAddress !== normalized.deviceAddress),
            );
            if (stillRejected.length !== rejected.length) {
                set({ rejectedRequests: stillRejected });
                await AsyncStorage.setItem(REJECTED_KEY, JSON.stringify(stillRejected));
            }

            return normalized;
        } catch (error) {
            return null;
        }
    },

    removeContact: async (peerId) => {
        const updated = get().contacts.filter((c) => c.peerId !== peerId);
        set({ contacts: updated });
        await AsyncStorage.setItem(CONTACTS_KEY, JSON.stringify(updated));
    },

    updateContactStatus: async (peerId, status) => {
        if (!peerId) return;
        const current = get().contacts;
        const updated = current.map((contact) =>
            contact.peerId === peerId
                ? { ...contact, status, lastSeen: status !== "out_of_range" ? Date.now() : contact.lastSeen }
                : contact,
        );
        set({ contacts: updated });
        await AsyncStorage.setItem(CONTACTS_KEY, JSON.stringify(updated));
    },

    // NAYA: kisi contact ki latest received location save karta hai.
    // socketService.js ke handleLocationUpdate() se call hota hai jab
    // "location_update" packet kisi contact se milta hai. Contact list
    // me hi ek "lastLocation" field ke roop me store hota hai — koi
    // alag storage key nahi banayi, contacts ke saath hi persist hota hai.
    updateContactLocation: async (peerId, { latitude, longitude, updatedAt }) => {
        if (!peerId) return;
        const current = get().contacts;

        const exists = current.some((c) => c.peerId === peerId);
        if (!exists) return; // Sirf existing contacts ke liye — strangers ka location yahan store nahi karte.

        const updated = current.map((contact) =>
            contact.peerId === peerId
                ? {
                    ...contact,
                    lastLocation: {
                        latitude: typeof latitude === "number" ? latitude : null,
                        longitude: typeof longitude === "number" ? longitude : null,
                        updatedAt: updatedAt || Date.now(),
                    },
                }
                : contact,
        );

        set({ contacts: updated });
        await AsyncStorage.setItem(CONTACTS_KEY, JSON.stringify(updated));
    },

    syncPresenceFromScan: async (nearbyDevices) => {
        const nearbyAddresses = new Set((nearbyDevices || []).map((d) => String(d?.deviceAddress || "").trim()));
        const current = get().contacts;
        const updated = current.map((contact) => {
            if (contact.status === "online") return contact;
            const inRange = nearbyAddresses.has(String(contact.deviceAddress || "").trim());
            return { ...contact, status: inRange ? "offline" : "out_of_range" };
        });
        set({ contacts: updated });
        await AsyncStorage.setItem(CONTACTS_KEY, JSON.stringify(updated));
    },

    addPendingRequest: async (request) => {
        const current = get().pendingRequests;
        if (current.some((item) => item.requestId === request.requestId || item.fromPeerId === request.fromPeerId)) return;

        const updated = [...current, { ...request, createdAt: request.createdAt || Date.now() }];
        set({ pendingRequests: updated });
        await AsyncStorage.setItem(REQUESTS_KEY, JSON.stringify(updated));
    },

    removePendingRequest: async (requestId) => {
        const updated = get().pendingRequests.filter((request) => request.requestId !== requestId);
        set({ pendingRequests: updated });
        await AsyncStorage.setItem(REQUESTS_KEY, JSON.stringify(updated));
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
        const request = get().pendingRequests.find((item) => item.requestId === requestId);
        if (request) {
            const rejected = get().rejectedRequests;
            if (!rejected.some(r => r.fromPeerId === request.fromPeerId)) {
                const updatedRejected = [...rejected, { ...request, rejectedAt: Date.now() }];
                set({ rejectedRequests: updatedRejected });
                await AsyncStorage.setItem(REJECTED_KEY, JSON.stringify(updatedRejected));
            }
        }
        await get().removePendingRequest(requestId);
    },

    addSentRequest: async (request) => {
        const current = get().sentRequests;
        if (current.some((item) => item.toPeerId === request.toPeerId)) return;
        const updated = [...current, { ...request, createdAt: Date.now() }];
        set({ sentRequests: updated });
        await AsyncStorage.setItem(SENT_KEY, JSON.stringify(updated));
    },

    removeSentRequest: async (toPeerId) => {
        const updated = get().sentRequests.filter((r) => r.toPeerId !== toPeerId && r.deviceAddress !== toPeerId && r.requestId !== toPeerId);
        set({ sentRequests: updated });
        await AsyncStorage.setItem(SENT_KEY, JSON.stringify(updated));
    },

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

    removeAndRejectContact: async (peerId, deviceAddress, name) => {
        const currentContacts = get().contacts;
        const filteredContacts = currentContacts.filter((c) => c.peerId !== peerId);

        const currentRejected = get().rejectedRequests;
        const isAlreadyRejected = currentRejected.some(r => r.toPeerId === peerId);

        let updatedRejected = currentRejected;
        if (!isAlreadyRejected) {
            updatedRejected = [
                ...currentRejected,
                {
                    requestId: `unfriend_${Date.now()}`,
                    deviceAddress: deviceAddress || "",
                    toName: name || "Ora User",
                    toPeerId: peerId,
                    status: "rejected",
                    rejectedAt: Date.now()
                }
            ];
        }

        set({ contacts: filteredContacts, rejectedRequests: updatedRejected });
        await AsyncStorage.setItem(CONTACTS_KEY, JSON.stringify(filteredContacts));
        await AsyncStorage.setItem(REJECTED_KEY, JSON.stringify(updatedRejected));
    },

    // Rejected list se hamesha ke liye (permanently) ek entry delete karta hai.
    // identifier requestId, toPeerId, fromPeerId, ya deviceAddress me se koi bhi ho sakta hai.
    deleteRejectedRequest: async (identifier) => {
        const updated = get().rejectedRequests.filter(
            (r) =>
                r.requestId !== identifier &&
                r.toPeerId !== identifier &&
                r.fromPeerId !== identifier &&
                r.deviceAddress !== identifier,
        );
        set({ rejectedRequests: updated });
        await AsyncStorage.setItem(REJECTED_KEY, JSON.stringify(updated));
    },

    isAlreadyContact: (peerId) => get().contacts.some((c) => c.peerId === peerId),
    hasSentRequestTo: (peerId) => get().sentRequests.some((r) => r.toPeerId === peerId),
}));