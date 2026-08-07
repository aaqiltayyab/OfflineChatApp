import { Feather } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Linking, // NAYA: Link detect karne ke liye
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import {
  connectAndRequestFriend,
  flushOutbox,
  sendDirectMessage,
  startChatConnection,
  unfriendUser,
} from "../services/socketService";

import { getNearbyDevices } from "../services/wifiService";
import { useChatStore } from "../store/useChatStore";
import { useContactStore } from "../store/useContactStore";

const EMPTY_MESSAGES = [];
const STATUS_META = {
  online: { color: "#22C55E", label: "Online" },
  offline: { color: "#F59E0B", label: "Nearby" },
  out_of_range: { color: "#94A3B8", label: "Out of range" },
};

// NAYA: URL ko detect karke clickable banane wala function
const renderTextWithLinks = (text, isMe) => {
  if (!text) return null;
  const urlRegex = /(https?:\/\/[^\s]+)/g;
  const parts = text.split(urlRegex);

  return parts.map((part, index) => {
    if (part.match(urlRegex)) {
      return (
        <Text
          key={index}
          style={{
            // isMe bubble dark blue hota hai isliye wahan link light blue rakha hai
            color: isMe ? "#BFDBFE" : "#2563EB",
            textDecorationLine: "underline",
          }}
          onPress={() => Linking.openURL(part)}
        >
          {part}
        </Text>
      );
    }
    return <Text key={index}>{part}</Text>;
  });
};

