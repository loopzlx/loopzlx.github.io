/* celeste-sfx.js —— 蔚蓝音效引擎（WebAudio 现场合成，零外部资源）
   来源：madeline 复刻里的 Sfx（振荡器 + 噪声 + 包络，按原版音色特征合成），
   搬到站点后只保留合成链路，去掉了导入原版 FMOD 采样那一段（版权素材不进站点）。

   与原版的关系：拿不到 Celeste 的 FMOD bank，这里按跳跃/冲刺/死亡/爬跳/弹簧/拾取/
   羽毛/弹球/梦境块这些事件在游戏里的音色走向（起手是三角波短促上滑，落地是低频噪声，
   冲刺是宽带噪声扫频 + 下滑锯齿）现场合成一套「神似」的音效。

   用法：Celeste.sfx.play('jump')；音量与开关读 Celeste.settings.sfx / sfxVol。
   浏览器要求用户手势后才能起 AudioContext，所以第一次 pointerdown / keydown 时解锁。 */
(function () {
    'use strict';
    var Celeste = window.Celeste;

    function Sfx() {
        this.ctx = null;
        this.master = null;
        this.noiseBuf = null;
        this.loops = {};
        this.on = true;
        this.vol = 0.6;
        this._unlocked = this._unlocked === true;
        this.syncSettings();
        this.bindUnlock();
    }

    /* 设置面板里的「音效」开关与音量；settings 还没加载时用默认值 */
    Sfx.prototype.syncSettings = function () {
        var S = (window.Celeste && Celeste.settings) || null;
        if (!S) return;
        this.on = S.sfx !== false;
        var v = typeof S.sfxVol === 'number' ? S.sfxVol : 0.6;
        this.vol = Math.max(0, Math.min(1, v));
        if (this.master) this.master.gain.value = this.on ? this.vol : 0;
    };

    Sfx.prototype.bindUnlock = function () {
        var self = this;
        if (this._unlocked) return;
        this._unlocked = true;
        function unlock() {
            self.resume();
            window.removeEventListener('pointerdown', unlock, true);
            window.removeEventListener('keydown', unlock, true);
        }
        window.addEventListener('pointerdown', unlock, true);
        window.addEventListener('keydown', unlock, true);
    };

    Sfx.prototype.ensure = function () {
        if (this.ctx) return this.ctx;
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) { this.on = false; return null; }
        try {
            this.ctx = new AC();
            this.master = this.ctx.createGain();
            this.master.gain.value = this.on ? this.vol : 0;
            this.master.connect(this.ctx.destination);
            var len = Math.floor(this.ctx.sampleRate * 1.2);
            var buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
            var d = buf.getChannelData(0);
            for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
            this.noiseBuf = buf;
        } catch (e) { this.ctx = null; }
        return this.ctx;
    };

    Sfx.prototype.resume = function () {
        var c = this.ensure();
        if (c && c.state === 'suspended') c.resume().catch(function () {});
    };

    /* 单音：起手 8ms 冲到 gain，再指数衰减到 dur 结束；f1 给了就做指数扫频 */
    Sfx.prototype.tone = function (f0, f1, dur, type, gain, delay) {
        var c = this.ctx; if (!c) return;
        var t0 = c.currentTime + (delay || 0);
        var o = c.createOscillator(), g = c.createGain();
        o.type = type || 'sine';
        o.frequency.setValueAtTime(Math.max(20, f0), t0);
        if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        o.connect(g); g.connect(this.master);
        o.start(t0); o.stop(t0 + dur + 0.03);
    };

    /* 噪声：带通/低通扫频，随机相位起播，听感上不会每次都是同一个「咔」 */
    Sfx.prototype.noise = function (dur, gain, f0, f1, type, q, delay) {
        var c = this.ctx; if (!c || !this.noiseBuf) return;
        var t0 = c.currentTime + (delay || 0);
        var src = c.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
        var flt = c.createBiquadFilter(); flt.type = type || 'bandpass';
        flt.Q.value = q || 1;
        flt.frequency.setValueAtTime(Math.max(30, f0), t0);
        if (f1 && f1 !== f0) flt.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t0 + dur);
        var g = c.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        src.connect(flt); flt.connect(g); g.connect(this.master);
        src.start(t0, Math.random() * 0.5); src.stop(t0 + dur + 0.03);
    };

    /* 长音循环（凯文压路机的移动/回收声这种），停止时 70ms 淡出 */
    Sfx.prototype.startLoop = function (key) {
        var c = this.ensure(); if (!c || !this.noiseBuf) return;
        if (this.loops[key]) this.stopLoop(key);
        if (!this.on) return;
        var t0 = c.currentTime;
        var src = c.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
        var flt = c.createBiquadFilter(); flt.type = 'lowpass'; flt.Q.value = 1.4;
        flt.frequency.setValueAtTime(460, t0); flt.frequency.setTargetAtTime(170, t0, 0.18);
        var g = c.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.3, t0 + 0.08);
        var lfo = c.createOscillator(); lfo.frequency.value = 11;
        var lg = c.createGain(); lg.gain.value = 150;
        lfo.connect(lg); lg.connect(flt.frequency); lfo.start(t0);
        src.connect(flt); flt.connect(g); g.connect(this.master); src.start(t0);
        this.loops[key] = { src: src, g: g, lfo: lfo };
    };
    Sfx.prototype.stopLoop = function (key) {
        var l = this.loops[key]; if (!l) return; delete this.loops[key];
        var c = this.ctx; if (!c) return;
        try {
            var t0 = c.currentTime;
            l.g.gain.cancelScheduledValues(t0);
            l.g.gain.setValueAtTime(Math.max(0.0001, l.g.gain.value), t0);
            l.g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.07);
            l.src.stop(t0 + 0.1);
            if (l.lfo) l.lfo.stop(t0 + 0.1);
        } catch (e) {}
    };
    Sfx.prototype.stopAllLoops = function () { for (var k in this.loops) this.stopLoop(k); };

    Sfx.prototype.play = function (name) {
        this.syncSettings();
        if (!this.on || this.vol <= 0) return;
        var c = this.ensure(); if (!c) return;
        if (c.state === 'suspended') c.resume().catch(function () {});
        var T = this.tone.bind(this), N = this.noise.bind(this);
        /* 站点事件名 → 配方。名字沿用 celeste-player / celeste-level 推给 boot 的那套事件。 */
        switch (name) {
            case 'jump':        T(300, 560, 0.11, 'triangle', 0.28); N(0.05, 0.10, 1200, 600, 'bandpass', 1); break;
            case 'super':       T(340, 640, 0.12, 'triangle', 0.26); N(0.10, 0.22, 1700, 600, 'bandpass', 1); break;
            case 'superwall':   T(270, 520, 0.12, 'square', 0.14); N(0.12, 0.26, 1800, 560, 'bandpass', 1); break;
            case 'walljump':    T(250, 470, 0.10, 'square', 0.14); N(0.09, 0.22, 1600, 500, 'bandpass', 1); break;
            case 'climbjump':   T(360, 680, 0.12, 'triangle', 0.24); N(0.10, 0.18, 1500, 700, 'bandpass', 1); break;
            case 'dash':        N(0.22, 0.42, 2600, 380, 'bandpass', 0.9); T(780, 170, 0.20, 'sawtooth', 0.12); break;
            case 'demodash':    N(0.20, 0.34, 2200, 320, 'bandpass', 0.9); T(620, 140, 0.18, 'sawtooth', 0.10); break;
            case 'land':        N(0.06, 0.20, 320, 110, 'lowpass', 1); break;
            case 'death':       T(540, 70, 0.34, 'square', 0.24); N(0.28, 0.32, 1000, 180, 'lowpass', 1); break;
            case 'respawn':     T(392, 392, 0.08, 'triangle', 0.22, 0); T(523, 523, 0.08, 'triangle', 0.22, 0.08); T(659, 880, 0.14, 'triangle', 0.22, 0.16); break;
            case 'grab':        T(200, 300, 0.05, 'triangle', 0.10); break;
            case 'letgo':       T(240, 180, 0.05, 'triangle', 0.09); break;
            case 'climbhop':    T(220, 330, 0.08, 'triangle', 0.12); N(0.06, 0.12, 900, 400, 'bandpass', 1); break;
            case 'tired':       N(0.18, 0.10, 900, 420, 'bandpass', 1.5); T(300, 150, 0.14, 'square', 0.10); break;
            case 'bounce':      T(280, 560, 0.10, 'triangle', 0.25); break;
            case 'bumper':      T(460, 920, 0.09, 'triangle', 0.24); N(0.06, 0.10, 2200, 900, 'bandpass', 1); break;
            case 'cloud':       T(420, 820, 0.10, 'sine', 0.20); N(0.05, 0.14, 1600, 500, 'bandpass', 0.6); break;
            case 'crumble':     N(0.16, 0.26, 760, 150, 'lowpass', 1); T(220, 96, 0.16, 'square', 0.10); break;
            case 'spring':      T(300, 760, 0.12, 'triangle', 0.26); T(600, 980, 0.10, 'sine', 0.16, 0.04); break;
            case 'springRed':   T(380, 980, 0.12, 'triangle', 0.28); T(760, 1320, 0.10, 'sine', 0.18, 0.04); break;
            case 'pickup':      T(520, 780, 0.07, 'triangle', 0.22); T(780, 1040, 0.07, 'triangle', 0.18, 0.06); break;
            case 'throw':       N(0.12, 0.22, 1400, 320, 'bandpass', 1); T(520, 300, 0.10, 'triangle', 0.15); break;
            case 'crystal':     T(300, 920, 0.18, 'triangle', 0.3); T(620, 1400, 0.15, 'sine', 0.16, 0.05); break;
            case 'berry':       T(880, 880, 0.06, 'triangle', 0.2, 0); T(1175, 1175, 0.06, 'triangle', 0.2, 0.05); T(1320, 1760, 0.12, 'triangle', 0.2, 0.10); break;
            case 'fly':         T(660, 660, 0.09, 'sine', 0.22, 0); T(880, 880, 0.09, 'sine', 0.22, 0.07); T(1100, 1320, 0.16, 'sine', 0.2, 0.14); N(0.25, 0.12, 3000, 1200, 'bandpass', 0.8); break;
            case 'flyend':      T(260, 140, 0.08, 'triangle', 0.12); break;
            case 'dreamstart':  T(130, 55, 0.36, 'sine', 0.34); N(0.36, 0.26, 420, 110, 'bandpass', 1.2); break;
            case 'dreamend':    T(90, 720, 0.24, 'sine', 0.3); N(0.22, 0.2, 1400, 240, 'bandpass', 1); T(520, 1040, 0.16, 'triangle', 0.18, 0.05); break;
            case 'water':       N(0.26, 0.30, 900, 200, 'lowpass', 1); T(240, 120, 0.20, 'sine', 0.12); break;
            case 'finish':      T(523, 523, 0.09, 'triangle', 0.24, 0); T(659, 659, 0.09, 'triangle', 0.24, 0.09); T(784, 784, 0.11, 'triangle', 0.26, 0.18); T(1046, 1318, 0.20, 'sine', 0.22, 0.29); break;
            default: break;
        }
    };

    Celeste.Sfx = Sfx;
})();
