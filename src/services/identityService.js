import AsyncStorage from "@react-native-async-storage/async-storage";

const IDENTITY_KEY = "@safezone_identity_v1";

let cachedIdentity = null;

const createRandomId = () => {
    return (
        "sz_" +
        Date.now().toString(36) +
        "_" +
        Math.random().toString(36).substring(2, 10)
    );
};

/* ============================================================
   GET (creates once, then cached + persisted)
============================================================ */

export const getLocalIdentity = async () => {
    if (cachedIdentity) {
        return cachedIdentity;
    }

    try {
        const stored = await AsyncStorage.getItem(IDENTITY_KEY);

        if (stored) {
            const parsed = JSON.parse(stored);

            if (parsed?.id) {
                cachedIdentity = {
                    id: parsed.id,
                    name: parsed.name || "SafeZone User",
                };

                return cachedIdentity;
            }
        }

        const identity = {
            id: createRandomId(),
            name: "SafeZone User",
        };

        await AsyncStorage.setItem(IDENTITY_KEY, JSON.stringify(identity));

        cachedIdentity = identity;

        return identity;
    } catch (error) {
        console.error("Identity error:", error);

        const fallback = {
            id: createRandomId(),
            name: "SafeZone User",
        };

        cachedIdentity = fallback;

        return fallback;
    }
};

/* ============================================================
   UPDATE DISPLAY NAME
============================================================ */

export const setLocalName = async (name) => {
    const clean = String(name || "").trim();

    if (!clean) return cachedIdentity;

    const current = await getLocalIdentity();

    const updated = { ...current, name: clean };

    cachedIdentity = updated;

    try {
        await AsyncStorage.setItem(IDENTITY_KEY, JSON.stringify(updated));
    } catch (error) {
        console.error("setLocalName error:", error);
    }

    return updated;
};

export const getCachedIdentity = () => cachedIdentity;