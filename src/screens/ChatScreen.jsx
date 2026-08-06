import { useEffect, useState } from "react";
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
      <View style={[styles.bubble, isMe ? styles.myMsg : styles.otherMsg]}>
        <Text style={{ color: isMe ? "#fff" : "#000" }}>{item.text}</Text>
      </View>
    );
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <FlatList
        data={messages}
        keyExtractor={(item) => item.id}
        renderItem={renderMessage}
        contentContainerStyle={{ padding: 10 }}
      />
      <View style={styles.inputContainer}>
        <TextInput
          style={styles.input}
          placeholder="Type message..."
          value={inputText}
          onChangeText={setInputText}
        />
        <TouchableOpacity style={styles.sendBtn} onPress={handleSend}>
          <Text style={{ color: "#fff", fontWeight: "bold" }}>Send</Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#e5ddd5" },
  bubble: { padding: 12, borderRadius: 10, marginVertical: 5, maxWidth: "80%" },
  myMsg: { alignSelf: "flex-end", backgroundColor: "#005c4b" },
  otherMsg: { alignSelf: "flex-start", backgroundColor: "#fff" },
  inputContainer: {
    flexDirection: "row",
    padding: 10,
    backgroundColor: "#fff",
  },
  input: {
    flex: 1,
    backgroundColor: "#f0f0f0",
    borderRadius: 20,
    paddingHorizontal: 15,
    height: 45,
  },
  sendBtn: {
    marginLeft: 10,
    backgroundColor: "#007bff",
    paddingHorizontal: 20,
    justifyContent: "center",
    borderRadius: 20,
  },
});

export default ChatScreen;
