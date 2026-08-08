import { Feather, MaterialCommunityIcons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect } from "@react-navigation/native";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Dimensions,
  Easing,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  ToastAndroid,
  TouchableOpacity,
  Vibration,
  View,
} from "react-native";
import { NetworkInfo } from "react-native-network-info";
import QRCode from "react-native-qrcode-svg";
import { SafeAreaView } from "react-native-safe-area-context";
import { subscribeOnPeersUpdates } from "react-native-wifi-p2p";
import { getLocalIdentity } from "../services/identityService";
import { startLanDiscovery } from "../services/lanDiscoveryService";

import {
  broadcastSOSNearby,
  cancelFriendRequest,
  connectAndRequestFriend,
  flushOutbox,
  getCachedPeerName,
  primePeerNameCache,
  respondToFriendRequest,
  sendSOSToAllContactsAndGroups,
  shareCurrentLocationWithContacts,
  startChatConnection,
  subscribeToPeerIdentity,
  subscribeToSOSAlerts,
  unfriendUser,
} from "../services/socketService";

import { syncLastSeenIfOnline } from "../services/supabase";

import {
  discoverDevices,
  getNearbyDevices,
  initWiFiDirect,
  requestWifiPermissions,
  stopDiscovery,
} from "../services/wifiService";

import { useChatStore } from "../store/useChatStore";
import { useContactStore } from "../store/useContactStore";
import { useSOSStore } from "../store/useSOSStore";

const { width } = Dimensions.get("window");
const SOS_COOLDOWN_MS = 30000;
const TAB_COUNT = 3;
const TAB_WIDTH = width / TAB_COUNT;

