// QRScanScreen.js
import { Feather } from "@expo/vector-icons";
import { useIsFocused } from "@react-navigation/native";
import { CameraView, useCameraPermissions } from "expo-camera";
import * as FileSystem from "expo-file-system";
import * as ImagePicker from "expo-image-picker";
import { useRef, useState } from "react";
import {
  StyleSheet,
  Text,
  ToastAndroid,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { connectToLanPeer } from "../services/lanDiscoveryService";

const QRScanScreen = ({ navigation }) => {
  const [permission, requestPermission] = useCameraPermissions();
  const [connecting, setConnecting] = useState(false);
  const scannedRef = useRef(false);
  const isFocused = useIsFocused();

  const processScannedData = async (data) => {
    try {
      const parsed = JSON.parse(data);
      if (!parsed?.ip || !parsed?.peerId) throw new Error("invalid");
      const ok = await connectToLanPeer(
        { ip: parsed.ip, peerId: parsed.peerId, name: parsed.name },
        true,
      );
      if (ok) {
        ToastAndroid.show(
          `Connecting to ${parsed.name || "user"}...`,
          ToastAndroid.SHORT,
        );
        navigation.navigate("Home");
      } else {
        ToastAndroid.show(
          "Could not connect. Make sure you're on the same WiFi",
          ToastAndroid.LONG,
        );
        scannedRef.current = false;
      }
    } catch (error) {
      ToastAndroid.show("Invalid QR code", ToastAndroid.SHORT);
      scannedRef.current = false;
    } finally {
      setConnecting(false);
    }
  };

  const handleScanned = async ({ data }) => {
    if (scannedRef.current) return;
    scannedRef.current = true;
    setConnecting(true);
    await processScannedData(data);
  };

  const pickFromGallery = async () => {
    if (scannedRef.current || connecting) return;
    try {
      const permResult =
        await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permResult.granted) {
        ToastAndroid.show("Gallery access is needed", ToastAndroid.SHORT);
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        quality: 1,
      });
      if (result.canceled || !result.assets?.[0]?.uri) return;

      setConnecting(true);

      // Normalize the picked image to a local cache file with a proper
      // extension first — content:// URIs from the gallery (especially
      // screenshots) sometimes fail to decode directly in scanFromURLAsync.
      let scanUri = result.assets[0].uri;
      try {
        const normalizedUri = `${FileSystem.cacheDirectory}qr-scan-${Date.now()}.jpg`;
        await FileSystem.copyAsync({ from: scanUri, to: normalizedUri });
        scanUri = normalizedUri;
      } catch (copyError) {
        // fall back to the original uri if copy fails
      }

      let scanned = await CameraView.scanFromURLAsync(scanUri, ["qr"]);

      if (!scanned || scanned.length === 0) {
        // retry without a type filter, in case the source image was
        // encoded/tagged in a way the filtered scan missed
        try {
          scanned = await CameraView.scanFromURLAsync(scanUri);
        } catch (retryError) {
          scanned = [];
        }
      }

      if (scanned && scanned.length > 0) {
        scannedRef.current = true;
        await processScannedData(scanned[0].data);
      } else {
        ToastAndroid.show("No QR code found in image", ToastAndroid.SHORT);
        setConnecting(false);
      }
    } catch (error) {
      ToastAndroid.show("Could not read image", ToastAndroid.SHORT);
      setConnecting(false);
    }
  };

  if (!permission) return <View style={styles.center} />;

  if (!permission.granted) {
    return (
      <SafeAreaView style={styles.center}>
        <Text style={styles.permText}>
          Camera access is needed to scan QR codes
        </Text>
        <TouchableOpacity style={styles.permBtn} onPress={requestPermission}>
          <Text style={styles.permBtnText}>Grant Permission</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[
            styles.permBtn,
            { backgroundColor: "#334155", marginTop: 12 },
          ]}
          onPress={pickFromGallery}
        >
          <Text style={styles.permBtnText}>Pick QR from Gallery</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  return (
    <View style={styles.container}>
      {/* CameraView stays mounted at all times now. Toggling `active`
          (instead of conditionally rendering/unmounting it based on
          isFocused) avoids the native preview surface going black when
          you navigate back to this screen. */}
      <CameraView
        key="qr-camera"
        active={isFocused}
        style={StyleSheet.absoluteFillObject}
        facing="back"
        animateShutter={false}
        barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
        onBarcodeScanned={connecting ? undefined : handleScanned}
      />
      <SafeAreaView style={styles.overlay} edges={["top"]}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => navigation.goBack()}
        >
          <Feather name="arrow-left" size={22} color="#FFFFFF" />
        </TouchableOpacity>

        <View style={styles.frame} />

        <Text style={styles.hintText}>
          {connecting
            ? "Connecting..."
            : "Point your camera at your friend's QR code"}
        </Text>

        <TouchableOpacity
          style={styles.galleryBtn}
          onPress={pickFromGallery}
          disabled={connecting}
        >
          <Feather
            name="image"
            size={20}
            color="#FFFFFF"
            style={{ marginRight: 8 }}
          />
          <Text style={styles.galleryBtnText}>Scan from Gallery</Text>
        </TouchableOpacity>
      </SafeAreaView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#000000" },
  overlay: { flex: 1, alignItems: "center" },
  backBtn: {
    alignSelf: "flex-start",
    margin: 16,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(0,0,0,0.5)",
    alignItems: "center",
    justifyContent: "center",
  },
  frame: {
    width: 240,
    height: 240,
    borderRadius: 24,
    borderWidth: 3,
    borderColor: "#22C55E",
    marginTop: 60,
  },
  hintText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
    marginTop: 24,
    textAlign: "center",
    paddingHorizontal: 30,
  },
  galleryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.12)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.3)",
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 24,
    marginTop: 28,
  },
  galleryBtnText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#0B1120",
    paddingHorizontal: 30,
  },
  permText: {
    color: "#E2E8F0",
    fontSize: 14,
    textAlign: "center",
    marginBottom: 16,
  },
  permBtn: {
    backgroundColor: "#3B82F6",
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 20,
  },
  permBtnText: { color: "#FFFFFF", fontWeight: "800" },
});

export default QRScanScreen;
