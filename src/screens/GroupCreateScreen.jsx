import { Feather } from "@expo/vector-icons";
import { useMemo, useState } from "react";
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
    setSelected((prev) => ({
      ...prev,
      [peerId]: !prev[peerId],
    }));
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

    if (!selectedIds.length) {
      ToastAndroid.show("Select at least one contact", ToastAndroid.SHORT);
      return;
    }

    if (creating) return;

    setCreating(true);

    try {
      console.log("Creating group:", cleanName, selectedIds);

      const groupId = await createGroup(cleanName, selectedIds);

      if (!groupId) {
        throw new Error("Group ID was not created");
      }

      ToastAndroid.show("Group created successfully", ToastAndroid.SHORT);

      navigation.replace("GroupChat", {
        groupId,
        groupName: cleanName,
      });
    } catch (error) {
      console.error("Create group error:", error);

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

        <View
          style={{
            flex: 1,
          }}
        >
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
    <SafeAreaView style={styles.safeArea} edges={["top", "left", "right"]}>
      <View style={styles.header}>
        <Pressable
          style={styles.backButton}
          onPress={() => navigation.goBack()}
          disabled={creating}
        >
          <Feather name="arrow-left" size={21} color="#0F172A" />
        </Pressable>

        <Text style={styles.headerTitle}>New Group</Text>

        <View
          style={{
            width: 40,
          }}
        />
      </View>

      <View style={styles.nameBox}>
        <TextInput
          style={styles.nameInput}
          value={groupName}
          onChangeText={setGroupName}
          placeholder="Group name"
          placeholderTextColor="#94A3B8"
          maxLength={40}
          editable={!creating}
        />
      </View>

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionLabel}>Select members</Text>

        <Text style={styles.selectedCount}>{selectedIds.length} selected</Text>
      </View>

      <FlatList
        data={contacts}
        keyExtractor={(item) => String(item.peerId)}
        renderItem={renderContact}
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingBottom: 100,
        }}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Feather name="users" size={32} color="#94A3B8" />

            <Text style={styles.emptyText}>
              Add some contacts first from Home.
            </Text>
          </View>
        }
        showsVerticalScrollIndicator={false}
      />

      <Pressable
        style={[
          styles.createButton,
          (creating || !groupName.trim() || selectedIds.length === 0) &&
            styles.createButtonDisabled,
        ]}
        disabled={creating || !groupName.trim() || selectedIds.length === 0}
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
  safeArea: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },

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

  nameBox: {
    paddingHorizontal: 16,
    paddingTop: 16,
  },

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

  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginHorizontal: 16,
    marginTop: 18,
    marginBottom: 8,
  },

  sectionLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: "#64748B",
  },

  selectedCount: {
    fontSize: 11,
    fontWeight: "700",
    color: "#2563EB",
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

  contactRowSelected: {
    backgroundColor: "#EFF6FF",
    borderColor: "#93C5FD",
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

  contactName: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1E293B",
  },

  contactStatus: {
    fontSize: 11,
    color: "#94A3B8",
    marginTop: 2,
  },

  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: "#CBD5E1",
    alignItems: "center",
    justifyContent: "center",
  },

  checkboxChecked: {
    backgroundColor: "#2563EB",
    borderColor: "#2563EB",
  },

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

  createButtonDisabled: {
    backgroundColor: "#94A3B8",
  },

  createButtonText: {
    color: "#FFFFFF",
    fontWeight: "800",
    fontSize: 15,
    marginLeft: 8,
  },

  emptyBox: {
    paddingTop: 50,
    alignItems: "center",
  },

  emptyText: {
    color: "#94A3B8",
    fontSize: 13,
    marginTop: 10,
    textAlign: "center",
  },
});

export default GroupCreateScreen;
