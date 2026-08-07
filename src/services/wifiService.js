import { PermissionsAndroid, Platform } from "react-native";

import {
    connect,
    disconnect,
    getAvailablePeers,
    getConnectionInfo,
    initialize,
    startDiscoveringPeers,
    stopDiscoveringPeers,
    subscribeOnConnectionInfoUpdates,
    subscribeOnPeersUpdates,
} from "react-native-wifi-p2p";

/* ============================================================
   SAFEZONE WIFI DIRECT SERVICE
============================================================ */

let initialized = false;
let initializingPromise = null;
let discovering = false;

// NAYA: har call par native discovery restart karne ke liye throttle —
// warna pehle 'discovering' flag hamesha true reh jaata tha aur agli
// har Scan press sirf purani cached list padhti thi, naya discovery
// kabhi shuru hi nahi hota tha (isliye paas wale devices bhi nahi milte the).
let lastDiscoveryCallAt = 0;
const MIN_DISCOVERY_INTERVAL_MS = 3500;

let peersSubscription = null;
let connectionSubscription = null;

let currentConnectionInfo = null;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/* ============================================================
   PERMISSIONS
============================================================ */

export const requestWifiPermissions = async () => {
    if (Platform.OS !== "android") {
        return true;
    }

    try {
        const permissions = [];

        if (Platform.Version >= 33) {
            permissions.push(PermissionsAndroid.PERMISSIONS.NEARBY_WIFI_DEVICES);
            permissions.push(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION);
        } else {
            permissions.push(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION);
            permissions.push(PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION);
        }

        const uniquePermissions = [...new Set(permissions)];

        const result = await PermissionsAndroid.requestMultiple(uniquePermissions);

        const allGranted = uniquePermissions.every(
            (permission) => result[permission] === PermissionsAndroid.RESULTS.GRANTED,
        );

        if (!allGranted) {
            console.log("Some WiFi permissions were denied");
        }

        return allGranted;
    } catch (error) {
        console.error("WiFi permission error:", error);
        return false;
    }
};

/* ============================================================
   INITIALIZE ONLY ONCE
============================================================ */

export const initWiFiDirect = async () => {
    if (initialized) return true;
    if (initializingPromise) return initializingPromise;

    initializingPromise = (async () => {
        try {
            const permission = await requestWifiPermissions();
            if (!permission) return false;

            try {
                await initialize();
            } catch (error) {
                const message = String(error?.message || error);

                if (!message.includes("should only be initialized once")) {
                    throw error;
                }
            }

            initialized = true;
            return true;
        } catch (error) {
            console.error("WiFi Direct initialization failed:", error);
            return false;
        } finally {
            initializingPromise = null;
        }
    })();

    return initializingPromise;
};

/* ============================================================
   PEERS SUBSCRIPTION (raw, exposed for presence tracking)
============================================================ */

export const subscribeToPeers = (callback) => {
    try {
        if (peersSubscription) {
            try {
                peersSubscription.remove();
            } catch { }
        }

        peersSubscription = subscribeOnPeersUpdates(({ devices = [] }) => {
            callback?.(devices);
        });

        return peersSubscription;
    } catch (error) {
        console.error("Peers subscription error:", error);
        return null;
    }
};

/* ============================================================
   CONNECTION INFO SUBSCRIPTION
============================================================ */

export const subscribeToConnectionInfo = (callback) => {
    try {
        if (connectionSubscription) {
            try {
                connectionSubscription.remove();
            } catch { }
        }

        connectionSubscription = subscribeOnConnectionInfoUpdates((info) => {
            currentConnectionInfo = info;
            callback?.(info);
        });

        return connectionSubscription;
    } catch (error) {
        console.error("Connection info subscription error:", error);
        return null;
    }
};

