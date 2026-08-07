import AsyncStorage from "@react-native-async-storage/async-storage";

const IDENTITY_KEY = "@safezone_identity_v1";
const CURRENT_USER_KEY = "@safezone_current_user";
const ACCOUNTS_KEY = "@safezone_accounts";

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
   GET LOCAL IDENTITY
============================================================ */

export const getLocalIdentity = async () => {
    if (cachedIdentity) {
        return cachedIdentity;
    }

    try {
        /*
         * FIRST PRIORITY:
         * Current logged-in account
         */
        const currentUserId = await AsyncStorage.getItem(CURRENT_USER_KEY);
        const storedUsers = await AsyncStorage.getItem(ACCOUNTS_KEY);

        if (currentUserId && storedUsers) {
            try {
                const accounts = JSON.parse(storedUsers);
                const user = accounts?.[currentUserId];

                if (user?.userId) {
                    const identity = {
                        id: user.userId,
                        name: user.name || "SafeZone User",
                    };

                    cachedIdentity = identity;

                    await AsyncStorage.setItem(
                        IDENTITY_KEY,
                        JSON.stringify(identity),
                    );

                    return identity;
                }
            } catch (error) {
                console.log(
                    "Account identity parse error:",
                    error?.message || error,
                );
            }
        }

        /*
         * SECOND PRIORITY:
         * Existing identityService identity
         */
        const storedIdentity = await AsyncStorage.getItem(IDENTITY_KEY);

        if (storedIdentity) {
            try {
                const parsed = JSON.parse(storedIdentity);

                if (parsed?.id) {
                    cachedIdentity = {
                        id: parsed.id,
                        name: parsed.name || "SafeZone User",
                    };

                    return cachedIdentity;
                }
            } catch { }
        }

        /*
         * CREATE NEW IDENTITY ONLY IF NOTHING EXISTS
         */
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

    if (!clean) {
        return getLocalIdentity();
    }

    try {
        const current = await getLocalIdentity();

        const updated = {
            ...current,
            name: clean,
        };

        cachedIdentity = updated;

        await AsyncStorage.setItem(IDENTITY_KEY, JSON.stringify(updated));

        const currentUserId = await AsyncStorage.getItem(CURRENT_USER_KEY);
        const storedUsers = await AsyncStorage.getItem(ACCOUNTS_KEY);

        if (currentUserId && storedUsers) {
            try {
                const accounts = JSON.parse(storedUsers);

                if (accounts?.[currentUserId]) {
                    accounts[currentUserId].name = clean;

                    await AsyncStorage.setItem(
                        ACCOUNTS_KEY,
                        JSON.stringify(accounts),
                    );
                }
            } catch (error) {
                console.error("Account name update error:", error);
            }
        }

        return updated;
    } catch (error) {
        console.error("setLocalName error:", error);

        return cachedIdentity;
    }
};

/* ============================================================
   DELETE LOCAL ACCOUNT  (NEW)
   - Removes this user from the local accounts map
   - Clears the "logged in" / "current user" / identity keys
   - Does NOT touch contacts/chat storage — caller should also
     call useContactStore.clearAllContacts() and
     useChatStore.clearAll() for a full wipe.
============================================================ */

export const deleteLocalAccount = async () => {
    try {
        const currentUserId = await AsyncStorage.getItem(CURRENT_USER_KEY);
        const storedUsers = await AsyncStorage.getItem(ACCOUNTS_KEY);

        if (currentUserId && storedUsers) {
            try {
                const accounts = JSON.parse(storedUsers);

                if (accounts?.[currentUserId]) {
                    delete accounts[currentUserId];

                    await AsyncStorage.setItem(
                        ACCOUNTS_KEY,
                        JSON.stringify(accounts),
                    );
                }
            } catch (error) {
                console.error("deleteLocalAccount parse error:", error);
            }
        }

        await AsyncStorage.multiRemove([
            IDENTITY_KEY,
            CURRENT_USER_KEY,
            "@safezone_logged_in",
        ]);

        cachedIdentity = null;

        return true;
    } catch (error) {
        console.error("deleteLocalAccount error:", error);
        return false;
    }
};

/* ============================================================
   CLEAR CACHE
============================================================ */

export const clearIdentityCache = () => {
    cachedIdentity = null;
};

/* ============================================================
   GET CACHED
============================================================ */

export const getCachedIdentity = () => {
    return cachedIdentity;
};