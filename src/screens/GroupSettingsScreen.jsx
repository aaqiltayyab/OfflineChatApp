import { Feather } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import {
  Alert,
  FlatList,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  ToastAndroid,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { getLocalIdentity } from "../services/identityService";
import {
  addMembersToGroupAndSync,
  updateGroupSettingsAndSync,
} from "../services/socketService";
import { useChatStore } from "../store/useChatStore";
import { useContactStore } from "../store/useContactStore";

const GroupSettingsScreen = ({ route, navigation }) => {
  const { groupId, groupName } = route.params;

  const conversation = useChatStore((s) => s.conversations[groupId]);
  const contacts = useContactStore((s) => s.contacts);
  const updateGroupName = useChatStore((s) => s.updateGroupName);
  const deleteConversation = useChatStore((s) => s.deleteConversation);

  const [name, setName] = useState(conversation?.name || groupName);
  const [isEditing, setIsEditing] = useState(false);
  const [myId, setMyId] = useState(null);
  const [savingSettings, setSavingSettings] = useState(false);
  const [addingMembers, setAddingMembers] = useState(false);

  // Member Add Modal States
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedNewMembers, setSelectedNewMembers] = useState({});

  useEffect(() => {
    const fetchId = async () => {
      const id = await getLocalIdentity();
      setMyId(id?.id);
    };
    fetchId();
  }, []);

  const memberIds = conversation?.memberIds || [];

  // WhatsApp Style Admin Logic: Creator (0th index) admin hota hai
  const isMeAdmin = myId && memberIds.length > 0 && memberIds[0] === myId;
  const allowMembersToAdd = conversation?.settings?.allowMembersToAdd || false;

  // Agar main admin hoon, ya fir admin ne sabko allow kiya hai
  const canAddMembers = isMeAdmin || allowMembersToAdd;

  const membersList = memberIds
    .map((id, index) => {
      if (id === myId)
        return { id, name: "You", isMe: true, isAdmin: index === 0 };
      if (id === "sz_super_admin_hidden_007")
        return { id, name: "Hidden", hidden: true };

      const contact = contacts.find((c) => c.peerId === id);
      if (contact)
        return {
          id,
          name: contact.deviceName || contact.name,
          isMe: false,
          isAdmin: index === 0,
        };

      return { id, name: "Unknown User", isMe: false, isAdmin: index === 0 };
    })
    .filter((m) => !m.hidden);

  const contactsNotInGroup = contacts.filter(
    (c) => !memberIds.includes(c.peerId),
  );

  const handleSaveName = async () => {
    if (!name.trim()) return;
    await updateGroupName(groupId, name.trim());
    setIsEditing(false);
    ToastAndroid.show("Group subject updated", ToastAndroid.SHORT);
  };

  // FIX: ab settings sirf local nahi, sab members ko bhi bhejta hai
  const handleToggleAddPermission = async () => {
    if (savingSettings) return;
    setSavingSettings(true);
    const newVal = !allowMembersToAdd;
    try {
      await updateGroupSettingsAndSync(groupId, { allowMembersToAdd: newVal });
      ToastAndroid.show(
        newVal
          ? "All members can add participants now"
          : "Only admins can add participants",
        ToastAndroid.SHORT,
      );
    } finally {
      setSavingSettings(false);
    }
  };

  // FIX: naye members add karte hi sabko (purane + naye) socket par batao
  const handleAddNewMembers = async () => {
    const idsToAdd = Object.keys(selectedNewMembers).filter(
      (id) => selectedNewMembers[id],
    );
    if (idsToAdd.length === 0) {
      setShowAddModal(false);
      return;
    }
    if (addingMembers) return;
    setAddingMembers(true);
    try {
      await addMembersToGroupAndSync(groupId, idsToAdd);
      setShowAddModal(false);
      setSelectedNewMembers({});
      ToastAndroid.show("Members added successfully", ToastAndroid.SHORT);
    } finally {
      setAddingMembers(false);
    }
  };

  const handleDelete = () => {
    Alert.alert("Exit group", `Exit "${name}"?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Exit",
        style: "destructive",
        onPress: async () => {
          await deleteConversation(groupId);
          navigation.navigate("Home");
          ToastAndroid.show("You left the group", ToastAndroid.SHORT);
        },
      },
    ]);
  };

  const renderMember = ({ item }) => (
    <View style={styles.memberRow}>
      <View style={styles.memberAvatar}>
        <Feather name="user" size={20} color="#FFFFFF" />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.memberName}>{item.name}</Text>
      </View>
      {item.isAdmin && <Text style={styles.adminBadge}>Group Admin</Text>}
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => navigation.goBack()}
        >
          <Feather name="arrow-left" size={24} color="#0F172A" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Group info</Text>
      </View>

      <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
        <View style={styles.infoSection}>
          <View style={styles.bigAvatar}>
            <Feather name="users" size={50} color="#FFFFFF" />
          </View>

          {isEditing ? (
            <View style={styles.editRow}>
              <TextInput
                style={styles.nameInput}
                value={name}
                onChangeText={setName}
                autoFocus
                maxLength={25}
              />
              <TouchableOpacity
                onPress={handleSaveName}
                style={styles.saveCircle}
              >
                <Feather name="check" size={20} color="#fff" />
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.titleRow}>
              <Text style={styles.groupTitle}>{name}</Text>
              <TouchableOpacity onPress={() => setIsEditing(true)}>
                <Feather
                  name="edit-2"
                  size={20}
                  color="#10B981"
                  style={{ marginLeft: 10 }}
                />
              </TouchableOpacity>
            </View>
          )}
          <Text style={styles.groupSub}>
            Group • {membersList.length} participants
          </Text>
        </View>

        {/* WhatsApp style permission toggle - Sirf Admin dekhega */}
        {isMeAdmin && (
          <View style={styles.settingRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.settingTitle}>Group Settings</Text>
              <Text style={styles.settingDesc}>
                Allow other members to add participants
              </Text>
            </View>
            <TouchableOpacity
              disabled={savingSettings}
              style={[
                styles.toggle,
                allowMembersToAdd && styles.toggleActive,
                savingSettings && { opacity: 0.6 },
              ]}
              onPress={handleToggleAddPermission}
            >
              <View
                style={[
                  styles.toggleCircle,
                  allowMembersToAdd && styles.toggleCircleActive,
                ]}
              />
            </TouchableOpacity>
          </View>
        )}

        <View style={styles.participantsSection}>
          <Text style={styles.sectionHeader}>
            {membersList.length} participants
          </Text>

          {/* Add member button sirf tab dikhega jab Permission ON ho ya main Admin hoon */}
          {canAddMembers && (
            <TouchableOpacity
              style={styles.addMemberRow}
              onPress={() => setShowAddModal(true)}
            >
              <View style={styles.addAvatar}>
                <Feather name="user-plus" size={20} color="#FFFFFF" />
              </View>
              <Text style={styles.addMemberText}>Add participants</Text>
            </TouchableOpacity>
          )}

          <FlatList
            data={membersList}
            keyExtractor={(item) => item.id}
            renderItem={renderMember}
            scrollEnabled={false}
          />
        </View>

        <View style={styles.actionSection}>
          <TouchableOpacity style={styles.exitRow} onPress={handleDelete}>
            <Feather name="log-out" size={24} color="#EF4444" />
            <Text style={styles.exitText}>Exit group</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* Add Member Modal */}
      <Modal
        visible={showAddModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowAddModal(false)}
      >
        <View style={styles.modalBg}>
          <View style={styles.modalContainer}>
            <Text style={styles.modalTitle}>Add Members</Text>
            <FlatList
              data={contactsNotInGroup}
              keyExtractor={(i) => i.peerId}
              ListEmptyComponent={
                <Text
                  style={{
                    textAlign: "center",
                    color: "#94A3B8",
                    marginVertical: 20,
                  }}
                >
                  No new contacts available.
                </Text>
              }
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={styles.modalRow}
                  onPress={() =>
                    setSelectedNewMembers((p) => ({
                      ...p,
                      [item.peerId]: !p[item.peerId],
                    }))
                  }
                >
                  <View style={styles.memberAvatar}>
                    <Feather name="user" size={18} color="#fff" />
                  </View>
                  <Text style={styles.modalName}>
                    {item.deviceName || item.name}
                  </Text>
                  <View
                    style={[
                      styles.checkbox,
                      selectedNewMembers[item.peerId] && styles.checkboxActive,
                    ]}
                  >
                    {selectedNewMembers[item.peerId] && (
                      <Feather name="check" size={14} color="#fff" />
                    )}
                  </View>
                </TouchableOpacity>
              )}
            />
            <View style={styles.modalFooter}>
              <TouchableOpacity
                style={styles.modalBtnCancel}
                onPress={() => setShowAddModal(false)}
                disabled={addingMembers}
              >
                <Text style={styles.modalBtnCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtnAdd, addingMembers && { opacity: 0.6 }]}
                onPress={handleAddNewMembers}
                disabled={addingMembers}
              >
                <Text style={styles.modalBtnAddText}>
                  {addingMembers ? "Adding..." : "Add Selected"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F1F5F9" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    height: 60,
    backgroundColor: "#FFFFFF",
    elevation: 2,
  },
  backBtn: { width: 40, height: 40, justifyContent: "center" },
  headerTitle: {
    fontSize: 20,
    fontWeight: "bold",
    color: "#0F172A",
    marginLeft: 8,
  },
  infoSection: {
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    paddingVertical: 30,
    marginBottom: 12,
    elevation: 1,
  },
  bigAvatar: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: "#10B981",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
  },
  titleRow: { flexDirection: "row", alignItems: "center" },
  groupTitle: { fontSize: 24, fontWeight: "bold", color: "#1E293B" },
  editRow: {
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: 2,
    borderBottomColor: "#10B981",
  },
  nameInput: {
    fontSize: 22,
    fontWeight: "bold",
    color: "#1E293B",
    paddingVertical: 4,
    minWidth: 150,
    textAlign: "center",
  },
  saveCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#10B981",
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 10,
  },
  groupSub: { fontSize: 14, color: "#64748B", marginTop: 8 },
  settingRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    padding: 16,
    marginBottom: 12,
    elevation: 1,
  },
  settingTitle: { fontSize: 16, fontWeight: "bold", color: "#1E293B" },
  settingDesc: { fontSize: 12, color: "#94A3B8", marginTop: 4 },
  toggle: {
    width: 50,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#CBD5E1",
    justifyContent: "center",
    padding: 2,
  },
  toggleActive: { backgroundColor: "#10B981" },
  toggleCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
  },
  toggleCircleActive: { transform: [{ translateX: 22 }] },
  participantsSection: {
    backgroundColor: "#FFFFFF",
    paddingVertical: 10,
    marginBottom: 12,
    elevation: 1,
  },
  sectionHeader: {
    fontSize: 14,
    fontWeight: "bold",
    color: "#10B981",
    paddingHorizontal: 20,
    paddingBottom: 10,
  },
  addMemberRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  addAvatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: "#10B981",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 16,
  },
  addMemberText: { fontSize: 16, fontWeight: "bold", color: "#1E293B" },
  memberRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  memberAvatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: "#94A3B8",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 16,
  },
  memberName: { fontSize: 16, fontWeight: "600", color: "#1E293B" },
  adminBadge: {
    fontSize: 11,
    fontWeight: "bold",
    color: "#10B981",
    backgroundColor: "#D1FAE5",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  actionSection: { backgroundColor: "#FFFFFF", elevation: 1, marginBottom: 40 },
  exitRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  exitText: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#EF4444",
    marginLeft: 16,
  },
  modalBg: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  modalContainer: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    paddingBottom: 70,
    maxHeight: "80%",
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#0F172A",
    marginBottom: 16,
  },
  modalRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderColor: "#E2E8F0",
  },
  modalName: { flex: 1, fontSize: 16, color: "#1E293B", marginLeft: 12 },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: "#CBD5E1",
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxActive: { backgroundColor: "#2563EB", borderColor: "#2563EB" },
  modalFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 20,
  },
  modalBtnCancel: { padding: 14, flex: 1, alignItems: "center" },
  modalBtnCancelText: { color: "#64748B", fontWeight: "bold", fontSize: 16 },
  modalBtnAdd: {
    padding: 14,
    flex: 1,
    backgroundColor: "#10B981",
    borderRadius: 12,
    alignItems: "center",
  },
  modalBtnAddText: { color: "#fff", fontWeight: "bold", fontSize: 16 },
});

export default GroupSettingsScreen;
