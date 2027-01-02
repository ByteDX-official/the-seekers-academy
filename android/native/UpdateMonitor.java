package __ACADEMY_PACKAGE__;

import android.content.Context;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;

final class UpdateMonitor {
    private static boolean bound;
    private UpdateMonitor() {}
    static synchronized void bind(Context source) {
        if (bound) return;
        Context context = source.getApplicationContext();
        ConnectivityManager manager = context.getSystemService(ConnectivityManager.class);
        manager.registerDefaultNetworkCallback(new ConnectivityManager.NetworkCallback() {
            @Override public void onCapabilitiesChanged(Network network, NetworkCapabilities capabilities) {
                if (capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)) UpdateJobs.check(context, false);
            }
        });
        bound = true;
    }
}
