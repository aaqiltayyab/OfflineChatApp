import { Feather } from "@expo/vector-icons";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Easing,
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  ToastAndroid,
  UIManager,
  View,
} from "react-native";
import { subscribeOnPeersUpdates } from "react-native-wifi-p2p";

import {
  discoverDevices,
  getNearbyDevices,
  initWiFiDirect,
  requestWifiPermissions,
} from "../services/wifiService";

import {
  connectAndRequestFriend,
  flushOutbox,
  startChatConnection,
} from "../services/socketService";

import { useChatStore } from "../store/useChatStore";
import { useContactStore } from "../store/useContactStore";

if (
  Platform.OS === "android" &&
  UIManager.setLayoutAnimationEnabledExperimental
) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const STATUS_META = {
  online: {
    color: "#22C55E",
    label: "Online",
  },

  offline: {
    color: "#F59E0B",
    label: "Nearby • Offline",
  },

  out_of_range: {
    color: "#94A3B8",
    label: "Out of range",
  },
};

const HomeScreen = ({ navigation }) => {
  const [devices, setDevices] = useState([]);

  const [isScanning, setIsScanning] = useState(false);

  const [requestingAddress, setRequestingAddress] = useState(null);

  const contacts = useContactStore((s) => s.contacts);

  const pendingRequests = useContactStore((s) => s.pendingRequests);

  const sentRequests = useContactStore((s) => s.sentRequests);

  const loadContacts = useContactStore((s) => s.loadContacts);

  const syncPresenceFromScan = useContactStore((s) => s.syncPresenceFromScan);

  /* ============================================================
     GROUPS
  ============================================================ */

  const conversations = useChatStore((s) => s.conversations);

  const loadMessages = useChatStore((s) => s.loadMessages);

  const groups = Object.values(conversations)
    .filter((conversation) => conversation?.type === "group")
    .sort(
      (a, b) =>
        (b?.messages?.[b.messages.length - 1]?.createdAt || 0) -
        (a?.messages?.[a.messages.length - 1]?.createdAt || 0),
    );

  const pulseAnim = useRef(new Animated.Value(1)).current;

  const pulseLoopRef = useRef(null);

  /* ============================================================
     SETUP
  ============================================================ */

  useEffect(() => {
    let mounted = true;
    let peerSubscription = null;

    const setup = async () => {
      try {
        /* IMPORTANT:
           Load groups/chats from AsyncStorage first.
        */

        await loadMessages();
        await loadContacts();

        const permission = await requestWifiPermissions();

        if (!permission) return;

        const initialized = await initWiFiDirect();

        if (!initialized || !mounted) {
          return;
        }

        peerSubscription = subscribeOnPeersUpdates(({ devices: found }) => {
          if (!mounted) return;

          const safeDevices = Array.isArray(found) ? found : [];

          setDevices(safeDevices);

          setIsScanning(false);

          syncPresenceFromScan(safeDevices);
        });
      } catch (error) {
        console.error("Home setup error:", error);

        setIsScanning(false);
      }
    };

    setup();

    const timer = setInterval(async () => {
      if (!mounted) return;

      await startChatConnection();
      await flushOutbox();

      try {
        const nearby = await getNearbyDevices();

        if (mounted) {
          syncPresenceFromScan(nearby);
        }
      } catch {}
    }, 6000);

    return () => {
      mounted = false;

      clearInterval(timer);

      if (pulseLoopRef.current) {
        pulseLoopRef.current.stop();

        pulseLoopRef.current = null;
      }

      if (peerSubscription) {
        peerSubscription.remove();
      }
    };
  }, []);

  /* ============================================================
     PULSE
  ============================================================ */

  const startPulseAnimation = () => {
    if (pulseLoopRef.current) {
      pulseLoopRef.current.stop();
    }

    pulseAnim.setValue(1);

    pulseLoopRef.current = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.18,
          duration: 700,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),

        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 700,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );

    pulseLoopRef.current.start();
  };

  const stopPulseAnimation = () => {
    if (pulseLoopRef.current) {
      pulseLoopRef.current.stop();
      pulseLoopRef.current = null;
    }

    Animated.timing(pulseAnim, {
      toValue: 1,
      duration: 150,
      useNativeDriver: true,
    }).start();
  };

  /* ============================================================
     SCAN
  ============================================================ */

  const handleScan = async () => {
    if (isScanning || requestingAddress) {
      return;
    }

    setIsScanning(true);
    setDevices([]);

    startPulseAnimation();

    try {
      const result = await discoverDevices();

      if (!result) {
        setIsScanning(false);
        stopPulseAnimation();

        ToastAndroid.show("Unable to scan nearby devices", ToastAndroid.SHORT);
      }
    } catch (error) {
      console.error("Scan error:", error);

      setIsScanning(false);
      stopPulseAnimation();

      ToastAndroid.show("Scanning failed", ToastAndroid.SHORT);
    }
  };

  useEffect(() => {
    if (!isScanning) {
      stopPulseAnimation();
    }
  }, [isScanning]);

  /* ============================================================
     FRIEND
  ============================================================ */

  const handleAddFriend = async (device) => {
    const address = String(device?.deviceAddress || "").trim();

    const name = device?.deviceName || device?.name || "Nearby Device";

    if (!address) {
      ToastAndroid.show("Device address not available", ToastAndroid.SHORT);
      return;
    }

    if (requestingAddress) return;

    setRequestingAddress(address);

    ToastAndroid.show(`Requesting ${name}...`, ToastAndroid.SHORT);

    try {
      const ok = await connectAndRequestFriend(address);

      if (ok) {
        ToastAndroid.show("Friend request sent", ToastAndroid.SHORT);
      } else {
        ToastAndroid.show("Could not reach device", ToastAndroid.SHORT);
      }
    } catch (error) {
      console.error("Friend request error:", error);

      ToastAndroid.show("Request failed", ToastAndroid.SHORT);
    } finally {
      setRequestingAddress(null);
    }
  };

  const alreadyKnown = useCallback(
    (address) =>
      contacts.some((c) => c.deviceAddress === address) ||
      sentRequests.some((r) => r.deviceAddress === address),
    [contacts, sentRequests],
  );

  /* ============================================================
     DEVICE CARD
  ============================================================ */

  const renderDevice = ({ item }) => {
    const address = String(item?.deviceAddress || "").trim();

    const name = item?.deviceName || item?.name || "Unknown Device";

    const isRequesting = requestingAddress === address;

    const known = alreadyKnown(address);

    return (
      <Pressable
        onPress={() => !known && handleAddFriend(item)}
        disabled={Boolean(requestingAddress) || known}
        android_ripple={{
          color: "#DBEAFE",
        }}
        style={({ pressed }) => [
          styles.deviceCard,
          pressed && styles.deviceCardPressed,
          isRequesting && styles.deviceCardConnecting,
        ]}
      >
        <View style={styles.deviceIcon}>
          {isRequesting ? (
            <ActivityIndicator size="small" color="#2563EB" />
          ) : (
            <Feather name="smartphone" size={23} color="#2563EB" />
          )}
        </View>

        <View style={styles.deviceInfo}>
          <Text style={styles.deviceName} numberOfLines={1}>
            {name}
          </Text>

          <Text style={styles.deviceAddress} numberOfLines={1}>
            {address || "Address unavailable"}
          </Text>

          <View style={styles.onlineRow}>
            <View style={styles.onlineDot} />

            <Text style={styles.onlineText}>Nearby • Available</Text>
          </View>
        </View>

        <View style={styles.connectArea}>
          {isRequesting ? (
            <Text style={styles.connectingText}>Sending...</Text>
          ) : known ? (
            <Text style={styles.knownText}>Requested</Text>
          ) : (
            <>
              <Text style={styles.connectText}>Add</Text>

              <Feather name="user-plus" size={19} color="#2563EB" />
            </>
          )}
        </View>
      </Pressable>
    );
  };

  /* ============================================================
     CONTACT
  ============================================================ */

  const renderContact = ({ item }) => {
    const meta = STATUS_META[item.status] || STATUS_META.out_of_range;

    return (
      <Pressable
        onPress={() =>
          navigation.navigate("Chat", {
            peerId: item.peerId,
            contactName: item.deviceName,
          })
        }
        android_ripple={{
          color: "#DBEAFE",
        }}
        style={({ pressed }) => [
          styles.contactCard,
          pressed && styles.deviceCardPressed,
        ]}
      >
        <View style={styles.deviceIcon}>
          <Feather name="user" size={22} color="#2563EB" />
        </View>

        <View style={styles.deviceInfo}>
          <Text style={styles.deviceName} numberOfLines={1}>
            {item.deviceName}
          </Text>

          <View style={styles.onlineRow}>
            <View
              style={[
                styles.onlineDot,
                {
                  backgroundColor: meta.color,
                },
              ]}
            />

            <Text
              style={[
                styles.onlineText,
                {
                  color: meta.color,
                },
              ]}
            >
              {meta.label}
            </Text>
          </View>
        </View>

        <Feather name="chevron-right" size={20} color="#94A3B8" />
      </Pressable>
    );
  };

  /* ============================================================
     GROUP CARD
  ============================================================ */

  const renderGroup = ({ item }) => {
    const lastMessage = item?.messages?.[item.messages.length - 1];

    const memberCount = Array.isArray(item.memberIds)
      ? item.memberIds.length
      : 0;

    return (
      <Pressable
        onPress={() =>
          navigation.navigate("GroupChat", {
            groupId: item.id,
            groupName: item.name || "Group",
          })
        }
        android_ripple={{
          color: "#DCFCE7",
        }}
        style={({ pressed }) => [
          styles.groupCard,
          pressed && styles.groupCardPressed,
        ]}
      >
        <View style={styles.groupIcon}>
          <Feather name="users" size={22} color="#15803D" />
        </View>

        <View style={styles.groupInfo}>
          <Text style={styles.groupName} numberOfLines={1}>
            {item.name || "Group"}
          </Text>

          <Text style={styles.groupPreview} numberOfLines={1}>
            {lastMessage?.text || `${memberCount} members`}
          </Text>
        </View>

        <Feather name="chevron-right" size={20} color="#94A3B8" />
      </Pressable>
    );
  };

  /* ============================================================
     EMPTY
  ============================================================ */

  const renderEmpty = () => {
    if (isScanning) {
      return (
        <View style={styles.emptyBox}>
          <ActivityIndicator size="small" color="#2563EB" />

          <Text style={styles.emptyTitle}>Searching nearby...</Text>

          <Text style={styles.emptyText}>
            Keep WiFi Direct enabled on both phones.
          </Text>
        </View>
      );
    }

    return (
      <View style={styles.emptyBox}>
        <View style={styles.emptyIcon}>
          <Feather name="smartphone" size={25} color="#64748B" />
        </View>

        <Text style={styles.emptyTitle}>No nearby devices</Text>

        <Text style={styles.emptyText}>
          Tap Scan and keep both phones nearby.
        </Text>
      </View>
    );
  };

  /* ============================================================
     UI
  ============================================================ */

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.logoCircle}>
          <Feather name="shield" size={27} color="#FFFFFF" />
        </View>

        <Text style={styles.title}>SafeZone</Text>

        <Text style={styles.subtitle}>Secure Offline Network</Text>
      </View>

      {pendingRequests.length > 0 && (
        <Pressable
          style={styles.requestsBanner}
          onPress={() => navigation.navigate("Requests")}
        >
          <Feather name="user-plus" size={16} color="#2563EB" />

          <Text style={styles.requestsBannerText}>
            {pendingRequests.length} friend request
            {pendingRequests.length > 1 ? "s" : ""} waiting
          </Text>

          <Feather name="chevron-right" size={18} color="#2563EB" />
        </Pressable>
      )}

      {contacts.length > 0 && (
        <Pressable
          style={styles.groupBanner}
          onPress={() => navigation.navigate("GroupCreate")}
        >
          <Feather name="users" size={16} color="#15803D" />

          <Text style={styles.groupBannerText}>Start a group chat</Text>

          <Feather name="chevron-right" size={18} color="#15803D" />
        </Pressable>
      )}

      {/* ========================================================
          GROUP LIST
      ======================================================== */}

      {groups.length > 0 && (
        <View style={styles.groupSection}>
          <View style={styles.listHeaderRow}>
            <Text style={styles.listTitle}>Your Groups</Text>

            <Text style={styles.groupCount}>{groups.length}</Text>
          </View>

          <FlatList
            data={groups}
            keyExtractor={(item) => String(item.id)}
            renderItem={renderGroup}
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{
              paddingRight: 18,
            }}
          />
        </View>
      )}

      {/* ========================================================
          SCAN
      ======================================================== */}

      <View style={styles.scanSection}>
        <Animated.View
          style={[
            styles.scanOuter,
            {
              transform: [
                {
                  scale: isScanning ? pulseAnim : 1,
                },
              ],
            },
          ]}
        >
          <Pressable
            onPress={handleScan}
            disabled={isScanning || Boolean(requestingAddress)}
            android_ripple={{
              color: "#1D4ED8",
            }}
            style={({ pressed }) => [
              styles.scanButton,
              pressed && styles.scanButtonPressed,
            ]}
          >
            {isScanning ? (
              <ActivityIndicator size="large" color="#FFFFFF" />
            ) : (
              <Feather name="radio" size={31} color="#FFFFFF" />
            )}
          </Pressable>
        </Animated.View>

        <Text style={styles.scanTitle}>
          {isScanning ? "Scanning nearby devices" : "Scan for nearby phones"}
        </Text>

        <Text style={styles.scanSubtitle}>
          Both phones should have WiFi Direct enabled
        </Text>
      </View>

      {/* ========================================================
          NEARBY
      ======================================================== */}

      {devices.length > 0 && (
        <View style={styles.listSection}>
          <Text style={styles.listTitle}>Nearby</Text>

          <FlatList
            data={devices}
            keyExtractor={(item, index) => String(item?.deviceAddress || index)}
            renderItem={renderDevice}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{
              paddingBottom: 6,
            }}
          />
        </View>
      )}

      {/* ========================================================
          CONTACTS
      ======================================================== */}

      <View style={styles.listSection}>
        <View style={styles.listHeaderRow}>
          <Text style={styles.listTitle}>Your Contacts</Text>

          {contacts.some((c) => c.status === "online") && (
            <View style={styles.foundBadge}>
              <View style={styles.badgeDot} />

              <Text style={styles.foundBadgeText}>Someone's online</Text>
            </View>
          )}
        </View>

        <FlatList
          data={contacts}
          keyExtractor={(item) => item.peerId}
          renderItem={renderContact}
          ListEmptyComponent={renderEmpty}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.listContent,
            contacts.length === 0 && styles.listEmptyContent,
          ]}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },

  header: {
    alignItems: "center",
    paddingTop: 42,
    paddingBottom: 10,
  },

  logoCircle: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: "#2563EB",
    alignItems: "center",
    justifyContent: "center",
    elevation: 5,
  },

  title: {
    marginTop: 10,
    fontSize: 27,
    fontWeight: "800",
    color: "#0F172A",
  },

  subtitle: {
    marginTop: 3,
    fontSize: 13,
    color: "#64748B",
  },

  requestsBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#EFF6FF",
    marginHorizontal: 18,
    marginTop: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#BFDBFE",
  },

  requestsBannerText: {
    flex: 1,
    marginLeft: 8,
    fontSize: 13,
    fontWeight: "700",
    color: "#1D4ED8",
  },

  groupBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F0FDF4",
    marginHorizontal: 18,
    marginTop: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#BBF7D0",
  },

  groupBannerText: {
    flex: 1,
    marginLeft: 8,
    fontSize: 13,
    fontWeight: "700",
    color: "#15803D",
  },

  /* GROUPS */

  groupSection: {
    paddingLeft: 18,
    marginTop: 10,
    marginBottom: 4,
  },

  groupCount: {
    fontSize: 11,
    fontWeight: "800",
    color: "#15803D",
    backgroundColor: "#DCFCE7",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },

  groupCard: {
    width: 210,
    minHeight: 70,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginRight: 10,
    borderWidth: 1,
    borderColor: "#DCFCE7",
  },

  groupCardPressed: {
    backgroundColor: "#F0FDF4",
    borderColor: "#86EFAC",
  },

  groupIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: "#F0FDF4",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },

  groupInfo: {
    flex: 1,
    minWidth: 0,
  },

  groupName: {
    fontSize: 14,
    fontWeight: "800",
    color: "#1E293B",
  },

  groupPreview: {
    fontSize: 10,
    color: "#94A3B8",
    marginTop: 4,
  },

  /* SCAN */

  scanSection: {
    alignItems: "center",
    paddingTop: 10,
    paddingBottom: 16,
  },

  scanOuter: {
    width: 92,
    height: 92,
    alignItems: "center",
    justifyContent: "center",
  },

  scanButton: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: "#2563EB",
    alignItems: "center",
    justifyContent: "center",
    elevation: 7,
  },

  scanButtonPressed: {
    transform: [
      {
        scale: 0.94,
      },
    ],
    backgroundColor: "#1D4ED8",
  },

  scanTitle: {
    marginTop: 10,
    fontSize: 15,
    fontWeight: "700",
    color: "#1E293B",
  },

  scanSubtitle: {
    marginTop: 4,
    fontSize: 12,
    color: "#94A3B8",
  },

  /* LIST */

  listSection: {
    flex: 1,
    paddingHorizontal: 18,
    marginBottom: 4,
  },

  listHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },

  listTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#0F172A",
    marginBottom: 6,
  },

  foundBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: "#DCFCE7",
  },

  badgeDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: "#16A34A",
    marginRight: 5,
  },

  foundBadgeText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#15803D",
  },

  listContent: {
    paddingBottom: 24,
  },

  listEmptyContent: {
    flexGrow: 1,
  },

  deviceCard: {
    minHeight: 78,
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    paddingHorizontal: 13,
    paddingVertical: 11,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    elevation: 2,
  },

  contactCard: {
    minHeight: 72,
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    paddingHorizontal: 13,
    paddingVertical: 11,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },

  deviceCardPressed: {
    backgroundColor: "#EFF6FF",
    borderColor: "#BFDBFE",
    transform: [
      {
        scale: 0.985,
      },
    ],
  },

  deviceCardConnecting: {
    borderColor: "#93C5FD",
    backgroundColor: "#EFF6FF",
  },

  deviceIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: "#EFF6FF",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },

  deviceInfo: {
    flex: 1,
    minWidth: 0,
  },

  deviceName: {
    fontSize: 15,
    fontWeight: "800",
    color: "#1E293B",
  },

  deviceAddress: {
    fontSize: 10,
    color: "#94A3B8",
    marginTop: 3,
  },

  onlineRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 5,
  },

  onlineDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#22C55E",
    marginRight: 5,
  },

  onlineText: {
    fontSize: 10,
    fontWeight: "600",
    color: "#16A34A",
  },

  connectArea: {
    minWidth: 65,
    alignItems: "flex-end",
    justifyContent: "center",
    marginLeft: 6,
  },

  connectText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#2563EB",
    marginBottom: 2,
  },

  connectingText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#2563EB",
    textAlign: "right",
  },

  knownText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#94A3B8",
    textAlign: "right",
  },

  emptyBox: {
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 35,
    paddingVertical: 30,
  },

  emptyIcon: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: "#E2E8F0",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },

  emptyTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#334155",
    textAlign: "center",
  },

  emptyText: {
    fontSize: 12,
    color: "#94A3B8",
    textAlign: "center",
    marginTop: 5,
    lineHeight: 18,
  },
});

export default HomeScreen;
