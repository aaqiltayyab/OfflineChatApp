import { Feather } from "@expo/vector-icons";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { supabase } from "../services/supabase";

const AdminDashboardScreen = ({ navigation }) => {
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);

  const fetchUsers = useCallback(async () => {
    setErrorMsg(null);
    try {
      const { data, error } = await supabase
        .from("users_safe_zone")
        .select("user_id, name, is_admin, first_login_at, last_login_at")
        .order("first_login_at", { ascending: false });

      if (error) throw error;
      setUsers(data || []);
    } catch (error) {
      setErrorMsg("Could not fetch data. Check your internet connection.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const handleRefresh = () => {
    setRefreshing(true);
    fetchUsers();
  };

  const handleDelete = (user) => {
    Alert.alert(
      "Delete User",
      `Permanently remove ${user.name || user.user_id} from the list?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              const { error } = await supabase
                .from("users_safe_zone")
                .delete()
                .eq("user_id", user.user_id);
              if (error) throw error;
              setUsers((prev) =>
                prev.filter((u) => u.user_id !== user.user_id),
              );
            } catch (error) {
              Alert.alert("Failed", "Delete failed. Please try again.");
            }
          },
        },
      ],
    );
  };

  const handleLogout = () => {
    navigation.goBack();
  };

  const handleToggleAdmin = (user) => {
    const makingAdmin = !user.is_admin;
    Alert.alert(
      makingAdmin ? "Make Admin" : "Remove Admin",
      makingAdmin
        ? `Give ${user.name || user.user_id} admin access?`
        : `Remove admin access from ${user.name || user.user_id}?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: makingAdmin ? "Make Admin" : "Remove",
          style: makingAdmin ? "default" : "destructive",
          onPress: async () => {
            try {
              const { error } = await supabase
                .from("users_safe_zone")
                .update({ is_admin: makingAdmin })
                .eq("user_id", user.user_id);
              if (error) throw error;
              setUsers((prev) =>
                prev.map((u) =>
                  u.user_id === user.user_id
                    ? { ...u, is_admin: makingAdmin }
                    : u,
                ),
              );
            } catch (error) {
              Alert.alert(
                "Failed",
                "Could not update admin status. Please try again.",
              );
            }
          },
        },
      ],
    );
  };

  const filteredUsers = users.filter(
    (u) =>
      (u.name || "").toLowerCase().includes(search.trim().toLowerCase()) ||
      (u.user_id || "").toLowerCase().includes(search.trim().toLowerCase()),
  );

  const formatDate = (val) => {
    if (!val) return "Never";
    return new Date(val).toLocaleString();
  };

  const getInitial = (user) => {
    const label = user.name || user.user_id || "?";
    return label.charAt(0).toUpperCase();
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "left", "right"]}>
      <View style={styles.header}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          <Pressable
            style={styles.iconButton}
            onPress={() => navigation.goBack()}
          >
            <Feather name="arrow-left" size={20} color="#0F172A" />
          </Pressable>
          <Text style={styles.headerTitle}>Admin Dashboard</Text>
        </View>
        <Pressable style={styles.iconButton} onPress={handleLogout}>
          <Feather name="log-out" size={19} color="#EF4444" />
        </Pressable>
      </View>

      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <Text style={styles.statNumber}>{users.length}</Text>
          <Text style={styles.statLabel}>Total Users</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statNumber}>
            {users.filter((u) => u.is_admin).length}
          </Text>
          <Text style={styles.statLabel}>Admins</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statNumber}>
            {users.filter((u) => u.last_login_at).length}
          </Text>
          <Text style={styles.statLabel}>Ever Online</Text>
        </View>
      </View>

      <View style={styles.searchBox}>
        <Feather name="search" size={16} color="#94A3B8" />
        <TextInput
          style={styles.searchInput}
          placeholder="Search by name or ID..."
          placeholderTextColor="#94A3B8"
          value={search}
          onChangeText={setSearch}
        />
        {search.length > 0 && (
          <Pressable onPress={() => setSearch("")}>
            <Feather name="x-circle" size={16} color="#94A3B8" />
          </Pressable>
        )}
      </View>

      {errorMsg && (
        <View style={styles.errorBanner}>
          <Feather name="wifi-off" size={14} color="#B91C1C" />
          <Text style={styles.errorText}>{errorMsg}</Text>
          <Pressable onPress={fetchUsers} style={styles.retryBtn}>
            <Text style={styles.retryText}>Retry</Text>
          </Pressable>
        </View>
      )}

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color="#3B82F6" />
          <Text style={styles.loadingText}>Loading users...</Text>
        </View>
      ) : (
        <FlatList
          data={filteredUsers}
          keyExtractor={(item) => item.user_id}
          contentContainerStyle={{ padding: 16 }}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />
          }
          ListEmptyComponent={
            <View style={styles.centerBox}>
              <Feather name="users" size={32} color="#94A3B8" />
              <Text style={styles.emptyText}>No users found</Text>
            </View>
          }
          renderItem={({ item }) => (
            <View style={styles.card}>
              <View
                style={[styles.avatar, item.is_admin && styles.avatarAdmin]}
              >
                <Text style={styles.avatarText}>{getInitial(item)}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <View style={styles.nameRow}>
                  <Text style={styles.cardTitle} numberOfLines={1}>
                    {item.name || "Ora User"}
                  </Text>
                  {item.is_admin && (
                    <View style={styles.adminBadge}>
                      <Feather name="shield" size={10} color="#F59E0B" />
                      <Text style={styles.adminBadgeText}>Admin</Text>
                    </View>
                  )}
                </View>
                <Text style={styles.cardSub}>@{item.user_id}</Text>
                <Text style={styles.cardMeta}>
                  Last online: {formatDate(item.last_login_at)}
                </Text>
              </View>
              <TouchableOpacity
                style={[
                  styles.adminToggleBtn,
                  item.is_admin && styles.adminToggleBtnActive,
                ]}
                onPress={() => handleToggleAdmin(item)}
              >
                <Feather
                  name={item.is_admin ? "shield-off" : "shield"}
                  size={16}
                  color={item.is_admin ? "#B45309" : "#3B82F6"}
                />
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.deleteBtn}
                onPress={() => handleDelete(item)}
              >
                <Feather name="trash-2" size={16} color="#fff" />
              </TouchableOpacity>
            </View>
          )}
        />
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#F8FAFC" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    minHeight: 60,
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
    backgroundColor: "#FFFFFF",
  },
  iconButton: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: { fontSize: 16, fontWeight: "800", color: "#0F172A" },
  statsRow: { flexDirection: "row", padding: 16, paddingBottom: 0, gap: 10 },
  statCard: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    paddingVertical: 14,
    alignItems: "center",
  },
  statNumber: { fontSize: 22, fontWeight: "900", color: "#3B82F6" },
  statLabel: {
    fontSize: 11,
    color: "#64748B",
    marginTop: 2,
    textAlign: "center",
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    paddingHorizontal: 12,
    marginHorizontal: 16,
    marginTop: 16,
    height: 42,
  },
  searchInput: { flex: 1, marginLeft: 8, fontSize: 14, color: "#0F172A" },
  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FEE2E2",
    marginHorizontal: 16,
    marginTop: 12,
    padding: 10,
    borderRadius: 10,
  },
  errorText: { color: "#B91C1C", fontSize: 12, marginLeft: 6, flex: 1 },
  retryBtn: {
    backgroundColor: "#B91C1C",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  retryText: { color: "#fff", fontSize: 11, fontWeight: "700" },
  centerBox: { alignItems: "center", justifyContent: "center", paddingTop: 70 },
  loadingText: { marginTop: 10, fontSize: 13, color: "#64748B" },
  emptyText: {
    marginTop: 10,
    fontSize: 14,
    fontWeight: "600",
    color: "#64748B",
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 12,
    marginBottom: 10,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#EFF6FF",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  avatarAdmin: { backgroundColor: "#FEF3C7" },
  avatarText: { fontSize: 16, fontWeight: "800", color: "#3B82F6" },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  cardTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1E293B",
    flexShrink: 1,
  },
  cardSub: { fontSize: 11, color: "#94A3B8", marginTop: 2 },
  cardMeta: { fontSize: 11, color: "#64748B", marginTop: 2 },
  adminBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FEF3C7",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    gap: 3,
  },
  adminBadgeText: { fontSize: 9, fontWeight: "800", color: "#B45309" },
  adminToggleBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#EFF6FF",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 8,
  },
  adminToggleBtnActive: { backgroundColor: "#FEF3C7" },
  deleteBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#EF4444",
    alignItems: "center",
    justifyContent: "center",
  },
});

export default AdminDashboardScreen;
