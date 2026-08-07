import { Feather } from "@expo/vector-icons";
import { useEffect, useRef } from "react";
import {
  Animated,
  Dimensions,
  Easing,
  Platform, // <-- YAHAN PLATFORM IMPORT KIYA HAI
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const { width } = Dimensions.get("window");

const LandingScreen = ({ navigation }) => {
  const fadeAnim = useRef(new Animated.Value(0)).current;

  // Radar Wave Animations
  const ring1 = useRef(new Animated.Value(0)).current;
  const ring2 = useRef(new Animated.Value(0)).current;
  const ring3 = useRef(new Animated.Value(0)).current;

  // Blinking Users Animations (Opacity)
  const user1 = useRef(new Animated.Value(0.3)).current;
  const user2 = useRef(new Animated.Value(0.3)).current;
  const user3 = useRef(new Animated.Value(0.3)).current;
  const user4 = useRef(new Animated.Value(0.3)).current;

  useEffect(() => {
    // Fade in text and button
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 1200,
      useNativeDriver: true,
    }).start();

    // Radar Ring Wave Function
    const createRadarWave = (anim, delay) => {
      Animated.loop(
        Animated.timing(anim, {
          toValue: 1,
          duration: 3500,
          delay: delay,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }),
      ).start();
    };

    // Blinking User Function
    const createBlinkingUser = (anim, delay) => {
      Animated.loop(
        Animated.sequence([
          Animated.timing(anim, {
            toValue: 1,
            duration: 600,
            delay: delay,
            useNativeDriver: true,
          }),
          Animated.timing(anim, {
            toValue: 0.2,
            duration: 800,
            useNativeDriver: true,
          }),
        ]),
      ).start();
    };

    // Start Animations with staggered delays
    createRadarWave(ring1, 0);
    createRadarWave(ring2, 1200);
    createRadarWave(ring3, 2400);

    createBlinkingUser(user1, 500);
    createBlinkingUser(user2, 1500);
    createBlinkingUser(user3, 1000);
    createBlinkingUser(user4, 2000);
  }, []);

  // Helper to generate animated styles for radar rings
  const getRingStyle = (anim) => ({
    transform: [
      {
        scale: anim.interpolate({
          inputRange: [0, 1],
          outputRange: [0.5, 4], // Starts small, grows big
        }),
      },
    ],
    opacity: anim.interpolate({
      inputRange: [0, 0.5, 1],
      outputRange: [0.8, 0.4, 0], // Fades out as it grows
    }),
  });

  return (
    <SafeAreaView style={styles.container}>
      {/* KHATARNAK RADAR ANIMATION SECTION */}
      <Animated.View style={[styles.animationContainer, { opacity: fadeAnim }]}>
        <View style={styles.radarWrapper}>
          {/* Expanding Radar Rings */}
          <Animated.View style={[styles.radarRing, getRingStyle(ring1)]} />
          <Animated.View style={[styles.radarRing, getRingStyle(ring2)]} />
          <Animated.View style={[styles.radarRing, getRingStyle(ring3)]} />

          {/* Blinking Nearby Users */}
          <Animated.View
            style={[styles.userNode, styles.pos1, { opacity: user1 }]}
          >
            <Feather name="user" size={16} color="#FFFFFF" />
          </Animated.View>

          <Animated.View
            style={[styles.userNode, styles.pos2, { opacity: user2 }]}
          >
            <Feather name="user" size={14} color="#FFFFFF" />
          </Animated.View>

          <Animated.View
            style={[styles.userNode, styles.pos3, { opacity: user3 }]}
          >
            <Feather name="user" size={18} color="#FFFFFF" />
          </Animated.View>

          <Animated.View
            style={[styles.userNode, styles.pos4, { opacity: user4 }]}
          >
            <Feather name="user" size={14} color="#FFFFFF" />
          </Animated.View>

          {/* Central Wi-Fi Core */}
          <View style={styles.centerNode}>
            <View style={styles.centerGlow}>
              <Feather name="wifi" size={36} color="#FFFFFF" />
            </View>
          </View>
        </View>
      </Animated.View>

      {/* TEXT & INFO SECTION */}
      <Animated.View style={[styles.textContainer, { opacity: fadeAnim }]}>
        <Text style={styles.title}>Ora</Text>
        <Text style={styles.subtitle}>Decentralized Offline Mesh</Text>
        <Text style={styles.desc}>
          Connect with devices around you without internet. Your data stays on
          your device, completely secure.
        </Text>
      </Animated.View>

      {/* FOOTER BUTTON */}
      <Animated.View style={[styles.footer, { opacity: fadeAnim }]}>
        <TouchableOpacity
          style={styles.button}
          activeOpacity={0.8}
          onPress={() => navigation.replace("Login")}
        >
          <Text style={styles.buttonText}>Enter Ora Realm</Text>
          <Feather name="chevron-right" size={24} color="#FFFFFF" />
        </TouchableOpacity>
      </Animated.View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#080F1D",
    justifyContent: "space-between",
  },
  animationContainer: {
    flex: 1.2,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 20,
  },
  radarWrapper: {
    width: 250,
    height: 250,
    alignItems: "center",
    justifyContent: "center",
  },
  radarRing: {
    position: "absolute",
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 2,
    borderColor: "#3B82F6",
    backgroundColor: "rgba(59, 130, 246, 0.05)",
  },
  centerNode: {
    position: "absolute",
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "rgba(59, 130, 246, 0.2)",
    alignItems: "center",
    justifyContent: "center",
  },
  centerGlow: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "#2563EB",
    alignItems: "center",
    justifyContent: "center",
    elevation: 20,
    shadowColor: "#3B82F6",
    shadowOpacity: 0.8,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 0 },
  },
  userNode: {
    position: "absolute",
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#10B981",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "#080F1D",
    elevation: 5,
    shadowColor: "#10B981",
    shadowOpacity: 0.8,
    shadowRadius: 10,
  },
  pos1: { top: 20, left: 40 },
  pos2: { bottom: 30, right: 30 },
  pos3: { top: "40%", right: -10 },
  pos4: { bottom: "10%", left: 10 },

  textContainer: {
    paddingHorizontal: 35,
    alignItems: "center",
    marginBottom: 40,
  },
  title: {
    fontSize: 52,
    fontWeight: "900",
    color: "#FFFFFF",
    marginBottom: 8,
    letterSpacing: 2,
  },
  subtitle: {
    fontSize: 14,
    fontWeight: "800",
    color: "#3B82F6",
    marginBottom: 16,
    textTransform: "uppercase",
    letterSpacing: 1.5,
  },
  desc: {
    fontSize: 15,
    color: "#94A3B8",
    textAlign: "center",
    lineHeight: 24,
    paddingHorizontal: 10,
  },
  footer: {
    paddingHorizontal: 24,
    paddingBottom: Platform.OS === "ios" ? 20 : 40,
  },
  button: {
    backgroundColor: "#2563EB",
    flexDirection: "row",
    height: 60,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#60A5FA",
    shadowColor: "#3B82F6",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  buttonText: {
    color: "#FFFFFF",
    fontSize: 17,
    fontWeight: "800",
    marginRight: 10,
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },
});

export default LandingScreen;
