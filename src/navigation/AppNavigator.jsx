import AsyncStorage from "@react-native-async-storage/async-storage";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";

import AdminDashboard from "../screens/Admindashboardscreen";
import ChatScreen from "../screens/ChatScreen";
import GroupChatScreen from "../screens/GroupChatScreen";
import GroupCreateScreen from "../screens/GroupCreateScreen";
import GroupSettingsScreen from "../screens/GroupSettingsScreen";
import HomeScreen from "../screens/HomeScreen";
import LandingScreen from "../screens/LandingScreen";
import LoginScreen from "../screens/LoginScreen";
import ProfileScreen from "../screens/ProfileScreen";
import QRScanScreen from "../screens/QRScanScreen";
import QRShareScreen from "../screens/QRShareScreen";
import SignupScreen from "../screens/SignupScreen";
import SOSDetailScreen from "../screens/SOSDetailScreen";

import {
  primeOutboxFromStorage,
  primePeerNameCache,
} from "../services/socketService";

const Stack = createNativeStackNavigator();

const AppNavigator = () => {
  const [initialRoute, setInitialRoute] = useState(null);

  useEffect(() => {
    const checkAuth = async () => {
      try {
        // FOOLPROOF LOGIN CHECK: Sirf ye simple flag check hoga ab
        const isLoggedIn = await AsyncStorage.getItem("@Ora_logged_in");
        if (isLoggedIn === "true") {
          setInitialRoute("Home");
          return;
        }
      } catch (error) {}

      setInitialRoute("Landing");
    };
    checkAuth();
  }, []);

  // Feature 1 & 2: load cached peer names and any pending
  // (undelivered) messages/SOS from a previous session, so they can
  // be auto-flushed the moment a relevant peer comes online.
  useEffect(() => {
    primePeerNameCache();
    primeOutboxFromStorage();
  }, []);

  if (!initialRoute) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          alignItems: "center",
          backgroundColor: "#F8FAFC",
        }}
      >
        <ActivityIndicator size="large" color="#3B82F6" />
      </View>
    );
  }

  return (
    <NavigationContainer>
      <Stack.Navigator
        initialRouteName={initialRoute}
        screenOptions={{ headerShown: false, animation: "slide_from_right" }}
      >
        <Stack.Screen name="Landing" component={LandingScreen} />
        <Stack.Screen name="AdminDashboard" component={AdminDashboard} />
        <Stack.Screen name="Signup" component={SignupScreen} />
        <Stack.Screen name="Login" component={LoginScreen} />
        <Stack.Screen name="QRShare" component={QRShareScreen} />
        <Stack.Screen name="QRScan" component={QRScanScreen} />
        <Stack.Screen name="Home" component={HomeScreen} />
        <Stack.Screen name="Profile" component={ProfileScreen} />
        <Stack.Screen name="Chat" component={ChatScreen} />
        <Stack.Screen name="GroupCreate" component={GroupCreateScreen} />
        <Stack.Screen name="GroupChat" component={GroupChatScreen} />
        <Stack.Screen name="GroupSettings" component={GroupSettingsScreen} />
        <Stack.Screen name="SOSDetail" component={SOSDetailScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
};

export default AppNavigator;
