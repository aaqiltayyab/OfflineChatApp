// import { Feather } from "@expo/vector-icons";
// import AsyncStorage from "@react-native-async-storage/async-storage";
// import { useState } from "react";
// import {
//   KeyboardAvoidingView,
//   Platform,
//   StyleSheet,
//   Text,
//   TextInput,
//   ToastAndroid,
//   TouchableOpacity,
//   View,
// } from "react-native";
// import { SafeAreaView } from "react-native-safe-area-context";

// import { setLocalName } from "../services/identityService";
// import { supabase } from "../services/supabase";
// import { encryptPassword, hashPassword } from "../utils/crypto";

// const LoginScreen = ({ navigation }) => {
//   const [userId, setUserId] = useState("");
//   const [password, setPassword] = useState("");
//   const [loading, setLoading] = useState(false);

//   const handleLogin = async () => {
//     if (!userId.trim() || !password.trim()) {
//       ToastAndroid.show("Please enter ID and Password", ToastAndroid.SHORT);
//       return;
//     }

//     setLoading(true);
//     const cleanUserId = userId.trim().toLowerCase();
//     const hashedPassword = hashPassword(password);
//     const encryptedPass = encryptPassword(password);

//     try {
//       // 🚀 STEP 1: OFFLINE LOCAL CHECK
//       const storedUsers = await AsyncStorage.getItem("@Ora_accounts");
//       const accounts = storedUsers ? JSON.parse(storedUsers) : {};

//       if (accounts[cleanUserId]) {
//         if (accounts[cleanUserId].password_hash === hashedPassword) {
//           // Encrypted Password update karo agar miss ho
//           accounts[cleanUserId].encrypted_password = encryptedPass;
//           await AsyncStorage.setItem(
//             "@Ora_accounts",
//             JSON.stringify(accounts),
//           );

//           await setLocalName(accounts[cleanUserId].name);
//           await AsyncStorage.setItem("@Ora_logged_in", "true");
//           await AsyncStorage.setItem("@Ora_current_user", cleanUserId);

//           ToastAndroid.show("Offline Login Successful! ⚡", ToastAndroid.SHORT);
//           navigation.replace("Home");
//           return;
//         } else {
//           ToastAndroid.show("Incorrect Password! ❌", ToastAndroid.SHORT);
//           setLoading(false);
//           return;
//         }
//       }

//       // 🌐 STEP 2: ONLINE CHECK
//       const { data, error } = await supabase
//         .from("users_safe_zone")
//         .select("*")
//         .eq("user_id", cleanUserId)
//         .single();

//       if (error || !data) {
//         ToastAndroid.show("User not found!", ToastAndroid.SHORT);
//         setLoading(false);
//         return;
//       }

//       if (data.password_hash === hashedPassword) {
//         accounts[cleanUserId] = {
//           userId: cleanUserId,
//           name: data.name,
//           password_hash: hashedPassword,
//           encrypted_password: encryptedPass,
//         };
//         await AsyncStorage.setItem(
//           "@Ora_accounts",
//           JSON.stringify(accounts),
//         );

//         await setLocalName(data.name);
//         await AsyncStorage.setItem("@Ora_logged_in", "true");
//         await AsyncStorage.setItem("@Ora_current_user", cleanUserId);

//         ToastAndroid.show("Online Login Successful! 🚀", ToastAndroid.SHORT);
//         navigation.replace("Home");
//       } else {
//         ToastAndroid.show("Incorrect Password! ❌", ToastAndroid.SHORT);
//       }
//     } catch (error) {
//       ToastAndroid.show(
//         "No Internet & No Offline Data Found! 📡",
//         ToastAndroid.LONG,
//       );
//     } finally {
//       setLoading(false);
//     }
//   };

//   return (
//     <SafeAreaView style={styles.container}>
//       <KeyboardAvoidingView
//         behavior={Platform.OS === "ios" ? "padding" : "height"}
//         style={styles.keyboardView}
//       >
//         <View style={styles.header}>
//           <View style={styles.iconBox}>
//             <Feather name="log-in" size={32} color="#10B981" />
//           </View>
//           <Text style={styles.title}>Welcome Back</Text>
//           <Text style={styles.subtitle}>
//             Login offline directly from your device
//           </Text>
//         </View>

//         <View style={styles.inputSection}>
//           <View style={styles.inputContainer}>
//             <Feather
//               name="at-sign"
//               size={20}
//               color="#64748B"
//               style={styles.inputIcon}
//             />
//             <TextInput
//               style={styles.input}
//               placeholder="User ID"
//               placeholderTextColor="#94A3B8"
//               value={userId}
//               onChangeText={setUserId}
//               autoCapitalize="none"
//             />
//           </View>

