// ChatScreen.js
import { Feather } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Linking,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  ToastAndroid,
  TouchableOpacity,
  View,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

import {
  connectAndRequestFriend,
  flushOutbox,
  sendDirectMessageSmart,
  sendPublicRoomMessage,
  startChatConnection,
  unfriendUser,
} from "../services/socketService";

import { getCurrentLocationForSOS } from "../services/locationService";
import { getNearbyDevices } from "../services/wifiService";
import { useChatStore } from "../store/useChatStore";
import { useContactStore } from "../store/useContactStore";

const EMPTY_MESSAGES = [];
const STATUS_META = {
  online: { color: "#22C55E", label: "Online" },
  offline: { color: "#F59E0B", label: "Nearby" },
  out_of_range: { color: "#64748B", label: "Out of range" },
  public: { color: "#F59E0B", label: "Public Room" },
};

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
            color: isMe ? "#BFDBFE" : "#38BDF8",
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
  const [sharingLocation, setSharingLocation] = useState(false);
  const flatListRef = useRef(null);
  const insets = useSafeAreaInsets();

  const loadMessages = useChatStore((s) => s.loadMessages);
  const isLoaded = useChatStore((s) => s.isLoaded);
  const markConversationRead = useChatStore((s) => s.markConversationRead);
  const setActiveConversation = useChatStore((s) => s.setActiveConversation);

  const conversation = useChatStore((s) => s.conversations[peerId]);
  const messages = conversation?.messages || EMPTY_MESSAGES;
  const isPublicRoom = conversation?.type === "public";
  const roomDisplayName = conversation?.name || contactName || "Public Room";

  const contact = useContactStore((s) =>
    s.contacts.find((c) => c.peerId === peerId),
  );
  const syncPresenceFromScan = useContactStore((s) => s.syncPresenceFromScan);

  const isUnfriended = !isPublicRoom && !contact;
  const statusMeta = isPublicRoom
    ? STATUS_META.public
    : isUnfriended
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
      } catch (error) {}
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
    if (isPublicRoom) {
      await sendPublicRoomMessage(peerId, roomDisplayName, text);
    } else {
      sendDirectMessageSmart(peerId, text, contact?.deviceName || contactName);
    }
    setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 100);
  };

  const handleShareLocation = async () => {
    if (sharingLocation) return;
    setSharingLocation(true);
    try {
      const locationData = await getCurrentLocationForSOS();
      if (!locationData?.locationAvailable) {
        ToastAndroid.show("Location not available", ToastAndroid.SHORT);
        return;
      }
      const text = `📍 My Location: https://www.google.com/maps?q=${locationData.latitude},${locationData.longitude}`;
      if (isPublicRoom) {
        await sendPublicRoomMessage(peerId, roomDisplayName, text);
      } else {
        sendDirectMessageSmart(
          peerId,
          text,
          contact?.deviceName || contactName,
        );
      }
      setTimeout(
        () => flatListRef.current?.scrollToEnd({ animated: true }),
        100,
      );
    } catch (error) {
      ToastAndroid.show("Failed to share location", ToastAndroid.SHORT);
    } finally {
      setSharingLocation(false);
    }
  };

  const handleOptions = () => {
    if (isUnfriended || isPublicRoom) return;
    Alert.alert(
      "Unfriend User",
      `Are you sure you want to unfriend ${contact?.deviceName || contactName}?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Unfriend",
          style: "destructive",
          onPress: async () => {
            try {
              await unfriendUser(
                peerId,
                contact?.deviceAddress,
                contact?.deviceName || contactName,
              );
            } catch (error) {}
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
            <Feather name="user" size={13} color="#94A3B8" />
          </View>
        )}
        <View
          style={[styles.bubble, isMe ? styles.myBubble : styles.otherBubble]}
        >
          {!isMe && isPublicRoom && item.senderName && (
            <Text style={styles.senderNameTag}>{item.senderName}</Text>
          )}
          <Text
            style={[
              styles.messageText,
              isMe ? styles.myText : styles.otherText,
            ]}
          >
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
                color={item.status === "pending" ? "#93C5FD" : "#93C5FD"}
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
        <Feather
          name={isPublicRoom ? "radio" : "lock"}
          size={28}
          color="#38BDF8"
        />
      </View>
      <Text style={styles.emptyTitle}>
        {isPublicRoom ? roomDisplayName : "Secure Mesh Chat"}
      </Text>
      <Text style={styles.emptySubtitle}>
        {isPublicRoom
          ? "Anyone nearby in this area can join and chat here."
          : "Your messages are stored locally and synced when your friend is online."}
      </Text>
    </View>
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={Platform.OS === "ios" ? insets.top : 0}
      >
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => navigation.goBack()}
          >
            <Feather name="arrow-left" size={22} color="#F8FAFC" />
          </TouchableOpacity>
          <TouchableOpacity style={styles.headerAvatar} onPress={handleOptions}>
            <Feather
              name={isPublicRoom ? "radio" : "user"}
              size={19}
              color={isUnfriended ? "#64748B" : "#38BDF8"}
            />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.headerInfo}
            onPress={handleOptions}
            disabled={isUnfriended || isPublicRoom}
          >
            <Text style={styles.headerTitle} numberOfLines={1}>
              {isPublicRoom
                ? roomDisplayName
                : contact?.deviceName || contactName || "Chat"}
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
            {!isPublicRoom &&
              contact?.status !== "online" &&
              contact?.lastLocation?.latitude && (
                <TouchableOpacity
                  style={styles.lastLocationPill}
                  onPress={() =>
                    Linking.openURL(
                      `https://www.google.com/maps?q=${contact.lastLocation.latitude},${contact.lastLocation.longitude}`,
                    )
                  }
                >
                  <Feather name="map-pin" size={10} color="#38BDF8" />
                  <Text style={styles.lastLocationText}>
                    Last seen near this location
                  </Text>
                </TouchableOpacity>
              )}
          </TouchableOpacity>
          {!isUnfriended && !isPublicRoom && (
            <TouchableOpacity
              style={styles.headerOptions}
              onPress={handleOptions}
            >
              <Feather name="more-vertical" size={20} color="#94A3B8" />
            </TouchableOpacity>
          )}
        </View>

        {isUnfriended && (
          <View style={styles.unfriendedBanner}>
            <Feather
              name="info"
              size={14}
              color="#FBBF24"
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
          <View
            style={[
              styles.unfriendedActionArea,
              { paddingBottom: Math.max(insets.bottom, 16) },
            ]}
          >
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
            {!isPublicRoom && contact?.status !== "online" && (
              <View style={styles.offlineBar}>
                <Feather
                  name={contact?.status === "offline" ? "wifi" : "wifi-off"}
                  size={14}
                  color="#94A3B8"
                />
                <Text style={styles.offlineText}>
                  {contact?.status === "offline"
                    ? "In range but not connected — trying automatically"
                    : "Out of range — will send once they're back nearby"}
                </Text>
              </View>
            )}
            <View
              style={[
                styles.inputArea,
                { paddingBottom: Math.max(insets.bottom, 10) },
              ]}
            >
              <View style={styles.inputContainer}>
                <TextInput
                  style={styles.input}
                  value={inputText}
                  onChangeText={setInputText}
                  placeholder={
                    isPublicRoom
                      ? "Message this area..."
                      : contact?.status === "online"
                        ? "Write a message..."
                        : "In range / offline..."
                  }
                  placeholderTextColor="#64748B"
                  multiline
                  maxLength={2000}
                  textAlignVertical="center"
                />
                <TouchableOpacity
                  style={styles.locationInlineBtn}
                  onPress={handleShareLocation}
                  disabled={sharingLocation}
                >
                  <Feather
                    name="map-pin"
                    size={19}
                    color={sharingLocation ? "#334155" : "#38BDF8"}
                  />
                </TouchableOpacity>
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
  safeArea: { flex: 1, backgroundColor: "#0B1120" },
  container: { flex: 1, backgroundColor: "#0B1120" },
  header: {
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#111827",
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#1E293B",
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
    backgroundColor: "#1E293B",
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 2,
  },
  headerInfo: { flex: 1, marginLeft: 10 },
  headerTitle: { fontSize: 16, fontWeight: "800", color: "#F8FAFC" },
  headerStatus: { flexDirection: "row", alignItems: "center", marginTop: 3 },
  statusDot: { width: 7, height: 7, borderRadius: 4, marginRight: 5 },
  headerStatusText: { fontSize: 11, color: "#94A3B8" },
  lastLocationPill: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 4,
  },
  lastLocationText: {
    fontSize: 10,
    color: "#38BDF8",
    marginLeft: 4,
    textDecorationLine: "underline",
  },
  headerOptions: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  unfriendedBanner: {
    backgroundColor: "#1E1B0F",
    padding: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  unfriendedBannerText: { color: "#FBBF24", fontSize: 12, fontWeight: "bold" },
  unfriendedActionArea: {
    padding: 16,
    backgroundColor: "#111827",
    borderTopWidth: 1,
    borderColor: "#1E293B",
    alignItems: "center",
  },
  reAddBtn: {
    backgroundColor: "#3B82F6",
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
    backgroundColor: "#1E293B",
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
    backgroundColor: "#1E293B",
    borderBottomLeftRadius: 4,
    borderWidth: 1,
    borderColor: "#334155",
  },
  senderNameTag: {
    fontSize: 11,
    fontWeight: "bold",
    color: "#F59E0B",
    marginBottom: 3,
  },
  messageText: { fontSize: 15, lineHeight: 21 },
  myText: { color: "#FFFFFF" },
  otherText: { color: "#E2E8F0" },
  messageMeta: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    marginTop: 2,
  },
  timeText: { fontSize: 9 },
  myTime: { color: "#DBEAFE" },
  otherTime: { color: "#64748B" },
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
    backgroundColor: "#1E293B",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 13,
  },
  emptyTitle: { fontSize: 18, fontWeight: "800", color: "#F8FAFC" },
  emptySubtitle: {
    textAlign: "center",
    color: "#64748B",
    fontSize: 12,
    lineHeight: 18,
    marginTop: 5,
  },
  offlineBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#111827",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: "#1E293B",
  },
  offlineText: { flex: 1, fontSize: 11, color: "#94A3B8", marginLeft: 7 },
  inputArea: {
    flexDirection: "row",
    alignItems: "flex-end",
    backgroundColor: "#111827",
    paddingHorizontal: 10,
    paddingTop: 9,
    borderTopWidth: 1,
    borderTopColor: "#1E293B",
  },
  inputContainer: {
    flex: 1,
    minHeight: 44,
    maxHeight: 120,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#1E293B",
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "#334155",
    paddingLeft: 14,
    paddingRight: 4,
  },
  input: {
    flex: 1,
    minHeight: 40,
    maxHeight: 105,
    fontSize: 15,
    color: "#F8FAFC",
    paddingTop: Platform.OS === "ios" ? 9 : 6,
    paddingBottom: Platform.OS === "ios" ? 9 : 6,
  },
  locationInlineBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 2,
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
  sendDisabled: { backgroundColor: "#334155" },
});

export default ChatScreen;