const ChatScreen = ({ route, navigation }) => {
  const { peerId, contactName } = route.params || {};
  const [inputText, setInputText] = useState("");
  const flatListRef = useRef(null);

  const loadMessages = useChatStore((s) => s.loadMessages);
  const isLoaded = useChatStore((s) => s.isLoaded);
  const markConversationRead = useChatStore((s) => s.markConversationRead);
  const setActiveConversation = useChatStore((s) => s.setActiveConversation);

  const messages = useChatStore(
    (s) => s.conversations[peerId]?.messages || EMPTY_MESSAGES,
  );
  const contact = useContactStore((s) =>
    s.contacts.find((c) => c.peerId === peerId),
  );
  const syncPresenceFromScan = useContactStore((s) => s.syncPresenceFromScan);

  const isUnfriended = !contact;
  const statusMeta = isUnfriended
    ? STATUS_META.out_of_range
    : STATUS_META[contact?.status] || STATUS_META.out_of_range;

  useEffect(() => {
    let mounted = true;
    const init = async () => {
      if (!isLoaded) await loadMessages();
      if (!mounted) return;
      setActiveConversation(peerId);
      await markConversationRead(peerId);
      await startChatConnection();
      await flushOutbox();
    };
    init();

    const timer = setInterval(async () => {
      if (!mounted || isUnfriended) return;
      await flushOutbox();
      try {
        const nearby = await getNearbyDevices();
        if (mounted) syncPresenceFromScan(nearby);
      } catch {}
    }, 5000);

    return () => {
      mounted = false;
      clearInterval(timer);
      setActiveConversation(null);
    };
  }, [peerId, isUnfriended]);

  useEffect(() => {
    if (!peerId) return;
    markConversationRead(peerId);
  }, [peerId, messages.length]);

  const handleSend = async () => {
    const text = inputText.trim();
    if (!text || !peerId || isUnfriended) return;
    setInputText("");
    sendDirectMessage(peerId, text, contact?.deviceName || contactName);
    setTimeout(() => {
      flatListRef.current?.scrollToEnd({ animated: true });
    }, 100);
  };

  const handleOptions = () => {
    if (isUnfriended) return;
    Alert.alert(
      "Unfriend User",
      `Are you sure you want to unfriend ${contact?.deviceName || contactName}? You will not be able to send them messages.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Unfriend",
          style: "destructive",
          onPress: async () => {
            try {
              if (unfriendUser) {
                await unfriendUser(
                  peerId,
                  contact?.deviceAddress,
                  contact?.deviceName || contactName,
                );
              }
            } catch (error) {
              console.error("Failed to unfriend:", error);
            }
          },
        },
      ],
    );
  };

  const handleReAddFriend = async () => {
    const rejectedContact = useContactStore
      .getState()
      .rejectedRequests.find(
        (r) => r.toPeerId === peerId || r.fromPeerId === peerId,
      );
    const address = rejectedContact?.deviceAddress;

    if (address) {
      Alert.alert("Request Friend", `Send friend request to ${contactName}?`, [
        { text: "Cancel", style: "cancel" },
        {
          text: "Send",
          onPress: async () => {
            await connectAndRequestFriend(address);
            navigation.navigate("Home");
          },
        },
      ]);
    } else {
      Alert.alert(
        "Cannot Re-add",
        "Device address not found. Please scan and add them from Discover tab.",
      );
    }
  };

  const renderMessage = ({ item }) => {
    const isMe = item.sender === "me";
    return (
      <View
        style={[
          styles.messageRow,
          isMe ? styles.messageRowMe : styles.messageRowOther,
        ]}
      >
        {!isMe && (
          <View style={styles.smallAvatar}>
            <Feather name="user" size={13} color="#64748B" />
          </View>
        )}
        <View
          style={[styles.bubble, isMe ? styles.myBubble : styles.otherBubble]}
        >
          <Text
            style={[
              styles.messageText,
              isMe ? styles.myText : styles.otherText,
            ]}
          >
            {/* NAYA: Yahan helper function add kiya hai */}
            {renderTextWithLinks(item.text, isMe)}
          </Text>
          <View style={styles.messageMeta}>
            <Text
              style={[styles.timeText, isMe ? styles.myTime : styles.otherTime]}
            >
              {item.time}
            </Text>
            {isMe && (
              <Feather
                name={item.status === "pending" ? "clock" : "check"}
                size={11}
                color={item.status === "pending" ? "#DBEAFE" : "#BFDBFE"}
                style={{ marginLeft: 4 }}
              />
            )}
          </View>
        </View>
      </View>
    );
  };

  const EmptyChat = () => (
    <View style={styles.emptyContainer}>
      <View style={styles.emptyIcon}>
        <Feather name="lock" size={28} color="#2563EB" />
      </View>
      <Text style={styles.emptyTitle}>Secure Chat</Text>
      <Text style={styles.emptySubtitle}>
        Your messages are stored locally and synced when your friend is online.
      </Text>
    </View>
  );

  return (
    <SafeAreaView
      style={styles.safeArea}
      edges={["top", "left", "right", "bottom"]}
    >
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 20}
      >
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => navigation.goBack()}
          >
            <Feather name="arrow-left" size={22} color="#0F172A" />
          </TouchableOpacity>
          <TouchableOpacity style={styles.headerAvatar} onPress={handleOptions}>
            <Feather
              name="user"
              size={19}
              color={isUnfriended ? "#94A3B8" : "#2563EB"}
            />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.headerInfo}
            onPress={handleOptions}
            disabled={isUnfriended}
          >
            <Text style={styles.headerTitle} numberOfLines={1}>
              {contact?.deviceName || contactName || "Chat"}
            </Text>
            <View style={styles.headerStatus}>
              <View
                style={[
                  styles.statusDot,
                  {
                    backgroundColor: isUnfriended
                      ? "#EF4444"
                      : statusMeta.color,
                  },
                ]}
              />
              <Text style={styles.headerStatusText}>
                {isUnfriended ? "Unfriended" : statusMeta.label}
              </Text>
            </View>
          </TouchableOpacity>
          {!isUnfriended && (
            <TouchableOpacity
              style={styles.headerOptions}
              onPress={handleOptions}
            >
              <Feather name="more-vertical" size={20} color="#64748B" />
            </TouchableOpacity>
          )}
        </View>

        {isUnfriended && (
          <View style={styles.unfriendedBanner}>
            <Feather
              name="info"
              size={14}
              color="#B45309"
              style={{ marginRight: 6 }}
            />
            <Text style={styles.unfriendedBannerText}>
              You are no longer friends with this user.
            </Text>
          </View>
        )}

        <FlatList
          ref={flatListRef}
          data={messages}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderMessage}
          ListEmptyComponent={EmptyChat}
          contentContainerStyle={[
            styles.chatArea,
            !messages.length && styles.emptyList,
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={
            Platform.OS === "ios" ? "interactive" : "on-drag"
          }
          removeClippedSubviews={false}
        />

        {isUnfriended ? (
          <View style={styles.unfriendedActionArea}>
            <TouchableOpacity
              style={styles.reAddBtn}
              onPress={handleReAddFriend}
            >
              <Feather
                name="user-plus"
                size={16}
                color="#FFFFFF"
                style={{ marginRight: 8 }}
              />
              <Text style={{ color: "#fff", fontWeight: "bold" }}>
                Send Request to Re-add
              </Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            {contact?.status !== "online" && (
              <View style={styles.offlineBar}>
                <Feather
                  name={contact?.status === "offline" ? "wifi" : "wifi-off"}
                  size={14}
                  color="#64748B"
                />
                <Text style={styles.offlineText}>
                  {contact?.status === "offline"
                    ? "In WiFi range but not connected — trying automatically"
                    : "Out of range — messages will send once they're back nearby"}
                </Text>
              </View>
            )}
            <View style={styles.inputArea}>
              <View style={styles.inputContainer}>
                <TextInput
                  style={styles.input}
                  value={inputText}
                  onChangeText={setInputText}
                  placeholder={
                    contact?.status === "online"
                      ? "Write a message..."
                      : "In range / offline..."
                  }
                  placeholderTextColor="#94A3B8"
                  multiline
                  maxLength={2000}
                  textAlignVertical="center"
                />
              </View>
              <TouchableOpacity
                activeOpacity={0.8}
                style={[
                  styles.sendButton,
                  !inputText.trim() && styles.sendDisabled,
                ]}
                onPress={handleSend}
                disabled={!inputText.trim()}
              >
                <Feather name="send" size={18} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          </>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#F8FAFC" },
  container: { flex: 1, backgroundColor: "#F8FAFC" },
  header: {
    minHeight: 67,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  headerAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#EFF6FF",
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 2,
  },
  headerInfo: { flex: 1, marginLeft: 10 },
  headerTitle: { fontSize: 16, fontWeight: "800", color: "#0F172A" },
  headerStatus: { flexDirection: "row", alignItems: "center", marginTop: 3 },
  statusDot: { width: 7, height: 7, borderRadius: 4, marginRight: 5 },
  headerStatusText: { fontSize: 11, color: "#64748B" },
  headerOptions: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  unfriendedBanner: {
    backgroundColor: "#FEF3C7",
    padding: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  unfriendedBannerText: { color: "#B45309", fontSize: 12, fontWeight: "bold" },
  unfriendedActionArea: {
    padding: 16,
    backgroundColor: "#fff",
    borderTopWidth: 1,
    borderColor: "#E2E8F0",
    alignItems: "center",
  },
  reAddBtn: {
    backgroundColor: "#2563EB",
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 25,
    flexDirection: "row",
    alignItems: "center",
  },
  chatArea: { paddingHorizontal: 14, paddingTop: 16, paddingBottom: 18 },
  emptyList: { flexGrow: 1 },
  messageRow: {
    width: "100%",
    flexDirection: "row",
    alignItems: "flex-end",
    marginBottom: 8,
  },
  messageRowMe: { justifyContent: "flex-end" },
  messageRowOther: { justifyContent: "flex-start" },
  smallAvatar: {
    width: 25,
    height: 25,
    borderRadius: 13,
    backgroundColor: "#E2E8F0",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 6,
    marginBottom: 2,
  },
  bubble: {
    maxWidth: "79%",
    paddingHorizontal: 13,
    paddingTop: 9,
    paddingBottom: 7,
    borderRadius: 17,
  },
  myBubble: { backgroundColor: "#2563EB", borderBottomRightRadius: 4 },
  otherBubble: {
    backgroundColor: "#FFFFFF",
    borderBottomLeftRadius: 4,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  messageText: { fontSize: 15, lineHeight: 21 },
  myText: { color: "#FFFFFF" },
  otherText: { color: "#1E293B" },
  messageMeta: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    marginTop: 2,
  },
  timeText: { fontSize: 9 },
  myTime: { color: "#DBEAFE" },
  otherTime: { color: "#94A3B8" },
  emptyContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 45,
  },
  emptyIcon: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: "#DBEAFE",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 13,
  },
  emptyTitle: { fontSize: 18, fontWeight: "800", color: "#1E293B" },
  emptySubtitle: {
    textAlign: "center",
    color: "#94A3B8",
    fontSize: 12,
    lineHeight: 18,
    marginTop: 5,
  },
  offlineBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F1F5F9",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0",
  },
  offlineText: { flex: 1, fontSize: 11, color: "#64748B", marginLeft: 7 },
  inputArea: {
    flexDirection: "row",
    alignItems: "flex-end",
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 10,
    paddingTop: 9,
    paddingBottom: Platform.OS === "ios" ? 9 : 8,
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0",
  },
  inputContainer: {
    flex: 1,
    minHeight: 44,
    maxHeight: 120,
    backgroundColor: "#F1F5F9",
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  input: {
    minHeight: 40,
    maxHeight: 105,
    fontSize: 15,
    color: "#1E293B",
    paddingTop: Platform.OS === "ios" ? 9 : 6,
    paddingBottom: Platform.OS === "ios" ? 9 : 6,
  },
  sendButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#2563EB",
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 8,
  },
  sendDisabled: { backgroundColor: "#CBD5E1" },
});

export default ChatScreen;