//           <View style={styles.inputContainer}>
//             <Feather
//               name="lock"
//               size={20}
//               color="#64748B"
//               style={styles.inputIcon}
//             />
//             <TextInput
//               style={styles.input}
//               placeholder="Password"
//               placeholderTextColor="#94A3B8"
//               value={password}
//               onChangeText={setPassword}
//               secureTextEntry
//             />
//           </View>

//           <TouchableOpacity
//             style={[
//               styles.button,
//               (!userId || !password) && styles.buttonDisabled,
//             ]}
//             onPress={handleLogin}
//             disabled={!userId || !password || loading}
//           >
//             <Text style={styles.buttonText}>
//               {loading ? "Verifying..." : "Login"}
//             </Text>
//           </TouchableOpacity>

//           <TouchableOpacity
//             onPress={() => navigation.navigate("Signup")}
//             style={styles.switchBtn}
//           >
//             <Text style={styles.switchText}>
//               Don't have an account?{" "}
//               <Text style={{ color: "#10B981", fontWeight: "bold" }}>
//                 Sign Up
//               </Text>
//             </Text>
//           </TouchableOpacity>
//         </View>
//       </KeyboardAvoidingView>
//     </SafeAreaView>
//   );
// };

// const styles = StyleSheet.create({
//   container: { flex: 1, backgroundColor: "#F8FAFC" },
//   keyboardView: { flex: 1, justifyContent: "center", paddingHorizontal: 24 },
//   header: { alignItems: "center", marginBottom: 30 },
//   iconBox: {
//     width: 70,
//     height: 70,
//     borderRadius: 35,
//     backgroundColor: "#D1FAE5",
//     alignItems: "center",
//     justifyContent: "center",
//     marginBottom: 16,
//   },
//   title: { fontSize: 26, fontWeight: "900", color: "#0F172A", marginBottom: 8 },
//   subtitle: { fontSize: 14, color: "#10B981", fontWeight: "bold" },
//   inputSection: { width: "100%" },
//   inputContainer: {
//     flexDirection: "row",
//     alignItems: "center",
//     backgroundColor: "#FFFFFF",
//     borderRadius: 16,
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//     paddingHorizontal: 16,
//     height: 56,
//     marginBottom: 16,
//   },
//   inputIcon: { marginRight: 12 },
//   input: { flex: 1, fontSize: 16, color: "#0F172A" },
//   button: {
//     backgroundColor: "#10B981",
//     height: 56,
//     borderRadius: 28,
//     alignItems: "center",
//     justifyContent: "center",
//     marginTop: 10,
//     elevation: 2,
//   },
//   buttonDisabled: { backgroundColor: "#94A3B8", elevation: 0 },
//   buttonText: { color: "#FFFFFF", fontSize: 16, fontWeight: "bold" },
// });

// export default LoginScreen;

import { Feather } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  ToastAndroid,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { setLocalName } from "../services/identityService";
import { supabase } from "../services/supabase";
import { encryptPassword, hashPassword } from "../utils/crypto";

