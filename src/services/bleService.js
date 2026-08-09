import CryptoJS from "crypto-js";
import { PermissionsAndroid, Platform } from "react-native";
import { BleManager } from "react-native-ble-plx";
import {
    addCharacteristicToService,
    addService,
    checkBluetooth,
    enableBluetooth,
    onReceiveData,
    setName,
    startAdvertising,
    stopAdvertising
} from "react-native-bluetooth-client";
import { getLocalIdentity } from "./identityService";

const SERVICE_UUID = "6f6d7261-0000-1000-8000-00805f9b34fb";
const CHAR_UUID = "6f6d7261-0001-1000-8000-00805f9b34fb";
const ADVERTISE_RESTART_MS = 150000;
const SCAN_RESTART_MS = 20000;
const CHUNK_RAW_SIZE = 90;
const CHUNK_SEND_DELAY_MS = 40;
const PEER_STALE_MS = 30000;

const centralManager = new BleManager();

let peripheralStarted = false;
let advertiseTimer = null;
let scanTimer = null;
let scanning = false;

const knownBleDevices = new Map();
const connectedCentralDevices = new Map();
const incomingBuffers = new Map();

const encodeChunk = (raw) => CryptoJS.enc.Base64.stringify(CryptoJS.enc.Utf8.parse(raw));
const decodeChunk = (b64) => CryptoJS.enc.Utf8.stringify(CryptoJS.enc.Base64.parse(b64));

const bytesToAscii = (bytes) => {
    try {
        const arr = Array.isArray(bytes) ? bytes : Array.from(bytes || []);
        return String.fromCharCode(...arr);
    } catch (error) {
        return "";
    }
};

export const requestBlePermissions = async () => {
    if (Platform.OS !== "android") return true;
    try {
        const permissions = [];
        if (Platform.Version >= 31) {
            permissions.push(PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN);
            permissions.push(PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT);
            permissions.push(PermissionsAndroid.PERMISSIONS.BLUETOOTH_ADVERTISE);
        }
        permissions.push(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION);
        const unique = [...new Set(permissions)];
        const result = await PermissionsAndroid.requestMultiple(unique);
        return unique.every((p) => result[p] === PermissionsAndroid.RESULTS.GRANTED);
    } catch (error) {
        return false;
    }
};

const restartAdvertising = async () => {
    try {
        await stopAdvertising();
    } catch (error) { }
    try {
        await startAdvertising(3);
    } catch (error) { }
};

export const startBlePeripheral = async () => {
    if (peripheralStarted) return true;
    try {
        const granted = await requestBlePermissions();
        if (!granted) return false;

        await checkBluetooth().catch(() => enableBluetooth());

        const me = await getLocalIdentity();
        setName(String(me.id).slice(-12));

        addService(SERVICE_UUID, true);
        addCharacteristicToService(SERVICE_UUID, CHAR_UUID, 32, 8 | 16, "");

        await restartAdvertising();
        peripheralStarted = true;

        if (advertiseTimer) clearInterval(advertiseTimer);
        advertiseTimer = setInterval(restartAdvertising, ADVERTISE_RESTART_MS);

        onReceiveData((event) => {
            try {
                handleIncomingBleBytes(event?.data);
            } catch (error) { }
        });

        return true;
    } catch (error) {
        peripheralStarted = false;
        return false;
    }
};

export const stopBlePeripheral = async () => {
    if (advertiseTimer) clearInterval(advertiseTimer);
    advertiseTimer = null;
    peripheralStarted = false;
    try {
        await stopAdvertising();
    } catch (error) { }
};

const handleIncomingBleBytes = (rawBytes) => {
    const ascii = bytesToAscii(rawBytes);
    if (!ascii) return;
    let decoded;
    try {
        decoded = decodeChunk(ascii);
    } catch (error) {
        return;
    }

    const parts = decoded.split("#");
    if (parts.length < 4) return;

    const messageId = parts[0];
    const totalChunks = parseInt(parts[1], 10);
    const chunkIndex = parseInt(parts[2], 10);
    const payload = decoded.slice(
        parts[0].length + parts[1].length + parts[2].length + 3,
    );

    if (!messageId || Number.isNaN(totalChunks) || Number.isNaN(chunkIndex)) return;

    let entry = incomingBuffers.get(messageId);
    if (!entry) {
        entry = { total: totalChunks, chunks: new Map(), startedAt: Date.now() };
        incomingBuffers.set(messageId, entry);
    }
    entry.chunks.set(chunkIndex, payload);

    if (entry.chunks.size >= entry.total) {
        incomingBuffers.delete(messageId);
        let fullText = "";
        for (let i = 0; i < entry.total; i++) {
            fullText += entry.chunks.get(i) || "";
        }
        try {
            const packet = JSON.parse(fullText);
            deliverBlePacket(packet);
        } catch (error) { }
    }
};

