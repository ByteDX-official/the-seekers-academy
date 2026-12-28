package __ACADEMY_PACKAGE__;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;

public final class LauncherActivity extends Activity {
    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        UpdateJobs.startup(this);
        UpdateStore store = new UpdateStore(this);
        UpdateRelease release = store.cached();
        Uri destination = getIntent().getData();
        boolean settings = BuildIdentity.UPDATE_ACTION.equals(getIntent().getAction());
        boolean optional = destination == null && store.offer(release) && store.online()
                && !"unavailable".equals(store.status()) && store.prefs.getLong("dismissed", 0) != release.code
                && (store.ready(release) || !store.automatic());
        boolean noLauncherShortcut = Build.VERSION.SDK_INT < 25 && destination == null;
        if (settings || noLauncherShortcut || store.enforce(release) || optional) {
            startActivity(new Intent(this, UpdateActivity.class).setData(destination).putExtra("entry", !settings));
        } else {
            openAcademy(this, destination);
        }
        finish();
    }

    static void openAcademy(Activity activity, Uri destination) {
        activity.startActivity(new Intent(activity, TwaActivity.class).setData(destination));
    }
}
