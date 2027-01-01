/* celeste-boot.js —— 游戏生命周期与主循环 */
(function () {
    'use strict';
    var Celeste = window.Celeste;
    var C = Celeste.C;
    try { localStorage.removeItem('celeste.ghost.v1'); } catch (e) {}   /* 旧版影子数据已废弃 */

    var LIGHT_THEMES = ['theme-paper', 'theme-sneaker', 'theme-sunset'];

    function App() {
        this.level = null;
        this.player = null;
        this.splits = [];         /* 检查点分段计时 */
        this.particles = null;
        this.renderer = null;
        this.ui = null;
        this.sfx = null;
        this.input = null;
        this.running = false;
        this.paused = false;
        this.elapsed = 0;
        this.raf = 0;
        this.lastTs = 0;
        this.flash = 0;
        this.deadHold = 0;
        this.acc = 0;
        this.step = 1 / 60;          /* 逻辑固定 60fps，与原版一致 */
        this.loop = this.loop.bind(this);
    }

    /* 最佳成绩：按关卡名分开存 */
    var PB_KEY = 'celeste.pb.v1';
    function pbLoad() {
        try { return JSON.parse(window.localStorage.getItem(PB_KEY) || '{}') || {}; } catch (e) { return {}; }
    }
    function pbSave(o) {
        try { window.localStorage.setItem(PB_KEY, JSON.stringify(o)); } catch (e) {}
    }
    Celeste.pbAll = pbLoad;

    App.prototype.init = function () {
        /* 默认直接进原版完整 1A（38 房间，一次一间，和原版一样）。
           多房间数据不能直接塞给 Level()，所以先用自造的 1A 把
           level / player / renderer / ui 都建好，最后再 loadLevel 切过去。 */
        var pick = (Celeste.LEVELS || []).filter(function (x) { return x.id === '1a-orig'; })[0];
        var data = Celeste.LEVEL;
        this.level = new Celeste.Level(data);
        this.particles = new Celeste.Particles(260);
        this.player = new Celeste.Player(this.level.map, this.particles);
        var canvas = document.getElementById('cl-canvas');
        this.renderer = new Celeste.Renderer(canvas);
        this.ui = new Celeste.UI(this);
        this.sfx = new Celeste.Sfx();
        this.input = new Celeste.Input();
        if (Celeste.settings) Celeste.mods = Celeste.settings.mods;
        this.pad = null;
        this.setThemeByDom();
        this.appEl = document.getElementById('celeste-app');
        this.bindKeys();
        this.renderer.snapCam(this.player, this.level.map);
        this.resize();
        if (pick) this.loadLevel(pick.data);
        window.addEventListener('resize', this.resize.bind(this));
    };

    App.prototype.resize = function () {
        var canvas = document.getElementById('cl-canvas');
        var stage = document.getElementById('cl-stage');
        if (!canvas || !stage) return;
        var availW = stage.clientWidth - 28;
        var availH = stage.clientHeight - 28;
        if (availW <= 0 || availH <= 0) return;
        var f = Math.min(availW / C.VW, availH / C.VH);
        var scale = Math.floor(f * 2) / 2;      /* 半整数缩放，兼顾清晰与铺满 */
        if (scale < 1) scale = f;
        var w = Math.round(C.VW * scale), h = Math.round(C.VH * scale);
        canvas.style.width = w + 'px';
        canvas.style.height = h + 'px';
        var frame = canvas.parentElement;
        /* 竖屏手机：画面贴顶铺满宽度，下方整块留给虚拟按键（pad 覆盖整个 frame） */
        var portrait = availH > availW * 1.25 && availW < 700;
        if (portrait) {
            var pf = availW / C.VW;
            w = Math.round(C.VW * pf); h = Math.round(C.VH * pf);
            canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
            if (frame) { frame.style.width = availW + 'px'; frame.style.height = availH + 'px'; frame.setAttribute('data-portrait', '1'); }
            return;
        }
        if (frame) { frame.removeAttribute('data-portrait'); frame.style.width = w + 'px'; frame.style.height = h + 'px'; }
    };

    App.prototype.setThemeByDom = function () {
        var cls = (document.documentElement.className || '') + ' ' + (document.body.className || '');
        var light = LIGHT_THEMES.some(function (t) { return cls.indexOf(t) >= 0; });
        if (this.renderer) this.renderer.setTheme(light);
        var frame = document.querySelector('.cl-frame');
        if (frame) frame.setAttribute('data-light', light ? '1' : '0');
    };

    App.prototype.bindKeys = function () {
        var self = this;
        this.keyHandler = function (e) {
            /* 设置面板打开时不要抢 ESC；r 键留给玩家自定义，不再绑重启 */
            var sheet = document.getElementById('cl-sheet');
            if (e.key === 'Escape' && !document.fullscreenElement && !(sheet && !sheet.hidden)) {
                self.togglePause();
            }
        };
    };

    App.prototype.start = function () {
        if (this.running) return;
        this.running = true;
        this.input.attach();
        document.addEventListener('keydown', this.keyHandler);
        this.lastTs = performance.now();
        this.raf = requestAnimationFrame(this.loop);
        this.log('CELESTE · ' + (this.levelName || 'FORSAKEN CITY 1A') + ' 已载入（60fps 固定步长）');
    };

    App.prototype.stop = function () {
        this.running = false;
        cancelAnimationFrame(this.raf);
        this.input.detach();
        document.removeEventListener('keydown', this.keyHandler);
        this.paused = false;
        this.deadHold = 0;
        this.flash = 0;
        this.acc = 0;
        if (this.input) this.input.beginFrame();
        if (this.ui) this.ui.showPause(false);
    };

    /* 换图：重建 level 与 player，其余（渲染/UI/输入/音效）复用 */
    App.prototype.loadLevel = function (data) {
        if (!data) return;
        /* 逐房间关卡（1A 完整版）：一次只加载一个房间，和原版一致 */
        if (data.multi && data.rooms && data.rooms.length) { this.loadMulti(data); return; }
        this.multi = null;
        this.level = new Celeste.Level(data);
        this.particles.list.length = 0;
        this.player = new Celeste.Player(this.level.map, this.particles);
        this.player.spawnAt = { x: this.level.map.spawn.x, y: this.level.map.spawn.y };
        this.player.reset();
        this.levelName = data.name || 'CUSTOM';
        var subEl = document.querySelector('#celeste-app .cl-sub');
        if (subEl) subEl.textContent = this.levelName + ' · 手感复刻';
        this.finishedOnce = null;
        this.splits = [];
        this.deadHold = 0; this.flash = 0; this.acc = 0; this.paused = false;
        if (this.ui) { this.ui.showPause(false); this.ui.overEl.hidden = true; }
        if (this.renderer) this.renderer.snapCam(this.player, this.level.map);
        this.log('CELESTE · 载入关卡 ' + this.levelName);
    };

    /* ---------- 多房间（原版 1A 就是一次一间、站在边界上切） ---------- */
    App.prototype.loadMulti = function (data) {
        this.multi = data;
        this.multiTime = 0;        /* 已走过房间的合计时间（切房间时结账） */
        this.multiBerry = 0;       /* 已走过房间的合计草莓 */
        this.multiDeaths = 0;
        this.roomIdx = -1;
        this.levelName = data.name || '1A';
        this.finishedOnce = null;
        this.splits = [];
        this.deadHold = 0; this.flash = 0; this.acc = 0; this.paused = false;
        if (this.ui) { this.ui.showPause(false); this.ui.overEl.hidden = true; }
        this.enterRoom(0, null, null, false);
        this.log('CELESTE · 载入 ' + this.levelName + '（' + data.rooms.length + ' 房间）');
    };

    App.prototype.enterRoom = function (idx, px, py, keep) {
        var d = this.multi && this.multi.rooms[idx];
        if (!d) return;
        var p = this.player;
        var vx = keep && p ? p.vx : 0, vy = keep && p ? p.vy : 0;
        var dashes = keep && p ? p.dashes : null, face = keep && p ? (p.facing || 1) : 1;
        if (keep && this.level) {          /* 把上一间的时间和草莓结到总账 */
            this.multiTime += this.level.time;
            this.multiBerry += this.level.berriesGot;
            this.multiDeaths += this.level.deaths;
        }
        var copy = {};
        for (var k in d) if (Object.prototype.hasOwnProperty.call(d, k)) copy[k] = d[k];
        copy.name = this.multi.name;
        this.level = new Celeste.Level(copy);
        this.level.map.noFallDeath = true;      /* 掉出房间底边交给 checkRooms 切房间 */
        if (!p) { this.player = p = new Celeste.Player(this.level.map, this.particles); }
        else { p.map = this.level.map; }
        p.spawnAt = { x: d.spawn[0], y: d.spawn[1] };
        p.x = px == null ? d.spawn[0] : px;
        p.y = py == null ? d.spawn[1] : py;
        p.vx = Math.max(-200, Math.min(200, vx));
        p.vy = Math.max(-200, Math.min(200, vy));
        if (keep && dashes != null) p.dashes = dashes;
        p.facing = face;
        p.state = 'normal'; p.onGround = false; p.dead = false; p.deadTimer = 0;
        if (p.events) p.events.length = 0;
        this.roomIdx = idx;
        this.particles.list.length = 0;
        this.deadHold = 0; this.flash = 0.35;
        var subEl = document.querySelector('#celeste-app .cl-sub');
        if (subEl) subEl.textContent = (this.multi.name || '1A') + ' · 房间 ' + (idx + 1) + '/' + this.multi.rooms.length;
        if (this.renderer) this.renderer.snapCam(p, this.level.map);
    };

    /* 玩家中心走出当前房间 → 找那个方向上的房间切过去；外面什么都没有就当隐形墙 */
    App.prototype.checkRooms = function () {
        if (!this.multi || !this.level || !this.player) return;
        var d = this.multi.rooms[this.roomIdx], p = this.player;
        if (!d) return;
        var pw = d.w * 8, ph = d.h * 8;
        var cx = p.x + p.w / 2, cy = p.y + p.h / 2;
        if (cx >= 0 && cy >= 0 && cx <= pw && cy <= ph) return;   /* 还在本房间内 */
        var wx = d.ox + cx, wy = d.oy + cy;
        var cands = [];
        for (var i = 0; i < this.multi.rooms.length; i++) {
            if (i === this.roomIdx) continue;
            var r = this.multi.rooms[i];
            if (wx >= r.ox && wx <= r.ox + r.w * 8 && wy >= r.oy && wy <= r.oy + r.h * 8) cands.push(i);
        }
        /* 优先和当前房间接壤的那个（原版就是靠边界出房间），其次才是索引最近的 */
        var cur = this.multi.rooms[this.roomIdx];
        var near = function (r) {
            var gx = Math.max(r.ox - (cur.ox + cur.w * 8), cur.ox - (r.ox + r.w * 8), 0);
            var gy = Math.max(r.oy - (cur.oy + cur.h * 8), cur.oy - (r.oy + r.h * 8), 0);
            return Math.max(gx, gy) <= 10;
        };
        var next = -1, bestAbs = 99;
        for (var ci2 = 0; ci2 < cands.length; ci2++) {
            var rr = this.multi.rooms[cands[ci2]];
            if (near(rr)) { next = cands[ci2]; break; }
            var ab = Math.abs(cands[ci2] - this.roomIdx);
            if (ab < bestAbs) { bestAbs = ab; next = cands[ci2]; }
        }
        if (next < 0) {                      /* 外头确实没房间：当掉进虚空 */
            p.vx = 0; p.vy = 0;
            p.kill('fall');
            return;
        }
        /* 进新房间用该房间自带的 player 标记（原版就是这么定入口的），
           因为相邻两个房间在 .dat 里是从「角」上接壤，几何换算会把玩家塞进墙里 */
        this.enterRoom(next, null, null, true);
    };

    App.prototype.restart = function () {
        this.level.reset();
        this.player.spawnAt = { x: this.level.map.spawn.x, y: this.level.map.spawn.y };
        this.player.reset();
        this.particles.list.length = 0;
        this.deadHold = 0;
        this.flash = 0;
        this.finishedOnce = null;              /* 否则重玩一次不会再弹通关面板 */
        this.splits = [];
        this.acc = 0;
        if (this.input) { this.input.beginFrame(); this.input.beginFrame(); }
        this.paused = false;
        if (this.ui) { this.ui.showPause(false); this.ui.overEl.hidden = true; }
        this.renderer.snapCam(this.player, this.level.map);
        this.log('CELESTE · 关卡重置');
    };

    App.prototype.togglePause = function () {
        if (this.level && this.level.finished) return;
        this.paused = !this.paused;
        if (this.ui) this.ui.showPause(this.paused);
        this.log(this.paused ? 'CELESTE · 暂停' : 'CELESTE · 继续');
    };

    App.prototype.log = function (m) {
        try {
            if (window.addLog) window.addLog(m);
            document.dispatchEvent(new CustomEvent('celeste:log', { detail: m }));
        } catch (e) {}
    };

    App.prototype.loop = function (ts) {
        if (!this.running) return;
        var dt = Math.min(0.1, (ts - this.lastTs) / 1000 || 0.016);
        this.lastTs = ts;

        if (document.hidden) {                 /* 切到别的标签页就停逻辑，回来不追帧 */
            this.acc = 0;
            this.input.beginFrame();
            this.draw();
            this.raf = requestAnimationFrame(this.loop);
            return;
        }

        if (this.paused) {
            this.input.beginFrame();        /* 只清掉这一帧攒下的按下，不做逻辑 */
        } else {
            this.input.beginFrame();
            var frameInput = { x: 0, y: 0, jump: false, jumpPressed: false, dashPressed: false, demoPressed: false, grab: false };
            frameInput.x = this.input.x;
            frameInput.y = this.input.y;
            frameInput.jump = this.input.jump;
            frameInput.jumpPressed = this.input.jumpPressed;
            frameInput.dashPressed = this.input.dashPressed;
            frameInput.demoPressed = this.input.demoPressed;
            frameInput.grab = this.input.grab;

            /* 键盘与触控可并用：方向合并归一化，短按边沿不丢 */
            var touch = this.appEl && this.appEl._touch;
            if (touch) {
                var ix = Math.max(-1, Math.min(1, frameInput.x + (touch.x || 0)));
                var iy = Math.max(-1, Math.min(1, frameInput.y + (touch.y || 0)));
                var il = Math.sqrt(ix * ix + iy * iy);
                if (il > 1) { ix /= il; iy /= il; }
                frameInput.x = ix; frameInput.y = iy;
                frameInput.jump = frameInput.jump || touch.jump;
                frameInput.grab = frameInput.grab || touch.grab;
                frameInput.jumpPressed = frameInput.jumpPressed || touch.jumpPressed;
                frameInput.dashPressed = frameInput.dashPressed || touch.dashPressed;
                frameInput.demoPressed = frameInput.demoPressed || touch.demoPressed;
                touch.jumpPressed = false; touch.dashPressed = false; touch.demoPressed = false;
            }

            /* 待机招式（IdleMoves）：玩家 2 秒没碰任何键，导演接过方向盘自己耍；
               一有真实按键就交还，所以这里备份一份「用户原始输入」用来判断 */
            var userInp = {
                x: frameInput.x, y: frameInput.y, jump: frameInput.jump, grab: frameInput.grab,
                jumpPressed: frameInput.jumpPressed, dashPressed: frameInput.dashPressed
            };
            var idle = window.Celeste && Celeste.idle;

            /* 固定步长：一帧里跑 0–4 个 1/60 步，按下类事件只在第一步生效 */
            this.acc += dt;
            var steps = 0;
            var presses = {
                jump: frameInput.jumpPressed,
                dash: frameInput.dashPressed,
                demo: frameInput.demoPressed
            };
            while (this.acc >= this.step && steps < 4) {
                frameInput.jumpPressed = steps === 0 && presses.jump;
                frameInput.dashPressed = steps === 0 && presses.dash;
                frameInput.demoPressed = steps === 0 && presses.demo;
                if (idle) {
                    var ia = idle.tick(this.player, this.step, userInp);
                    if (ia) {
                        frameInput.x = ia.moveX; frameInput.y = ia.moveY;
                        frameInput.jump = ia.jumpHeld; frameInput.grab = ia.grabHeld;
                        frameInput.jumpPressed = ia.jumpPressed; frameInput.dashPressed = ia.dashPressed;
                        frameInput.aimX = ia.aimX; frameInput.aimY = ia.aimY;
                    } else {
                        delete frameInput.aimX; delete frameInput.aimY;
                    }
                }
                this.update(this.step, frameInput);
                this.acc -= this.step;
                steps++;
            }
            if (this.acc > this.step) this.acc = 0;   /* 卡帧后不追帧，避免瞬移 */
        }

        this.draw();
        this.raf = requestAnimationFrame(this.loop);
    };

    App.prototype.update = function (dt, input) {
        var pl = this.player;

        if (pl.dead) {
            if (!this.deathSfxDone) {                 /* 这一条命只响一次 */
                this.deathSfxDone = true;
                this.deadHold = 0.55;
                this.sfx.play('death');
            }
            this.deadHold -= dt;
            this.particles.update(dt);
            if (this.deadHold <= 0) {
                this.deathSfxDone = false;
                this.sfx.play('respawn');
                this.level.deaths++;
                this.player.respawn();
                this.flash = 1;
                this.renderer.snapCam(pl, this.level.map);
                this.log('CELESTE · 死亡 #' + this.level.deaths + ' → 重来');
            }
            return;
        }

        if (this.level.finished) {
            this.particles.update(dt);
            this.level.time += 0;
            if (this.finishedOnce !== this.level) {
                this.finishedOnce = this.level;
                this.sfx.play('finish');

                /* 记录 PB（按关卡名） */
                var lvName = (this.level.data && this.level.data.name) || this.levelName || 'LEVEL';
                var pbs = pbLoad(), prev = pbs[lvName];
                var isPB = !prev || this.level.time < prev.t;
                if (isPB) {
                    pbs[lvName] = {
                        t: this.level.time, d: this.level.deaths,
                        b: this.level.berriesGot, at: Date.now()
                    };
                    pbSave(pbs);
                }
                this.ui.showOver(this.level, isPB ? this.level.time : prev.t, isPB, this.splits);

                if (window.LZXAch) {
                    window.LZXAch.unlock('celeste-clear');
                    if (this.level.deaths === 0) window.LZXAch.unlock('celeste-perfect');
                    if (this.level.berries && this.level.berries.length &&
                        this.level.berriesGot >= this.level.berries.length) {
                        window.LZXAch.unlock('celeste-berry');
                    }
                    if (lvName && Celeste.LEVEL && lvName !== Celeste.LEVEL.name) window.LZXAch.unlock('celeste-editor');
                }
                this.log('CELESTE · 登顶 ' + lvName + ' 用时 ' + Celeste.fmtTime(this.level.time) +
                    ' · 死亡 ' + this.level.deaths + ' · 草莓 ' + this.level.berriesGot + '/' + this.level.berries.length);
                if (isPB) {
                    this.log('CELESTE · 新纪录 ' + Celeste.fmtTime(this.level.time));
                }
                if (this.ui && this.ui.refreshLevelPane) this.ui.refreshLevelPane();
            }
            return;
        }

        this.level.time += dt;
        pl.update(dt, input);
        /* 事件 → 音效：玩家侧事件名见 celeste-player.js 的 events.push */
        var SFX_OF = {
            jump: 'jump', super: 'super', superwall: 'superwall', walljump: 'walljump', climbjump: 'climbjump',
            demodash: 'demodash', dash: 'dash', land: 'land', grab: 'grab', letgo: 'letgo',
            climbhop: 'climbhop', tired: 'tired', bounce: 'bounce', death: 'death',
            dreamstart: 'dreamstart', dreamend: 'dreamend', water: 'water',
            fly: 'fly', flyend: 'flyend', pickup: 'pickup', throw: 'throw'
        };
        for (var ei = 0; ei < pl.events.length; ei++) {
            var e = pl.events[ei];
            if (SFX_OF[e]) this.sfx.play(SFX_OF[e]);
        }
        if (pl.dead) {
            this.deadHold = 0.55;
            this.sfx.play('death');
            return;
        }

        var ev = this.level.update(dt, pl, this.particles);
        if (this.multi) this.checkRooms();
        for (var i = 0; i < ev.length; i++) {
            if (ev[i] === 'crystal') this.sfx.play('crystal');
            if (ev[i] === 'berry') this.sfx.play('berry');
            if (ev[i] === 'spring') this.sfx.play('spring');
            if (ev[i] === 'bumper') this.sfx.play('bumper');
            if (ev[i] === 'cloud') this.sfx.play('cloud');
            if (ev[i] === 'crumble') this.sfx.play('crumble');
            if (ev[i] === 'checkpoint') {
                this.splits.push({ t: this.level.time, d: this.level.deaths });
                this.sfx.play('spring');
                this.log('CELESTE · 分段 ' + this.splits.length + ' · ' + Celeste.fmtTime(this.level.time));
            }
        }

        this.particles.update(dt);
        this.renderer.follow(pl, this.level.map, dt);
        this.ui.update(this.level, pl);
        if (this.flash > 0) this.flash -= dt * 3.2;
    };

    App.prototype.draw = function () {
        var r = this.renderer, lv = this.level, pl = this.player;
        r.draw(lv, pl, this.particles, { shake: this.deadHold > 0 ? 0.6 : 0 });
        if (this.flash > 0) r.flash(r.ctx, Math.max(0, this.flash) * 0.55);
    };

    Celeste.App = App;
})();
