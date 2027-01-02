package __ACADEMY_PACKAGE__;

import android.app.Activity;
import android.app.AlertDialog;
import android.os.Bundle;

public final class BrowserUnavailableActivity extends Activity {
    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        new AlertDialog.Builder(this)
                .setTitle(R.string.browser_needed_title)
                .setMessage(R.string.browser_needed_message)
                .setPositiveButton(android.R.string.ok, (dialog, button) -> finish())
                .setOnCancelListener(dialog -> finish())
                .show();
    }
}
