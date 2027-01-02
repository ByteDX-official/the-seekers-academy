package __ACADEMY_PACKAGE__;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.net.NetworkCapabilities;
import android.net.NetworkRequest;
import android.os.Build;
import android.os.PersistableBundle;

import org.json.JSONException;

import java.io.IOException;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.FutureTask;

public final class UpdateJobs extends JobService {
    private static final int CHECK = 901, PERIODIC = 902, WIFI = 903, MANUAL = 904;
    private static final long CHECK_INTERVAL = 15 * 60_000;
    private static final ExecutorService WORK = Executors.newSingleThreadExecutor();
    private final Map<JobParameters,FutureTask<Void>> tasks = new ConcurrentHashMap<>();

    private static JobScheduler scheduler(Context context) { return context.getSystemService(JobScheduler.class); }
    private static JobInfo.Builder job(Context context, int id) {
        return new JobInfo.Builder(id, new ComponentName(context, UpdateJobs.class))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY);
    }

    static void startup(Context context) {
        JobScheduler scheduler = scheduler(context);
        if (scheduler.getPendingJob(PERIODIC) == null) {
            scheduler.schedule(job(context, PERIODIC).setPeriodic(6 * 60 * 60_000L).build());
        }
        check(context, false);
    }

    static void check(Context context, boolean force) {
        UpdateStore store = new UpdateStore(context);
        long age = System.currentTimeMillis() - store.prefs.getLong("checked", 0);
        if ((force || age < 0 || age >= CHECK_INTERVAL) && scheduler(context).getPendingJob(CHECK) == null) {
            scheduler(context).schedule(job(context, CHECK).build());
        }
        if (store.wifi() && store.automatic() && "waiting_wifi".equals(store.status())) {
            wifi(context);
        }
    }

    static void manual(Context context, boolean cellularConsent) {
        if (scheduler(context).getPendingJob(MANUAL) != null) return;
        PersistableBundle extras = new PersistableBundle();
        extras.putBoolean("manual", true);
        extras.putBoolean("cellular_consent", cellularConsent);
        scheduler(context).schedule(job(context, MANUAL).setExtras(extras).setOverrideDeadline(0).build());
    }

    private static void wifi(Context context) {
        JobScheduler scheduler = scheduler(context);
        if (scheduler.getPendingJob(WIFI) != null) return;
        JobInfo.Builder builder = job(context, WIFI).setBackoffCriteria(30_000, JobInfo.BACKOFF_POLICY_EXPONENTIAL);
        if (Build.VERSION.SDK_INT >= 28) {
            builder.setRequiredNetwork(new NetworkRequest.Builder().addTransportType(NetworkCapabilities.TRANSPORT_WIFI)
                    .addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET).build());
        } else {
            builder.setRequiredNetworkType(JobInfo.NETWORK_TYPE_UNMETERED);
        }
        scheduler.schedule(builder.build());
    }

    @Override public boolean onStartJob(JobParameters parameters) {
        FutureTask<Void> task = new FutureTask<>(()->{
            boolean retry = execute(parameters);
            getMainExecutorCompat().execute(()->{
                if (tasks.remove(parameters) != null) jobFinished(parameters, retry);
            });
            return null;
        });
        tasks.put(parameters, task);
        WORK.execute(task);
        return true;
    }

    private java.util.concurrent.Executor getMainExecutorCompat() {
        android.os.Handler handler = new android.os.Handler(android.os.Looper.getMainLooper());
        return handler::post;
    }

    @Override public boolean onStopJob(JobParameters parameters) {
        FutureTask<Void> task = tasks.remove(parameters);
        if (task != null) task.cancel(true);
        return !parameters.getExtras().getBoolean("manual");
    }

    private boolean execute(JobParameters parameters) {
        UpdateStore store = new UpdateStore(this);
        boolean manual = parameters.getExtras().getBoolean("manual");
        boolean cellularConsent = parameters.getExtras().getBoolean("cellular_consent");
        if (!store.online()) {
            store.status("unavailable");
            return !manual;
        }
        boolean downloading = false;
        store.status("checking");
        try {
            UpdateRelease release = store.refresh();
            if (!store.offer(release)) {
                store.status(release == null ? "unavailable" :
                        UpdatePolicy.newer(UpdateStore.code(store.installed()), release.code) ? "invalid" : "current");
                return false;
            }
            if (store.ready(release)) {
                store.status("ready");
                return false;
            }
            if (!UpdatePolicy.allowedDownload(manual, store.automatic(), store.wifiOnly(), store.wifi(), store.online(), cellularConsent)) {
                if (manual) {
                    store.status("interrupted");
                } else if (store.automatic()) {
                    store.status("waiting_wifi");
                    wifi(this);
                } else {
                    store.status("available");
                    if (store.prefs.getLong("dismissed", 0) != release.code &&
                            store.prefs.getLong("offer-notified", 0) != release.code) {
                        store.prefs.edit().putLong("offer-notified", release.code).apply();
                        store.notifyUpdate(false);
                    }
                }
                return false;
            }
            downloading = true;
            store.download(release, manual, cellularConsent);
            if (store.ready(release)) store.notifyUpdate(true);
            return false;
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            store.status("interrupted");
            return !manual && store.automatic();
        } catch (IOException | JSONException failure) {
            store.status(downloading ? "interrupted" : "unavailable");
            if (downloading && !manual && store.automatic() && store.wifiOnly() && !store.wifi()) {
                store.status("waiting_wifi");
                wifi(this);
            }
            return !manual && parameters.getJobId() == WIFI;
        }
    }
}
