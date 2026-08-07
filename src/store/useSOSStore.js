import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";

const SOS_STORAGE_KEY = "@Ora_sos_alerts_v1";

const persist = async (alerts) => {
    try {
        await AsyncStorage.setItem(SOS_STORAGE_KEY, JSON.stringify(alerts));
    } catch (error) { }
};

export const useSOSStore = create((set, get) => ({
    alerts: {},
    loaded: false,

    loadSOSAlerts: async () => {
        if (get().loaded) return;
        try {
            const stored = await AsyncStorage.getItem(SOS_STORAGE_KEY);
            if (stored) {
                const parsed = JSON.parse(stored);
                if (parsed && typeof parsed === "object") {
                    set({ alerts: parsed });
                }
            }
        } catch (error) { }
        set({ loaded: true });
    },

    addSOSAlert: async (record) => {
        if (!record?.alertId) return;
        const alerts = { ...get().alerts };
        const existing = alerts[record.alertId];
        alerts[record.alertId] = {
            ...existing,
            ...record,
            read: existing ? existing.read : false,
        };
        set({ alerts });
        await persist(alerts);
    },

    // Reserved for the future "location update ping" packet type
    // (sender keeps sending fresh coordinates while the emergency is
    // ongoing). Not wired to any packet yet in v1.
    updateSOSLocation: async (alertId, latitude, longitude, locationAvailable) => {
        const alerts = { ...get().alerts };
        const existing = alerts[alertId];
        if (!existing) return;
        alerts[alertId] = {
            ...existing,
            latitude,
            longitude,
            locationAvailable,
            lastLocationUpdateAt: Date.now(),
        };
        set({ alerts });
        await persist(alerts);
    },

    markSOSRead: async (alertId) => {
        const alerts = { ...get().alerts };
        if (!alerts[alertId] || alerts[alertId].read) return;
        alerts[alertId] = { ...alerts[alertId], read: true };
        set({ alerts });
        await persist(alerts);
    },

    removeSOSAlert: async (alertId) => {
        const alerts = { ...get().alerts };
        delete alerts[alertId];
        set({ alerts });
        await persist(alerts);
    },

    clearAllSOSAlerts: async () => {
        set({ alerts: {} });
        await persist({});
    },
}));

export const getSOSUnreadCount = () =>
    Object.values(useSOSStore.getState().alerts).filter((a) => !a.read).length;