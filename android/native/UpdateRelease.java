package __ACADEMY_PACKAGE__;

import org.json.JSONException;
import org.json.JSONObject;

final class UpdateRelease {
    static final int MAX_SIZE = 25 * 1024 * 1024;
    static final String APK_PATH = "/downloads/academy.apk";
    static final String METADATA_PATH = "/api/public/android-release";
    final String version, checksum, certificate, notes;
    final long code, minimum, size;
    final boolean mandatory;

    private UpdateRelease(JSONObject json) throws JSONException {
        version = json.getString("version");
        checksum = json.getString("sha256");
        certificate = json.getString("certificate");
        notes = json.getString("notes");
        code = exactInteger(json, "versionCode");
        minimum = exactInteger(json, "minimumVersionCode");
        size = exactInteger(json, "size");
        mandatory = "mandatory".equals(json.getString("policy"));
        if (!"direct".equals(json.getString("channel")) || !Boolean.TRUE.equals(json.get("available"))
                || !Boolean.TRUE.equals(json.get("verified")) || !APK_PATH.equals(json.getString("path"))
                || !BuildIdentity.PACKAGE_ID.equals(json.getString("packageId"))
                || !version.matches("\\d{1,6}\\.\\d{1,6}\\.\\d{1,6}") || !checksum.matches("[a-f0-9]{64}")
                || !certificate.matches("(?:[0-9A-F]{2}:){31}[0-9A-F]{2}") || notes.length() > 2000
                || code <= 0 || code > 999_999_999 || minimum <= 0 || minimum > code
                || (mandatory ? minimum <= 1 : minimum != 1 || !"optional".equals(json.getString("policy")))
                || size <= 0 || size > MAX_SIZE) throw new JSONException("Release metadata rejected");
    }

    private static long exactInteger(JSONObject json, String name) throws JSONException {
        Object value = json.get(name);
        if (!(value instanceof Integer) && !(value instanceof Long)) throw new JSONException("Invalid version metadata");
        return ((Number) value).longValue();
    }

    static UpdateRelease read(String payload) throws JSONException {
        JSONObject json = new JSONObject(payload);
        if (!json.has("release")) throw new JSONException("Missing release metadata");
        return json.isNull("release") ? null : new UpdateRelease(json.getJSONObject("release"));
    }
}
