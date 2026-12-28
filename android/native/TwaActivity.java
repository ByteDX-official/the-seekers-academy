package __ACADEMY_PACKAGE__;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.util.Log;

import androidx.browser.customtabs.CustomTabsCallback;

import com.google.androidbrowserhelper.trusted.QualityEnforcer;
import com.google.androidbrowserhelper.trusted.TwaLauncher;

/** Private Browser Helper activity. It only hands web intents to an external browser. */
public final class TwaActivity extends com.google.androidbrowserhelper.trusted.LauncherActivity {
    private boolean browserErrorShown;

    @Override protected Uri getUrlForIntent(Intent intent) {
        // Screen incoming links before Browser Helper can forward or log them.
        return BrowserLaunch.academyRoute(intent.getData());
    }

    @Override protected void onResume() {
        super.onResume();
        if (!isFinishing()) LaunchFeatures.checkUpdates(this);
    }

    @Override protected CustomTabsCallback getCustomTabsCallback() {
        return new QualityEnforcer() {
            @Override public void onNavigationEvent(int event, Bundle extras) {
                super.onNavigationEvent(event, extras);
                if (event == TAB_SHOWN) LaunchFeatures.checkUpdates(TwaActivity.this);
            }
        };
    }

    @Override protected TwaLauncher.FallbackStrategy getFallbackStrategy() {
        return (context, builder, preferred, complete) -> {
            String external = BrowserLaunch.externalBrowser(this, preferred, builder.getUri());
            if (external == null) {
                showBrowserError("No external browser found");
                if (complete != null) complete.run();
                return;
            }
            Log.i(BrowserLaunch.TAG, "Using external browser fallback");
            TwaLauncher.CCT_FALLBACK_STRATEGY.launch(context, builder, external, complete);
        };
    }

    @Override public void startActivity(Intent intent) {
        startActivity(intent, null);
    }

    @Override public void startActivity(Intent intent, Bundle options) {
        String target = intent.getPackage();
        Uri destination = BrowserLaunch.academyRoute(intent.getData());
        if (!Intent.ACTION_VIEW.equals(intent.getAction()) || intent.getComponent() != null
                || !BrowserLaunch.canOpen(this, target, destination)) {
            // Includes a future accidental Browser Helper restart in our own package.
            showBrowserError("Rejected non-browser dispatch");
            finish();
            return;
        }
        try {
            Log.i(BrowserLaunch.TAG, "Opening external browser: " + target);
            super.startActivity(intent, options);
        } catch (ActivityNotFoundException | SecurityException unavailable) {
            // The provider can disappear between PackageManager resolution and the async launch.
            showBrowserError("External browser unavailable during dispatch");
            finish();
        }
    }

    private void showBrowserError(String reason) {
        if (browserErrorShown || isFinishing() || isDestroyed()) return;
        browserErrorShown = true;
        Log.w(BrowserLaunch.TAG, reason);
        super.startActivity(new Intent(this, BrowserUnavailableActivity.class), null);
    }
}
