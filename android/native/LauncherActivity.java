package __ACADEMY_PACKAGE__;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.util.Log;

/** The exported launcher and App Link entry point. Browser Helper runs in TwaActivity. */
public final class LauncherActivity extends Activity {
    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        Uri destination = BrowserLaunch.academyRoute(getIntent().getData());
        if (!LaunchFeatures.openUpdates(this, destination)) {
            openAcademy(this, destination);
        }
        finish();
    }

    static void openAcademy(Activity activity, Uri destination) {
        // Browser Helper 2.8.0 otherwise copies the intent with NEW_TASK. Its next instance can
        // see the first still alive and finish before discovering a browser on a data-less launch.
        Intent launch = new Intent(activity, TwaActivity.class)
                .setData(BrowserLaunch.academyRoute(destination))
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        Log.i(BrowserLaunch.TAG, "Dispatching Academy task");
        activity.startActivity(launch);
    }
}