const LoginScreen = ({ navigation }) => {
  const [userId, setUserId] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    if (!userId.trim() || !password.trim()) {
      ToastAndroid.show("Please enter ID and Password", ToastAndroid.SHORT);
      return;
    }

    setLoading(true);
    const cleanUserId = userId.trim().toLowerCase();
    const hashedPassword = hashPassword(password);
    const encryptedPass = encryptPassword(password);

    try {
      // 🚀 STEP 1: OFFLINE LOCAL CHECK
      const storedUsers = await AsyncStorage.getItem("@Ora_accounts");
      const accounts = storedUsers ? JSON.parse(storedUsers) : {};

      if (accounts[cleanUserId]) {
        if (accounts[cleanUserId].password_hash === hashedPassword) {
          accounts[cleanUserId].encrypted_password = encryptedPass;
          await AsyncStorage.setItem("@Ora_accounts", JSON.stringify(accounts));

          await setLocalName(accounts[cleanUserId].name);
          await AsyncStorage.setItem("@Ora_logged_in", "true");
          await AsyncStorage.setItem("@Ora_current_user", cleanUserId);
          // use whatever is_admin value we last knew for this user
          await AsyncStorage.setItem(
            "@Ora_is_admin",
            accounts[cleanUserId].is_admin ? "true" : "false",
          );

          ToastAndroid.show("Offline Login Successful! ⚡", ToastAndroid.SHORT);
          navigation.replace("Home");
          return;
        } else {
          ToastAndroid.show("Incorrect Password! ❌", ToastAndroid.SHORT);
          setLoading(false);
          return;
        }
      }

      // 🌐 STEP 2: ONLINE CHECK
      const { data, error } = await supabase
        .from("users_safe_zone")
        .select("*")
        .eq("user_id", cleanUserId)
        .single();

      if (error || !data) {
        ToastAndroid.show("User not found!", ToastAndroid.SHORT);
        setLoading(false);
        return;
      }

      if (data.password_hash === hashedPassword) {
        accounts[cleanUserId] = {
          userId: cleanUserId,
          name: data.name,
          password_hash: hashedPassword,
          encrypted_password: encryptedPass,
          is_admin: !!data.is_admin, // cache admin flag locally
        };
        await AsyncStorage.setItem("@Ora_accounts", JSON.stringify(accounts));

        await setLocalName(data.name);
        await AsyncStorage.setItem("@Ora_logged_in", "true");
        await AsyncStorage.setItem("@Ora_current_user", cleanUserId);
        await AsyncStorage.setItem(
          "@Ora_is_admin",
          data.is_admin ? "true" : "false",
        );

        // Update last_login_at now that we know we're online
        supabase
          .from("users_safe_zone")
          .update({ last_login_at: new Date().toISOString() })
          .eq("user_id", cleanUserId)
          .then(() => {})
          .catch(() => {});

        ToastAndroid.show("Online Login Successful! 🚀", ToastAndroid.SHORT);
        navigation.replace("Home");
      } else {
        ToastAndroid.show("Incorrect Password! ❌", ToastAndroid.SHORT);
      }
    } catch (error) {
      ToastAndroid.show(
        "No Internet & No Offline Data Found! 📡",
        ToastAndroid.LONG,
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={styles.keyboardView}
      >
        <View style={styles.header}>
          <View style={styles.iconBox}>
            <Feather name="log-in" size={32} color="#10B981" />
          </View>
          <Text style={styles.title}>Welcome Back</Text>
          <Text style={styles.subtitle}>
            Login offline directly from your device
          </Text>
        </View>

        <View style={styles.inputSection}>
          <View style={styles.inputContainer}>
            <Feather
              name="at-sign"
              size={20}
              color="#64748B"
              style={styles.inputIcon}
            />
            <TextInput
              style={styles.input}
              placeholder="User ID"
              placeholderTextColor="#94A3B8"
              value={userId}
              onChangeText={setUserId}
              autoCapitalize="none"
            />
          </View>

          <View style={styles.inputContainer}>
            <Feather
              name="lock"
              size={20}
              color="#64748B"
              style={styles.inputIcon}
            />
            <TextInput
              style={styles.input}
              placeholder="Password"
              placeholderTextColor="#94A3B8"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
            />
          </View>

          <TouchableOpacity
            style={[
              styles.button,
              (!userId || !password) && styles.buttonDisabled,
            ]}
            onPress={handleLogin}
            disabled={!userId || !password || loading}
          >
            <Text style={styles.buttonText}>
              {loading ? "Verifying..." : "Login"}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => navigation.navigate("Signup")}
            style={styles.switchBtn}
          >
            <Text style={styles.switchText}>
              Don't have an account?{" "}
              <Text style={{ color: "#10B981", fontWeight: "bold" }}>
                Sign Up
              </Text>
            </Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F8FAFC" },
  keyboardView: { flex: 1, justifyContent: "center", paddingHorizontal: 24 },
  header: { alignItems: "center", marginBottom: 30 },
  iconBox: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: "#D1FAE5",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  title: { fontSize: 26, fontWeight: "900", color: "#0F172A", marginBottom: 8 },
  subtitle: { fontSize: 14, color: "#10B981", fontWeight: "bold" },
  inputSection: { width: "100%" },
  inputContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    paddingHorizontal: 16,
    height: 56,
    marginBottom: 16,
  },
  inputIcon: { marginRight: 12 },
  input: { flex: 1, fontSize: 16, color: "#0F172A" },
  button: {
    backgroundColor: "#10B981",
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 10,
    elevation: 2,
  },
  buttonDisabled: { backgroundColor: "#94A3B8", elevation: 0 },
  buttonText: { color: "#FFFFFF", fontSize: 16, fontWeight: "bold" },
});

export default LoginScreen;
