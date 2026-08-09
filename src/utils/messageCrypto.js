import CryptoJS from "crypto-js";

const buildPairKeyHex = (peerIdA, peerIdB) => {
    const sorted = [String(peerIdA || ""), String(peerIdB || "")].sort();
    return CryptoJS.SHA256(sorted.join(":")).toString(CryptoJS.enc.Hex);
};

export const encryptMessage = (text, fromPeerId, toPeerId) => {
    try {
        const keyHex = buildPairKeyHex(fromPeerId, toPeerId).substring(0, 32);
        const key = CryptoJS.enc.Hex.parse(keyHex);
        const iv = CryptoJS.lib.WordArray.random(16);
        const cipher = CryptoJS.AES.encrypt(String(text || ""), key, {
            iv,
            mode: CryptoJS.mode.CBC,
            padding: CryptoJS.pad.Pkcs7,
        });
        return `${iv.toString(CryptoJS.enc.Hex)}:${cipher.toString()}`;
    } catch (error) {
        return text;
    }
};

export const decryptMessage = (payload, fromPeerId, toPeerId) => {
    if (!payload || typeof payload !== "string" || !payload.includes(":")) {
        return payload;
    }
    try {
        const separatorIndex = payload.indexOf(":");
        const ivHex = payload.substring(0, separatorIndex);
        const cipherText = payload.substring(separatorIndex + 1);
        const keyHex = buildPairKeyHex(fromPeerId, toPeerId).substring(0, 32);
        const key = CryptoJS.enc.Hex.parse(keyHex);
        const iv = CryptoJS.enc.Hex.parse(ivHex);
        const bytes = CryptoJS.AES.decrypt(cipherText, key, {
            iv,
            mode: CryptoJS.mode.CBC,
            padding: CryptoJS.pad.Pkcs7,
        });
        const plainText = bytes.toString(CryptoJS.enc.Utf8);
        return plainText || payload;
    } catch (error) {
        return payload;
    }
};