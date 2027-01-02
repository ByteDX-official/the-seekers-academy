package __ACADEMY_PACKAGE__;

import android.content.Intent;
import android.net.Uri;
import android.os.Build;

final class LaunchFeatures {
    private LaunchFeatures() {}

    static boolean openUpdates(LauncherActivity activity, Uri destination) {
        UpdateJobs.startup(activity);
        UpdateMonitor.bind(activity);
        UpdateStore store = new UpdateStore(activity);
        UpdateRelease release = store.cached();
        boolean settings = BuildIdentity.UPDATE_ACTION.equals(activity.getIntent().getAction());
        boolean optional = destination == null && store.offer(release) && store.online()
                && !"unavailable".equals(store.status()) && store.prefs.getLong("dismissed", 0) != release.code
                && (store.ready(release) || !store.automatic());
        boolean noLauncherShortcut = Build.VERSION.SDK_INT < 25 && destination == null;
        if (!(settings || noLauncherShortcut || store.enforce(release) || optional)) return false;
        activity.startActivity(new Intent(activity, UpdateActivity.class).setData(destination).putExtra("entry", !settings));
        return true;
    }

    static void checkUpdates(TwaActivity activity) {
        UpdateJobs.check(activity, false);
    }
}
