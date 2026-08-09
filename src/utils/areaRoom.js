import * as Location from "expo-location";

const slugify = (text) => {
    return String(text || "")
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "");
};

export const getCurrentAreaRoom = async () => {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== "granted") {
        throw new Error("location_permission_denied");
    }

    const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
    });

    const results = await Location.reverseGeocodeAsync({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
    });

    const place = results?.[0];
    if (!place) {
        throw new Error("area_not_found");
    }

    const areaName =
        place.district ||
        place.subregion ||
        place.street ||
        place.name ||
        place.city ||
        "Unknown Area";

    const slug = slugify(areaName);
    if (!slug) {
        throw new Error("area_not_found");
    }

    return {
        roomId: `area_${slug}`,
        roomName: areaName,
    };
};