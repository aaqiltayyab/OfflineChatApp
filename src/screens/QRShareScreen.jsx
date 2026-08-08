// QRShareScreen.js
import { Feather } from "@expo/vector-icons";
import * as MediaLibrary from "expo-media-library";
import * as Sharing from "expo-sharing";
import { useEffect, useRef, useState } from "react";
import {
  StyleSheet,
  Text,
  ToastAndroid,
  TouchableOpacity,
  View,
} from "react-native";
import { NetworkInfo } from "react-native-network-info";
import QRCode from "react-native-qrcode-svg";
import { SafeAreaView } from "react-native-safe-area-context";
import { captureRef } from "react-native-view-shot";
import { getLocalIdentity } from "../services/identityService";

const QRShareScreen = ({ navigation }) => {
  const [payload, setPayload] = useState(null);
  const [sharing, setSharing] = useState(false);
  const [saving, setSaving] = useState(false);
  const qrRef = useRef(null);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      const me = await getLocalIdentity();
      const ip = await NetworkInfo.getIPV4Address();
      if (!mounted) return;
      setPayload(
        JSON.stringify({ peerId: me.id, name: me.name, ip, port: 6000 }),
      );
    };
    load();
    return () => {
      mounted = false;
    };
  }, []);

  const handleShare = async () => {
    if (!qrRef.current || sharing) return;
    setSharing(true);
    try {
      const uri = await captureRef(qrRef, { format: "png", quality: 1 });
      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(uri);
      } else {
        ToastAndroid.show(
          "Sharing not available on this device",
          ToastAndroid.SHORT,
        );
      }
    } catch (error) {
      ToastAndroid.show("Could not share code", ToastAndroid.SHORT);
    } finally {
      setSharing(false);
    }
  };

  const handleSaveToGallery = async () => {
    if (!qrRef.current || saving) return;
    setSaving(true);
    try {
      const permResult = await MediaLibrary.requestPermissionsAsync();
      if (!permResult.granted) {
        ToastAndroid.show("Gallery permission is needed", ToastAndroid.SHORT);
        return;
      }
      const uri = await captureRef(qrRef, { format: "png", quality: 1 });
      await MediaLibrary.saveToLibraryAsync(uri);
      ToastAndroid.show("QR code saved to gallery", ToastAndroid.SHORT);
    } catch (error) {
      ToastAndroid.show("Could not save code", ToastAndroid.SHORT);
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <View style={styles.header}>
        <Feather
          name="arrow-left"
          size={24}
          color="#F8FAFC"
          onPress={() => navigation.goBack()}
        />
        <Text style={styles.title}>My Connect Code</Text>
        <View style={{ width: 24 }} />
      </View>
      <View style={styles.body}>
        {payload ? (
          <View ref={qrRef} collapsable={false} style={styles.qrBox}>
            <QRCode
              value={payload}
              size={230}
              color="#0B1120"
              backgroundColor="#FFFFFF"
            />
          </View>
        ) : (
          <Text style={styles.hint}>Preparing your code...</Text>
        )}
        <View style={styles.pill}>
          <View style={styles.pillDot} />
          <Text style={styles.pillText}>Broadcasting on network</Text>
        </View>
        <Text style={styles.subtitle}>
          Ask your friend to scan this code to connect instantly
        </Text>
        <Text style={styles.note}>
          Works when both devices are on the same WiFi network
        </Text>

        {payload && (
          <View style={styles.actionRow}>
            <TouchableOpacity
              style={styles.shareBtn}
              onPress={handleShare}
              disabled={sharing}
            >
              <Feather
                name="share-2"
                size={18}
                color="#fff"
                style={{ marginRight: 8 }}
              />
              <Text style={styles.shareBtnText}>
                {sharing ? "Preparing..." : "Share Code"}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.saveBtn}
              onPress={handleSaveToGallery}
              disabled={saving}
            >
              <Feather
                name="download"
                size={18}
                color="#fff"
                style={{ marginRight: 8 }}
              />
              <Text style={styles.shareBtnText}>
                {saving ? "Saving..." : "Save to Gallery"}
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0B1120" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  title: { fontSize: 16, fontWeight: "800", color: "#F8FAFC" },
  body: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 30,
  },
  qrBox: {
    padding: 24,
    backgroundColor: "#FFFFFF",
    borderRadius: 28,
    elevation: 6,
  },
  hint: { color: "#94A3B8", fontSize: 14 },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(34,197,94,0.12)",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    marginTop: 26,
  },
  pillDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#22C55E",
    marginRight: 8,
  },
  pillText: { color: "#22C55E", fontSize: 12, fontWeight: "700" },
  subtitle: {
    color: "#E2E8F0",
    fontSize: 15,
    fontWeight: "700",
    marginTop: 18,
    textAlign: "center",
  },
  note: { color: "#64748B", fontSize: 12, marginTop: 8, textAlign: "center" },
  actionRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    marginTop: 28,
  },
  shareBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#3B82F6",
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 24,
    marginHorizontal: 6,
    marginTop: 8,
  },
  saveBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#22C55E",
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 24,
    marginHorizontal: 6,
    marginTop: 8,
  },
  shareBtnText: { color: "#FFFFFF", fontWeight: "800", fontSize: 14 },
});

export default QRShareScreen;
