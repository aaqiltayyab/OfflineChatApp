// import { Feather } from "@expo/vector-icons";
// import AsyncStorage from "@react-native-async-storage/async-storage";
// import { useEffect, useState } from "react";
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

// const SignupScreen = ({ navigation }) => {
//   const [userId, setUserId] = useState("");
//   const [name, setName] = useState("");
//   const [password, setPassword] = useState("");

//   const [isAvailable, setIsAvailable] = useState(null);
//   const [loading, setLoading] = useState(false);

//   useEffect(() => {
//     const checkAvailability = async () => {
//       const cleanId = userId.trim().toLowerCase();
//       if (cleanId.length < 3) {
//         setIsAvailable(null);
//         return;
//       }
//       try {
//         const { data } = await supabase
//           .from("users_safe_zone")
//           .select("user_id")
//           .eq("user_id", cleanId)
//           .single();
//         if (data) setIsAvailable(false);
//         else setIsAvailable(true);
//       } catch (error) {
//         setIsAvailable(true);
//       }
//     };
//     const timer = setTimeout(checkAvailability, 500);
//     return () => clearTimeout(timer);
//   }, [userId]);

//   const handleSignup = async () => {
//     if (!isAvailable || !name.trim() || password.length < 4) {
//       ToastAndroid.show(
//         "Please fill all details correctly!",
//         ToastAndroid.SHORT,
//       );
//       return;
//     }

//     setLoading(true);

//     try {
//       const cleanUserId = userId.trim().toLowerCase();

//       // Online ke liye One-Way Hash
//       const hashedPassword = hashPassword(password);
//       // Local Storage ke liye Encrypted Password (jise decode kiya ja sake)
//       const encryptedPass = encryptPassword(password);

//       // 🌐 Online Database
//       const { error } = await supabase.from("users_safe_zone").insert([
//         {
//           user_id: cleanUserId,
//           name: name.trim(),
//           password_hash: hashedPassword,
//         },
//       ]);

//       if (error) {
//         ToastAndroid.show(
//           "Signup failed! ID might be taken.",
//           ToastAndroid.LONG,
//         );
//         setLoading(false);
//         return;
//       }

//       // 📱 Local Storage
//       const storedUsers = await AsyncStorage.getItem("@Ora_accounts");
//       const accounts = storedUsers ? JSON.parse(storedUsers) : {};

//       accounts[cleanUserId] = {
//         userId: cleanUserId,
//         name: name.trim(),
//         password_hash: hashedPassword,
//         encrypted_password: encryptedPass, // Saved Encrypted Pass
//       };

//       await AsyncStorage.setItem(
//         "@Ora_accounts",
//         JSON.stringify(accounts),
//       );
//       await AsyncStorage.setItem("@Ora_logged_in", "true");
//       await AsyncStorage.setItem("@Ora_current_user", cleanUserId);
//       await setLocalName(name.trim());

//       ToastAndroid.show("Account Created Successfully! 🎉", ToastAndroid.LONG);
//       navigation.replace("Home");
//     } catch (error) {
//       ToastAndroid.show(
//         "❌ No Internet! Internet is mandatory for Signup.",
//         ToastAndroid.LONG,
//       );
//     } finally {
//       setLoading(false);
//     }
//   };

//   const isFormValid =
//     isAvailable && name.trim().length > 0 && password.length >= 4;

//   return (
//     <SafeAreaView style={styles.container}>
//       <KeyboardAvoidingView
//         behavior={Platform.OS === "ios" ? "padding" : "height"}
//         style={styles.keyboardView}
//       >
//         <View style={styles.header}>
//           <View style={styles.iconBox}>
//             <Feather name="user-plus" size={32} color="#3B82F6" />
//           </View>
//           <Text style={styles.title}>Create Account</Text>
//           <Text style={styles.subtitle}>
//             Internet is required for first-time setup
//           </Text>
//         </View>

//         <View style={styles.inputSection}>
//           <View
//             style={[
//               styles.inputContainer,
//               isAvailable === false && styles.inputError,
//             ]}
//           >
//             <Feather
//               name="at-sign"
//               size={20}
//               color="#64748B"
//               style={styles.inputIcon}
//             />
//             <TextInput
//               style={styles.input}
//               placeholder="Unique User ID"
//               placeholderTextColor="#94A3B8"
//               value={userId}
//               onChangeText={setUserId}
//               autoCapitalize="none"
//             />
//             {isAvailable === true && (
//               <Feather name="check-circle" size={20} color="#10B981" />
//             )}
//             {isAvailable === false && (
//               <Feather name="x-circle" size={20} color="#EF4444" />
//             )}
//           </View>
//           {isAvailable === false && (
//             <Text style={styles.errorText}>ID already taken.</Text>
//           )}