/* ============================================================
   DISCOVERY

   FIX: pehle jab tak `discovering` true tha, ye function kabhi dobara
   startDiscoveringPeers() call hi nahi karta tha — sirf purani cached
   getAvailablePeers() list return karta tha. Android ka native discovery
   khud ~30s baad ruk jaata hai, isliye pehli scan ke baad koi naya
   (bilkul paas wala) device kabhi nahi milta tha, chahe kitni baar
   "Scan" dabao. Ab har call par (max har 3.5s me ek baar) native
   discovery ko dobara zinda (restart) kiya jaata hai.
============================================================ */

export const discoverDevices = async () => {
    try {
        const ready = await initWiFiDirect();
        if (!ready) return false;

        const now = Date.now();
        if (now - lastDiscoveryCallAt > MIN_DISCOVERY_INTERVAL_MS) {
            lastDiscoveryCallAt = now;
            try {
                await startDiscoveringPeers();
            } catch (error) {
                // Android kabhi kabhi "System is busy" jaisi error deta hai agar
                // discovery already chal rahi ho — usko ignore karo, harmless hai.
            }
            discovering = true;
            await sleep(500);
        }

        try {
            const result = await getAvailablePeers();
            return result?.devices || [];
        } catch (error) {
            console.log("getAvailablePeers failed:", error);
            return [];
        }
    } catch (error) {
        console.error("WiFi discovery error:", error);
        return false;
    }
};

/* ============================================================
   LIGHTWEIGHT PRESENCE SCAN
   (used to know if a saved contact is currently in WiFi range,
   without restarting a fresh discovery cycle)
============================================================ */

export const getNearbyDevices = async () => {
    try {
        const ready = await initWiFiDirect();
        if (!ready) return [];

        const result = await getAvailablePeers();
        return result?.devices || [];
    } catch (error) {
        console.error("getNearbyDevices error:", error);
        return [];
    }
};

/* ============================================================
   CONNECT
============================================================ */

export const connectToDevice = async (deviceAddress) => {
    if (!deviceAddress) {
        return { success: false, status: "missing_address" };
    }

    try {
        const ready = await initWiFiDirect();
        if (!ready) return { success: false, status: "wifi_not_ready" };

        await connect(deviceAddress);

        for (let i = 0; i < 30; i++) {
            const info = await getConnectionInfo();

            if (info?.groupFormed) {
                currentConnectionInfo = info;

                return {
                    success: true,
                    status: "connected",
                    connectionInfo: info,
                };
            }

            await sleep(500);
        }

        return { success: false, status: "connection_timeout" };
    } catch (error) {
        console.error("WiFi Direct connection error:", error);
        return { success: false, status: "connection_failed", error };
    }
};

/* ============================================================
   CURRENT CONNECTION / STATUS
============================================================ */

export const getCurrentConnection = async () => {
    try {
        const info = await getConnectionInfo();
        currentConnectionInfo = info;
        return info;
    } catch (error) {
        console.error("getConnectionInfo error:", error);
        return null;
    }
};

export const isWiFiDirectConnected = async () => {
    try {
        const info = await getConnectionInfo();
        return !!info?.groupFormed;
    } catch {
        return false;
    }
};

/* ============================================================
   DISCONNECT / STOP
============================================================ */

export const disconnectFromDevice = async () => {
    try {
        await disconnect();
        currentConnectionInfo = null;
        return true;
    } catch (error) {
        console.error("WiFi Direct disconnect error:", error);
        return false;
    }
};

export const stopDiscovery = async () => {
    try {
        if (!discovering) return true;

        await stopDiscoveringPeers();
        discovering = false;

        return true;
    } catch (error) {
        console.error("Stop discovery error:", error);
        return false;
    }
};

/* ============================================================
   CLEANUP
============================================================ */

export const cleanupWiFiSubscriptions = () => {
    try {
        peersSubscription?.remove();
    } catch { }

    try {
        connectionSubscription?.remove();
    } catch { }

    peersSubscription = null;
    connectionSubscription = null;
};

export const getLastConnectionInfo = () => currentConnectionInfo;