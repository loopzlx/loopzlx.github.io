/* celeste-idlemoves.js —— 待机招式库（IdleMoves）
   来源：madeline 复刻里的 IDLE_MOVE / idleMoveFrame / idleMoveDone / chooseIdleMove，
   原版 Celeste 的 IdleMoves.cs 是「玛德琳闲着时自己耍帅」那一套：一套带参数的招式脚本，
   每一招只做一件事——写一帧的虚拟按键，物理仍然走玩家自己的状态机。

   搬到站点做了三件事：
   1) 地形查询从「矩形 solids 列表」换成站点的瓦片采样 map.solidAt()，招式逻辑本身不变；
   2) 招式脚本输出的是站点的输入结构（x/y/jump/jumpPressed/dashPressed/grab），
      另加 aimX/aimY 表示「冲刺朝哪」（原版 aim 与 move 分开，蹲冲和斜冲靠它）；
   3) 导演从「按地形权重随机挑」起手，做完一招再挑下一招，玩家一碰键就交还控制。

   用法：Celeste.idle.begin(player) / Celeste.idle.frame(player) → 输入补丁或 null。 */
(function () {
    'use strict';
    var Celeste = window.Celeste;

    var MOVE = {
        WalkTo: 1, RunningJump: 2, ClimbUp: 3, ClimbOverLip: 4, NeutralHop: 5, ChimneyKick: 6,
        UpDashGrab: 7, Wallbounce: 8, Super: 9, Hyper: 10, Wavedash: 11, DropOff: 12, Settle: 13,
        WallLadder: 14, DiagDashGrab: 15, Ultra: 16, DashAcross: 17
    };
    var NAMES = {};
    for (var k in MOVE) NAMES[MOVE[k]] = k;

    function move(kind, dir, x, hold, at, grab) {
        return { kind: kind, dir: dir || 0, x: x || 0, hold: hold || 0, at: at || 0, grab: !!grab };
    }
    function runState() { return { f: 0, markF: 0, acted: false, acted2: false, side: 0, acted3: false }; }
    function ai() {
        return { moveX: 0, moveY: 0, aimX: 0, aimY: 0, jumpPressed: false, dashPressed: false, jumpHeld: false, grabHeld: false };
    }
    function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

    /* ---------------- 地形采样（瓦片版） ---------------- */
    function solidAt(map, x, y) { return !!(map && map.solidAt && map.solidAt(x, y)); }
    function anySolid(map, x0, x1, y0, y1) {
        var x, y;
        for (y = y0; y <= y1; y += 2) for (x = x0; x <= x1; x += 2) if (solidAt(map, x, y)) return true;
        return false;
    }
    /* 面前 within 像素内、身体高度上有没有墙 */
    function nearWall(map, p, dir, within) {
        var x = p.x + dir * within;
        return anySolid(map, Math.min(p.x, x), Math.max(p.x, x), p.y - 10, p.y - 1);
    }
    /* 前方有能抓的台沿（原版 IdleHangingFaceAhead） */
    function hangingFaceAhead(map, p, dir) {
        var x = p.x + dir * 4;
        return anySolid(map, x, x + dir * 4, p.y - 34, p.y - 11);
    }
    /* 前方台阶高度（0 = 平路） */
    function stepAhead(map, p, dir) {
        var x = p.x + dir * 6, rise = 0, d;
        for (d = 2; d <= 14; d += 2) if (solidAt(map, x, p.y + d)) { rise = 14 - d + 2; break; }
        return rise;
    }
    /* stopY 以上、这面墙是否一直连到那里（WallLadder 用） */
    function wallSpansAbove(map, p, dir, stopY) {
        return solidAt(map, p.x + dir * 5, stopY + 6) && solidAt(map, p.x + dir * 5, (p.y + stopY) / 2);
    }

    /* ---------------- 一帧输入（照 IdleMoves.Frame：f = run.f++ 后按帧号走） ---------------- */
    function frame(p, m, run) {
        var map = p.map, a = ai(), f = run.f++, K = MOVE;
        switch (m.kind) {
            case K.WalkTo: {
                var d = m.x > p.x + 2 ? 1 : m.x < p.x - 2 ? -1 : 0;
                a.moveX = d;
                if (d && p.onGround && stepAhead(map, p, d) > 0) a.jumpPressed = true;
                if (d && p.onGround && Math.abs(p.vx) < 5) run.markF++; else run.markF = 0;
                break;
            }
            case K.RunningJump:
                a.moveX = m.dir;
                if (!run.acted && p.onGround && (Math.abs(p.vx) >= 60 || f >= 24)) { a.jumpPressed = true; run.acted = true; run.markF = f; }
                if (run.acted && f <= run.markF + m.hold) a.jumpHeld = true;
                if (run.acted && m.grab && !p.onGround) a.grabHeld = true;
                break;
            case K.ClimbUp:
            case K.ClimbOverLip:
                a.grabHeld = true; a.moveY = -1; a.moveX = m.dir;
                break;
            case K.NeutralHop:
                if (f === 1) a.jumpPressed = true;
                if (f >= 1 && f <= 9) a.jumpHeld = true;
                if (f >= 3) { a.moveX = m.dir; a.grabHeld = p.stamina > 10; }
                break;
            case K.ChimneyKick:
                if (f === 1) a.jumpPressed = true;
                if (f >= 1 && f <= 9) a.jumpHeld = true;
                if (f >= 1) { a.moveX = m.dir; if (f >= 4) a.grabHeld = true; }
                break;
            case K.UpDashGrab:
                if (f === 0) a.jumpPressed = true;
                if (f <= 12) a.jumpHeld = true;
                if (!run.acted2 && f >= m.at && p.dashes > 0) { a.dashPressed = true; run.acted2 = true; }
                if (run.acted2 && f < m.at + 8) { a.moveY = -1; a.aimY = -1; a.aimX = 0; }
                else if (run.acted2) { a.moveX = m.dir; a.grabHeld = true; }
                break;
            case K.DiagDashGrab:
                if (f === 0) a.jumpPressed = true;
                if (f <= 8) a.jumpHeld = true;
                if (!run.acted2 && f >= m.at && p.dashes > 0) { a.dashPressed = true; run.acted2 = true; }
                if (run.acted2 && f < m.at + 8) { a.aimX = m.dir; a.aimY = -1; a.moveY = -1; a.moveX = m.dir; }
                else if (run.acted2) { a.moveX = m.dir; a.grabHeld = true; }
                break;
            case K.Wallbounce:
                if (f === 0) a.dashPressed = true;
                if (f < 8) { a.moveY = -1; a.aimY = -1; a.aimX = 0; }
                if (f >= 2) a.moveX = m.dir;
                if (!run.acted && f >= m.at) { a.jumpPressed = true; run.acted = true; }
                if (run.acted && f <= m.at + 14) a.jumpHeld = true;
                if (f > m.at + 14) a.grabHeld = p.stamina > 10;
                break;
            case K.Super:
            case K.Hyper:
                if (f === 0) a.dashPressed = true;
                if (f < 4) {
                    a.aimX = m.dir; a.aimY = 0; a.moveX = m.dir;
                    if (m.kind === K.Hyper) a.moveY = 1;      /* 蹲冲：按住下 */
                }
                if (!run.acted && f >= m.at) { a.jumpPressed = true; run.acted = true; }
                if (run.acted && f <= m.at + 14) a.jumpHeld = true;
                a.moveX = m.dir;
                break;
            case K.Wavedash:
                if (f === 0) a.jumpPressed = true;
                if (f <= 3) a.jumpHeld = true;
                if (!run.acted && f >= 6 && p.dashes > 0) { a.dashPressed = true; run.acted = true; }
                if (run.acted && !run.acted2 && f < 14) { a.aimX = m.dir; a.aimY = 1; a.moveY = 1; }
                if (run.acted && !run.acted2 && f > 8 && p.onGround) { a.jumpPressed = true; run.acted2 = true; }
                if (run.acted2) a.jumpHeld = f < 40;
                a.moveX = m.dir;
                break;
            case K.DropOff:
                a.moveX = m.dir;
                if (!p.onGround) run.acted = true;
                break;
            case K.DashAcross:
                if (f === 0) { a.jumpPressed = true; run.acted = true; }
                a.moveX = m.dir;
                if (f <= 6) a.jumpHeld = true;
                if (run.acted && !run.acted2 && f >= m.at && p.dashes > 0) { a.dashPressed = true; run.acted2 = true; }
                if (run.acted2 && f < m.at + 8) {
                    a.aimX = m.dir; a.aimY = m.hold;
                    if (m.hold !== 0) a.moveY = m.hold;
                }
                if (run.acted2 && f >= m.at + 2) a.grabHeld = p.stamina > 5;
                break;
            case K.Ultra:
                if (f === 0) run.side = p.wavedashCount || 0;
                if (m.grab && (p.wavedashCount || 0) > run.side) break;
                a.moveX = m.dir;
                if (p.dashBuffer > 0 || p.state === 'dash') { a.aimX = m.dir; a.aimY = 1; a.moveY = 1; }
                if (p.onGround && f - run.markF > 5) { a.jumpPressed = true; run.markF = f; run.acted = true; }
                if (run.acted && f - run.markF <= 4) a.jumpHeld = true;
                if (!p.onGround && p.dashes > 0 && p.vy > -30 && run.acted) a.dashPressed = true;
                break;
            case K.WallLadder: {
                var lad = run.side === 0 ? m.dir : run.side;
                if (p.state === 'climb') {
                    run.acted = true; run.acted2 = false;
                    if (p.stamina >= 30) {
                        a.grabHeld = true; a.moveY = -1; a.moveX = lad;
                        if (m.hold === 1 && !run.acted3 && p.y <= m.x + 26 && p.stamina > 40) {
                            a.jumpPressed = true; run.markF = f; run.acted3 = true;
                        }
                    }
                } else if (!p.onGround) {
                    if (run.acted2) {
                        a.moveX = p.vy >= -20 ? m.dir : 0;
                        a.grabHeld = true;
                        if (f - run.markF <= 12) a.jumpHeld = true;
                    } else {
                        if (p.vy >= -10 && f - run.markF > 4 && nearWall(map, p, lad, 5)) {
                            a.jumpPressed = true; run.markF = f;
                            if (nearWall(map, p, -lad, 14) || (m.grab && nearWall(map, p, -lad, 44))) { run.side = -lad; lad = -lad; }
                        }
                        a.moveX = f - run.markF < 2 ? 0 : lad;
                        a.grabHeld = p.stamina > 35;
                        if (f - run.markF <= 12) a.jumpHeld = true;
                    }
                } else if (!nearWall(map, p, m.dir, 10) && hangingFaceAhead(map, p, m.dir)) {
                    a.moveX = 0;
                    if (f - run.markF > 14) { a.jumpPressed = true; run.markF = f; run.acted2 = true; }
                    if (run.acted2 && f - run.markF <= 10) { a.jumpHeld = true; a.grabHeld = true; }
                } else {
                    a.moveX = m.dir; run.acted2 = false; run.side = 0;
                    if (f - run.markF > 10 && nearWall(map, p, m.dir, 10)) { a.jumpPressed = true; run.markF = f; }
                    if (f - run.markF <= 10) { a.jumpHeld = true; a.grabHeld = true; }
                }
                break;
            }
            case K.Settle:
                break;
        }
        return a;
    }

    /* 招式结束条件（IdleMoves.Done）；f 已经是自增后的帧号 */
    function done(p, m, run) {
        var map = p.map, f = run.f, K = MOVE;
        switch (m.kind) {
            case K.WalkTo: return (Math.abs(p.x - m.x) <= 2 && p.onGround && Math.abs(p.vx) < 40) || run.markF > 45 || f >= 900;
            case K.RunningJump: return (run.acted && f > 10 && (p.onGround || p.state === 'climb')) || f >= 90;
            case K.ClimbUp: return f >= m.hold || p.onGround || (f > 4 && p.state !== 'climb') || f >= 240;
            case K.ClimbOverLip: return p.onGround || (f > 6 && p.state !== 'climb') || f >= 60;
            case K.NeutralHop: return (f > 6 && p.state === 'climb') || (f > 6 && p.onGround) || f >= 45;
            case K.ChimneyKick: return (f > 8 && p.state === 'climb') || (f > 8 && p.onGround) || f >= 50;
            case K.UpDashGrab:
            case K.DiagDashGrab: return p.state === 'climb' || (f > m.at + 16 && p.onGround) || f >= 100;
            case K.Wallbounce: return (f > m.at + 6 && p.state === 'climb') || (f > m.at + 16 && p.onGround) || f >= 110;
            case K.Super:
            case K.Hyper: return (f > 24 && p.onGround) || f >= 140;
            case K.Wavedash: return (run.acted2 && f > 30 && p.onGround) || f >= 80;
            case K.DashAcross: return (run.acted2 && p.state === 'climb' && f > m.at) || (f > 20 && p.onGround) || f >= 90;
            case K.Ultra: return f >= 120 || (run.acted && f > 40 && p.onGround && Math.abs(p.vx) < 60);
            case K.DropOff: return (run.acted && p.onGround) || f >= 150;
            case K.Settle: return (p.onGround && Math.abs(p.vx) < 15) || f >= 40;
            case K.WallLadder: {
                var lad = run.side === 0 ? m.dir : run.side;
                return (p.y <= m.x && (p.state === 'climb' || (!p.onGround && wallSpansAbove(map, p, lad, m.x)))) ||
                    (run.acted && f > 20 && p.onGround) || (f > 60 && p.onGround && !nearWall(map, p, lad, 12)) || f >= 900;
            }
        }
        return true;
    }

    /* ---------------- 导演：按地形权重随机挑能做的招式 ---------------- */
    /* lastKind：上一招演了什么，连着同一个动作会很单调（Wavedash 权重最高会霸屏） */
    function choose(p, lastKind) {
        var map = p.map, K = MOVE, cand = [];
        function add(w, m) { if (w > 0) cand.push({ w: w, m: m }); }
        var wallL = nearWall(map, p, -1, 10), wallR = nearWall(map, p, 1, 10);
        var dirs = [];
        if (wallR) dirs.push(1);
        if (wallL) dirs.push(-1);
        var canDash = p.dashes > 0;
        var M = Math.random;

        if (p.onGround) {
            add(18, move(K.WalkTo, 0, clamp(p.x + (M() < 0.5 ? -1 : 1) * (30 + M() * 100), 8, (map.w * 8) - 8)));
            if (!wallR) add(10, move(K.RunningJump, 1, 0, 4 + ((M() * 10) | 0), 0, M() < 0.4));
            if (!wallL) add(10, move(K.RunningJump, -1, 0, 4 + ((M() * 10) | 0), 0, M() < 0.4));
            if (canDash) {
                var d0 = M() < 0.5 ? 1 : -1;
                add(7, move(K.Super, d0, 0, 0, 3 + ((M() * 6) | 0)));
                add(7, move(K.Hyper, d0, 0, 0, 3 + ((M() * 6) | 0)));
                add(8, move(K.Wavedash, d0));
                add(7, move(K.Ultra, d0, 0, 0, 0, M() < 0.5));
            }
            for (var i = 0; i < dirs.length; i++) {
                var d = dirs[i];
                add(5, move(K.ClimbUp, d, 0, 30 + ((M() * 60) | 0)));
                add(7, move(K.ClimbOverLip, d));
                add(6, move(K.NeutralHop, d));
                if (nearWall(map, p, -d, 44)) add(5, move(K.ChimneyKick, d));
                add(6, move(K.WallLadder, d, p.y - (40 + M() * 100), M() < 0.5 ? 1 : 0, 0, M() < 0.5));
                if (canDash) {
                    add(7, move(K.UpDashGrab, d, 0, 0, 4 + ((M() * 9) | 0)));
                    add(7, move(K.Wallbounce, d, 0, 0, 3 + ((M() * 7) | 0)));
                    add(7, move(K.DiagDashGrab, d, 0, 0, 3 + ((M() * 7) | 0)));
                    add(5, move(K.DashAcross, d, 0, M() < 0.5 ? 0 : -1, 3 + ((M() * 7) | 0)));
                }
            }
            if (!p.Ducking) {
                if (!solidAt(map, p.x + 8, p.y + 10)) add(6, move(K.DropOff, 1));
                if (!solidAt(map, p.x - 8, p.y + 10)) add(6, move(K.DropOff, -1));
            }
            add(5, move(K.Settle));
        } else {
            for (var j = 0; j < dirs.length; j++) {
                var d2 = dirs[j];
                add(6, move(K.NeutralHop, d2));
                add(6, move(K.ChimneyKick, d2));
                add(6, move(K.ClimbOverLip, d2));
                add(6, move(K.WallLadder, d2, p.y - (40 + M() * 100), M() < 0.5 ? 1 : 0, 0, M() < 0.5));
                if (canDash) {
                    add(6, move(K.UpDashGrab, d2, 0, 0, 4 + ((M() * 9) | 0)));
                    add(6, move(K.Wallbounce, d2, 0, 0, 3 + ((M() * 7) | 0)));
                    add(6, move(K.DiagDashGrab, d2, 0, 0, 3 + ((M() * 7) | 0)));
                    add(5, move(K.DashAcross, d2, 0, M() < 0.5 ? 0 : -1, 3 + ((M() * 7) | 0)));
                }
            }
            add(4, move(K.Settle));
        }
        if (!cand.length) return move(K.Settle);
        if (lastKind && cand.length > 1) {
            var others = cand.filter(function (c) { return c.m.kind !== lastKind; });
            if (others.length) cand = others;
        }
        var total = 0, n;
        for (n = 0; n < cand.length; n++) total += cand[n].w;
        var r = M() * total;
        for (n = 0; n < cand.length; n++) { r -= cand[n].w; if (r <= 0) return cand[n].m; }
        return cand[cand.length - 1].m;
    }

    /* ---------------- 运行时：待机接管 / 一碰键就交还 ---------------- */
    function Director() {
        this.on = false;
        this.move = null;
        this.run = null;
        this.idleT = 0;
        this.delay = 2.2;               /* 闲着这么久才开始耍（原版 2s + 一段随机） */
        this.lastName = '';
        this.lastKind = 0;
        this.switches = 0;
    }
    Director.prototype.stop = function () {
        this.on = false; this.move = null; this.run = null; this.idleT = 0;
    };
    /* 有用户输入 → 立即交还，并重新计时 */
    Director.prototype.userInput = function (inp) {
        return !!(inp && (inp.x || inp.y || inp.jump || inp.grab || inp.dashPressed || inp.jumpPressed));
    };
    Director.prototype.tick = function (p, dt, inp) {
        if (!p || p.dead) { this.stop(); return null; }
        if (window.Celeste.settings && Celeste.settings.auto === false) { this.stop(); return null; }
        if (this.userInput(inp)) { this.stop(); return null; }
        if (!this.on) {
            this.idleT += dt;
            if (this.idleT < this.delay) return null;
            if (!p.onGround) return null;            /* 空中不管，落地再说 */
            this.on = true;
            this.move = choose(p, 0);
            this.run = runState();
            this.switches = 0;
            this.lastName = NAMES[this.move.kind] || '';
            return null;
        }
        if (!this.move) { this.move = choose(p, this.lastKind); this.run = runState(); }
        var a = frame(p, this.move, this.run);
        if (done(p, this.move, this.run)) {
            this.switches++;
            this.lastKind = this.move.kind;
            this.move = choose(p, this.lastKind);
            this.run = runState();
            this.lastName = NAMES[this.move.kind] || '';
        }
        return a;
    };
    Director.prototype.name = function () { return this.on ? (NAMES[this.move && this.move.kind] || '') : ''; };

    Celeste.IdleMoves = { MOVE: MOVE, NAMES: NAMES, move: move, runState: runState, frame: frame, done: done, choose: choose };
    Celeste.idle = new Director();
})();