//           <View style={styles.inputContainer}>
//             <Feather
//               name="user"
//               size={20}
//               color="#64748B"
//               style={styles.inputIcon}
//             />
//             <TextInput
//               style={styles.input}
//               placeholder="Display Name"
//               placeholderTextColor="#94A3B8"
//               value={name}
//               onChangeText={setName}
//               maxLength={20}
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
//               placeholder="Password (Min 4 chars)"
//               placeholderTextColor="#94A3B8"
//               value={password}
//               onChangeText={setPassword}
//               secureTextEntry
//             />
//           </View>

//           <TouchableOpacity
//             style={[styles.button, !isFormValid && styles.buttonDisabled]}
//             onPress={handleSignup}
//             disabled={!isFormValid || loading}
//           >
//             <Text style={styles.buttonText}>
//               {loading ? "Creating..." : "Sign Up"}
//             </Text>
//           </TouchableOpacity>

//           <TouchableOpacity
//             onPress={() => navigation.navigate("Login")}
//             style={styles.switchBtn}
//           >
//             <Text style={styles.switchText}>
//               Already have an account?{" "}
//               <Text style={{ color: "#3B82F6", fontWeight: "bold" }}>
//                 Login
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
//     backgroundColor: "#EFF6FF",
//     alignItems: "center",
//     justifyContent: "center",
//     marginBottom: 16,
//   },
//   title: { fontSize: 26, fontWeight: "900", color: "#0F172A", marginBottom: 8 },
//   subtitle: { fontSize: 14, color: "#EF4444", fontWeight: "bold" },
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
//   inputError: { borderColor: "#EF4444" },
//   errorText: {
//     color: "#EF4444",
//     fontSize: 12,
//     marginTop: -10,
//     marginBottom: 10,
//     marginLeft: 10,
//   },
//   inputIcon: { marginRight: 12 },
//   input: { flex: 1, fontSize: 16, color: "#0F172A" },
//   button: {
//     backgroundColor: "#3B82F6",
//     height: 56,
//     borderRadius: 28,
//     alignItems: "center",
//     justifyContent: "center",
//     marginTop: 10,
//     elevation: 2,
//   },
//   buttonDisabled: { backgroundColor: "#94A3B8", elevation: 0 },
//   buttonText: { color: "#FFFFFF", fontSize: 16, fontWeight: "bold" },
//   switchBtn: { marginTop: 24, alignItems: "center" },
//   switchText: { fontSize: 14, color: "#64748B" },
// });

// export default SignupScreen;

import { Feather } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState } from "react";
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

