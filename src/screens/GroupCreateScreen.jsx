import { Feather } from "@expo/vector-icons";
import { useState } from "react";
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  ToastAndroid,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { createGroup } from "../services/socketService";
import { useContactStore } from "../store/useContactStore";

const GroupCreateScreen = ({ navigation }) => {
  const contacts = useContactStore((s) => s.contacts);
  const [groupName, setGroupName] = useState("");
  const [selected, setSelected] = useState({});
  const [creating, setCreating] = useState(false);

  const toggle = (peerId) => {
    setSelected((prev) => ({ ...prev, [peerId]: !prev[peerId] }));
  };

  const selectedIds = Object.keys(selected).filter((id) => selected[id]);

  const handleCreate = async () => {
    if (!groupName.trim()) {
      ToastAndroid.show("Enter a group name", ToastAndroid.SHORT);
      return;
    }

    if (selectedIds.length === 0) {
      ToastAndroid.show("Select at least one contact", ToastAndroid.SHORT);
      return;
    }

    setCreating(true);

    try {
      const groupId = await createGroup(groupName.trim(), selectedIds);

      navigation.replace("GroupChat", { groupId, groupName: groupName.trim() });
    } catch (error) {
      console.error("Create group error:", error);
      ToastAndroid.show("Could not create group", ToastAndroid.SHORT);
    } finally {
      setCreating(false);
    }
  };

  const renderContact = ({ item }) => {
    const isSelected = Boolean(selected[item.peerId]);

    return (
      <Pressable style={styles.contactRow} onPress={() => toggle(item.peerId)}>
        <View style={styles.avatar}>
          <Feather name="user" size={20} color="#2563EB" />
        </View>

        <View style={{ flex: 1 }}>
          <Text style={styles.contactName}>{item.deviceName}</Text>
          <Text style={styles.contactStatus}>
            {item.status === "online"
              ? "Online now"
              : "Will receive messages later"}
          </Text>
        </View>

        <View style={[styles.checkbox, isSelected && styles.checkboxChecked]}>
          {isSelected && <Feather name="check" size={14} color="#FFFFFF" />}
        </View>
      </Pressable>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "left", "right"]}>
      <View style={styles.header}>
        <Pressable
          style={styles.backButton}
          onPress={() => navigation.goBack()}
        >
          <Feather name="arrow-left" size={21} color="#0F172A" />
        </Pressable>
        <Text style={styles.headerTitle}>New Group</Text>
        <View style={{ width: 40 }} />
      </View>

      <View style={styles.nameBox}>
        <TextInput
          style={styles.nameInput}
          value={groupName}
          onChangeText={setGroupName}
          placeholder="Group name"
          placeholderTextColor="#94A3B8"
          maxLength={40}
        />
      </View>

      <Text style={styles.sectionLabel}>Select members</Text>

      <FlatList
        data={contacts}
        keyExtractor={(item) => item.peerId}
        renderItem={renderContact}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 100 }}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Text style={styles.emptyText}>
              Add some contacts first from Home.
            </Text>
          </View>
        }
      />

      <Pressable
        style={[styles.createButton, creating && { opacity: 0.6 }]}
        disabled={creating}
        onPress={handleCreate}
      >
        <Feather name="users" size={18} color="#FFFFFF" />
        <Text style={styles.createButtonText}>
          {creating ? "Creating..." : `Create Group (${selectedIds.length})`}
        </Text>
      </Pressable>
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

  nameBox: { paddingHorizontal: 16, paddingTop: 16 },
  nameInput: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: "#1E293B",
  },

  sectionLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: "#64748B",
    marginHorizontal: 16,
    marginTop: 18,
    marginBottom: 8,
  },

  contactRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 12,
    marginBottom: 8,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#EFF6FF",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },
  contactName: { fontSize: 14, fontWeight: "700", color: "#1E293B" },
  contactStatus: { fontSize: 11, color: "#94A3B8", marginTop: 2 },

  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: "#CBD5E1",
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxChecked: { backgroundColor: "#2563EB", borderColor: "#2563EB" },

  createButton: {
    position: "absolute",
    bottom: 20,
    left: 16,
    right: 16,
    height: 52,
    borderRadius: 26,
    backgroundColor: "#2563EB",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    elevation: 5,
  },
  createButtonText: {
    color: "#FFFFFF",
    fontWeight: "800",
    fontSize: 15,
    marginLeft: 8,
  },

  emptyBox: { paddingTop: 40, alignItems: "center" },
  emptyText: { color: "#94A3B8", fontSize: 13 },
});

export default GroupCreateScreen;
