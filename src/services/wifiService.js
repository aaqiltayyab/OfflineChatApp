import { PermissionsAndroid, Platform } from 'react-native';
import { connect, initialize, startDiscoveringPeers } from 'react-native-wifi-p2p';

export const requestWifiPermissions = async () => {
    if (Platform.OS === 'android') {
        try {
            const granted = await PermissionsAndroid.requestMultiple([
                PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
                PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
                ...(Platform.Version >= 33 ? [PermissionsAndroid.PERMISSIONS.NEARBY_WIFI_DEVICES] : []),
            ]);
            return granted['android.permission.ACCESS_FINE_LOCATION'] === PermissionsAndroid.RESULTS.GRANTED;
        } catch (err) {
            console.warn(err);
            return false;
        }
    }
    return true;
};

export const initWiFiDirect = async () => {
    try { await initialize(); } catch (e) { console.error('Init Failed', e); }
};

export const discoverDevices = async () => {
    try { await startDiscoveringPeers(); } catch (e) { console.error('Scan Failed', e); }
};

export const connectToDevice = async (deviceAddress) => {
    try {
        await connect(deviceAddress);
        return true;
    } catch (e) {
        return false;
    }
};