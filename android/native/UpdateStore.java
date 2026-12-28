package __ACADEMY_PACKAGE__;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.ConnectivityManager;
import android.net.NetworkCapabilities;
import android.net.Network;
import android.os.Build;

import org.json.JSONException;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Locale;

import javax.net.ssl.HttpsURLConnection;

final class UpdateStore {
    private static final String CHANNEL = "academy_app_updates";
    private static final int NOTICE = 610;
    static final long FRESH_CHECK = 10 * 60_000;
    final Context context;
    final SharedPreferences prefs;
    final File folder;
    final File ready;
    final File partial;
    private final ConnectivityManager connectivity;

    UpdateStore(Context context) {
        this.context = context.getApplicationContext();
        prefs = this.context.getSharedPreferences("academy_native_updates", Context.MODE_PRIVATE);
        connectivity = this.context.getSystemService(ConnectivityManager.class);
        folder = new File(this.context.getCacheDir(), "academy-updates");
        ready = new File(folder, "verified.apk");
        partial = new File(folder, "download.part.apk");
    }

    boolean automatic() { return prefs.getBoolean("automatic", true); }
    boolean wifiOnly() { return prefs.getBoolean("wifi-only", true); }
    private NetworkCapabilities capabilities() { return connectivity.getNetworkCapabilities(connectivity.getActiveNetwork()); }
    boolean online() {
        NetworkCapabilities network = capabilities();
        return network != null && network.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED);
    }
    boolean wifi() {
        NetworkCapabilities network = capabilities();
        return network != null && network.hasTransport(NetworkCapabilities.TRANSPORT_WIFI);
    }
    void status(String status) { prefs.edit().putString("status", status).apply(); }
    String status() { return prefs.getString("status", "idle"); }

    @SuppressWarnings("deprecation")
    private int flags() {
        return Build.VERSION.SDK_INT >= 28 ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES;
    }
    @SuppressWarnings("deprecation")
    static long code(PackageInfo info) {
        return Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : info.versionCode;
    }
    PackageInfo installed() {
        try {
            return context.getPackageManager().getPackageInfo(context.getPackageName(), flags());
        } catch (PackageManager.NameNotFoundException impossible) {
            throw new IllegalStateException("Installed Academy package unavailable", impossible);
        }
    }
    @SuppressWarnings("deprecation")
    private String signer(PackageInfo info) {
        if (info == null) return null;
        Signature[] signatures = Build.VERSION.SDK_INT >= 28
                ? info.signingInfo == null ? null : info.signingInfo.getApkContentsSigners()
                : info.signatures;
        if (signatures == null || signatures.length != 1) return null;
        return hexadecimal(sha256().digest(signatures[0].toByteArray()), true);
    }

    UpdateRelease cached() {
        try { return UpdateRelease.read(prefs.getString("release", "{\"release\":null}")); }
        catch (JSONException error) { return null; }
    }
    boolean offer(UpdateRelease release) {
        PackageInfo current = installed();
        return release != null && UpdatePolicy.newer(code(current), release.code)
                && release.certificate.equals(signer(current));
    }
    boolean ready(UpdateRelease release) {
        return offer(release) && ready.isFile() && ready.length() == release.size
                && release.checksum.equals(prefs.getString("verified", ""));
    }
    boolean enforce(UpdateRelease release) {
        long age = System.currentTimeMillis() - prefs.getLong("checked", 0);
        return release != null && UpdatePolicy.mandatory(code(installed()), release.minimum, release.code,
                release.mandatory, age >= 0 && age < FRESH_CHECK && !status().equals("unavailable"),
                ready(release), online());
    }

    UpdateRelease refresh() throws IOException, JSONException {
        HttpsURLConnection connection = connect(UpdateRelease.METADATA_PATH, "application/json", false);
        try {
            ByteArrayOutputStream bytes = new ByteArrayOutputStream();
            try (InputStream input = connection.getInputStream()) {
                byte[] buffer = new byte[2048];
                int count;
                while ((count = input.read(buffer)) != -1) {
                    if (bytes.size() + count > 16_384) throw new IOException("Metadata too large");
                    bytes.write(buffer, 0, count);
                }
            }
            String payload = new String(bytes.toByteArray(), StandardCharsets.UTF_8);
            UpdateRelease release = UpdateRelease.read(payload);
            prefs.edit().putString("release", payload).putLong("checked", System.currentTimeMillis()).apply();
            if (!offer(release) || !ready(release)) clearFiles();
            return release;
        } finally {
            connection.disconnect();
        }
    }

    void clearFiles() {
        prefs.edit().remove("verified").remove("progress").apply();
        if (ready.exists()) ready.delete();
        if (partial.exists()) partial.delete();
    }

    boolean verify(File file, UpdateRelease release) throws IOException {
        if (!offer(release) || !file.isFile() || file.length() != release.size) return false;
        MessageDigest digest = sha256();
        try (InputStream input = new BufferedInputStream(new FileInputStream(file))) {
            byte[] data = new byte[65_536];
            int count;
            while ((count = input.read(data)) != -1) digest.update(data, 0, count);
        }
        if (!UpdatePolicy.fileMatches(release.size, file.length(), release.checksum, hexadecimal(digest.digest(), false))) return false;
        PackageInfo archive = context.getPackageManager().getPackageArchiveInfo(file.getAbsolutePath(), flags());
        return archive != null && UpdatePolicy.matches(release.code, code(archive), context.getPackageName(),
                archive.packageName, signer(installed()), release.certificate, signer(archive));
    }

    void download(UpdateRelease release, boolean manual, boolean cellularConsent) throws IOException, InterruptedException {
        if (!folder.isDirectory() && !folder.mkdirs() || folder.getUsableSpace() < release.size + 1024 * 1024) {
            status("storage");
            return;
        }
        clearFiles();
        status("downloading");
        HttpsURLConnection connection = null;
        try {
            connection = connect(UpdateRelease.APK_PATH, "application/vnd.android.package-archive", manual ? !cellularConsent : wifiOnly());
            try (InputStream input = new BufferedInputStream(connection.getInputStream());
                 FileOutputStream output = new FileOutputStream(partial)) {
                if (!UpdateTransfer.copy(input, output, release.size,
                        ()->UpdatePolicy.allowedDownload(manual, automatic(), wifiOnly(), wifi(), online(), cellularConsent),
                        percent->prefs.edit().putInt("progress", percent).apply())) {
                    status("invalid");
                    return;
                }
            }
            if (!verify(partial, release) || !partial.renameTo(ready)) {
                status("invalid");
                return;
            }
            prefs.edit().putString("verified", release.checksum).putInt("progress", 100).apply();
            status("ready");
        } finally {
            if (connection != null) connection.disconnect();
            if (partial.exists()) partial.delete();
        }
    }

    void notifyUpdate(boolean downloaded) {
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (!manager.areNotificationsEnabled()) return;
        String label = context.getString(R.string.update_title);
        if (Build.VERSION.SDK_INT >= 26) manager.createNotificationChannel(new NotificationChannel(CHANNEL, label, NotificationManager.IMPORTANCE_LOW));
        Intent open = new Intent(context, UpdateActivity.class);
        PendingIntent pending = PendingIntent.getActivity(context, NOTICE, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        Notification.Builder notice = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(context, CHANNEL) : new Notification.Builder(context);
        if (downloaded) {
            Intent install = new Intent(context, UpdateActivity.class).putExtra("install_requested", true);
            PendingIntent prompt = PendingIntent.getActivity(context, NOTICE+1, install,
                    PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
            notice.addAction(new Notification.Action.Builder(null, context.getString(R.string.update_install), prompt).build());
        }
        manager.notify(NOTICE, notice
                .setSmallIcon(R.drawable.ic_notification_icon).setContentTitle(label)
                .setContentText(context.getString(downloaded ? R.string.update_ready : R.string.update_available))
                .setContentIntent(pending).setAutoCancel(true).build());
    }

    private HttpsURLConnection connect(String path, String expectedType, boolean requireWifi) throws IOException {
        URL url = new URL(BuildIdentity.ORIGIN + path);
        Network network = connectivity.getActiveNetwork();
        NetworkCapabilities link = connectivity.getNetworkCapabilities(network);
        if (network == null || link == null || (requireWifi && !link.hasTransport(NetworkCapabilities.TRANSPORT_WIFI))) {
            throw new IOException("Eligible network unavailable");
        }
        // Bind the socket to the selected transport, so loss of Wi-Fi cannot move a download to cellular.
        HttpsURLConnection connection = (HttpsURLConnection) network.openConnection(url);
        connection.setInstanceFollowRedirects(false);
        connection.setUseCaches(false);
        connection.setConnectTimeout(5_000);
        connection.setReadTimeout(8_000);
        connection.setRequestProperty("Accept", expectedType);
        connection.setRequestProperty("Accept-Encoding", "identity");
        try {
            String type = connection.getContentType();
            if (connection.getResponseCode() != 200 || type == null ||
                    !(type.split(";")[0].trim().equalsIgnoreCase(expectedType))) throw new IOException("Release endpoint unavailable");
            return connection;
        } catch (IOException failure) {
            connection.disconnect();
            throw failure;
        }
    }

    private static MessageDigest sha256() {
        try { return MessageDigest.getInstance("SHA-256"); }
        catch (java.security.NoSuchAlgorithmException impossible) { throw new IllegalStateException(impossible); }
    }
    private static String hexadecimal(byte[] value, boolean fingerprint) {
        StringBuilder hex = new StringBuilder();
        for (byte item : value) {
            if (fingerprint && hex.length() > 0) hex.append(':');
            hex.append(String.format(Locale.ROOT, fingerprint ? "%02X" : "%02x", item & 255));
        }
        return hex.toString();
    }
}
