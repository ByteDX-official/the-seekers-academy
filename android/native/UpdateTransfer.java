package __ACADEMY_PACKAGE__;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.function.BooleanSupplier;
import java.util.function.IntConsumer;

/** Streams an exact-size release and checks the permitted network during transfer. */
final class UpdateTransfer {
    private UpdateTransfer() {}

    static boolean copy(InputStream input, OutputStream output, long size,
                        BooleanSupplier eligible, IntConsumer progress) throws IOException, InterruptedException {
        byte[] buffer = new byte[65_536];
        long total = 0;
        int lastBucket = -1;
        while (true) {
            if (Thread.currentThread().isInterrupted() || !eligible.getAsBoolean()) throw new InterruptedException();
            int count = input.read(buffer);
            if (count == -1) return total == size;
            if (!eligible.getAsBoolean()) throw new InterruptedException();
            total += count;
            if (total > size) return false;
            output.write(buffer, 0, count);
            int percent = (int)(total * 100 / size);
            if (percent / 5 != lastBucket) {
                lastBucket = percent / 5;
                progress.accept(percent);
            }
        }
    }
}
