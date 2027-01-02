package pk.bytedx.seekersacademy;

import static org.junit.Assert.*;
import static org.robolectric.Shadows.shadowOf;

import android.app.Activity;
import android.content.ComponentName;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;

import androidx.browser.customtabs.CustomTabsSession;
import androidx.browser.trusted.TrustedWebActivityIntentBuilder;

import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.android.controller.ActivityController;
import org.robolectric.annotation.Config;
import org.robolectric.shadows.ShadowLog;
import org.robolectric.shadows.ShadowPackageManager;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 33)
public class LauncherStartupTest {
    private static final String APP = "pk.bytedx.seekersacademy";
    private static final String CHROME = "com.android.chrome";
    private static final String TRUSTED = "android.support.customtabs.extra.LAUNCH_AS_TRUSTED_WEB_ACTIVITY";
    private static final Uri HOME = Uri.parse(BuildIdentity.ORIGIN + "/portal");
    private static final Uri INVITATION = Uri.parse(BuildIdentity.ORIGIN + "/activate#fictional-invitation");

    public static class OriginalHelperActivity extends com.google.androidbrowserhelper.trusted.LauncherActivity {}

    @Test public void pinnedHelperReproducesOriginalColdStartWithBothCopiesFinishing() {
        ActivityController<OriginalHelperActivity> first = Robolectric.buildActivity(OriginalHelperActivity.class,
                new Intent(RuntimeEnvironment.getApplication(), OriginalHelperActivity.class)).create();
        try {
            Intent duplicate = shadowOf(first.get()).getNextStartedActivity();
            assertNotNull(duplicate);
            assertEquals(OriginalHelperActivity.class.getName(), duplicate.getComponent().getClassName());
            assertTrue((duplicate.getFlags() & Intent.FLAG_ACTIVITY_NEW_TASK) != 0);
            assertNull(duplicate.getData());
            assertTrue(first.get().isFinishing());
            ActivityController<OriginalHelperActivity> second = Robolectric.buildActivity(OriginalHelperActivity.class, duplicate).create();
            try {
                assertTrue(second.get().isFinishing());
                assertNull(shadowOf(second.get()).getNextStartedActivity());
            } finally {
                second.destroy();
            }
        } finally {
            first.destroy();
        }
    }

    @Test public void generatedManifestSeparatesTheGatewayFromBrowserHelper() throws Exception {
        PackageManager manager = RuntimeEnvironment.getApplication().getPackageManager();
        ActivityInfo entry = manager.getActivityInfo(new ComponentName(APP, LauncherActivity.class.getName()), PackageManager.GET_META_DATA);
        ActivityInfo twa = manager.getActivityInfo(new ComponentName(APP, TwaActivity.class.getName()), PackageManager.GET_META_DATA);
        assertTrue(entry.exported);
        assertTrue(entry.taskAffinity == null || entry.taskAffinity.isEmpty());
        assertFalse(twa.exported);
        assertNotNull(twa.metaData.get("android.support.customtabs.trusted.DEFAULT_URL"));
        assertEquals(LauncherActivity.class.getName(), manager.resolveActivity(BrowserLaunch.browsable(INVITATION)
                .setPackage(APP), PackageManager.MATCH_DEFAULT_ONLY).activityInfo.name);
        assertNull(manager.resolveActivity(BrowserLaunch.browsable(Uri.parse("http://example.org/"))
                .setPackage(APP), PackageManager.MATCH_DEFAULT_ONLY));
    }

    @Test public void coldAndRepeatedEntryReachExternalBrowserWithNoDuplicateHelper() {
        registerBrowser(CHROME);
        for (int i = 0; i < 3; i++) {
            Intent forward = forward(null, Intent.ACTION_MAIN);
            assertNull(forward.getData());
            ActivityController<TwaActivity> controller = Robolectric.buildActivity(TwaActivity.class, forward).create();
            try {
                assertBrowser(shadowOf(controller.get()).getNextStartedActivity(), HOME);
                assertNull(shadowOf(controller.get()).getNextStartedActivity());
                if (i == 0) {
                    // A warm launch during the first activity's finish is coalesced by Browser Helper.
                    ActivityController<TwaActivity> repeated = Robolectric.buildActivity(TwaActivity.class,
                            forward(null, Intent.ACTION_MAIN)).create();
                    try {
                        assertTrue(repeated.get().isFinishing());
                        assertNull(shadowOf(repeated.get()).getNextStartedActivity());
                    } finally {
                        repeated.destroy();
                    }
                }
            } finally {
                controller.destroy();
            }
        }
    }

    @Test public void activationAndNotificationLinksKeepTheirPayloadOnlyInTheBrowserIntent() {
        registerBrowser(CHROME);
        for (Uri destination : new Uri[]{INVITATION, Uri.parse(BuildIdentity.ORIGIN + "/open-update?id=fictional-notice")}) {
            Intent forward = forward(destination, Intent.ACTION_VIEW);
            assertEquals(destination, forward.getData());
            ActivityController<TwaActivity> controller = Robolectric.buildActivity(TwaActivity.class, forward).create();
            try {
                assertBrowser(shadowOf(controller.get()).getNextStartedActivity(), destination);
                assertNull(shadowOf(controller.get()).getNextStartedActivity());
            } finally {
                controller.destroy();
            }
        }
        assertTrue(ShadowLog.getLogsForTag(BrowserLaunch.TAG).stream()
                .noneMatch(log -> log.msg.contains("fictional-")));
    }

