import { Feather } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState } from "react";
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  ToastAndroid,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { setLocalName } from "../services/identityService";
import { decryptPassword } from "../utils/crypto"; // Decrypt Function Import

const ProfileScreen = ({ navigation }) => {
  const [userData, setUserData] = useState({ id: "", name: "", password: "" });
  const [editName, setEditName] = useState("");
  const [isEditing, setIsEditing] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadProfileData = async () => {
      try {
        const currentUserId = await AsyncStorage.getItem(
          "@safezone_current_user",
        );
        const storedUsers = await AsyncStorage.getItem("@safezone_accounts");

        if (currentUserId && storedUsers) {
          const accounts = JSON.parse(storedUsers);
          const user = accounts[currentUserId];

          if (user) {
            // Encrypted password ko DECODE/DECRYPT kar rahe hain
            const decodedPassword = decryptPassword(user.encrypted_password);

            setUserData({
              id: user.userId,
              name: user.name,
              password: decodedPassword || "Not Available (Re-login required)",
            });
            setEditName(user.name);
          }
        }
      } catch (error) {
        console.error("Error loading profile:", error);
      } finally {
        setLoading(false);
      }
    };
    loadProfileData();
  }, []);

  const handleSaveName = async () => {
    if (!editName.trim()) {
      setEditName(userData.name);
      setIsEditing(false);
      return;
    }

    try {
      const currentUserId = await AsyncStorage.getItem(
        "@safezone_current_user",
      );
      const storedUsers = await AsyncStorage.getItem("@safezone_accounts");

      if (currentUserId && storedUsers) {
        const accounts = JSON.parse(storedUsers);
        if (accounts[currentUserId]) {
          accounts[currentUserId].name = editName.trim();
          await AsyncStorage.setItem(
            "@safezone_accounts",
            JSON.stringify(accounts),
          );
          await setLocalName(editName.trim());

          setUserData({ ...userData, name: editName.trim() });
          ToastAndroid.show(
            "Name updated successfully! ✅",
            ToastAndroid.SHORT,
          );
        }
      }
    } catch (error) {
      ToastAndroid.show("Failed to update name", ToastAndroid.SHORT);
    }
    setIsEditing(false);
  };

  const handleLogout = () => {
    Alert.alert(
      "Log Out",
      "Are you sure you want to log out of your SafeZone account?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Log Out",
          style: "destructive",
          onPress: async () => {
            try {
              await AsyncStorage.removeItem("@safezone_logged_in");
              await AsyncStorage.removeItem("@safezone_current_user");
              ToastAndroid.show(
                "Logged out successfully! 🔒",
                ToastAndroid.SHORT,
              );
              navigation.replace("Login");
            } catch (error) {
              console.error("Logout Error:", error);
            }
          },
        },
      ],
    );
  };

  if (loading) return <View style={{ flex: 1, backgroundColor: "#F8FAFC" }} />;

  return (
    <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => navigation.goBack()}
        >
          <Feather name="arrow-left" size={24} color="#0F172A" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Profile</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.profileSection}>
          <View style={styles.avatar}>
            <Feather name="user" size={50} color="#3B82F6" />
          </View>

          {isEditing ? (
            <View style={styles.editRow}>
              <TextInput
                style={styles.nameInput}
                value={editName}
                onChangeText={setEditName}
                autoFocus
                maxLength={20}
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
              <Text style={styles.name}>{userData.name}</Text>
              <TouchableOpacity onPress={() => setIsEditing(true)}>
                <Feather
                  name="edit-2"
                  size={18}
                  color="#3B82F6"
                  style={{ marginLeft: 10 }}
                />
              </TouchableOpacity>
            </View>
          )}
        </View>

        <View style={styles.infoSection}>
          <View style={styles.infoCard}>
            <Text style={styles.label}>Unique User ID</Text>
            <View style={styles.valueRow}>
              <Feather name="at-sign" size={18} color="#64748B" />
              <Text style={styles.valueText} selectable>
                {userData.id}
              </Text>
            </View>
            <Text style={styles.hint}>
              This is your unique identity on the SafeZone network.
            </Text>
          </View>

          {/* Decrypted Actual Password Display */}
          <View style={styles.infoCard}>
            <Text style={styles.label}>Password</Text>
            <View style={styles.valueRow}>
              <Feather name="lock" size={18} color="#64748B" />
              <Text style={styles.valueText} selectable={showPassword}>
                {showPassword ? userData.password : "••••••••"}
              </Text>
              <TouchableOpacity
                onPress={() => setShowPassword(!showPassword)}
                style={{ padding: 4 }}
              >
                <Feather
                  name={showPassword ? "eye-off" : "eye"}
                  size={20}
                  color="#3B82F6"
                />
              </TouchableOpacity>
            </View>
            <Text style={styles.hint}>
              Password is saved encrypted on device and decrypted only for
              display.
            </Text>
          </View>
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
          <Feather name="log-out" size={20} color="#EF4444" />
          <Text style={styles.logoutText}>Log Out</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F8FAFC" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    height: 60,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
    elevation: 2,
  },
  backBtn: { width: 40, height: 40, justifyContent: "center" },
  headerTitle: {
    flex: 1,
    textAlign: "center",
    fontSize: 18,
    fontWeight: "bold",
    color: "#0F172A",
  },
  scrollContent: { padding: 24, paddingBottom: 40 },
  profileSection: { alignItems: "center", marginBottom: 30 },
  avatar: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: "#EFF6FF",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
    elevation: 2,
  },
  titleRow: { flexDirection: "row", alignItems: "center" },
  name: { fontSize: 24, fontWeight: "900", color: "#0F172A" },
  editRow: {
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: 2,
    borderBottomColor: "#3B82F6",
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
    backgroundColor: "#3B82F6",
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 10,
  },
  infoSection: { width: "100%" },
  infoCard: {
    backgroundColor: "#FFFFFF",
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    elevation: 1,
    marginBottom: 16,
  },
  label: {
    fontSize: 13,
    fontWeight: "700",
    color: "#64748B",
    marginBottom: 12,
  },
  valueRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F1F5F9",
    padding: 12,
    borderRadius: 8,
  },
  valueText: {
    flex: 1,
    fontSize: 16,
    color: "#1E293B",
    fontFamily: "monospace",
    marginLeft: 10,
  },
  hint: { fontSize: 12, color: "#94A3B8", marginTop: 12, lineHeight: 18 },
  footer: {
    padding: 20,
    backgroundColor: "#FFFFFF",
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0",
  },
  logoutBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FEE2E2",
    height: 56,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#FECACA",
  },
  logoutText: {
    color: "#EF4444",
    fontSize: 16,
    fontWeight: "bold",
    marginLeft: 10,
  },
});

export default ProfileScreen;
