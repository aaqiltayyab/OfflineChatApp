// GroupChatScreen.js
import { Feather } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import {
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

import { getCurrentLocationForSOS } from "../services/locationService";
import {
  flushOutbox,
  sendGroupMessage,
  startChatConnection,
} from "../services/socketService";
import { useChatStore } from "../store/useChatStore";

const EMPTY_MESSAGES = [];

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

const GroupChatScreen = ({ route, navigation }) => {
  const { groupId, groupName } = route.params || {};
  const [inputText, setInputText] = useState("");
  const [sharingLocation, setSharingLocation] = useState(false);
  const flatListRef = useRef(null);
  const insets = useSafeAreaInsets();

  const conversation = useChatStore((s) => s.conversations[groupId]);
  const messages = conversation?.messages || EMPTY_MESSAGES;
  const memberCount = conversation?.memberIds?.length || 0;
  const liveGroupName = conversation?.name || groupName || "Group";

  const setActiveConversation = useChatStore((s) => s.setActiveConversation);
  const markConversationRead = useChatStore((s) => s.markConversationRead);

  useEffect(() => {
    let mounted = true;
    const init = async () => {
      if (!groupId || !mounted) return;
      setActiveConversation(groupId);
      await markConversationRead(groupId);
    };
    init();

    const timer = setInterval(async () => {
      if (!mounted) return;
      await startChatConnection();
      await flushOutbox();
    }, 5000);

    return () => {
      mounted = false;
      clearInterval(timer);
      setActiveConversation(null);
    };
  }, [groupId]);

  useEffect(() => {
    if (!groupId) return;
    markConversationRead(groupId);
  }, [groupId, messages.length]);

  useEffect(() => {
    if (!messages.length) return;
    const timer = setTimeout(
      () => flatListRef.current?.scrollToEnd({ animated: true }),
      100,
    );
    return () => clearTimeout(timer);
  }, [messages.length]);

  const handleSend = async () => {
    const text = inputText.trim();
    if (!text) return;
    setInputText("");
    await sendGroupMessage(groupId, text);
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
      await sendGroupMessage(groupId, text);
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

  const renderMessage = ({ item }) => {
    const isMe = item.sender === "me";
    return (
      <View
        style={[
          styles.messageRow,
          isMe ? styles.messageRowMe : styles.messageRowOther,
        ]}
      >
        <View
          style={[styles.bubble, isMe ? styles.myBubble : styles.otherBubble]}
        >
          {!isMe && item.senderName && (
            <Text style={styles.senderName}>{item.senderName}</Text>
          )}
          <Text
            style={[
              styles.messageText,
              isMe ? styles.myText : styles.otherText,
            ]}
          >
            {renderTextWithLinks(item.text, isMe)}
          </Text>
          <Text
            style={[styles.timeText, isMe ? styles.myTime : styles.otherTime]}
          >
            {item.time}
          </Text>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={Platform.OS === "ios" ? insets.top : 0}
      >
        <TouchableOpacity
          style={styles.header}
          activeOpacity={0.7}
          onPress={() =>
            navigation.navigate("GroupSettings", {
              groupId,
              groupName: liveGroupName,
            })
          }
        >
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => navigation.goBack()}
          >
            <Feather name="arrow-left" size={24} color="#F8FAFC" />
          </TouchableOpacity>
          <View style={styles.headerAvatar}>
            <Feather name="users" size={20} color="#FFFFFF" />
          </View>
          <View style={styles.headerInfo}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {liveGroupName}
            </Text>
            <Text style={styles.headerStatusText}>
              {memberCount} participants
            </Text>
          </View>
          <View style={styles.settingsIcon}>
            <Feather name="more-vertical" size={24} color="#94A3B8" />
          </View>
        </TouchableOpacity>

        <FlatList
          ref={flatListRef}
          data={messages}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderMessage}
          contentContainerStyle={styles.chatArea}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={
            Platform.OS === "ios" ? "interactive" : "on-drag"
          }
          removeClippedSubviews={false}
        />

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
              placeholder="Message..."
              placeholderTextColor="#64748B"
              multiline
              maxLength={2000}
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
            style={[
              styles.sendButton,
              !inputText.trim() && styles.sendDisabled,
            ]}
            onPress={handleSend}
            disabled={!inputText.trim()}
          >
            <Feather name="send" size={20} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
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
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#1E293B",
  },
  backButton: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  headerAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#10B981",
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 4,
    marginRight: 12,
  },
  headerInfo: { flex: 1, justifyContent: "center" },
  headerTitle: { fontSize: 18, fontWeight: "bold", color: "#F8FAFC" },
  headerStatusText: { fontSize: 13, color: "#94A3B8", marginTop: 2 },
  settingsIcon: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  chatArea: { paddingHorizontal: 14, paddingTop: 16, paddingBottom: 18 },
  messageRow: { width: "100%", flexDirection: "row", marginBottom: 8 },
  messageRowMe: { justifyContent: "flex-end" },
  messageRowOther: { justifyContent: "flex-start" },
  bubble: {
    maxWidth: "80%",
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 6,
    borderRadius: 16,
  },
  myBubble: { backgroundColor: "#2563EB", borderTopRightRadius: 4 },
  otherBubble: {
    backgroundColor: "#1E293B",
    borderTopLeftRadius: 4,
    borderWidth: 1,
    borderColor: "#334155",
  },
  senderName: {
    fontSize: 12,
    fontWeight: "bold",
    color: "#38BDF8",
    marginBottom: 4,
  },
  messageText: { fontSize: 15, lineHeight: 22 },
  myText: { color: "#FFFFFF" },
  otherText: { color: "#E2E8F0" },
  timeText: { fontSize: 10, marginTop: 4, textAlign: "right" },
  myTime: { color: "#DBEAFE" },
  otherTime: { color: "#64748B" },
  inputArea: {
    flexDirection: "row",
    alignItems: "flex-end",
    backgroundColor: "#111827",
    paddingHorizontal: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: "#1E293B",
  },
  inputContainer: {
    flex: 1,
    minHeight: 46,
    maxHeight: 120,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#1E293B",
    borderRadius: 24,
    paddingLeft: 16,
    paddingRight: 6,
    marginRight: 8,
    borderWidth: 1,
    borderColor: "#334155",
  },
  input: {
    flex: 1,
    minHeight: 40,
    maxHeight: 105,
    fontSize: 16,
    color: "#F8FAFC",
    paddingVertical: 10,
  },
  locationInlineBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 2,
  },
  sendButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#10B981",
    alignItems: "center",
    justifyContent: "center",
  },
  sendDisabled: { backgroundColor: "#334155" },
});

export default GroupChatScreen;
