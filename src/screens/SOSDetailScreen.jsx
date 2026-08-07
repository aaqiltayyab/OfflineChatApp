import { Feather } from "@expo/vector-icons";
import { useEffect } from "react";
import {
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useSOSStore } from "../store/useSOSStore";

const SOSDetailScreen = ({ route, navigation }) => {
  const { alertId } = route.params || {};
  const alert = useSOSStore((s) => s.alerts[alertId]);
  const markSOSRead = useSOSStore((s) => s.markSOSRead);

  useEffect(() => {
    if (alertId) markSOSRead(alertId);
  }, [alertId]);

  if (!alert) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.emptyBox}>
          <Feather name="alert-triangle" size={30} color="#94A3B8" />
          <Text style={styles.emptyText}>
            This SOS alert is no longer available
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  // Opens location strictly using Android Maps Intent
  const openInMaps = () => {
    if (!alert.locationAvailable) return;
    const { latitude, longitude } = alert;

    const url = `geo:${latitude},${longitude}?q=${latitude},${longitude}(SOS Location)`;

    Linking.canOpenURL(url)
      .then((supported) => {
        if (supported) return Linking.openURL(url);
        return Linking.openURL(
          `https://www.google.com/maps?q=${latitude},${longitude}`,
        );
      })
      .catch(() => {
        Linking.openURL(
          `https://www.google.com/maps?q=${latitude},${longitude}`,
        );
      });
  };

  const handleReply = () => {
    if (alert.isGroup) {
      navigation.navigate("GroupChat", {
        groupId: alert.groupId,
        groupName: alert.groupName,
      });
    } else {
      navigation.navigate("Chat", {
        peerId: alert.fromPeerId,
        contactName: alert.fromName,
      });
    }
  };

  const receivedTime = new Date(
    alert.receivedAt || alert.createdAt,
  ).toLocaleString();

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backBtn}
        >
          <Feather name="arrow-left" size={20} color="#0F172A" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>SOS Alert</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: 20 }}>
        <View style={styles.senderRow}>
          <View style={styles.iconBg}>
            <Feather name="alert-triangle" size={22} color="#EF4444" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.senderName}>
              {alert.fromName || "Ora User"}
            </Text>
            <View style={styles.tagRow}>
              {alert.isGroup && (
                <View style={[styles.tag, { backgroundColor: "#D1FAE5" }]}>
                  <Text style={[styles.tagText, { color: "#10B981" }]}>
                    Group · {alert.groupName}
                  </Text>
                </View>
              )}
              {!alert.isGroup && alert.isStranger && (
                <View style={[styles.tag, { backgroundColor: "#FEF3C7" }]}>
                  <Text style={[styles.tagText, { color: "#B45309" }]}>
                    Stranger
                  </Text>
                </View>
              )}
              {!alert.isGroup && !alert.isStranger && (
                <View style={[styles.tag, { backgroundColor: "#EFF6FF" }]}>
                  <Text style={[styles.tagText, { color: "#3B82F6" }]}>
                    Friend
                  </Text>
                </View>
              )}
            </View>
          </View>
        </View>

        <View style={styles.messageBox}>
          <Text style={styles.messageText}>{alert.message}</Text>
          <Text style={styles.timeText}>{receivedTime}</Text>
        </View>

        <Text style={styles.sectionLabel}>LOCATION</Text>
        {alert.locationAvailable ? (
          <TouchableOpacity style={styles.locationBox} onPress={openInMaps}>
            <Feather name="map-pin" size={18} color="#EF4444" />
            <View style={{ flex: 1, marginLeft: 10 }}>
              <Text style={styles.coordsText}>
                {alert.latitude.toFixed(6)}, {alert.longitude.toFixed(6)}
              </Text>
              <Text style={styles.coordsSub}>Tap to open in Maps</Text>
            </View>
            <Feather name="external-link" size={16} color="#94A3B8" />
          </TouchableOpacity>
        ) : (
          <View style={[styles.locationBox, { opacity: 0.6 }]}>
            <Feather name="map-pin" size={18} color="#94A3B8" />
            <Text style={{ marginLeft: 10, color: "#64748B", fontSize: 13 }}>
              Location was not available when this SOS was sent
            </Text>
          </View>
        )}

        <TouchableOpacity style={styles.replyBtn} onPress={handleReply}>
          <Feather name="message-circle" size={18} color="#fff" />
          <Text style={styles.replyBtnText}>Reply in Chat</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F8FAFC" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderColor: "#E2E8F0",
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: { fontSize: 16, fontWeight: "800", color: "#0F172A" },
  senderRow: { flexDirection: "row", alignItems: "center", marginBottom: 18 },
  iconBg: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#FEE2E2",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  senderName: { fontSize: 17, fontWeight: "900", color: "#0F172A" },
  tagRow: { flexDirection: "row", marginTop: 4 },
  tag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  tagText: { fontSize: 11, fontWeight: "800" },
  messageBox: {
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
    borderRadius: 14,
    padding: 16,
    marginBottom: 20,
  },
  messageText: { fontSize: 15, color: "#0F172A", lineHeight: 21 },
  timeText: { fontSize: 11, color: "#94A3B8", marginTop: 8 },
  sectionLabel: {
    fontSize: 11,
    fontWeight: "800",
    color: "#94A3B8",
    marginBottom: 8,
    letterSpacing: 0.5,
  },
  locationBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 14,
    padding: 14,
    marginBottom: 24,
  },
  coordsText: { fontSize: 14, fontWeight: "700", color: "#0F172A" },
  coordsSub: { fontSize: 11, color: "#94A3B8", marginTop: 2 },
  replyBtn: {
    flexDirection: "row",
    backgroundColor: "#3B82F6",
    height: 50,
    borderRadius: 25,
    alignItems: "center",
    justifyContent: "center",
  },
  replyBtnText: {
    color: "#fff",
    fontWeight: "800",
    fontSize: 15,
    marginLeft: 8,
  },
  emptyBox: { flex: 1, alignItems: "center", justifyContent: "center" },
  emptyText: {
    marginTop: 10,
    fontSize: 14,
    fontWeight: "600",
    color: "#64748B",
  },
});

export default SOSDetailScreen;
