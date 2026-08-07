import { Feather } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import {
  FlatList,
  KeyboardAvoidingView,
  Linking, // NAYA: Link open karne ke liye
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import {
  flushOutbox,
  sendGroupMessage,
  startChatConnection,
} from "../services/socketService";
import { useChatStore } from "../store/useChatStore";

const EMPTY_MESSAGES = [];

// NAYA: URL ko detect karke clickable link banane wala function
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
            color: "#2563EB", // Blue color for links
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
  const flatListRef = useRef(null);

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
            {/* NAYA: Yahan humne helper function use kiya hai */}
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
    <SafeAreaView style={styles.safeArea} edges={["top", "bottom"]}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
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
            <Feather name="arrow-left" size={24} color="#0F172A" />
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
            <Feather name="more-vertical" size={24} color="#0F172A" />
          </View>
        </TouchableOpacity>

        <FlatList
          ref={flatListRef}
          data={messages}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderMessage}
          contentContainerStyle={styles.chatArea}
          showsVerticalScrollIndicator={false}
        />

        <View style={styles.inputArea}>
          <View style={styles.inputContainer}>
            <TextInput
              style={styles.input}
              value={inputText}
              onChangeText={setInputText}
              placeholder="Message..."
              placeholderTextColor="#94A3B8"
              multiline
              maxLength={2000}
            />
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
  safeArea: { flex: 1, backgroundColor: "#E2E8F0" },
  container: { flex: 1, backgroundColor: "#F1F5F9" },
  header: {
    minHeight: 65,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
    elevation: 2,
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
  headerTitle: { fontSize: 18, fontWeight: "bold", color: "#0F172A" },
  headerStatusText: { fontSize: 13, color: "#64748B", marginTop: 2 },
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
    elevation: 1,
  },
  myBubble: { backgroundColor: "#DCF8C6", borderTopRightRadius: 4 },
  otherBubble: { backgroundColor: "#FFFFFF", borderTopLeftRadius: 4 },
  senderName: {
    fontSize: 12,
    fontWeight: "bold",
    color: "#2563EB",
    marginBottom: 4,
  },
  messageText: { fontSize: 15, lineHeight: 22 },
  myText: { color: "#1E293B" },
  otherText: { color: "#1E293B" },
  timeText: { fontSize: 10, marginTop: 4, textAlign: "right" },
  myTime: { color: "#64748B" },
  otherTime: { color: "#94A3B8" },
  inputArea: {
    flexDirection: "row",
    alignItems: "flex-end",
    backgroundColor: "#F0F0F0",
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  inputContainer: {
    flex: 1,
    minHeight: 46,
    maxHeight: 120,
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    paddingHorizontal: 16,
    justifyContent: "center",
    marginRight: 8,
    elevation: 1,
  },
  input: {
    minHeight: 40,
    maxHeight: 105,
    fontSize: 16,
    color: "#1E293B",
    paddingVertical: 10,
  },
  sendButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#10B981",
    alignItems: "center",
    justifyContent: "center",
    elevation: 2,
  },
  sendDisabled: { backgroundColor: "#94A3B8", elevation: 0 },
});

export default GroupChatScreen;
