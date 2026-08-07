// src/utils/crypto.js
import CryptoJS from "crypto-js";

// AES ke liye Fixed 16-character Key aur IV (Isse random number generator wala error nahi aayega)
const key = CryptoJS.enc.Utf8.parse('safezone_key_123'); // 16 bytes
const iv = CryptoJS.enc.Utf8.parse('safezone_iv_1234');  // 16 bytes

// 1. SHA-256 Hash (Supabase Online Database ke liye)
export const hashPassword = (password) => {
    return CryptoJS.SHA256(password).toString();
};

// 2. Encrypt Real Password (Local Storage ke liye)
export const encryptPassword = (password) => {
    return CryptoJS.AES.encrypt(password, key, {
        iv: iv,
        mode: CryptoJS.mode.CBC,
        padding: CryptoJS.pad.Pkcs7
    }).toString();
};

// 3. Decrypt Real Password (Profile Screen par dikhane ke liye)
export const decryptPassword = (cipherText) => {
    if (!cipherText) return "";
    try {
        const bytes = CryptoJS.AES.decrypt(cipherText, key, {
            iv: iv,
            mode: CryptoJS.mode.CBC,
            padding: CryptoJS.pad.Pkcs7
        });
        const originalText = bytes.toString(CryptoJS.enc.Utf8);
        return originalText || cipherText;
    } catch (error) {
        return cipherText;
    }
};