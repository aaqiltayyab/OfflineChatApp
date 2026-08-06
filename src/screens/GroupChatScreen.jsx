import { Feather } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import {
  FlatList,
  KeyboardAvoidingView,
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

// Same fix as ChatScreen.jsx — never return a fresh `[]` from a
// zustand selector, it causes an infinite render loop.
const EMPTY_MESSAGES = [];

const GroupChatScreen = ({ route, navigation }) => {
  const { groupId, groupName } = route.params || {};

  const [inputText, setInputText] = useState("");
  const flatListRef = useRef(null);

  const messages = useChatStore(
    (s) => s.conversations[groupId]?.messages || EMPTY_MESSAGES,
  );
  const memberCount = useChatStore(
    (s) => s.conversations[groupId]?.memberIds?.length || 0,
  );

  useEffect(() => {
    const timer = setInterval(async () => {
      await startChatConnection();
      await flushOutbox();
    }, 5000);

    return () => clearInterval(timer);
  }, []);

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
            {item.text}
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
            <Feather name="arrow-left" size={21} color="#0F172A" />
          </TouchableOpacity>

          <View style={styles.headerAvatar}>
            <Feather name="users" size={19} color="#2563EB" />
          </View>

          <View style={styles.headerInfo}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {groupName || "Group"}
            </Text>
            <Text style={styles.headerStatusText}>{memberCount} members</Text>
          </View>
        </View>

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
              placeholder="Message the group..."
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
            <Feather name="send" size={18} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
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
  headerStatusText: { fontSize: 11, color: "#64748B", marginTop: 3 },

  chatArea: { paddingHorizontal: 14, paddingTop: 16, paddingBottom: 18 },

  messageRow: { width: "100%", flexDirection: "row", marginBottom: 8 },
  messageRowMe: { justifyContent: "flex-end" },
  messageRowOther: { justifyContent: "flex-start" },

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

  senderName: {
    fontSize: 11,
    fontWeight: "700",
    color: "#2563EB",
    marginBottom: 2,
  },
  messageText: { fontSize: 15, lineHeight: 21 },
  myText: { color: "#FFFFFF" },
  otherText: { color: "#1E293B" },

  timeText: { fontSize: 9, marginTop: 3, textAlign: "right" },
  myTime: { color: "#DBEAFE" },
  otherTime: { color: "#94A3B8" },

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
  input: { minHeight: 40, maxHeight: 105, fontSize: 15, color: "#1E293B" },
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

export default GroupChatScreen;
