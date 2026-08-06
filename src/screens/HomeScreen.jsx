import { useEffect, useState } from "react";
import {
  Button,
  FlatList,
  StyleSheet,
  Text,
  ToastAndroid,
  TouchableOpacity,
  View,
} from "react-native";
import { subscribeOnPeersUpdates } from "react-native-wifi-p2p";
import {
  connectToDevice,
  discoverDevices,
  initWiFiDirect,
  requestWifiPermissions,
} from "../services/wifiService";

const HomeScreen = ({ navigation }) => {
  const [devices, setDevices] = useState([]);
  const [isScanning, setIsScanning] = useState(false);

  useEffect(() => {
    const setup = async () => {
      const hasPermission = await requestWifiPermissions();
      if (hasPermission) {
        await initWiFiDirect();
      }
    };
    setup();

    const peerSubscription = subscribeOnPeersUpdates(({ devices }) => {
      setDevices(devices);
      setIsScanning(false);
    });

    return () => {
      if (peerSubscription) {
        peerSubscription.remove();
      }
    };
  }, []);

  const handleScan = async () => {
    setIsScanning(true);
    await discoverDevices();
  };

  const handleConnect = async (device) => {
    ToastAndroid.show(
      `Connecting to ${device.deviceName}...`,
      ToastAndroid.SHORT,
    );
    const success = await connectToDevice(device.deviceAddress);
    if (success) {
      navigation.navigate("Chat");
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Offline Radar</Text>
      <Button
        title={isScanning ? "Scanning..." : "Scan Nearby Phones"}
        onPress={handleScan}
        disabled={isScanning}
      />

      <FlatList
        data={devices}
        keyExtractor={(item) => item.deviceAddress}
        style={{ width: "100%", marginTop: 20 }}
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.card}
            onPress={() => handleConnect(item)}
          >
            <Text style={styles.name}>
              {item.deviceName || "Unknown Device"}
            </Text>
            <Text style={styles.tap}>Tap to Connect</Text>
          </TouchableOpacity>
        )}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20, alignItems: "center" },
  title: { fontSize: 24, fontWeight: "bold", marginBottom: 20 },
  card: {
    padding: 15,
    marginVertical: 8,
    backgroundColor: "#fff",
    width: "100%",
    elevation: 2,
    borderRadius: 8,
  },
  name: { fontSize: 18, fontWeight: "bold" },
  tap: { color: "#007bff", marginTop: 5, fontWeight: "bold" },
});

export default HomeScreen;
