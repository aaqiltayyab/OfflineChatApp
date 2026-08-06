import { Feather } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Easing,
  FlatList,
  Platform,
  StyleSheet,
  Text,
  ToastAndroid,
  TouchableOpacity,
  UIManager,
  View,
} from "react-native";
import { subscribeOnPeersUpdates } from "react-native-wifi-p2p";
import {
  connectToDevice,
  discoverDevices,
  initWiFiDirect,
  requestWifiPermissions,
} from "../services/wifiService";

// Android mein smooth list animations enable karne ke liye
if (
  Platform.OS === "android" &&
  UIManager.setLayoutAnimationEnabledExperimental
) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const HomeScreen = ({ navigation }) => {
  const [devices, setDevices] = useState([]);
  const [isScanning, setIsScanning] = useState(false);

  // Animation Value
  const pulseAnim = useRef(new Animated.Value(1)).current;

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
      pulseAnim.setValue(1); // Animation reset
    });

    return () => {
      if (peerSubscription) peerSubscription.remove();
    };
  }, []);

  // Radar Pulsing Animation
  const startPulseAnimation = () => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.2,
          duration: 800,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 800,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    ).start();
  };

  const handleScan = async () => {
    setIsScanning(true);
    startPulseAnimation();
    setDevices([]); // Puraani list clear karein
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
      {/* Header Section */}
      <View style={styles.header}>
        <Feather name="shield" size={40} color="#2563EB" />
        <Text style={styles.title}>SafeZone</Text>
        <Text style={styles.subtitle}>Secure Offline Network</Text>
      </View>

      {/* Main Scan Button */}
      <Animated.View
        style={[
          styles.scanButtonContainer,
          { transform: [{ scale: isScanning ? pulseAnim : 1 }] },
        ]}
      >
        <TouchableOpacity
          style={[styles.scanButton, isScanning && styles.scanningButtonActive]}
          onPress={handleScan}
          disabled={isScanning}
          activeOpacity={0.8}
        >
          {isScanning ? (
            <ActivityIndicator size="large" color="#fff" />
          ) : (
            <Feather name="radio" size={32} color="#fff" />
          )}
        </TouchableOpacity>
      </Animated.View>
      <Text style={styles.scanText}>
        {isScanning ? "Scanning for devices..." : "Tap to scan nearby phones"}
      </Text>

      {/* Devices List */}
      <View style={styles.listContainer}>
        <Text style={styles.listHeader}>
          {devices.length > 0 ? "Available Devices" : ""}
        </Text>
        <FlatList
          data={devices}
          keyExtractor={(item) => item.deviceAddress}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={styles.card}
              onPress={() => handleConnect(item)}
              activeOpacity={0.7}
            >
              <View style={styles.cardIcon}>
                <Feather name="smartphone" size={24} color="#475569" />
              </View>
              <View style={styles.cardContent}>
                <Text style={styles.name}>
                  {item.deviceName || "Unknown Device"}
                </Text>
                <Text style={styles.address}>{item.deviceAddress}</Text>
              </View>
              <Feather name="chevron-right" size={24} color="#CBD5E1" />
            </TouchableOpacity>
          )}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F8FAFC" },
  header: { alignItems: "center", marginTop: 40, marginBottom: 30 },
  title: {
    fontSize: 28,
    fontWeight: "800",
    color: "#0F172A",
    marginTop: 10,
    letterSpacing: 0.5,
  },
  subtitle: { fontSize: 14, color: "#64748B", marginTop: 4 },

  scanButtonContainer: {
    alignItems: "center",
    justifyContent: "center",
    marginVertical: 20,
  },
  scanButton: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "#2563EB",
    alignItems: "center",
    justifyContent: "center",
    elevation: 8,
    shadowColor: "#2563EB",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  scanningButtonActive: { backgroundColor: "#3B82F6" },
  scanText: {
    textAlign: "center",
    fontSize: 14,
    color: "#64748B",
    marginBottom: 30,
    fontWeight: "500",
  },

  listContainer: { flex: 1, paddingHorizontal: 20 },
  listHeader: {
    fontSize: 14,
    fontWeight: "600",
    color: "#94A3B8",
    marginBottom: 10,
    textTransform: "uppercase",
    letterSpacing: 1,
  },

  card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff",
    padding: 16,
    marginBottom: 12,
    borderRadius: 16,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
  },
  cardIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 16,
  },
  cardContent: { flex: 1 },
  name: { fontSize: 16, fontWeight: "700", color: "#1E293B", marginBottom: 4 },
  address: { fontSize: 12, color: "#94A3B8" },
});

export default HomeScreen;
