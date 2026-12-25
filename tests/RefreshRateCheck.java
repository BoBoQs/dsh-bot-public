package io.dsh.customui;

import java.util.ArrayList;
import java.util.List;

/** Runs the production refresh owner with deterministic time and a recording platform driver. */
public final class RefreshRateCheck {
    static int checks;
    static void expect(boolean value, String label) {
        if (!value) throw new AssertionError(label); checks++;
    }
    static final class Task {
        final Runnable callback; final long due, order;
        Task(Runnable callback, long due, long order) { this.callback=callback; this.due=due; this.order=order; }
    }
    static final class Host implements AdaptiveRefreshRate.Driver {
        long now=1000, order; float hz; int mode, writes, foregroundWrites, maxPending, callbacks;
        boolean active, drawing, selfPaints, highCategory, balanced=true;
        AdaptiveRefreshRate owner;
        final List<Task> tasks = new ArrayList<>();
        public long nowMs() { return now; }
        public boolean applyHints(boolean foreground, boolean category, float rate, int id, boolean powerBalanced) {
            if(active!=foreground){active=foreground;foregroundWrites++;}
            boolean windowChanged=hz!=rate || mode!=id;
            boolean changed=windowChanged || highCategory!=category || balanced!=powerBalanced;
            if(!changed)return false;
            if(drawing)throw new AssertionError("Hints changed during draw traversal");
            hz=rate;mode=id;highCategory=category;balanced=powerBalanced;
            if(windowChanged)writes++;
            if(selfPaints){post(this::draw,16);post(this::draw,32);}
            return true;
        }
        public void post(Runnable callback,long delay) {
            if(delay<0)throw new AssertionError("negative delay");
            tasks.add(new Task(callback,now+delay,order++)); maxPending=Math.max(maxPending,tasks.size());
        }
        public void cancel(Runnable callback) { tasks.removeIf(t -> t.callback == callback); }
        void until(long target) {
            if(target<now)throw new AssertionError("time reversed");
            for(;;) {
                Task next=null;
                for(Task t:tasks) if(t.due<=target && (next==null || t.due<next.due || t.due==next.due && t.order<next.order))next=t;
                if(next==null)break;
                tasks.remove(next); now=next.due;
                if(++callbacks>10000)throw new AssertionError("callback feedback loop");
                next.callback.run();
            }
            now=target;
        }
        void draw() { drawing=true; try { owner.draw(); } finally { drawing=false; } }
    }
    static Host host(boolean arr,float rate,int mode) {
        Host h=new Host(); h.owner=new AdaptiveRefreshRate(h); h.owner.configure(arr,rate,mode); return h;
    }
    static void state(Host h,float hz,int mode,String label) {
        expect(h.hz==hz,label+" rate "+h.hz); expect(h.mode==mode,label+" mode "+h.mode);
    }
    static void modes() {
        int[] ids={1,2,3,4}, widths={1080,1080,1080,1440}, heights={2400,2400,2400,3200};
        float[] rates={60,90,120,144};
        expect(RefreshRatePolicy.highModeIndex(1080,2400,1,ids,widths,heights,rates)==2,"120 same resolution");
        expect(RefreshRatePolicy.highModeIndex(720,1600,1,ids,widths,heights,rates)==-1,"no resolution change");
        expect(RefreshRatePolicy.highModeIndex(1440,3200,4,new int[]{5,4},new int[]{1440,1440},new int[]{3200,3200},new float[]{120,144})==0,"120 cap");
        expect(RefreshRatePolicy.highModeIndex(1080,2400,2,new int[]{1,2},new int[]{1080,1080},new int[]{2400,2400},new float[]{120,120})==1,"equal rate retains mode");
        expect(RefreshRatePolicy.highModeIndex(1080,2400,1,new int[]{1,2},new int[]{1080,1080},new int[]{2400,2400},new float[]{120.7f,90})==1,"overshoot uses90");
        expect(RefreshRatePolicy.highModeIndex(1080,2400,1,new int[]{1,2},new int[]{1080,1080},new int[]{2400,2400},new float[]{119.88f,60})==0,"fractional120");
        expect(RefreshRatePolicy.highModeIndex(1080,2400,1,new int[]{1,2,3},new int[]{1080,1080,1080},new int[]{2400,2400,2400},new float[]{Float.NaN,Float.POSITIVE_INFINITY,-60})==-1,"reject invalid rates");
        expect(RefreshRatePolicy.highModeIndex(1080,2400,1,new int[]{0,2},new int[]{1080,1080},new int[]{2400,2400},new float[]{120,60})==1,"reject invalid mode");
        expect(RefreshRatePolicy.highModeIndex(1080,2400,1,new int[]{1,2},new int[]{1080},new int[]{2400,2400},new float[]{90,120})==0,"short arrays");
        expect(RefreshRatePolicy.highModeIndex(1080,2400,1,new int[0],new int[0],new int[0],new float[0])==-1,"empty modes");
    }
    static Host idleHost(boolean arr,float rate,int mode) {
        Host h=host(arr,rate,mode);h.owner.setActive(true);h.until(h.now+RefreshRatePolicy.LAUNCH_TAIL_MS);return h;
    }
    static void touchAndIdle() {
        Host h=host(false,120,2);h.owner.setActive(true);long launch=h.now;
        state(h,120,2,"launch numeric mode");expect(!h.highCategory && !h.balanced,"classic motion uses numeric preference and no power balancing");
        expect(h.tasks.size()==1,"one launch expiry");h.until(launch+RefreshRatePolicy.LAUNCH_TAIL_MS-1);state(h,120,2,"launch retained");
        h.until(launch+RefreshRatePolicy.LAUNCH_TAIL_MS);state(h,0,0,"launch release");expect(h.balanced && !h.highCategory,"idle returns default/balanced");
        expect(h.tasks.isEmpty(),"idle no callbacks");h.until(h.now+100);h.owner.touch(true);state(h,120,2,"touch boosts immediately");
        expect(!h.highCategory && !h.balanced,"touch full numeric render contract");expect(h.tasks.isEmpty(),"held touch no polling");
        h.until(20000);state(h,120,2,"long hold remains high");h.owner.touch(false);long release=h.now;
        expect(h.tasks.size()==1,"one release timer");h.until(release+RefreshRatePolicy.TOUCH_TAIL_MS-1);state(h,120,2,"1.2second tail retained");
        h.until(release+RefreshRatePolicy.TOUCH_TAIL_MS);state(h,0,0,"touch tail release");expect(h.balanced && h.tasks.isEmpty(),"idle balance and callback release");
        h.owner.interact();state(h,120,2,"keyboard/wheel boost");h.until(h.now+RefreshRatePolicy.TOUCH_TAIL_MS);state(h,0,0,"key/wheel idle");
        h.owner.setActive(false);expect(!h.active,"pause inactive");h.owner.touch(true);h.owner.draw();h.owner.interact();state(h,0,0,"background ignored");expect(h.tasks.isEmpty(),"background no work");
    }
    static void redrawAndInertia() {
        Host h=idleHost(false,120,2);h.until(h.now+100);h.draw();state(h,0,0,"single paint normal");expect(h.tasks.isEmpty(),"single paint no task");
        h.until(h.now+500);h.draw();expect(h.tasks.isEmpty(),"caret not motion");h.until(h.now+16);h.draw();state(h,0,0,"draw defers hints");
        expect(h.tasks.size()==2,"one hint projection plus expiry");h.until(h.now);state(h,120,2,"continuous paint promotes");expect(!h.balanced && !h.highCategory,"paint uses numeric rather than category");
        int writes=h.writes;long start=h.now;
        for(int i=1;i<=180;i++){h.until(start+i*8);h.draw();}
        expect(h.writes==writes,"no perframe window writes");expect(h.tasks.size()==1 && h.maxPending<=2,"bounded owner queue");long last=h.now;
        h.until(last+RefreshRatePolicy.DRAW_TAIL_MS-1);state(h,120,2,"draw tail");h.until(last+RefreshRatePolicy.DRAW_TAIL_MS);state(h,0,0,"draw ended");expect(h.tasks.isEmpty(),"animation stopped callbacks");
        h.until(h.now+100);h.owner.touch(true);h.owner.touch(false);start=h.now;
        for(int i=1;i<=60;i++){h.until(start+i*16);h.draw();}
        last=h.now;h.until(last+RefreshRatePolicy.DRAW_TAIL_MS-1);state(h,120,2,"inertia after finger lift");h.until(last+RefreshRatePolicy.DRAW_TAIL_MS);state(h,0,0,"inertia finished");
    }
    static void lifecycleAndModeChanges() {
        Host h=host(false,90,3);h.owner.setActive(true);long start=h.now;state(h,90,3,"90Hz numeric fallback");expect(!h.highCategory && !h.balanced,"90 numeric contract");
        h.until(start+200);h.owner.setActive(true);expect(h.foregroundWrites==1,"focus doesn't renew launch");h.owner.configure(false,90,3);h.until(start+RefreshRatePolicy.LAUNCH_TAIL_MS);state(h,0,0,"mode callback no boost reset");
        h.until(h.now+200);h.draw();h.until(h.now+16);h.draw();expect(h.tasks.size()==2,"draw deferred");h.owner.setActive(false);state(h,0,0,"pause cancels deferred");expect(h.tasks.isEmpty() && h.balanced && !h.highCategory,"pause clears all hints/callbacks");
        h.until(h.now+5000);state(h,0,0,"no stale background promotion");h.owner.setActive(true);state(h,90,3,"resume");
        h.owner.configure(false,120,2);state(h,120,2,"new capability");h.owner.configure(true,120,2);state(h,0,0,"ARR clears legacy");
        expect(h.highCategory && h.balanced && h.tasks.isEmpty(),"ARR uses category/balanced/no timers");h.owner.configure(false,120,2);state(h,120,2,"display loses ARR");expect(!h.highCategory && !h.balanced,"switch returns exact numeric motion");
        h.owner.close();state(h,0,0,"destroy clear");expect(!h.active && h.balanced && !h.highCategory && h.tasks.isEmpty(),"destroy complete release");
        int writes=h.writes;h.owner.setActive(true);h.owner.configure(false,120,2);h.owner.touch(true);h.owner.draw();h.owner.interact();h.until(h.now+5000);expect(h.writes==writes && h.tasks.isEmpty(),"destroy rejects late work");
    }
    static void nativeArrAndLimits() {
        Host h=host(true,120,2);h.owner.setActive(true);long start=h.now;
        for(int i=0;i<120;i++){h.until(start+i*8);h.draw();}
        h.owner.touch(true);h.until(h.now+6000);h.owner.touch(false);h.owner.interact();state(h,0,0,"native never window binds");
        expect(h.active && h.highCategory && h.balanced,"native category/balanced");expect(h.tasks.isEmpty() && h.writes==0,"native no app polling or request writes");h.owner.setActive(false);expect(!h.active && !h.highCategory && h.balanced,"ARR pause vote clear");
        for(float rate:new float[]{0,60,Float.NaN,Float.POSITIVE_INFINITY,144}){
            Host limited=host(false,rate,2);limited.owner.setActive(true);limited.owner.touch(true);limited.draw();state(limited,0,0,"limited hardware follows system");expect(limited.tasks.isEmpty() && limited.balanced && !limited.highCategory,"limited no forced vote or timers");
        }
    }
    static void hintFeedback() {
        Host h=host(false,120,2);h.selfPaints=true;h.owner.setActive(true);h.until(10000);state(h,0,0,"hint paints cannot sustain high");expect(h.tasks.isEmpty() && h.writes==2,"no self request loop");
        h.owner.touch(true);h.owner.touch(false);h.until(h.now+2000);state(h,0,0,"touch self paints expire");expect(h.tasks.isEmpty() && h.writes==4,"touch doesn't self restart");
        expect(RefreshRatePolicy.sameVote(Float.NaN,Float.NaN),"Android DEFAULT NaN de-duplicates");expect(!RefreshRatePolicy.sameVote(Float.NaN,120),"default and120 differ");expect(RefreshRatePolicy.sameVote(120,120),"numeric same vote");expect(!RefreshRatePolicy.sameVote(-4,120),"HIGH category and numeric differ");
    }
    static RefreshRateTrace.Sample sample(long time,String event,float request,float screen,float mode,boolean focused){
        return new RefreshRateTrace.Sample(time,event,request,request>0?2:0,request>0?request:Float.NaN,screen,mode,mode>60.5f?2:1,focused,request==0);
    }
    static void displayEvidence() {
        RefreshRateTrace trace=new RefreshRateTrace();trace.add(sample(1,"request-high",120,60,60,true));expect(trace.motionSamples()==0,"immediate request isn't adopted-mode evidence");
        trace.add(sample(2,"motion-sample",120,120,120,false));expect(trace.motionSamples()==0 && trace.peakDisplayHz()==0,"popup/defocused120 excluded");
        trace.add(sample(3,"motion-sample",0,120,120,true));expect(trace.motionSamples()==0,"idle/request released doesn't prove motion");
        trace.add(sample(4,"motion-sample",120,60,60,true));expect(trace.motionSamples()==1 && trace.peakDisplayHz()==60 && trace.peakModeHz()==60,"actual main-window60 retained honestly");
        trace.add(sample(5,"display-change",120,60,120,true));expect(trace.motionSamples()==2 && trace.peakDisplayHz()==60 && trace.peakModeHz()==120,"physical mode and display rate distinct");
        trace.add(sample(6,"motion-sample",120,120,120,true));expect(trace.motionSamples()==3 && trace.peakDisplayHz()==120,"actual main-window120 observed");
        for(int i=0;i<200;i++)trace.add(sample(7+i,"touch-down",0,60,60,true));
        RefreshRateTrace.Sample[] stored=trace.snapshot();expect(stored.length==RefreshRateTrace.CAPACITY,"bounded trace capacity");expect(stored[0].timeMs==183 && stored[23].timeMs==206,"ring returns chronological recent records");
        expect(trace.motionSamples()==3 && trace.peakDisplayHz()==120,"summary since resume retained");trace.clear();expect(trace.snapshot().length==0 && trace.motionSamples()==0 && trace.peakDisplayHz()==0 && trace.peakModeHz()==0,"resume removes earlier evidence");
    }
    public static void main(String[] args) {
        modes(); touchAndIdle(); redrawAndInertia(); lifecycleAndModeChanges(); nativeArrAndLimits(); hintFeedback(); displayEvidence();
        System.out.println(checks+" production adaptive policy/controller/trace checks passed. Platform driver recorded requests only; no device Hz/FPS claims.");
    }
}
