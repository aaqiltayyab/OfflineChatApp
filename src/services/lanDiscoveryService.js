import { NetworkInfo } from "react-native-network-info";
import dgram from "react-native-udp";
import { getLocalIdentity } from "./identityService";
import { connectViaLan } from "./socketService";

const BEACON_PORT = 41234;
const BEACON_INTERVAL_MS = 2000;
const PEER_TIMEOUT_MS = 8000;

let socket = null;
let beaconTimer = null;
let pruneTimer = null;
const discoveredPeers = new Map();
const subscribers = new Set();

const notifySubscribers = () => {
    const list = Array.from(discoveredPeers.values());
    subscribers.forEach((cb) => {
        try { cb(list); } catch (error) { }
    });
};

export const subscribeToLanPeers = (callback) => {
    if (typeof callback !== "function") return () => { };
    subscribers.add(callback);
    callback(Array.from(discoveredPeers.values()));
    return () => subscribers.delete(callback);
};

export const getLanPeers = () => Array.from(discoveredPeers.values());

export const startLanDiscovery = async () => {
    if (socket) return true;
    try {
        socket = dgram.createSocket({ type: "udp4", reusePort: true });

        socket.once("error", () => { });

        socket.bind(BEACON_PORT, () => {
            try { socket.setBroadcast(true); } catch (error) { }
        });

        socket.on("message", (msg, rinfo) => {
            try {
                const parsed = JSON.parse(msg.toString());
                if (!parsed?.peerId) return;
                const existed = discoveredPeers.has(parsed.peerId);
                discoveredPeers.set(parsed.peerId, {
                    peerId: parsed.peerId,
                    name: parsed.name || "Ora User",
                    ip: rinfo.address,
                    lastSeen: Date.now(),
                });
                if (!existed) notifySubscribers();
            } catch (error) { }
        });

        beaconTimer = setInterval(async () => {
            try {
                const me = await getLocalIdentity();
                const broadcastAddress = await NetworkInfo.getBroadcastAddress();
                if (!broadcastAddress) return;
                const payload = JSON.stringify({ peerId: me.id, name: me.name });
                socket.send(payload, undefined, undefined, BEACON_PORT, broadcastAddress, () => { });
            } catch (error) { }
        }, BEACON_INTERVAL_MS);

        pruneTimer = setInterval(() => {
            const now = Date.now();
            let changed = false;
            discoveredPeers.forEach((peer, key) => {
                if (now - peer.lastSeen > PEER_TIMEOUT_MS) {
                    discoveredPeers.delete(key);
                    changed = true;
                }
            });
            if (changed) notifySubscribers();
        }, 3000);

        return true;
    } catch (error) {
        return false;
    }
};

export const stopLanDiscovery = () => {
    try { if (beaconTimer) clearInterval(beaconTimer); } catch (error) { }
    try { if (pruneTimer) clearInterval(pruneTimer); } catch (error) { }
    try { socket?.close(); } catch (error) { }
    socket = null;
    beaconTimer = null;
    pruneTimer = null;
    discoveredPeers.clear();
};

export const connectToLanPeer = async (peer, autoRequest = true) => {
    if (!peer?.ip) return false;
    return await connectViaLan(peer.ip, { deviceAddress: peer.ip, autoRequest });
};