import { Feather } from "@expo/vector-icons";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert,
  Animated,
  Dimensions,
  Easing,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  ToastAndroid,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { subscribeOnPeersUpdates } from "react-native-wifi-p2p";

import {
  cancelFriendRequest,
  connectAndRequestFriend,
  flushOutbox,
  getCachedPeerName,
  primePeerNameCache,
  respondToFriendRequest,
  startChatConnection,
  subscribeToPeerIdentity,
  unfriendUser,
} from "../services/socketService";

import {
  discoverDevices,
  getNearbyDevices,
  initWiFiDirect,
  requestWifiPermissions,
  stopDiscovery,
} from "../services/wifiService";

import { useChatStore } from "../store/useChatStore";
import { useContactStore } from "../store/useContactStore";

const { width } = Dimensions.get("window");

const HomeScreen = ({ navigation }) => {
  const [activeTabIndex, setActiveTabIndex] = useState(0);
  const [reqTab, setReqTab] = useState("received");
  const [chatTab, setChatTab] = useState("friends");

  const scrollViewRef = useRef(null);
  const slideAnim = useRef(new Animated.Value(0)).current;
  const radarPulse = useRef(new Animated.Value(0)).current;
  const radarRotate = useRef(new Animated.Value(0)).current;

  const contacts = useContactStore((s) => s.contacts);
  const pendingRequests = useContactStore((s) => s.pendingRequests);
  const sentRequests = useContactStore((s) => s.sentRequests);
  const rejectedRequests = useContactStore((s) => s.rejectedRequests);
  const loadContacts = useContactStore((s) => s.loadContacts);
  const syncPresenceFromScan = useContactStore((s) => s.syncPresenceFromScan);
  const deleteRejectedRequest = useContactStore((s) => s.deleteRejectedRequest);

  const conversations = useChatStore((s) => s.conversations);
  const loadMessages = useChatStore((s) => s.loadMessages);

  const totalUnread = Object.values(conversations).reduce(
    (total, convo) => total + Number(convo?.unreadCount || 0),
    0,
  );
  const groups = Object.values(conversations).filter(
    (c) => c?.type === "group",
  );

  const [devices, setDevices] = useState([]);
  const [isScanning, setIsScanning] = useState(false);
  const [requestingAddress, setRequestingAddress] = useState(null);
  const [peerNames, setPeerNames] = useState({});
  const [localSent, setLocalSent] = useState(new Set());
  const [optimisticSent, setOptimisticSent] = useState([]);
  // NAYA: Bluetooth jaisa auto-scan toggle — Discover tab khulte hi ye true
  // hota hai, isse background me khud discovery chalti rehti hai.
  const [autoScanEnabled, setAutoScanEnabled] = useState(true);
  const autoScanTimerRef = useRef(null);

  useEffect(() => {
    let mounted = true;
    let peerSub = null;
    let unsubscribeIdentity = null;

    const setup = async () => {
      if (typeof loadMessages === "function") await loadMessages();
      if (typeof loadContacts === "function") await loadContacts();

      const cached = await primePeerNameCache();
      if (mounted) setPeerNames((prev) => ({ ...cached, ...prev }));

      const permission = await requestWifiPermissions();
      if (!permission) return;

      const initialized = await initWiFiDirect();
      if (!initialized) return;

      if (typeof startChatConnection === "function")
        await startChatConnection();

      peerSub = subscribeOnPeersUpdates(({ devices: found }) => {
        if (!mounted) return;
        const safe = Array.isArray(found) ? found : [];
        setDevices(safe);
        if (typeof syncPresenceFromScan === "function")
          syncPresenceFromScan(safe);
      });

      unsubscribeIdentity = subscribeToPeerIdentity((data) => {
        if (!mounted || !data?.deviceAddress || !data?.name) return;
        setPeerNames((prev) => ({ ...prev, [data.deviceAddress]: data.name }));
      });
    };

    setup();

    const timer = setInterval(async () => {
      if (!mounted) return;
      if (typeof flushOutbox === "function") await flushOutbox();
      try {
        const nearby = await getNearbyDevices();
        if (mounted && Array.isArray(nearby)) {
          setDevices(nearby);
          if (typeof syncPresenceFromScan === "function")
            syncPresenceFromScan(nearby);
        }
      } catch {}
    }, 5000);

    return () => {
      mounted = false;
      clearInterval(timer);
      if (peerSub) peerSub.remove();
      if (unsubscribeIdentity) unsubscribeIdentity();
      stopDiscovery();
    };
  }, []);

  // Jab koi optimistic "sent" request contact ban jaaye (accept ho jaaye),
  // to use local optimisticSent list se hata do taaki stale card na dikhe.
  useEffect(() => {
    if (!optimisticSent.length) return;
    const stillPending = optimisticSent.filter(
      (opt) => !contacts.some((c) => c.deviceAddress === opt.deviceAddress),
    );
    if (stillPending.length !== optimisticSent.length) {
      setOptimisticSent(stillPending);
    }
  }, [contacts, optimisticSent]);

  // NAYA: Bluetooth ki tarah auto-scan — Discover tab active hote hi (aur
  // autoScanEnabled true hone tak) khud-ba-khud har ~4s me discovery
  // dobara chalti hai, koi button dabane ki zarurat nahi. Tab se hatte
  // hi ya pause karne par ye ruk jaata hai (battery bachane ke liye).
  useEffect(() => {
    if (activeTabIndex !== 1 || !autoScanEnabled) {
      setIsScanning(false);
      if (autoScanTimerRef.current) {
        clearInterval(autoScanTimerRef.current);
        autoScanTimerRef.current = null;
      }
      return;
    }

    let cancelled = false;
    setIsScanning(true);
    startRadarAnimations();

    const runDiscovery = async () => {
      try {
        const result = await discoverDevices();
        if (!cancelled && Array.isArray(result)) {
          setDevices(result);
          if (typeof syncPresenceFromScan === "function")
            syncPresenceFromScan(result);
        }
      } catch {}
    };

    runDiscovery();
    autoScanTimerRef.current = setInterval(runDiscovery, 4000);

    return () => {
      cancelled = true;
      if (autoScanTimerRef.current) {
        clearInterval(autoScanTimerRef.current);
        autoScanTimerRef.current = null;
      }
    };
  }, [activeTabIndex, autoScanEnabled]);

  const startRadarAnimations = () => {
    radarPulse.setValue(0);
    radarRotate.setValue(0);
    Animated.loop(
      Animated.timing(radarPulse, {
        toValue: 1,
        duration: 2500,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      }),
    ).start();
    Animated.loop(
      Animated.timing(radarRotate, {
        toValue: 1,
        duration: 4000,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    ).start();
  };

  // Manual pause/resume — auto-scan already chalti rehti hai Discover tab
  // khulte hi, ye button sirf battery bachane ke liye rok/chalu karne ka option deta hai.
  const handleStopScan = async () => {
    await stopDiscovery();
    setAutoScanEnabled(false);
  };

  const handleResumeScan = () => {
    setAutoScanEnabled(true);
  };

  const isRequestSent = useCallback(
    (address) => {
      const clean = String(address || "").trim();
      return (
        sentRequests.some((r) => r.deviceAddress === clean) ||
        localSent.has(clean)
      );
    },
    [sentRequests, localSent],
  );

  const visibleDevices = devices.filter((device) => {
    const address = String(device?.deviceAddress || "").trim();
    if (!address) return false;
    const isContact = contacts.some(
      (c) => String(c.deviceAddress || "").trim() === address,
    );
    return !isContact;
  });

  const handleAddFriend = async (device) => {
    const address = String(device?.deviceAddress || "").trim();
    if (!address) return;
    setRequestingAddress(address);

    try {
      const ok = await connectAndRequestFriend(address);
      if (ok) {
        setLocalSent((prev) => new Set(prev).add(address));
        const deviceRealName =
          peerNames[address] ||
          getCachedPeerName(address) ||
          device.deviceName ||
          device.name ||
          "SafeZone User";
        setOptimisticSent((prev) => [
          ...prev,
          {
            deviceAddress: address,
            toName: deviceRealName,
            status: "pending",
            optimisticId: Date.now(),
          },
        ]);
        ToastAndroid.show("Friend request sent!", ToastAndroid.SHORT);
      } else {
        ToastAndroid.show("Unable to connect", ToastAndroid.SHORT);
      }
    } catch (error) {
      ToastAndroid.show("Failed to send request", ToastAndroid.SHORT);
    } finally {
      setRequestingAddress(null);
    }
  };

  const handleCancelRequest = async (item) => {
    try {
      if (typeof cancelFriendRequest === "function") {
        await cancelFriendRequest(item.requestId || item.deviceAddress);
      }
      setOptimisticSent((prev) =>
        prev.filter((r) => r.deviceAddress !== item.deviceAddress),
      );
      setLocalSent((prev) => {
        const newSet = new Set(prev);
        newSet.delete(item.deviceAddress);
        return newSet;
      });
      ToastAndroid.show("Request cancelled", ToastAndroid.SHORT);
    } catch (error) {
      ToastAndroid.show("Failed to cancel", ToastAndroid.SHORT);
    }
  };

  const handleUnfriend = (peerId, contactName, deviceAddress) => {
    Alert.alert(
      "Unfriend User",
      `Are you sure you want to unfriend ${contactName}?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Unfriend",
          style: "destructive",
          onPress: async () => {
            try {
              if (typeof unfriendUser === "function") {
                await unfriendUser(peerId, deviceAddress, contactName);
                ToastAndroid.show("User unfriended", ToastAndroid.SHORT);
              }
            } catch (error) {
              ToastAndroid.show("Failed to unfriend", ToastAndroid.SHORT);
            }
          },
        },
      ],
    );
  };

  const handleDeleteRejected = (item) => {
    const label = item.fromName || item.toName || "this request";
    Alert.alert(
      "Delete Permanently",
      `Remove ${label} from the rejected list? This cannot be undone.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              if (typeof deleteRejectedRequest === "function") {
                await deleteRejectedRequest(
                  item.requestId ||
                    item.toPeerId ||
                    item.fromPeerId ||
                    item.deviceAddress,
                );
              }
              ToastAndroid.show("Deleted", ToastAndroid.SHORT);
            } catch (error) {
              ToastAndroid.show("Failed to delete", ToastAndroid.SHORT);
            }
          },
        },
      ],
    );
  };

  const handleTabPress = (index) => {
    setActiveTabIndex(index);
    scrollViewRef.current?.scrollTo({ x: index * width, animated: true });
  };

  const onMomentumScrollEnd = (e) => {
    const newIndex = Math.round(e.nativeEvent.contentOffset.x / width);
    setActiveTabIndex(newIndex);
  };

  useEffect(() => {
    Animated.spring(slideAnim, {
      toValue: activeTabIndex * (width / 3),
      useNativeDriver: true,
      bounciness: 4,
    }).start();
  }, [activeTabIndex]);

  const spin = radarRotate.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "360deg"],
  });

  const displaySentRequests = [
    ...optimisticSent.filter(
      (opt) =>
        !sentRequests.some((real) => real.deviceAddress === opt.deviceAddress),
    ),
    ...sentRequests,
  ];

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.navigate("Profile")}
          style={styles.profileBtn}
        >
          <Feather name="user" size={20} color="#3B82F6" />
        </TouchableOpacity>
        <Text style={styles.logoText}>SafeZone</Text>
      </View>

      <View style={styles.tabBar}>
        {["Chats", "Discover", "Requests"].map((tab, idx) => (
          <TouchableOpacity
            key={tab}
            style={styles.tabItem}
            onPress={() => handleTabPress(idx)}
          >
            <View style={styles.tabLabelRow}>
              <Text
                style={[
                  styles.tabText,
                  activeTabIndex === idx && styles.tabTextActive,
                ]}
              >
                {tab}
              </Text>
              {tab === "Requests" && pendingRequests.length > 0 && (
                <View style={styles.tabBadge}>
                  <Text style={styles.tabBadgeText}>
                    {pendingRequests.length > 99
                      ? "99+"
                      : pendingRequests.length}
                  </Text>
                </View>
              )}
              {tab === "Chats" && totalUnread > 0 && (
                <View style={styles.tabBadge}>
                  <Text style={styles.tabBadgeText}>
                    {totalUnread > 99 ? "99+" : totalUnread}
                  </Text>
                </View>
              )}
            </View>
          </TouchableOpacity>
        ))}
        <Animated.View
          style={[
            styles.tabIndicator,
            { transform: [{ translateX: slideAnim }] },
          ]}
        />
      </View>

      <ScrollView
        ref={scrollViewRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onMomentumScrollEnd}
      >
        {/* TAB 1: CHATS */}
        <View style={{ width }}>
          <View style={styles.subTabs}>
            <Pressable
              style={[
                styles.subTab,
                chatTab === "friends" && styles.subTabActive,
              ]}
              onPress={() => setChatTab("friends")}
            >
              <Text
                style={[
                  styles.subTabText,
                  chatTab === "friends" && styles.subTabTextActive,
                ]}
              >
                FRIENDS
              </Text>
            </Pressable>
            <Pressable
              style={[
                styles.subTab,
                chatTab === "groups" && styles.subTabActive,
              ]}
              onPress={() => setChatTab("groups")}
            >
              <Text
                style={[
                  styles.subTabText,
                  chatTab === "groups" && styles.subTabTextActive,
                ]}
              >
                GROUPS
              </Text>
            </Pressable>
          </View>

          {chatTab === "friends" ? (
            <FlatList
              data={contacts}
              keyExtractor={(item) => item.peerId}
              contentContainerStyle={{ padding: 16 }}
              ListEmptyComponent={
                <View style={styles.emptyBox}>
                  <Feather name="users" size={30} color="#94A3B8" />
                  <Text style={styles.emptyText}>No friends added yet</Text>
                </View>
              }
              renderItem={({ item }) => {
                const unread = Number(
                  conversations[item.peerId]?.unreadCount || 0,
                );
                const contactName =
                  item.deviceName || item.name || "SafeZone User";
                return (
                  <Pressable
                    style={styles.card}
                    onPress={() =>
                      navigation.navigate("Chat", {
                        peerId: item.peerId,
                        contactName,
                      })
                    }
                    onLongPress={() =>
                      handleUnfriend(
                        item.peerId,
                        contactName,
                        item.deviceAddress,
                      )
                    }
                  >
                    <View style={styles.iconBg}>
                      <Feather name="user" size={20} color="#3B82F6" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <View style={styles.nameRow}>
                        <Text style={styles.cardTitle} numberOfLines={1}>
                          {contactName}
                        </Text>
                        {unread > 0 && (
                          <View style={styles.unreadBadge}>
                            <Text style={styles.unreadBadgeText}>
                              {unread > 99 ? "99+" : unread}
                            </Text>
                          </View>
                        )}
                      </View>
                      <Text
                        style={{
                          fontSize: 12,
                          marginTop: 2,
                          color:
                            item.status === "online"
                              ? "#22C55E"
                              : item.status === "offline"
                                ? "#F59E0B"
                                : "#94A3B8",
                        }}
                      >
                        {item.status === "online"
                          ? "● Online"
                          : item.status === "offline"
                            ? "○ Nearby (offline)"
                            : "○ Out of range"}
                      </Text>
                    </View>
                    <Feather name="chevron-right" size={19} color="#94A3B8" />
                  </Pressable>
                );
              }}
            />
          ) : (
            <View style={{ padding: 16, flex: 1 }}>
              <TouchableOpacity
                style={styles.createGroupBtn}
                onPress={() => navigation.navigate("GroupCreate")}
              >
                <Feather
                  name="users"
                  size={18}
                  color="#fff"
                  style={{ marginRight: 8 }}
                />
                <Text
                  style={{ color: "#fff", fontWeight: "bold", fontSize: 16 }}
                >
                  + Create Group
                </Text>
              </TouchableOpacity>
              <FlatList
                data={groups}
                keyExtractor={(item) => item.id}
                renderItem={({ item }) => {
                  const groupUnread = Number(
                    conversations[item.id]?.unreadCount || 0,
                  );
                  return (
                    <Pressable
                      style={styles.card}
                      onPress={() =>
                        navigation.navigate("GroupChat", {
                          groupId: item.id,
                          groupName: item.name,
                        })
                      }
                    >
                      <View
                        style={[styles.iconBg, { backgroundColor: "#D1FAE5" }]}
                      >
                        <Feather name="users" size={20} color="#10B981" />
                        {groupUnread > 0 && <View style={styles.greenDot} />}
                      </View>
                      <View style={{ flex: 1 }}>
                        <View style={styles.nameRow}>
                          <Text style={styles.cardTitle}>{item.name}</Text>
                          {groupUnread > 0 && (
                            <View style={styles.unreadBadge}>
                              <Text style={styles.unreadBadgeText}>
                                {groupUnread}
                              </Text>
                            </View>
                          )}
                        </View>
                        <Text
                          style={{
                            fontSize: 11,
                            color: "#64748B",
                            marginTop: 2,
                          }}
                        >
                          Secure mesh group
                        </Text>
                      </View>
                      <Feather name="chevron-right" size={20} color="#94A3B8" />
                    </Pressable>
                  );
                }}
              />
            </View>
          )}
        </View>

        {/* TAB 2: DISCOVER */}
        <View style={{ width }}>
          <View style={styles.scanSection}>
            {isScanning ? (
              <View style={styles.radarContainer}>
                <Animated.View
                  style={[
                    styles.radarPulseRing,
                    {
                      transform: [
                        {
                          scale: radarPulse.interpolate({
                            inputRange: [0, 1],
                            outputRange: [0.5, 2.2],
                          }),
                        },
                      ],
                      opacity: radarPulse.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0.8, 0],
                      }),
                    },
                  ]}
                />
                <View style={styles.radarCore}>
                  <Animated.View
                    style={[
                      styles.radarSweep,
                      { transform: [{ rotate: spin }] },
                    ]}
                  />
                  <TouchableOpacity
                    style={styles.stopBtn}
                    onPress={handleStopScan}
                  >
                    <Feather name="square" size={18} color="#fff" />
                  </TouchableOpacity>
                </View>
                <Text style={styles.scanningText}>
                  Auto-searching nearby devices...
                </Text>
              </View>
            ) : (
              <TouchableOpacity
                style={styles.scanBtn}
                onPress={handleResumeScan}
              >
                <Feather
                  name="wifi"
                  size={18}
                  color="#fff"
                  style={{ marginRight: 8 }}
                />
                <Text
                  style={{ color: "#fff", fontWeight: "bold", fontSize: 15 }}
                >
                  Resume Auto-Scan
                </Text>
              </TouchableOpacity>
            )}
          </View>
          <FlatList
            data={visibleDevices}
            keyExtractor={(item, idx) => item.deviceAddress || idx.toString()}
            renderItem={({ item }) => {
              const requestAlreadySent = isRequestSent(item.deviceAddress);
              const isSendingCurrently =
                requestingAddress === item.deviceAddress;
              return (
                <View style={styles.card}>
                  <View style={styles.iconBg}>
                    <Feather name="smartphone" size={20} color="#3B82F6" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle} numberOfLines={1}>
                      {peerNames[item.deviceAddress] ||
                        getCachedPeerName(item.deviceAddress) ||
                        item.deviceName ||
                        item.name ||
                        "Nearby User"}
                    </Text>
                    <Text
                      style={{ fontSize: 11, color: "#64748B", marginTop: 2 }}
                    >
                      Available for connection
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={[
                      styles.addBtn,
                      requestAlreadySent && { backgroundColor: "#10B981" },
                      isSendingCurrently && { opacity: 0.6 },
                    ]}
                    disabled={isSendingCurrently || requestAlreadySent}
                    onPress={() => handleAddFriend(item)}
                  >
                    <Text
                      style={{
                        color: "#fff",
                        fontSize: 13,
                        fontWeight: "bold",
                      }}
                    >
                      {requestAlreadySent
                        ? "✓ Requested"
                        : isSendingCurrently
                          ? "Sending..."
                          : "Add Friend"}
                    </Text>
                  </TouchableOpacity>
                </View>
              );
            }}
            contentContainerStyle={{ padding: 16 }}
          />
        </View>

        {/* TAB 3: REQUESTS */}
        <View style={{ width }}>
          <View style={styles.subTabs}>
            {["received", "sent", "rejected"].map((tab) => (
              <Pressable
                key={tab}
                style={[styles.subTab, reqTab === tab && styles.subTabActive]}
                onPress={() => setReqTab(tab)}
              >
                <Text
                  style={[
                    styles.subTabText,
                    reqTab === tab && styles.subTabTextActive,
                  ]}
                >
                  {tab.toUpperCase()}
                </Text>
                {tab === "received" && pendingRequests.length > 0 && (
                  <View style={styles.smallCount}>
                    <Text style={styles.smallCountText}>
                      {pendingRequests.length}
                    </Text>
                  </View>
                )}
              </Pressable>
            ))}
          </View>
          <FlatList
            data={
              reqTab === "received"
                ? pendingRequests
                : reqTab === "sent"
                  ? displaySentRequests
                  : rejectedRequests
            }
            keyExtractor={(i, idx) =>
              i.requestId || i.optimisticId || i.toPeerId || idx.toString()
            }
            ListEmptyComponent={
              <View style={styles.emptyBox}>
                <Feather name="inbox" size={30} color="#94A3B8" />
                <Text style={styles.emptyText}>No {reqTab} requests found</Text>
              </View>
            }
            renderItem={({ item }) => {
              const alreadyResent =
                sentRequests.some(
                  (r) => r.deviceAddress === item.deviceAddress,
                ) || localSent.has(item.deviceAddress);
              return (
                <View style={styles.card}>
                  <View style={styles.iconBg}>
                    <Feather name="user-plus" size={20} color="#3B82F6" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>
                      {item.fromName || item.toName || "SafeZone User"}
                    </Text>
                    <Text
                      style={{ fontSize: 11, color: "#64748B", marginTop: 2 }}
                    >
                      {reqTab === "received"
                        ? "Wants to connect with you"
                        : reqTab === "sent"
                          ? "Request sent — waiting for response"
                          : "You rejected this request"}
                    </Text>
                  </View>

                  {reqTab === "received" && (
                    <View style={{ flexDirection: "row" }}>
                      <TouchableOpacity
                        style={styles.reqBtnY}
                        onPress={() => {
                          if (typeof respondToFriendRequest === "function")
                            respondToFriendRequest(item.requestId, true);
                        }}
                      >
                        <Feather name="check" color="#fff" size={16} />
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.reqBtnN}
                        onPress={() => {
                          if (typeof respondToFriendRequest === "function")
                            respondToFriendRequest(item.requestId, false);
                        }}
                      >
                        <Feather name="x" color="#fff" size={16} />
                      </TouchableOpacity>
                    </View>
                  )}

                  {reqTab === "sent" && (
                    <TouchableOpacity
                      style={[styles.reqBtnN, { backgroundColor: "#94A3B8" }]}
                      onPress={() => handleCancelRequest(item)}
                    >
                      <Feather name="x" color="#fff" size={16} />
                    </TouchableOpacity>
                  )}

                  {reqTab === "rejected" && (
                    <View
                      style={{ flexDirection: "row", alignItems: "center" }}
                    >
                      {!alreadyResent && (
                        <TouchableOpacity
                          style={styles.reqBtnY}
                          disabled={requestingAddress === item.deviceAddress}
                          onPress={() =>
                            handleAddFriend({
                              deviceAddress: item.deviceAddress,
                            })
                          }
                        >
                          <Feather
                            name={
                              requestingAddress === item.deviceAddress
                                ? "clock"
                                : "user-plus"
                            }
                            color="#fff"
                            size={16}
                          />
                        </TouchableOpacity>
                      )}
                      <TouchableOpacity
                        style={[styles.reqBtnN, { backgroundColor: "#94A3B8" }]}
                        onPress={() => handleDeleteRejected(item)}
                      >
                        <Feather name="trash-2" color="#fff" size={16} />
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              );
            }}
            contentContainerStyle={{ padding: 16 }}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F8FAFC" },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 16,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderColor: "#E2E8F0",
  },
  logoText: { fontSize: 22, fontWeight: "900", color: "#0F172A" },
  profileBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
  },
  tabBar: {
    flexDirection: "row",
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
    position: "relative",
  },
  tabItem: { width: width / 3, paddingVertical: 14, alignItems: "center" },
  tabLabelRow: { flexDirection: "row", alignItems: "center" },
  tabText: { fontSize: 14, fontWeight: "600", color: "#64748B" },
  tabTextActive: { color: "#3B82F6", fontWeight: "800" },
  tabIndicator: {
    position: "absolute",
    bottom: 0,
    left: 0,
    width: width / 3,
    height: 3,
    backgroundColor: "#3B82F6",
    borderRadius: 3,
  },
  tabBadge: {
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: "#22C55E",
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 5,
    paddingHorizontal: 5,
  },
  tabBadgeText: { color: "#FFFFFF", fontSize: 10, fontWeight: "900" },
  scanSection: {
    padding: 16,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderColor: "#E2E8F0",
    alignItems: "center",
  },
  scanBtn: {
    backgroundColor: "#3B82F6",
    flexDirection: "row",
    width: "100%",
    height: 50,
    borderRadius: 25,
    alignItems: "center",
    justifyContent: "center",
    elevation: 3,
  },
  createGroupBtn: {
    backgroundColor: "#10B981",
    flexDirection: "row",
    height: 50,
    borderRadius: 25,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
    elevation: 2,
    width: "100%",
  },
  radarContainer: {
    alignItems: "center",
    justifyContent: "center",
    height: 120,
    width: "100%",
  },
  radarPulseRing: {
    position: "absolute",
    width: 90,
    height: 90,
    borderRadius: 45,
    borderWidth: 2,
    borderColor: "#3B82F6",
    backgroundColor: "rgba(59, 130, 246, 0.1)",
  },
  radarCore: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "#EFF6FF",
    borderWidth: 1.5,
    borderColor: "#3B82F6",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  radarSweep: {
    position: "absolute",
    width: 32,
    height: 32,
    borderTopRightRadius: 32,
    backgroundColor: "rgba(59, 130, 246, 0.3)",
    top: 0,
    right: 0,
  },
  stopBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#EF4444",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 10,
  },
  scanningText: {
    marginTop: 10,
    color: "#3B82F6",
    fontWeight: "bold",
    fontSize: 13,
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    padding: 14,
    borderRadius: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    elevation: 1,
  },
  iconBg: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#EFF6FF",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  nameRow: { flexDirection: "row", alignItems: "center", maxWidth: "100%" },
  cardTitle: {
    fontSize: 15,
    fontWeight: "bold",
    color: "#1E293B",
    flexShrink: 1,
  },
  unreadBadge: {
    minWidth: 21,
    height: 21,
    borderRadius: 11,
    backgroundColor: "#22C55E",
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 7,
    paddingHorizontal: 5,
  },
  unreadBadgeText: { color: "#FFFFFF", fontSize: 10, fontWeight: "900" },
  addBtn: {
    backgroundColor: "#3B82F6",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  greenDot: {
    position: "absolute",
    top: 1,
    right: 1,
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: "#22C55E",
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },
  subTabs: {
    flexDirection: "row",
    margin: 16,
    backgroundColor: "#E2E8F0",
    borderRadius: 8,
    padding: 4,
  },
  subTab: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 8,
    borderRadius: 6,
    position: "relative",
  },
  subTabActive: { backgroundColor: "#fff", elevation: 2 },
  subTabText: { fontSize: 11, fontWeight: "bold", color: "#64748B" },
  subTabTextActive: { color: "#0F172A" },
  smallCount: {
    position: "absolute",
    right: 7,
    top: 3,
    minWidth: 15,
    height: 15,
    borderRadius: 8,
    backgroundColor: "#22C55E",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 3,
  },
  smallCountText: { color: "#fff", fontSize: 8, fontWeight: "900" },
  reqBtnY: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#22C55E",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 8,
  },
  reqBtnN: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#EF4444",
    alignItems: "center",
    justifyContent: "center",
  },
  emptyBox: { alignItems: "center", justifyContent: "center", paddingTop: 50 },
  emptyText: {
    marginTop: 10,
    fontSize: 14,
    fontWeight: "600",
    color: "#64748B",
  },
  emptySubText: { fontSize: 12, color: "#94A3B8", marginTop: 4 },
});

export default HomeScreen;
