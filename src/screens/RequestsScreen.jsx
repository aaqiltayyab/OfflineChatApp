import { Feather } from "@expo/vector-icons";
import { useState } from "react";
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  ToastAndroid,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { respondToFriendRequest } from "../services/socketService";
import { useContactStore } from "../store/useContactStore";

const RequestsScreen = ({ navigation }) => {
  const storePendingRequests = useContactStore((s) => s.pendingRequests);
  const [hiddenRequests, setHiddenRequests] = useState(new Set());
  const [busyId, setBusyId] = useState(null);

  const handleRespond = async (requestId, accept) => {
    if (busyId) return;

    setBusyId(requestId);
    setHiddenRequests((prev) => new Set(prev).add(requestId));

    try {
      await respondToFriendRequest(requestId, accept);
      ToastAndroid.show(
        accept ? "Friend added" : "Request declined",
        ToastAndroid.SHORT,
      );
      if (accept) navigation.goBack();
    } catch (error) {
      console.error("Respond to request error:", error);
      ToastAndroid.show("Something went wrong", ToastAndroid.SHORT);
      setHiddenRequests((prev) => {
        const newSet = new Set(prev);
        newSet.delete(requestId);
        return newSet;
      });
    } finally {
      setBusyId(null);
    }
  };

  const visibleRequests = storePendingRequests.filter(
    (req) => !hiddenRequests.has(req.requestId),
  );

  const renderItem = ({ item }) => (
    <View style={styles.card}>
      <View style={styles.avatar}>
        <Feather name="user" size={22} color="#2563EB" />
      </View>
      <View style={styles.info}>
        <Text style={styles.name} numberOfLines={1}>
          {item.fromName || "SafeZone User"}
        </Text>
        <Text style={styles.sub}>wants to add you as a friend</Text>
      </View>
      <View style={styles.actions}>
        <Pressable
          style={[styles.actionBtn, styles.acceptBtn]}
          disabled={busyId === item.requestId}
          onPress={() => handleRespond(item.requestId, true)}
        >
          <Feather name="check" size={16} color="#FFFFFF" />
        </Pressable>
        <Pressable
          style={[styles.actionBtn, styles.rejectBtn]}
          disabled={busyId === item.requestId}
          onPress={() => handleRespond(item.requestId, false)}
        >
          <Feather name="x" size={16} color="#EF4444" />
        </Pressable>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "left", "right"]}>
      <View style={styles.header}>
        <Pressable
          style={styles.backButton}
          onPress={() => navigation.goBack()}
        >
          <Feather name="arrow-left" size={21} color="#0F172A" />
        </Pressable>
        <Text style={styles.headerTitle}>Friend Requests</Text>
        <View style={{ width: 40 }} />
      </View>
      <FlatList
        data={visibleRequests}
        keyExtractor={(item) => item.requestId}
        renderItem={renderItem}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Feather name="inbox" size={26} color="#94A3B8" />
            <Text style={styles.emptyText}>No pending requests</Text>
          </View>
        }
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#F8FAFC" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    minHeight: 60,
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
    backgroundColor: "#FFFFFF",
  },
  backButton: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    flex: 1,
    textAlign: "center",
    fontSize: 16,
    fontWeight: "800",
    color: "#0F172A",
  },
  list: { padding: 16, flexGrow: 1 },
  card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 12,
    marginBottom: 10,
  },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: "#EFF6FF",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  info: { flex: 1 },
  name: { fontSize: 15, fontWeight: "800", color: "#1E293B" },
  sub: { fontSize: 12, color: "#94A3B8", marginTop: 2 },
  actions: { flexDirection: "row" },
  actionBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 8,
  },
  acceptBtn: { backgroundColor: "#22C55E" },
  rejectBtn: { backgroundColor: "#FEE2E2" },
  emptyBox: { alignItems: "center", justifyContent: "center", paddingTop: 60 },
  emptyText: { marginTop: 10, fontSize: 13, color: "#94A3B8" },
});

export default RequestsScreen;
