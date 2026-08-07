import { Feather } from "@expo/vector-icons";
import { useEffect, useRef } from "react";
import {
  Animated,
  Dimensions,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const { width } = Dimensions.get("window");

const LandingScreen = ({ navigation }) => {
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim1 = useRef(new Animated.Value(1)).current;
  const pulseAnim2 = useRef(new Animated.Value(1)).current;
  const pulseAnim3 = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 1200,
      useNativeDriver: true,
    }).start();

    const createPulse = (anim, delay) => {
      Animated.loop(
        Animated.sequence([
          Animated.timing(anim, {
            toValue: 1.5,
            duration: 1000,
            delay,
            useNativeDriver: true,
          }),
          Animated.timing(anim, {
            toValue: 1,
            duration: 1000,
            useNativeDriver: true,
          }),
        ]),
      ).start();
    };

    createPulse(pulseAnim1, 0);
    createPulse(pulseAnim2, 400);
    createPulse(pulseAnim3, 800);
  }, []);

  return (
    <SafeAreaView style={styles.container}>
      <Animated.View style={[styles.animationContainer, { opacity: fadeAnim }]}>
        {/* Mesh Network Animation Simulation */}
        <View style={styles.meshBox}>
          <Animated.View
            style={[
              styles.node,
              styles.node1,
              { transform: [{ scale: pulseAnim1 }] },
            ]}
          />
          <Animated.View
            style={[
              styles.node,
              styles.node2,
              { transform: [{ scale: pulseAnim2 }] },
            ]}
          />
          <Animated.View
            style={[
              styles.node,
              styles.node3,
              { transform: [{ scale: pulseAnim3 }] },
            ]}
          />
          <View style={styles.centerNode}>
            <Feather name="wifi" size={32} color="#FFFFFF" />
          </View>
        </View>
      </Animated.View>

      <Animated.View style={[styles.textContainer, { opacity: fadeAnim }]}>
        <Text style={styles.title}>SafeZone</Text>
        <Text style={styles.subtitle}>Decentralized Offline Mesh</Text>
        <Text style={styles.desc}>
          Connect with devices around you without internet. Your data stays on
          your device.
        </Text>
      </Animated.View>

      <Animated.View style={[styles.footer, { opacity: fadeAnim }]}>
        <TouchableOpacity
          style={styles.button}
          activeOpacity={0.8}
          onPress={() => navigation.replace("Login")}
        >
          <Text style={styles.buttonText}>Get Started</Text>
          <Feather name="chevron-right" size={24} color="#FFFFFF" />
        </TouchableOpacity>
      </Animated.View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#0F172A",
    justifyContent: "space-between",
  },
  animationContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  meshBox: {
    width: 200,
    height: 200,
    alignItems: "center",
    justifyContent: "center",
  },
  centerNode: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "#3B82F6",
    alignItems: "center",
    justifyContent: "center",
    elevation: 10,
    shadowColor: "#3B82F6",
    shadowOpacity: 0.5,
    shadowRadius: 15,
  },
  node: {
    position: "absolute",
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: "#60A5FA",
    opacity: 0.8,
  },
  node1: { top: 20, left: 30 },
  node2: { bottom: 30, right: 20 },
  node3: { top: 80, right: 10 },
  textContainer: {
    paddingHorizontal: 30,
    alignItems: "center",
    marginBottom: 40,
  },
  title: {
    fontSize: 42,
    fontWeight: "900",
    color: "#FFFFFF",
    marginBottom: 10,
    letterSpacing: 1,
  },
  subtitle: {
    fontSize: 16,
    fontWeight: "600",
    color: "#60A5FA",
    marginBottom: 16,
    textTransform: "uppercase",
  },
  desc: { fontSize: 14, color: "#94A3B8", textAlign: "center", lineHeight: 22 },
  footer: { paddingHorizontal: 24, paddingBottom: 30 },
  button: {
    backgroundColor: "#3B82F6",
    flexDirection: "row",
    height: 60,
    borderRadius: 30,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonText: {
    color: "#FFFFFF",
    fontSize: 18,
    fontWeight: "bold",
    marginRight: 8,
  },
});

export default LandingScreen;