    @Test public void trustedBrowserIntentKeepsItsPackageAndFullscreenExtra() {
        registerBrowser(CHROME);
        ActivityController<TwaActivity> controller = Robolectric.buildActivity(TwaActivity.class, forward(null, Intent.ACTION_MAIN));
        TwaActivity activity = controller.get();
        Intent trusted = new TrustedWebActivityIntentBuilder(HOME).build(CustomTabsSession.createMockSessionForTesting(
                new ComponentName(CHROME, CHROME + ".CustomTabsService"))).getIntent();
        assertTrue(trusted.getBooleanExtra(TRUSTED, false));
        activity.startActivity(trusted, new Bundle());
        Intent dispatched = shadowOf(activity).getNextStartedActivity();
        assertBrowser(dispatched, HOME);
        assertTrue(dispatched.getBooleanExtra(TRUSTED, false));
    }

    @Test public void ownPackageIsNeverUsedAsFallbackAndMissingBrowserShowsNativeError() {
        registerBrowser(APP);
        ActivityController<TwaActivity> controller = Robolectric.buildActivity(TwaActivity.class,
                forward(null, Intent.ACTION_MAIN)).create();
        try {
            Intent error = shadowOf(controller.get()).getNextStartedActivity();
            assertNotNull(error);
            assertEquals(BrowserUnavailableActivity.class.getName(), error.getComponent().getClassName());
            assertNull(error.getData());
            assertNull(shadowOf(controller.get()).getNextStartedActivity());
        } finally {
            controller.destroy();
        }
    }

    @Test public void updateShortcutKeepsSettingsAndContinuingUsesTheSameTaskHandoff() {
        ActivityController<LauncherActivity> entry = Robolectric.buildActivity(LauncherActivity.class,
                new Intent(BuildIdentity.UPDATE_ACTION).setClass(RuntimeEnvironment.getApplication(), LauncherActivity.class)).create();
        Intent settings = shadowOf(entry.get()).getNextStartedActivity();
        assertNotNull(settings);
        assertEquals(UpdateActivity.class.getName(), settings.getComponent().getClassName());
        entry.destroy();
        ActivityController<UpdateActivity> updater = Robolectric.buildActivity(UpdateActivity.class, settings).create();
        try {
            Button open = button(updater.get().findViewById(android.R.id.content), updater.get().getString(R.string.update_open));
            assertNotNull(open);
            open.performClick();
            assertTwaTask(shadowOf(updater.get()).getNextStartedActivity());
        } finally {
            updater.destroy();
        }
    }

    private static Intent forward(Uri destination, String action) {
        Intent input = new Intent(action, destination).setClass(RuntimeEnvironment.getApplication(), LauncherActivity.class);
        ActivityController<LauncherActivity> entry = Robolectric.buildActivity(LauncherActivity.class, input).create();
        try {
            assertTrue(entry.get().isFinishing());
            Intent forward = shadowOf(entry.get()).getNextStartedActivity();
            assertTwaTask(forward);
            assertNull(shadowOf(entry.get()).getNextStartedActivity());
            return forward;
        } finally {
            entry.destroy();
        }
    }

    private static void assertTwaTask(Intent forward) {
        assertNotNull(forward);
        assertEquals(TwaActivity.class.getName(), forward.getComponent().getClassName());
        assertEquals(Intent.FLAG_ACTIVITY_NEW_TASK, forward.getFlags());
    }

    private static void assertBrowser(Intent intent, Uri expected) {
        assertNotNull(intent);
        assertEquals(Intent.ACTION_VIEW, intent.getAction());
        assertEquals(CHROME, intent.getPackage());
        assertNull(intent.getComponent());
        assertEquals(expected, intent.getData());
    }

    private static void registerBrowser(String packageName) {
        ShadowPackageManager manager = shadowOf(RuntimeEnvironment.getApplication().getPackageManager());
        ActivityInfo info = new ActivityInfo();
        info.packageName = packageName;
        info.name = packageName + ".Browser";
        info.exported = true;
        info.enabled = true;
        manager.addOrUpdateActivity(info);
        IntentFilter filter = new IntentFilter(Intent.ACTION_VIEW);
        filter.addCategory(Intent.CATEGORY_DEFAULT);
        filter.addCategory(Intent.CATEGORY_BROWSABLE);
        filter.addDataScheme("http");
        filter.addDataScheme("https");
        manager.addIntentFilterForActivity(new ComponentName(info.packageName, info.name), filter);
    }

    private static Button button(View view, String label) {
        if (view instanceof Button && label.contentEquals(((Button) view).getText())) return (Button) view;
        if (view instanceof ViewGroup) {
            ViewGroup group = (ViewGroup) view;
            for (int i = 0; i < group.getChildCount(); i++) {
                Button child = button(group.getChildAt(i), label);
                if (child != null) return child;
            }
        }
        return null;
    }
}
