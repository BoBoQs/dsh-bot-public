package io.dsh.customui;

/** Bounded in-memory display evidence. No content, coordinates, credentials or polling. */
final class RefreshRateTrace {
    static final int CAPACITY = 24;
    static final class Sample {
        final long timeMs;
        final String reason;
        final float requestedHz, viewHz, displayHz, modeHz;
        final int requestedModeId, actualModeId;
        final boolean focused, balanced;
        Sample(long timeMs, String reason, float requestedHz, int requestedModeId,
                float viewHz, float displayHz, float modeHz, int actualModeId,
                boolean focused, boolean balanced) {
            this.timeMs=timeMs; this.reason=reason; this.requestedHz=requestedHz;
            this.requestedModeId=requestedModeId; this.viewHz=viewHz;
            this.displayHz=displayHz; this.modeHz=modeHz; this.actualModeId=actualModeId;
            this.focused=focused; this.balanced=balanced;
        }
        boolean isMotionEvidence() {
            return focused && requestedHz > 60.5f
                && ("motion-sample".equals(reason) || "display-change".equals(reason));
        }
    }
    private final Sample[] samples = new Sample[CAPACITY];
    private int next, size, motionSamples;
    private float peakDisplayHz, peakModeHz;
    void add(Sample sample) {
        samples[next] = sample; next=(next+1)%CAPACITY; if(size<CAPACITY)size++;
        if(sample.isMotionEvidence()) {
            motionSamples++;
            if(Float.isFinite(sample.displayHz))peakDisplayHz=Math.max(peakDisplayHz,sample.displayHz);
            if(Float.isFinite(sample.modeHz))peakModeHz=Math.max(peakModeHz,sample.modeHz);
        }
    }
    Sample[] snapshot() {
        Sample[] result=new Sample[size]; int start=(next-size+CAPACITY)%CAPACITY;
        for(int i=0;i<size;i++)result[i]=samples[(start+i)%CAPACITY];
        return result;
    }
    int motionSamples() { return motionSamples; }
    float peakDisplayHz() { return peakDisplayHz; }
    float peakModeHz() { return peakModeHz; }
    void clear() {
        for(int i=0;i<CAPACITY;i++)samples[i]=null;
        next=size=motionSamples=0; peakDisplayHz=peakModeHz=0;
    }
}
