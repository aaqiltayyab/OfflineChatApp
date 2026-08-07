import { Feather } from "@expo/vector-icons";
import { useMemo, useState } from "react";
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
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

  const selectedIds = useMemo(
    () => Object.keys(selected).filter((id) => selected[id]),
    [selected],
  );

  const handleCreate = async () => {
    const cleanName = groupName.trim();
    if (!cleanName) {
      ToastAndroid.show("Enter a group name", ToastAndroid.SHORT);
      return;
    }
    if (creating) return;
    setCreating(true);

    try {
      const groupId = await createGroup(cleanName, selectedIds);
      if (!groupId) throw new Error("Group ID was not created");
      ToastAndroid.show("Group created successfully", ToastAndroid.SHORT);
      navigation.replace("GroupChat", { groupId, groupName: cleanName });
    } catch (error) {
      ToastAndroid.show(
        error?.message || "Could not create group",
        ToastAndroid.SHORT,
      );
    } finally {
      setCreating(false);
    }
  };

  const renderContact = ({ item }) => {
    const isSelected = Boolean(selected[item.peerId]);
    return (
      <Pressable
        style={[styles.contactRow, isSelected && styles.contactRowSelected]}
        onPress={() => toggle(item.peerId)}
        disabled={creating}
      >
        <View style={styles.avatar}>
          <Feather name="user" size={20} color="#2563EB" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.contactName} numberOfLines={1}>
            {item.deviceName || "SafeZone User"}
          </Text>
          <Text style={styles.contactStatus}>
            {item.status === "online"
              ? "Online now"
              : "Will receive when connected"}
          </Text>
        </View>
        <View style={[styles.checkbox, isSelected && styles.checkboxChecked]}>
          {isSelected && <Feather name="check" size={14} color="#FFFFFF" />}
        </View>
      </Pressable>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "bottom"]}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={styles.header}>
          <Pressable
            style={styles.backButton}
            onPress={() => navigation.goBack()}
            disabled={creating}
          >
            <Feather name="arrow-left" size={24} color="#0F172A" />
          </Pressable>
          <Text style={styles.headerTitle}>New Group</Text>
          <View style={{ width: 40 }} />
        </View>

        <View style={styles.nameBox}>
          <TextInput
            style={styles.nameInput}
            value={groupName}
            onChangeText={setGroupName}
            placeholder="Type group Name here..."
            placeholderTextColor="#94A3B8"
            maxLength={25}
            editable={!creating}
          />
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionLabel}>
            Participants: {selectedIds.length}
          </Text>
        </View>

        <FlatList
          data={contacts}
          keyExtractor={(item) => String(item.peerId)}
          renderItem={renderContact}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 20 }}
          style={{ flex: 1 }}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Feather name="users" size={32} color="#94A3B8" />
              <Text style={styles.emptyText}>No contacts found.</Text>
            </View>
          }
          showsVerticalScrollIndicator={false}
        />

        {/* BOTTOM FIXED BUTTON - Ab cut nahi hoga */}
        <View style={styles.footer}>
          <Pressable
            style={[
              styles.createButton,
              (creating || !groupName.trim()) && styles.createButtonDisabled,
            ]}
            disabled={creating || !groupName.trim()}
            onPress={handleCreate}
          >
            <Feather name="check" size={24} color="#FFFFFF" />
            <Text style={styles.createButtonText}>
              {creating ? "Creating..." : "Create Group"}
            </Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#F8FAFC" },
  container: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    minHeight: 65,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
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
    fontSize: 18,
    fontWeight: "bold",
    color: "#0F172A",
  },
  nameBox: {
    padding: 16,
    backgroundColor: "#FFFFFF",
    marginBottom: 10,
    elevation: 1,
  },
  nameInput: {
    borderBottomWidth: 2,
    borderBottomColor: "#2563EB",
    paddingVertical: 10,
    fontSize: 16,
    color: "#1E293B",
    fontWeight: "600",
  },
  sectionHeader: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: "#F1F5F9",
  },
  sectionLabel: { fontSize: 14, fontWeight: "bold", color: "#64748B" },
  contactRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    elevation: 1,
  },
  contactRowSelected: {
    backgroundColor: "#EFF6FF",
    borderColor: "#93C5FD",
    borderWidth: 1,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#DBEAFE",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  contactName: { fontSize: 16, fontWeight: "bold", color: "#1E293B" },
  contactStatus: { fontSize: 12, color: "#94A3B8", marginTop: 2 },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: "#CBD5E1",
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxChecked: { backgroundColor: "#2563EB", borderColor: "#2563EB" },

  /* Safe Footer for Button */
  footer: {
    padding: 16,
    backgroundColor: "#FFFFFF",
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0",
    elevation: 10,
  },
  createButton: {
    height: 54,
    borderRadius: 27,
    backgroundColor: "#2563EB",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    elevation: 3,
  },
  createButtonDisabled: { backgroundColor: "#94A3B8", elevation: 0 },
  createButtonText: {
    color: "#FFFFFF",
    fontWeight: "bold",
    fontSize: 16,
    marginLeft: 10,
  },

  emptyBox: { paddingTop: 50, alignItems: "center" },
  emptyText: {
    color: "#94A3B8",
    fontSize: 14,
    marginTop: 10,
    textAlign: "center",
  },
});

export default GroupCreateScreen;
