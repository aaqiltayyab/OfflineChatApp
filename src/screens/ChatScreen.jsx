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
import {
  closeConnection,
  sendMessage,
  startChatConnection,
} from "../services/socketService";
import { useChatStore } from "../store/useChatStore";

const ChatScreen = () => {
  const [inputText, setInputText] = useState("");
  const messages = useChatStore((state) => state.messages);
  const flatListRef = useRef();

  useEffect(() => {
    startChatConnection();
    return () => {
      closeConnection();
    };
  }, []);

  const handleSend = () => {
    if (inputText.trim().length > 0) {
      sendMessage(inputText);
      setInputText("");
    }
  };

  const renderMessage = ({ item }) => {
    const isMe = item.sender === "me";
    return (
      <View
        style={[
          styles.messageWrapper,
          isMe ? styles.wrapperMe : styles.wrapperOther,
        ]}
      >
        {!isMe && (
          <View style={styles.avatarOther}>
            <Feather name="user" size={16} color="#64748B" />
          </View>
        )}
        <View style={[styles.bubble, isMe ? styles.myMsg : styles.otherMsg]}>
          <Text style={[styles.msgText, { color: isMe ? "#fff" : "#1E293B" }]}>
            {item.text}
          </Text>
        </View>
      </View>
    );
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={Platform.OS === "ios" ? 90 : 0}
    >
      <FlatList
        ref={flatListRef}
        data={messages}
        keyExtractor={(item) => item.id}
        renderItem={renderMessage}
        contentContainerStyle={styles.chatArea}
        showsVerticalScrollIndicator={false}
        onContentSizeChange={() =>
          flatListRef.current?.scrollToEnd({ animated: true })
        }
        onLayout={() => flatListRef.current?.scrollToEnd({ animated: true })}
      />

      <View style={styles.inputArea}>
        <View style={styles.inputContainer}>
          <TextInput
            style={styles.input}
            placeholder="Type a secure message..."
            placeholderTextColor="#94A3B8"
            value={inputText}
            onChangeText={setInputText}
            multiline
          />
        </View>
        <TouchableOpacity
          style={[
            styles.sendBtn,
            inputText.trim().length === 0 && styles.sendBtnDisabled,
          ]}
          onPress={handleSend}
          disabled={inputText.trim().length === 0}
        >
          <Feather
            name="send"
            size={20}
            color="#fff"
            style={{ marginLeft: -2 }}
          />
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F1F5F9" },
  chatArea: { padding: 16, paddingBottom: 20 },

  messageWrapper: {
    flexDirection: "row",
    alignItems: "flex-end",
    marginVertical: 6,
  },
  wrapperMe: { justifyContent: "flex-end" },
  wrapperOther: { justifyContent: "flex-start" },

  avatarOther: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#E2E8F0",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 8,
  },

  bubble: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    maxWidth: "75%",
    elevation: 1,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
  },
  myMsg: {
    backgroundColor: "#2563EB",
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    borderBottomLeftRadius: 18,
    borderBottomRightRadius: 4,
  },
  otherMsg: {
    backgroundColor: "#ffffff",
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    borderBottomRightRadius: 18,
    borderBottomLeftRadius: 4,
  },
  msgText: { fontSize: 15, lineHeight: 22 },

  inputArea: {
    flexDirection: "row",
    alignItems: "flex-end",
    padding: 12,
    backgroundColor: "#fff",
    borderTopWidth: 1,
    borderColor: "#E2E8F0",
  },
  inputContainer: {
    flex: 1,
    backgroundColor: "#F1F5F9",
    borderRadius: 24,
    paddingHorizontal: 16,
    minHeight: 48,
    maxHeight: 120,
    justifyContent: "center",
  },
  input: { fontSize: 16, color: "#1E293B", paddingVertical: 12 },

  sendBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#2563EB",
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 12,
    elevation: 2,
  },
  sendBtnDisabled: { backgroundColor: "#94A3B8", elevation: 0 },
});

export default ChatScreen;
