// src/services/locationService.js

import * as Location from "expo-location";

const withTimeout = (promise, ms) =>
    Promise.race([
        promise,
        new Promise((_, reject) =>
            setTimeout(() => reject(new Error("location_timeout")), ms)
        ),
    ]);

export const getCurrentLocationForSOS = async () => {
    try {
        console.log("🚨 [Location] Requesting permissions...");
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== "granted") {
            console.log("❌ [Location] Permission denied");
            return { latitude: null, longitude: null, locationAvailable: false };
        }

        const servicesEnabled = await Location.hasServicesEnabledAsync();
        if (!servicesEnabled) {
            console.log("⚠️ [Location] GPS is OFF. User needs to turn it on manually from status bar.");
            // Hum aage badhenge kyunki purani cache location shayad abhi bhi mil jaye!
        }

        // 🚀 MAGIC FIX: Try getting Instant Cached Location FIRST! (0.1 Second)
        try {
            console.log("🔄 [Location] Trying Instant Cache (Last Known)...");
            const lastKnown = await Location.getLastKnownPositionAsync({
                maxAge: 15 * 60 * 1000, // 15 mins purani location allowed hai
            });

            if (lastKnown && lastKnown.coords && lastKnown.coords.latitude) {
                console.log("✅ [Location] Instant Cache Success:", lastKnown.coords);
                return {
                    latitude: lastKnown.coords.latitude,
                    longitude: lastKnown.coords.longitude,
                    locationAvailable: true,
                };
            }
        } catch (error) {
            console.log("⚠️ [Location] Cache empty, trying fresh fetch...");
        }

        // 🚀 Fresh Fetch (Agar cache khali hai aur GPS ON hai)
        if (servicesEnabled) {
            try {
                console.log("🔄 [Location] Fetching fresh location...");
                const position = await withTimeout(
                    Location.getCurrentPositionAsync({
                        accuracy: Location.Accuracy.Balanced, // Fast Network/Wi-Fi Location
                    }),
                    7000 // 7 seconds timeout
                );

                if (position && position.coords && position.coords.latitude) {
                    console.log("✅ [Location] Fresh Fetch Success:", position.coords);
                    return {
                        latitude: position.coords.latitude,
                        longitude: position.coords.longitude,
                        locationAvailable: true,
                    };
                }
            } catch (error) {
                console.log("❌ [Location] Fresh Fetch Timeout/Error:", error?.message);
            }
        }

        return { latitude: null, longitude: null, locationAvailable: false };
    } catch (error) {
        console.log("❌ [Location] Fatal Error:", error?.message);
        return { latitude: null, longitude: null, locationAvailable: false };
    }
};