const HomeScreen = ({ navigation }) => {
  const [activeTabIndex, setActiveTabIndex] = useState(0);
  const [reqTab, setReqTab] = useState("received");
  const [chatTab, setChatTab] = useState("friends");
  const [isAdmin, setIsAdmin] = useState(false);

  const [sosChooseVisible, setSosChooseVisible] = useState(false);
  const [sosSending, setSosSending] = useState(false);
  const lastSosSentAtRef = useRef(0);

  const [qrVisible, setQrVisible] = useState(false);
  const [qrPayload, setQrPayload] = useState(null);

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

  const sosAlerts = useSOSStore((s) => s.alerts);
  const loadSOSAlerts = useSOSStore((s) => s.loadSOSAlerts);
  const markSOSRead = useSOSStore((s) => s.markSOSRead);

  const totalUnread = Object.values(conversations).reduce(
    (total, convo) => total + Number(convo?.unreadCount || 0),
    0,
  );
  const groups = Object.values(conversations).filter(
    (c) => c?.type === "group",
  );

  const sosList = Object.values(sosAlerts).sort(
    (a, b) =>
      (b.receivedAt || b.createdAt || 0) - (a.receivedAt || a.createdAt || 0),
  );
  const sosUnreadCount = sosList.filter((a) => !a.read).length;

  const chatsTabBadgeCount = totalUnread + pendingRequests.length;

  const [devices, setDevices] = useState([]);
  const [isScanning, setIsScanning] = useState(false);
  const [requestingAddress, setRequestingAddress] = useState(null);
  const [peerNames, setPeerNames] = useState({});
  const [localSent, setLocalSent] = useState(new Set());
  const [optimisticSent, setOptimisticSent] = useState([]);
  const [autoScanEnabled, setAutoScanEnabled] = useState(true);
  const autoScanTimerRef = useRef(null);

  useEffect(() => {
    let mounted = true;
    let peerSub = null;
    let unsubscribeIdentity = null;
    let unsubscribeSOS = null;

    const setup = async () => {
      if (typeof loadMessages === "function") await loadMessages();
      if (typeof loadContacts === "function") await loadContacts();
      if (typeof loadSOSAlerts === "function") await loadSOSAlerts();

      const cached = await primePeerNameCache();
      if (mounted) setPeerNames((prev) => ({ ...cached, ...prev }));

      try {
        const me = await getLocalIdentity();
        const ip = await NetworkInfo.getIPV4Address();
        if (mounted) {
          setQrPayload(
            JSON.stringify({ peerId: me.id, name: me.name, ip, port: 6000 }),
          );
        }
      } catch (error) {}

      const permission = await requestWifiPermissions();
      if (!permission) return;

      const initialized = await initWiFiDirect();
      if (!initialized) return;

      if (typeof startChatConnection === "function")
        await startChatConnection();

      startLanDiscovery();

      if (mounted && typeof shareCurrentLocationWithContacts === "function") {
        shareCurrentLocationWithContacts().catch(() => {});
      }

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

    unsubscribeSOS = subscribeToSOSAlerts(
      ({ fromName, message, isGroup, groupName }) => {
        if (!mounted) return;
        Vibration.vibrate([0, 400, 200, 400]);
        Alert.alert(
          `🆘 SOS from ${fromName || "Ora User"}${isGroup ? ` (${groupName})` : ""}`,
          message || "Emergency! I need help.",
          [{ text: "OK" }],
        );
      },
    );

    const timer = setInterval(async () => {
      if (!mounted) return;
      if (typeof flushOutbox === "function") await flushOutbox();
      syncLastSeenIfOnline();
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
      if (unsubscribeSOS) unsubscribeSOS();
      stopDiscovery();
    };
  }, []);

  useFocusEffect(
    useCallback(() => {
      const checkAdmin = async () => {
        const adminFlag = await AsyncStorage.getItem("@Ora_is_admin");
        setIsAdmin(adminFlag === "true");
      };
      checkAdmin();
    }, []),
  );

  useEffect(() => {
    if (!optimisticSent.length) return;
    const stillPending = optimisticSent.filter(
      (opt) => !contacts.some((c) => c.deviceAddress === opt.deviceAddress),
    );
    if (stillPending.length !== optimisticSent.length) {
      setOptimisticSent(stillPending);
    }
  }, [contacts, optimisticSent]);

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
    autoScanTimerRef.current = setInterval(runDiscovery, 1500);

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
          "Ora User";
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
      toValue: activeTabIndex * TAB_WIDTH,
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

  const isSosCoolingDown = () =>
    Date.now() - lastSosSentAtRef.current < SOS_COOLDOWN_MS;

  const handleSOSPress = () => {
    if (isSosCoolingDown()) {
      ToastAndroid.show(
        "SOS already sent recently. Please wait a bit.",
        ToastAndroid.SHORT,
      );
      return;
    }

    Alert.alert(
      "Send SOS Alert?",
      "Are you sure you want to send an SOS alert?",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Continue", onPress: () => setSosChooseVisible(true) },
      ],
    );
  };

  const handleSOSToContacts = async () => {
    setSosChooseVisible(false);
    setSosSending(true);
    try {
      const result = await sendSOSToAllContactsAndGroups(DEFAULT_SOS_TEXT);
      lastSosSentAtRef.current = Date.now();
      ToastAndroid.show(
        `SOS sent to ${result.deliveredToContacts}/${result.totalContacts} friends and ${result.totalGroups} group(s)`,
        ToastAndroid.LONG,
      );
    } catch (error) {
      ToastAndroid.show("Failed to send SOS", ToastAndroid.SHORT);
    } finally {
      setSosSending(false);
    }
  };

  const handleSOSNearby = async () => {
    setSosChooseVisible(false);
    setSosSending(true);
    try {
      const strangerAddresses = visibleDevices
        .map((d) => d.deviceAddress)
        .filter(Boolean);

      const [nearbyResult, contactsResult] = await Promise.all([
        broadcastSOSNearby(DEFAULT_SOS_TEXT, strangerAddresses),
        sendSOSToAllContactsAndGroups(DEFAULT_SOS_TEXT),
      ]);

      lastSosSentAtRef.current = Date.now();

      const nearbyCount = strangerAddresses.length;
      const friendsCount = contactsResult?.deliveredToContacts || 0;
      const totalFriends = contactsResult?.totalContacts || 0;
      const groupsCount = contactsResult?.totalGroups || 0;

      ToastAndroid.show(
        `SOS sent → Nearby: ${nearbyCount}, Friends: ${friendsCount}/${totalFriends}, Groups: ${groupsCount}`,
        ToastAndroid.LONG,
      );
    } catch (error) {
      ToastAndroid.show("Failed to send SOS", ToastAndroid.SHORT);
    } finally {
      setSosSending(false);
    }
  };

  const openSOSDetail = (alertId) => {
    markSOSRead(alertId);
    navigation.navigate("SOSDetail", { alertId });
  };

  const renderRequestsContent = () => (
    <View style={{ flex: 1 }}>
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
            sentRequests.some((r) => r.deviceAddress === item.deviceAddress) ||
            localSent.has(item.deviceAddress);
          return (
            <View style={styles.card}>
              <View style={styles.iconBg}>
                <Feather name="user-plus" size={20} color="#3B82F6" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle}>
                  {item.fromName || item.toName || "Ora User"}
                </Text>
                <Text style={{ fontSize: 11, color: "#64748B", marginTop: 2 }}>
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
                <View style={{ flexDirection: "row", alignItems: "center" }}>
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
  );

  const TABS = ["Chats", "Discover", "SOS"];

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.navigate("Profile")}
          style={styles.profileBtn}
        >
          <Feather name="user" size={20} color="#3B82F6" />
        </TouchableOpacity>

        <Text style={styles.logoText}>Ora</Text>

        {isAdmin ? (
          <TouchableOpacity
            onPress={() => navigation.navigate("AdminDashboard")}
            style={styles.adminBtn}
          >
            <Feather name="shield" size={20} color="#F59E0B" />
          </TouchableOpacity>
        ) : (
          <View style={{ width: 40 }} />
        )}
      </View>

      <View style={styles.tabBar}>
        {TABS.map((tab, idx) => (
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
              {tab === "Chats" && chatsTabBadgeCount > 0 && (
                <View style={styles.tabBadge}>
                  <Text style={styles.tabBadgeText}>
                    {chatsTabBadgeCount > 99 ? "99+" : chatsTabBadgeCount}
                  </Text>
                </View>
              )}
              {tab === "SOS" && sosUnreadCount > 0 && (
                <View style={[styles.tabBadge, { backgroundColor: "#EF4444" }]}>
                  <Text style={styles.tabBadgeText}>
                    {sosUnreadCount > 99 ? "99+" : sosUnreadCount}
                  </Text>
                </View>
              )}
            </View>
          </TouchableOpacity>
        ))}
        <Animated.View
          style={[
            styles.tabIndicator,
            { width: TAB_WIDTH, transform: [{ translateX: slideAnim }] },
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
            <Pressable
              style={[
                styles.subTab,
                chatTab === "requests" && styles.subTabActive,
              ]}
              onPress={() => setChatTab("requests")}
            >
              <Text
                style={[
                  styles.subTabText,
                  chatTab === "requests" && styles.subTabTextActive,
                ]}
              >
                REQUESTS
              </Text>
              {pendingRequests.length > 0 && (
                <View style={styles.smallCount}>
                  <Text style={styles.smallCountText}>
                    {pendingRequests.length}
                  </Text>
                </View>
              )}
            </Pressable>
          </View>

          {chatTab === "friends" && (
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
                const contactName = item.deviceName || item.name || "Ora User";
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
          )}

          {chatTab === "groups" && (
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

          {chatTab === "requests" && renderRequestsContent()}
        </View>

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

        <View style={{ width }}>
          <FlatList
            data={sosList}
            keyExtractor={(item) => item.alertId}
            contentContainerStyle={{ padding: 16 }}
            ListEmptyComponent={
              <View style={styles.emptyBox}>
                <Feather name="alert-triangle" size={30} color="#94A3B8" />
                <Text style={styles.emptyText}>No SOS alerts received</Text>
              </View>
            }
            renderItem={({ item }) => {
              const timeLabel = new Date(
                item.receivedAt || item.createdAt,
              ).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
              return (
                <Pressable
                  style={styles.card}
                  onPress={() => openSOSDetail(item.alertId)}
                >
                  <View style={[styles.iconBg, { backgroundColor: "#FEE2E2" }]}>
                    <Feather name="alert-triangle" size={20} color="#EF4444" />
                    {!item.read && <View style={styles.redDot} />}
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={styles.nameRow}>
                      <Text style={styles.cardTitle} numberOfLines={1}>
                        {item.fromName || "Ora User"}
                      </Text>
                      {item.isGroup && (
                        <View
                          style={[
                            styles.smallTag,
                            { backgroundColor: "#D1FAE5" },
                          ]}
                        >
                          <Text
                            style={[styles.smallTagText, { color: "#10B981" }]}
                          >
                            GROUP
                          </Text>
                        </View>
                      )}
                      {!item.isGroup && item.isStranger && (
                        <View
                          style={[
                            styles.smallTag,
                            { backgroundColor: "#FEF3C7" },
                          ]}
                        >
                          <Text
                            style={[styles.smallTagText, { color: "#B45309" }]}
                          >
                            STRANGER
                          </Text>
                        </View>
                      )}
                    </View>
                    <Text
                      style={{ fontSize: 12, color: "#64748B", marginTop: 2 }}
                      numberOfLines={1}
                    >
                      {item.message}
                    </Text>
                  </View>
                  <Text style={{ fontSize: 11, color: "#94A3B8" }}>
                    {timeLabel}
                  </Text>
                </Pressable>
              );
            }}
          />
        </View>
      </ScrollView>

      <TouchableOpacity
        style={styles.qrFab}
        onPress={() => setQrVisible(true)}
        activeOpacity={0.85}
      >
        <MaterialCommunityIcons name="qrcode" size={24} color="#fff" />
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.sosButton}
        onPress={handleSOSPress}
        disabled={sosSending}
        activeOpacity={0.8}
      >
        {sosSending ? (
          <Feather name="loader" size={22} color="#fff" />
        ) : (
          <Feather name="alert-triangle" size={22} color="#fff" />
        )}
      </TouchableOpacity>

      <Modal
        visible={sosChooseVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setSosChooseVisible(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setSosChooseVisible(false)}
        >
          <Pressable style={styles.sosChooseBox} onPress={() => {}}>
            <Text style={styles.sosChooseTitle}>Send SOS to?</Text>
            <Text style={styles.sosChooseSub}>
              Who would you like to send the SOS alert to?
            </Text>

            <TouchableOpacity
              style={styles.sosChooseOption}
              onPress={handleSOSToContacts}
            >
              <Feather name="users" size={18} color="#3B82F6" />
              <Text style={styles.sosChooseOptionText}>
                My Contacts & Groups
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.sosChooseOption}
              onPress={handleSOSNearby}
            >
              <Feather name="radio" size={18} color="#3B82F6" />
              <Text style={styles.sosChooseOptionText}>
                Nearby (Strangers Too)
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.sosCancelBtn}
              onPress={() => setSosChooseVisible(false)}
            >
              <Text style={styles.sosCancelText}>Cancel</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal
        visible={qrVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setQrVisible(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setQrVisible(false)}
        >
          <Pressable style={styles.qrBox} onPress={() => {}}>
            <Text style={styles.qrTitle}>Connect Instantly</Text>
            <Text style={styles.qrSub}>Share your code or scan a friend's</Text>

            <View style={styles.qrCodeWrap}>
              {qrPayload ? (
                <QRCode
                  value={qrPayload}
                  size={190}
                  color="#0F172A"
                  backgroundColor="#FFFFFF"
                />
              ) : (
                <ActivityIndicator size="small" color="#3B82F6" />
              )}
            </View>

            <View style={styles.qrStatusPill}>
              <View style={styles.qrStatusDot} />
              <Text style={styles.qrStatusText}>Visible to nearby devices</Text>
            </View>

            <TouchableOpacity
              style={styles.qrScanBtn}
              onPress={() => {
                setQrVisible(false);
                navigation.navigate("QRScan");
              }}
            >
              <Feather
                name="camera"
                size={18}
                color="#fff"
                style={{ marginRight: 6 }}
              />
              <Text style={styles.qrScanBtnText}>Scan a Friend's Code</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.qrCloseBtn}
              onPress={() => setQrVisible(false)}
            >
              <Text style={styles.qrCloseText}>Close</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
};

const DEFAULT_SOS_TEXT = "Emergency! I need help. Please respond.";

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
  adminBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#FEF3C7",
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
  tabItem: { width: TAB_WIDTH, paddingVertical: 14, alignItems: "center" },
  tabLabelRow: { flexDirection: "row", alignItems: "center" },
  tabText: { fontSize: 13, fontWeight: "600", color: "#64748B" },
  tabTextActive: { color: "#3B82F6", fontWeight: "800" },
  tabIndicator: {
    position: "absolute",
    bottom: 0,
    left: 0,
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
  redDot: {
    position: "absolute",
    top: 1,
    right: 1,
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: "#EF4444",
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },
  smallTag: {
    marginLeft: 7,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  smallTagText: { fontSize: 9, fontWeight: "900" },
  subTabs: {
    flexDirection: "row",
    margin: 16,
    backgroundColor: "#E2E8F0",
    borderRadius: 8,
    padding: 4,
  },
  subTab: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 8,
    borderRadius: 6,
    position: "relative",
  },
  subTabActive: { backgroundColor: "#fff", elevation: 2 },
  subTabText: { fontSize: 11, fontWeight: "bold", color: "#64748B" },
  subTabTextActive: { color: "#0F172A" },
  smallCount: {
    marginLeft: 5,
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

  qrFab: {
    position: "absolute",
    right: 20,
    bottom: 110,
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: "#3B82F6",
    alignItems: "center",
    justifyContent: "center",
    elevation: 6,
    shadowColor: "#3B82F6",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.4,
    shadowRadius: 6,
  },

  sosButton: {
    position: "absolute",
    right: 20,
    bottom: 50,
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: "#EF4444",
    alignItems: "center",
    justifyContent: "center",
    elevation: 6,
    shadowColor: "#EF4444",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.4,
    shadowRadius: 6,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.5)",
    justifyContent: "flex-end",
  },
  sosChooseBox: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    paddingBottom: 34,
  },
  sosChooseTitle: {
    fontSize: 18,
    fontWeight: "900",
    color: "#0F172A",
    textAlign: "center",
  },
  sosChooseSub: {
    fontSize: 12,
    color: "#64748B",
    textAlign: "center",
    marginTop: 4,
    marginBottom: 18,
  },
  sosChooseOption: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#EFF6FF",
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
  },
  sosChooseOptionText: {
    marginLeft: 10,
    fontSize: 15,
    fontWeight: "700",
    color: "#0F172A",
  },
  sosCancelBtn: {
    marginTop: 6,
    alignItems: "center",
    paddingVertical: 10,
  },
  sosCancelText: { color: "#94A3B8", fontWeight: "700", fontSize: 13 },

  qrBox: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    paddingBottom: 34,
    alignItems: "center",
  },
  qrTitle: { fontSize: 18, fontWeight: "900", color: "#0F172A" },
  qrSub: { fontSize: 12, color: "#64748B", marginTop: 4, marginBottom: 18 },
  qrCodeWrap: {
    width: 220,
    height: 220,
    borderRadius: 20,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    alignItems: "center",
    justifyContent: "center",
  },
  qrStatusPill: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#ECFDF5",
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    marginTop: 18,
  },
  qrStatusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: "#22C55E",
    marginRight: 7,
  },
  qrStatusText: { fontSize: 11, color: "#16A34A", fontWeight: "700" },
  qrScanBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#0F172A",
    width: "100%",
    height: 50,
    borderRadius: 25,
    marginTop: 22,
  },
  qrScanBtnText: { color: "#fff", fontWeight: "800", fontSize: 14 },
  qrCloseBtn: { marginTop: 14, paddingVertical: 8 },
  qrCloseText: { color: "#94A3B8", fontWeight: "700", fontSize: 13 },
});

export default HomeScreen;