let blePacketDeliveryHandler = null;

export const setBlePacketDeliveryHandler = (fn) => {
    blePacketDeliveryHandler = typeof fn === "function" ? fn : null;
};

const deliverBlePacket = (packet) => {
    if (typeof blePacketDeliveryHandler === "function") {
        blePacketDeliveryHandler(packet);
    }
};

export const startBleScan = () => {
    if (scanning) return;
    scanning = true;

    const runScan = () => {
        centralManager.startDeviceScan([SERVICE_UUID], { allowDuplicates: false }, (error, device) => {
            if (error || !device) return;
            const suffix = device.localName || device.name || "";
            if (!suffix) return;
            knownBleDevices.set(suffix, { device, lastSeen: Date.now() });
        });

        setTimeout(() => {
            try {
                centralManager.stopDeviceScan();
            } catch (error) { }
        }, 6000);
    };

    runScan();
    scanTimer = setInterval(runScan, SCAN_RESTART_MS);

    setInterval(() => {
        const now = Date.now();
        knownBleDevices.forEach((entry, id) => {
            if (now - entry.lastSeen > PEER_STALE_MS) {
                knownBleDevices.delete(id);
                connectedCentralDevices.delete(id);
            }
        });
    }, 10000);
};

export const stopBleScan = () => {
    scanning = false;
    if (scanTimer) clearInterval(scanTimer);
    scanTimer = null;
    try {
        centralManager.stopDeviceScan();
    } catch (error) { }
};

export const getNearbyBleCount = () => knownBleDevices.size;

const getOrConnectBleDevice = async (bleDeviceId) => {
    const cached = connectedCentralDevices.get(bleDeviceId);
    if (cached) return cached;

    const entry = knownBleDevices.get(bleDeviceId);
    if (!entry) return null;

    try {
        let device = await centralManager.connectToDevice(bleDeviceId, { autoConnect: false });
        device = await device.discoverAllServicesAndCharacteristics();
        try {
            await device.requestMTU(247);
        } catch (error) { }
        connectedCentralDevices.set(bleDeviceId, device);
        return device;
    } catch (error) {
        return null;
    }
};

const resolveBleSuffix = (peerId) => String(peerId || "").slice(-12);

export const isBleReachable = (peerId) => knownBleDevices.has(resolveBleSuffix(peerId));

export const sendPacketOverBLE = async (peerId, packetObject) => {
    try {
        const suffix = resolveBleSuffix(peerId);
        const entry = knownBleDevices.get(suffix);
        if (!entry) return false;

        const device = await getOrConnectBleDevice(entry.device.id);
        if (!device) return false;

        const fullText = JSON.stringify(packetObject);
        const messageId = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
        const totalChunks = Math.ceil(fullText.length / CHUNK_RAW_SIZE) || 1;

        for (let i = 0; i < totalChunks; i++) {
            const chunkPayload = fullText.slice(i * CHUNK_RAW_SIZE, (i + 1) * CHUNK_RAW_SIZE);
            const raw = `${messageId}#${totalChunks}#${i}#${chunkPayload}`;
            const b64 = encodeChunk(raw);

            await device.writeCharacteristicWithResponseForService(SERVICE_UUID, CHAR_UUID, b64);
            await new Promise((resolve) => setTimeout(resolve, CHUNK_SEND_DELAY_MS));
        }

        return true;
    } catch (error) {
        return false;
    }
};

export const shutdownBle = async () => {
    await stopBlePeripheral();
    stopBleScan();
    connectedCentralDevices.forEach((_device, id) => {
        try {
            centralManager.cancelDeviceConnection(id);
        } catch (error) { }
    });
    connectedCentralDevices.clear();
    knownBleDevices.clear();
    incomingBuffers.clear();
};