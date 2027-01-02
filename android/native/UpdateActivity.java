package __ACADEMY_PACKAGE__;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.os.Build;
import android.os.Bundle;
import android.net.Uri;
import android.provider.Settings;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.Switch;
import android.widget.TextView;

import androidx.core.content.FileProvider;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class UpdateActivity extends Activity {
    private static final int INSTALL = 601;
    private static final ExecutorService VERIFY = Executors.newSingleThreadExecutor();
    private final android.os.Handler handler = new android.os.Handler(android.os.Looper.getMainLooper());
    private UpdateStore store;
    private TextView status, version, notes, checked, policy;
    private Button update, proceed, check;
    private ProgressBar progress;
    private Switch wifi;
    private boolean busy;
    private boolean foreground;
    private final Runnable refresh = new Runnable() {
        @Override public void run() {
            render();
            handler.postDelayed(this, "downloading".equals(store.status()) ? 750 : 2_500);
        }
    };

    @Override protected void attachBaseContext(Context base) {
        String language = base.getSharedPreferences("academy_native_updates", MODE_PRIVATE).getString("language", "");
        if (language.isEmpty()) { super.attachBaseContext(base); return; }
        Locale locale = Locale.forLanguageTag(language);
        Configuration configuration = new Configuration(base.getResources().getConfiguration());
        configuration.setLocale(locale);
        configuration.setLayoutDirection(locale);
        super.attachBaseContext(base.createConfigurationContext(configuration));
    }

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        store = new UpdateStore(this);
        ScrollView scroll = new ScrollView(this);
        LinearLayout content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setPadding(dp(20), dp(20), dp(20), dp(24));
        scroll.addView(content);
        setContentView(scroll);

        TextView title = text(content, 26);
        title.setText(R.string.update_title);
        if (Build.VERSION.SDK_INT >= 28) title.setAccessibilityHeading(true);
        version = text(content, 16);
        checked = text(content, 14);
        policy = text(content, 16);
        notes = text(content, 16);
        status = text(content, 16);
        status.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progress.setMax(100);
        progress.setContentDescription(getString(R.string.update_downloading));
        content.addView(progress);

        Switch auto = new Switch(this);
        auto.setMinHeight(dp(48));
        auto.setText(R.string.update_auto);
        auto.setChecked(store.automatic());
        content.addView(auto);
        wifi = new Switch(this);
        wifi.setMinHeight(dp(48));
        wifi.setText(R.string.update_wifi);
        wifi.setChecked(store.wifiOnly());
        content.addView(wifi);
        auto.setOnCheckedChangeListener((view, enabled)->{
            store.prefs.edit().putBoolean("automatic", enabled).apply();
            wifi.setEnabled(enabled);
            UpdateJobs.check(this, true);
        });
        wifi.setOnCheckedChangeListener((view, enabled)->{
            store.prefs.edit().putBoolean("wifi-only", enabled).apply();
            UpdateJobs.check(this, true);
        });
        check = button(content, R.string.update_check, ()->{store.status("checking");UpdateJobs.check(this, true);render();});
        update = button(content, R.string.update_now, this::takeAction);
        proceed = button(content, R.string.update_open, this::leave);
        button(content, R.string.update_browser, ()->{
            Uri home = Uri.parse(BuildIdentity.ORIGIN + "/");
            String browser = BrowserLaunch.externalBrowser(this, null, home);
            if (browser != null) {
                try {
                    startActivity(BrowserLaunch.browsable(home).setPackage(browser));
                    return;
                } catch (android.content.ActivityNotFoundException | SecurityException unavailable) {
                    android.util.Log.w(BrowserLaunch.TAG, "Browser unavailable from update settings");
                }
            }
            startActivity(new Intent(this, BrowserUnavailableActivity.class));
        });
        button(content, R.string.update_language, this::language);
        render();
    }

    @Override protected void onResume() {
        super.onResume();
        foreground = true;
        UpdateJobs.check(this, false);
        handler.post(refresh);
        if (getIntent().getBooleanExtra("install_requested", false)) {
            getIntent().removeExtra("install_requested");
            UpdateRelease latest = store.cached();
            if (store.ready(latest)) install(latest);
        }
    }
    @Override protected void onPause() {
        foreground = false;
        handler.removeCallbacks(refresh);
        super.onPause();
    }

    private void render() {
        UpdateRelease latest = store.cached();
        boolean offered = store.offer(latest);
        boolean mandatory = store.enforce(latest);
        android.content.pm.PackageInfo installed = store.installed();
        version.setText(getString(R.string.update_installed, installed.versionName, UpdateStore.code(installed)) + "\n" +
                (latest == null ? getString(R.string.update_no_release) : getString(R.string.update_latest, latest.version, latest.code)));
        long timestamp = store.prefs.getLong("checked", 0);
        SimpleDateFormat date = new SimpleDateFormat("d MMM yyyy, h:mm a", getResources().getConfiguration().getLocales().get(0));
        date.setTimeZone(TimeZone.getTimeZone("Asia/Karachi"));
        checked.setText(timestamp == 0 ? getString(R.string.update_never_checked) : getString(R.string.update_checked, date.format(new Date(timestamp))));
        boolean belowPolicy = offered && latest.mandatory && UpdateStore.code(installed) < latest.minimum;
        policy.setText(mandatory ? R.string.update_required : belowPolicy ? R.string.update_required_pending : R.string.update_optional);
        policy.setVisibility(offered ? View.VISIBLE : View.GONE);
        notes.setText(offered ? latest.notes : "");
        notes.setVisibility(offered && !latest.notes.isEmpty() ? View.VISIBLE : View.GONE);
        String state = store.status();
        status.setText(statusLabel(state));
        progress.setVisibility("downloading".equals(state) ? View.VISIBLE : View.GONE);
        progress.setProgress(store.prefs.getInt("progress", 0));
        wifi.setEnabled(store.automatic());
        check.setText(mandatory || "unavailable".equals(state) || "interrupted".equals(state) ? R.string.update_retry : R.string.update_check);
        update.setVisibility(offered ? View.VISIBLE : View.GONE);
        update.setEnabled(!busy && !"downloading".equals(state) && !"checking".equals(state));
        update.setText(store.ready(latest) ? R.string.update_install : R.string.update_now);
        proceed.setEnabled(!mandatory);
        proceed.setText(offered && getIntent().getBooleanExtra("entry", false) ? R.string.update_later : R.string.update_open);
    }

    private int statusLabel(String value) {
        switch (value) {
            case "unavailable": return R.string.update_unavailable;
            case "invalid": return R.string.update_invalid;
            case "interrupted": return R.string.update_interrupted;
            case "storage": return R.string.update_storage;
            case "checking": return R.string.update_checking;
            case "downloading": return R.string.update_downloading;
            case "waiting_wifi": return R.string.update_waiting_wifi;
            case "ready": return R.string.update_ready;
            case "available": return R.string.update_available;
            case "installation_pending": return R.string.update_pending;
            case "installation_cancelled": return R.string.update_cancelled;
            case "installation_failed": return R.string.update_failed;
            case "current": return R.string.update_current;
            default: return R.string.update_idle;
        }
    }

    private void takeAction() {
        UpdateRelease latest = store.cached();
        if (!store.offer(latest)) return;
        if (store.ready(latest)) { install(latest); return; }
        if (!store.online()) { store.status("unavailable"); render(); return; }
        if (store.wifi()) { enqueue(false); return; }
        new AlertDialog.Builder(this).setTitle(R.string.update_now)
                .setMessage(getString(R.string.update_cellular, (latest.size + 999_999) / 1_000_000))
                .setNegativeButton(android.R.string.cancel, null).setPositiveButton(R.string.update_download, (dialog, choice)->enqueue(true)).show();
    }

    private void enqueue(boolean cellularConsent) {
        store.status("checking");
        UpdateJobs.manual(this, cellularConsent);
        render();
    }

    private void install(UpdateRelease latest) {
        if (busy) return;
        busy = true;
        render();
        VERIFY.execute(()->{
            boolean verified;
            try { verified = store.verify(store.ready, latest); }
            catch (java.io.IOException failure) { verified = false; }
            final boolean valid = verified && store.ready(latest);
            runOnUiThread(()->{
                busy = false;
                if (isDestroyed() || !foreground) return;
                if (!valid) {
                    store.clearFiles();
                    store.status("invalid");
                } else if (Build.VERSION.SDK_INT >= 26 && !getPackageManager().canRequestPackageInstalls()) {
                    new AlertDialog.Builder(this).setTitle(R.string.update_permission)
                            .setMessage(R.string.update_permission_info)
                            .setNegativeButton(android.R.string.cancel, null)
                            .setPositiveButton(R.string.update_settings, (dialog, which)->{
                                try {
                                    startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                                            Uri.parse("package:" + getPackageName())));
                                } catch (android.content.ActivityNotFoundException unavailable) {
                                    store.status("installation_failed");render();
                                }
                            }).show();
                } else {
                    try {
                        Uri apk = FileProvider.getUriForFile(this, getPackageName() + ".fileprovider", store.ready);
                        Intent intent = new Intent(Intent.ACTION_INSTALL_PACKAGE, apk);
                        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        intent.putExtra(Intent.EXTRA_RETURN_RESULT, true);
                        startActivityForResult(intent, INSTALL);
                        store.status("installation_pending");
                    } catch (IllegalArgumentException | SecurityException | android.content.ActivityNotFoundException failure) {
                        store.status("installation_failed");
                    }
                }
                render();
            });
        });
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == INSTALL) {
            store.status(result == RESULT_OK ? "installation_pending" :
                    result == RESULT_CANCELED ? "installation_cancelled" : "installation_failed");
            render();
        }
    }

    private void leave() {
        UpdateRelease latest = store.cached();
        if (store.enforce(latest)) { render(); return; }
        if (latest != null && store.offer(latest)) store.prefs.edit().putLong("dismissed", latest.code).apply();
        LauncherActivity.openAcademy(this, getIntent().getData());
        finish();
    }

    @Override public void onBackPressed() {
        if (store.enforce(store.cached())) { render(); return; }
        if (getIntent().getBooleanExtra("entry", false)) leave();
        else super.onBackPressed();
    }

    private void language() {
        String[] codes = {"en", "ur", "ur-Latn"};
        new AlertDialog.Builder(this).setTitle(R.string.update_language)
                .setItems(new String[]{"English", "اردو", "Roman Urdu"}, (dialog, position)->{
                    SharedPreferences prefs = store.prefs;
                    prefs.edit().putString("language", codes[position]).apply();
                    recreate();
                }).show();
    }

    private TextView text(LinearLayout layout, int size) {
        TextView view = new TextView(this);
        view.setTextSize(size);
        view.setPadding(0,dp(4),0,dp(8));
        layout.addView(view);
        return view;
    }
    private Button button(LinearLayout layout, int title, Runnable action) {
        Button value = new Button(this);
        value.setText(title);
        value.setMinHeight(dp(48));
        value.setOnClickListener(view->action.run());
        layout.addView(value, new LinearLayout.LayoutParams(-1,-2));
        return value;
    }
    private int dp(int value) { return Math.round(value * getResources().getDisplayMetrics().density); }
}
