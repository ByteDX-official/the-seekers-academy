package __ACADEMY_PACKAGE__;

import android.content.Context;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.net.Uri;

final class BrowserLaunch {
    static final String TAG = "AcademyLaunch";
    // Used only for Android intent resolution. It is never opened or sent to a browser.
    private static final Uri BROWSER_PROBE = Uri.parse("https://example.org/");
    private static final String HOST = Uri.parse(BuildIdentity.ORIGIN).getHost();

    private BrowserLaunch() {}

    static Uri academyRoute(Uri value) {
        if (value == null || !value.isHierarchical() || !"https".equals(value.getScheme())) return null;
        String authority = value.getEncodedAuthority();
        if (!HOST.equals(authority) && !(HOST + ":443").equals(authority)) return null;
        String path = value.getEncodedPath();
        if (path == null || !(path.equals("/activate") || path.equals("/portal")
                || path.equals("/open-update") || path.startsWith("/portal/"))) return null;
        return value;
    }

    static Intent browsable(Uri uri) {
        return new Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE);
    }

    private static ActivityInfo resolved(PackageManager manager, Intent intent) {
        ResolveInfo info = manager.resolveActivity(intent, PackageManager.MATCH_DEFAULT_ONLY);
        return info == null ? null : info.activityInfo;
    }

    private static boolean accepts(ActivityInfo activity, String packageName) {
        return activity != null && activity.enabled && activity.exported && packageName.equals(activity.packageName);
    }

    static boolean canOpen(Context context, String packageName, Uri destination) {
        if (packageName == null || destination == null || packageName.equals(context.getPackageName())) return false;
        PackageManager manager = context.getPackageManager();
        // A handler for Academy App Links alone is not a general browser.
        return accepts(resolved(manager, browsable(BROWSER_PROBE).setPackage(packageName)), packageName)
                && accepts(resolved(manager, browsable(destination).setPackage(packageName)), packageName);
    }

    static String externalBrowser(Context context, String preferred, Uri destination) {
        if (canOpen(context, preferred, destination)) return preferred;
        PackageManager manager = context.getPackageManager();
        Intent generic = browsable(BROWSER_PROBE);
        ActivityInfo chosen = resolved(manager, generic);
        if (chosen != null && canOpen(context, chosen.packageName, destination)) return chosen.packageName;
        for (ResolveInfo candidate : manager.queryIntentActivities(generic, PackageManager.MATCH_DEFAULT_ONLY)) {
            if (candidate.activityInfo != null && canOpen(context, candidate.activityInfo.packageName, destination)) {
                return candidate.activityInfo.packageName;
            }
        }
        return null;
    }
}
