package academy.tests;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.util.ArrayList;

public final class UpdatePolicyTest {
    private static int count;
    private static void expect(boolean result, String label) {
        if (!result) throw new AssertionError(label);
        count++;
    }

    public static void main(String[] args) throws Exception {
        expect(!UpdatePolicy.newer(1, 1), "first install offers no update");
        expect(!UpdatePolicy.newer(3, 2), "no downgrade");
        expect(UpdatePolicy.newer(1, 2), "optional update available");
        expect(UpdatePolicy.mandatory(1, 2, 3, true, true, true, true), "minimum required");
        expect(!UpdatePolicy.mandatory(2, 2, 3, true, true, true, true), "supported older version stays optional");
        expect(!UpdatePolicy.mandatory(1, 2, 3, false, true, true, true), "optional policy never blocks");
        expect(!UpdatePolicy.mandatory(1, 2, 3, true, false, true, true), "unavailable release cannot block");
        expect(!UpdatePolicy.mandatory(1, 2, 3, true, true, false, true), "invalid APK cannot block");
        expect(!UpdatePolicy.mandatory(1, 2, 3, true, true, true, false), "offline can continue");
        expect(UpdatePolicy.allowedDownload(false, true, true, true, true, false), "defaults permit Wi-Fi");
        expect(!UpdatePolicy.allowedDownload(false, true, true, false, true, false), "default denies automatic cellular");
        expect(UpdatePolicy.allowedDownload(true, false, true, false, true, true), "manual cellular consent");
        expect(!UpdatePolicy.allowedDownload(false, false, false, true, true, false), "preferences disable auto");
        expect(!UpdatePolicy.allowedDownload(true, false, true, true, false, true), "offline download denied");
        expect(!UpdatePolicy.allowedDownload(true, true, true, false, true, false), "manual started on Wi-Fi cannot move to cellular without consent");
        expect(UpdatePolicy.fileMatches(4, 4, "a", "a"), "checksum and size");
        expect(!UpdatePolicy.fileMatches(4, 4, "a", "b"), "invalid checksum rejected");
        expect(!UpdatePolicy.fileMatches(4, 3, "a", "a"), "invalid length rejected");
        expect(UpdatePolicy.matches(2, 2, "id", "id", "A", "A", "A"), "manifest and signer match");
        expect(!UpdatePolicy.matches(2, 2, "id", "id", "A", "A", "B"), "different archive signing identity");
        expect(!UpdatePolicy.matches(2, 2, "id", "id", "A", "B", "B"), "metadata cannot change signing identity");
        expect(!UpdatePolicy.matches(2, 3, "id", "id", "A", "A", "A"), "version must match");
        expect(!UpdatePolicy.matches(2, 2, "id", "other", "A", "A", "A"), "package must match");
        byte[] apk = new byte[500_000];
        ArrayList<Integer> progress = new ArrayList<>();
        ByteArrayOutputStream result = new ByteArrayOutputStream();
        expect(UpdateTransfer.copy(new ByteArrayInputStream(apk), result, apk.length, ()->true, progress::add)
                && progress.get(progress.size()-1) == 100 && result.size() == apk.length, "bounded stream and progress");
        expect(!UpdateTransfer.copy(new ByteArrayInputStream(apk), new ByteArrayOutputStream(),
                apk.length+1, ()->true, percent->{}), "truncated stream");
        expect(!UpdateTransfer.copy(new ByteArrayInputStream(apk), new ByteArrayOutputStream(),
                apk.length-1, ()->true, percent->{}), "oversized stream");
        try {
            int[] reads = {0};
            UpdateTransfer.copy(new ByteArrayInputStream(apk), new ByteArrayOutputStream(), apk.length,
                    ()->++reads[0] < 4, percent->{});
            throw new AssertionError("Wi-Fi interruption did not cancel transfer");
        } catch (InterruptedException expected) { count++; }
        System.out.println("Android host updater assertions passed: " + count);
    }
}