const SignupScreen = ({ navigation }) => {
  const [userId, setUserId] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");

  const [isAvailable, setIsAvailable] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const checkAvailability = async () => {
      const cleanId = userId.trim().toLowerCase();
      if (cleanId.length < 3) {
        setIsAvailable(null);
        return;
      }
      try {
        const { data } = await supabase
          .from("users_safe_zone")
          .select("user_id")
          .eq("user_id", cleanId)
          .single();
        if (data) setIsAvailable(false);
        else setIsAvailable(true);
      } catch (error) {
        setIsAvailable(true);
      }
    };
    const timer = setTimeout(checkAvailability, 500);
    return () => clearTimeout(timer);
  }, [userId]);

  const handleSignup = async () => {
    if (!isAvailable || !name.trim() || password.length < 4) {
      ToastAndroid.show(
        "Please fill all details correctly!",
        ToastAndroid.SHORT,
      );
      return;
    }

    setLoading(true);

    try {
      const cleanUserId = userId.trim().toLowerCase();

      // Online ke liye One-Way Hash
      const hashedPassword = hashPassword(password);
      // Local Storage ke liye Encrypted Password (jise decode kiya ja sake)
      const encryptedPass = encryptPassword(password);

      // 🌐 Online Database
      const { error } = await supabase.from("users_safe_zone").insert([
        {
          user_id: cleanUserId,
          name: name.trim(),
          password_hash: hashedPassword,
        },
      ]);

      if (error) {
        ToastAndroid.show(
          "Signup failed! ID might be taken.",
          ToastAndroid.LONG,
        );
        setLoading(false);
        return;
      }

      // 📱 Local Storage
      const storedUsers = await AsyncStorage.getItem("@Ora_accounts");
      const accounts = storedUsers ? JSON.parse(storedUsers) : {};

      accounts[cleanUserId] = {
        userId: cleanUserId,
        name: name.trim(),
        password_hash: hashedPassword,
        encrypted_password: encryptedPass, // Saved Encrypted Pass
        is_admin: false, // 👈 naya user kabhi bhi admin nahi hota by default
      };

      await AsyncStorage.setItem("@Ora_accounts", JSON.stringify(accounts));
      await AsyncStorage.setItem("@Ora_logged_in", "true");
      await AsyncStorage.setItem("@Ora_current_user", cleanUserId);
      await AsyncStorage.setItem("@Ora_is_admin", "false"); // 👈 naya
      await setLocalName(name.trim());

      ToastAndroid.show("Account Created Successfully! 🎉", ToastAndroid.LONG);
      navigation.replace("Home");
    } catch (error) {
      ToastAndroid.show(
        "❌ No Internet! Internet is mandatory for Signup.",
        ToastAndroid.LONG,
      );
    } finally {
      setLoading(false);
    }
  };

  const isFormValid =
    isAvailable && name.trim().length > 0 && password.length >= 4;

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={styles.keyboardView}
      >
        <View style={styles.header}>
          <View style={styles.iconBox}>
            <Feather name="user-plus" size={32} color="#3B82F6" />
          </View>
          <Text style={styles.title}>Create Account</Text>
          <Text style={styles.subtitle}>
            Internet is required for first-time setup
          </Text>
        </View>

        <View style={styles.inputSection}>
          <View
            style={[
              styles.inputContainer,
              isAvailable === false && styles.inputError,
            ]}
          >
            <Feather
              name="at-sign"
              size={20}
              color="#64748B"
              style={styles.inputIcon}
            />
            <TextInput
              style={styles.input}
              placeholder="Unique User ID"
              placeholderTextColor="#94A3B8"
              value={userId}
              onChangeText={setUserId}
              autoCapitalize="none"
            />
            {isAvailable === true && (
              <Feather name="check-circle" size={20} color="#10B981" />
            )}
            {isAvailable === false && (
              <Feather name="x-circle" size={20} color="#EF4444" />
            )}
          </View>
          {isAvailable === false && (
            <Text style={styles.errorText}>ID already taken.</Text>
          )}

          <View style={styles.inputContainer}>
            <Feather
              name="user"
              size={20}
              color="#64748B"
              style={styles.inputIcon}
            />
            <TextInput
              style={styles.input}
              placeholder="Display Name"
              placeholderTextColor="#94A3B8"
              value={name}
              onChangeText={setName}
              maxLength={20}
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
              placeholder="Password (Min 4 chars)"
              placeholderTextColor="#94A3B8"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
            />
          </View>

          <TouchableOpacity
            style={[styles.button, !isFormValid && styles.buttonDisabled]}
            onPress={handleSignup}
            disabled={!isFormValid || loading}
          >
            <Text style={styles.buttonText}>
              {loading ? "Creating..." : "Sign Up"}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => navigation.navigate("Login")}
            style={styles.switchBtn}
          >
            <Text style={styles.switchText}>
              Already have an account?{" "}
              <Text style={{ color: "#3B82F6", fontWeight: "bold" }}>
                Login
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
    backgroundColor: "#EFF6FF",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  title: { fontSize: 26, fontWeight: "900", color: "#0F172A", marginBottom: 8 },
  subtitle: { fontSize: 14, color: "#EF4444", fontWeight: "bold" },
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
  inputError: { borderColor: "#EF4444" },
  errorText: {
    color: "#EF4444",
    fontSize: 12,
    marginTop: -10,
    marginBottom: 10,
    marginLeft: 10,
  },
  inputIcon: { marginRight: 12 },
  input: { flex: 1, fontSize: 16, color: "#0F172A" },
  button: {
    backgroundColor: "#3B82F6",
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 10,
    elevation: 2,
  },
  buttonDisabled: { backgroundColor: "#94A3B8", elevation: 0 },
  buttonText: { color: "#FFFFFF", fontSize: 16, fontWeight: "bold" },
  switchBtn: { marginTop: 24, alignItems: "center" },
  switchText: { fontSize: 14, color: "#64748B" },
});

export default SignupScreen;
