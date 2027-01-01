/* celeste-entities.js —— 动态物件层（对齐 Player.cs 里与之耦合的那几套机制）
   Lift（移动平台 / LiftBoost）、DreamBlock（梦境块 / DreamDash）、SwapBlock（开关块）、
   WallBooster（电梯墙）、Conveyor（传送带）、Wind（风区）、Water（水面）、
   StarFly（羽毛）、Holdable（可搬箱子）。
   参考：Player.cs 的 DreamDash / Swim / StarFly / Holding 分支，以及 B 站 Toy 版
   gameplay-runtime 里同名类的数值（LiftXCap=250、LiftYCap=-130、Conveyor 60 等）。
   本文件只负责「物件自身怎么动 + 玩家碰到时给什么反馈」，玩家状态机仍在 celeste-player.js。 */
(function () {
    'use strict';
    var Celeste = window.Celeste;
    var C = Celeste.C;

    var PAL = {
        lift: '#7a5ea8', liftEdge: '#b79ce0',
        dream: '#1b2a4a', dreamCore: '#5ad2ff',
        swap: '#3f2a63', swapOn: '#9a6cf0',
        boost: '#4de0c0', conv: '#c98a3a',
        wind: 'rgba(180,220,255,.13)', water: 'rgba(60,140,210,.35)',
        feather: '#ffe066', box: '#b0703c',
        bumper: '#c3326a', bumperRim: '#ffd9e8',
        cloud: '#cfe6ff', cloudEdge: '#8fb6e6',
        cloudPink: '#e0a2dd', cloudPinkEdge: '#a866a0',
        crumble: '#8a6a4a', crumbleEdge: '#c9a071'
    };
    Celeste.ENTITY_PAL = PAL;

    function rect(o) { return { x: o.x, y: o.y, w: o.w, h: o.h }; }
    function overlap(a, b) { return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y; }
    var approach = Celeste.approach;

    /* ---------------- 物件构造 ---------------- */
    function build(data) {
        var list = [];
        (data.lifts || []).forEach(function (d) {
            list.push({
                type: 'lift', x: d[0] * 8, y: d[1] * 8, w: d[2] * 8, h: (d[3] || 1) * 8,
                axis: d[4] || 'h', dist: (d[5] || 4) * 8, speed: d[6] || 40,
                t: 0, dir: 1, dx: 0, dy: 0, base: { x: d[0] * 8, y: d[1] * 8 }
            });
        });
        (data.dream || []).forEach(function (d) {
            list.push({ type: 'dream', x: d[0] * 8, y: d[1] * 8, w: d[2] * 8, h: d[3] * 8, wiggle: 0 });
        });
        (data.swap || []).forEach(function (d) {
            list.push({
                type: 'swap', x: d[0] * 8, y: d[1] * 8, w: (d[2] || 3) * 8, h: (d[3] || 1) * 8,
                axis: d[4] || 'h', sign: d[5] || 1, offset: 0, moving: 0, on: false,
                base: { x: d[0] * 8, y: d[1] * 8 }
            });
        });
        (data.boosters || []).forEach(function (d) {
            list.push({ type: 'booster', x: d[0] * 8, y: d[1] * 8, w: 8, h: (d[2] || 4) * 8, side: d[3] || 1 });
        });
        (data.conveyors || []).forEach(function (d) {
            /* 传送带贴在 tile 底部 4px（和地板顶面齐平，站上去才判定得到） */
            list.push({ type: 'conveyor', x: d[0] * 8, y: d[1] * 8 + 4, w: d[2] * 8, h: 4, dir: d[3] || 1, speed: d[4] || 60 });
        });
        (data.wind || []).forEach(function (d) {
            list.push({ type: 'wind', x: d[0] * 8, y: d[1] * 8, w: d[2] * 8, h: d[3] * 8, fx: d[4] || 0, fy: d[5] || 0 });
        });
        (data.water || []).forEach(function (d) {
            list.push({ type: 'water', x: d[0] * 8, y: d[1] * 8, w: d[2] * 8, h: d[3] * 8, surface: d[1] * 8 });
        });
        (data.feathers || []).forEach(function (d) {
            list.push({ type: 'feather', x: d[0] * 8 + 3, y: d[1] * 8 + 3, w: 10, h: 10, cd: 0, t: 0 });
        });
        (data.boxes || []).forEach(function (d) {
            list.push({
                type: 'box', x: d[0] * 8, y: d[1] * 8, w: 8, h: 10,
                vx: 0, vy: 0, held: false, rest: false
            });
        });
        /* 机关与道具：[[kind, tx, ty, ...opts], ...] */
        (data.objects || []).forEach(function (d) {
            var kind = d[0], tx = d[1] * 8, ty = d[2] * 8;
            if (kind === 'bumper') {
                list.push({
                    type: 'bumper', x: tx + 4, y: ty + 4, w: 0, h: 0,
                    cx: tx + 4, cy: ty + 4, sine: Math.random() * Math.PI * 4,
                    cool: 0, hits: 0, squash: 1
                });
            } else if (kind === 'cloud' || kind === 'cloudFragile') {
                list.push({
                    type: 'cloud', fragile: kind === 'cloudFragile',
                    x: tx, y: ty, w: (d[3] || 4) * 8, h: 5,
                    off: 0, motion: 'wait', timer: 0, squash: 1, solidOn: true
                });
            } else if (kind === 'crumble') {
                list.push({
                    type: 'crumble', x: tx, y: ty, w: (d[3] || 4) * 8, h: 8,
                    state: 'idle', timer: 0, shakeX: 0, shakeY: 0, t: 0, solidOn: true
                });
            }
        });
        return list;
    }
    Celeste.buildEntities = build;

    /* ---------------- 地形查询：哪些物件是实心的 ---------------- */
    /* mode: 'normal' | 'dream'（梦境冲刺中穿过 dream 块） */
    function solidAt(list, x, y, w, h, mode) {
        var box = { x: x, y: y, w: w, h: h };
        for (var i = 0; i < list.length; i++) {
            var e = list[i];
            if (e.type === 'lift' || e.type === 'swap' || e.type === 'booster') {
                if (overlap(box, e)) return e;           /* 平台与开关块都是实心 */
            } else if (e.type === 'crumble' && e.solidOn) {
                if (overlap(box, e)) return e;
            } else if (e.type === 'dream' && mode !== 'dream') {
                if (overlap(box, e)) return e;
            }
        }
        return null;
    }
    Celeste.entitySolid = solidAt;

    /* 取某点命中的某类物件（水 / 风 / 传送带 / 电梯墙） */
    Celeste.entityAt = function (list, x, y, w, h, type) {
        var box = { x: x, y: y, w: w, h: h };
        for (var i = 0; i < list.length; i++) {
            if (list[i].type === type && overlap(box, list[i])) return list[i];
        }
        return null;
    };

    /* ---------------- 每帧更新 ---------------- */
    /* 返回事件；玩家侧由 Player 自己处理站位/动量 */
    function update(list, dt, player, particles) {
        var ev = [];
        var pr = player.rect();
        var i, e;

        for (i = 0; i < list.length; i++) {
            e = list[i];

            if (e.type === 'bumper') {
                /* 原版 Bumper：圆心按正弦漂 x±3 / y±2，命中半径 12，弹完 0.6s 不可再碰 */
                if (e.cool > 0) e.cool -= dt;
                e.sine = (e.sine + Math.PI * 2 * 0.44 * dt) % (Math.PI * 8);
                e.cx = e.x + Math.sin(e.sine) * 3;
                e.cy = e.y + Math.sin(e.sine / 2) * 2;
                if (e.cool <= 0 && !player.dead) {
                    var bnx = Math.max(pr.x, Math.min(e.cx, pr.x + pr.w));
                    var bny = Math.max(pr.y, Math.min(e.cy, pr.y + pr.h));
                    var bdx = e.cx - bnx, bdy = e.cy - bny;
                    if (bdx * bdx + bdy * bdy <= 144) {
                        e.cool = 0.6; e.hits++; e.squash = 0.65;
                        player.explodeLaunch(e.cx, e.cy, false);
                        particles.burst(e.cx, e.cy, 12, 60, PAL.bumperRim);
                        ev.push('bumper');
                    }
                }
                e.squash += (1 - e.squash) * Math.min(1, dt * 12);
            } else if (e.type === 'cloud') {
                /* 云：踩顶弹起（原版 Cloud 给 -200 不吃冲刺）；粉云用完消失 2.5s 再回来 */
                if (e.timer > 0) {
                    e.timer -= dt;
                    if (e.timer <= 0 && e.fragile) { e.motion = 'wait'; e.solidOn = true; e.off = 0; e.squash = 0.7; }
                }
                if (e.motion === 'spent') {
                    e.off = Math.min(3, e.off + dt * 40);
                    e.squash += (1 - e.squash) * Math.min(1, dt * 8);
                } else {
                    e.off = approach(e.off, 0, dt * 20);
                }
                if (e.motion === 'wait' && !player.dead && player.Speed.y >= 0) {
                    var feet = pr.y + pr.h;
                    if (pr.x + pr.w > e.x + 1 && pr.x < e.x + e.w - 1 &&
                        Math.abs(feet - (e.y + e.off)) <= 4) {
                        player.Speed.y = -200;
                        player.varJumpTimer = 0;
                        e.motion = 'spent'; e.off = 0; e.squash = 1.35;
                        particles.burst(e.x + e.w / 2, e.y + e.off, 10, 45, e.fragile ? PAL.cloudPink : PAL.cloud);
                        ev.push('cloud');
                        if (e.fragile) { e.solidOn = false; e.motion = 'gone'; e.timer = 2.5; e.off = 0; }
                        else { e.timer = 0.35; }
                    }
                }
                if (e.motion === 'gone') {
                    e.solidOn = false;
                    if (e.timer <= 0) e.motion = 'wait';
                } else if (e.motion === 'spent' && !e.fragile && e.timer <= 0) {
                    e.motion = 'wait';
                }
            } else if (e.type === 'crumble') {
                /* 碎裂块：站上 0.6s 抖掉，2s 后回来（回来前若有人占位就再等） */
                if (e.state === 'idle') {
                    var con = !player.dead && player.Speed.y >= 0 &&
                        pr.x + pr.w > e.x + 1 && pr.x < e.x + e.w - 1 &&
                        Math.abs((pr.y + pr.h) - e.y) <= 2;
                    if (con) { e.state = 'shake'; e.timer = 0.6; e.t = 0; ev.push('crumble'); }
                } else if (e.state === 'shake') {
                    e.timer -= dt; e.t += dt;
                    e.shakeX = ((Math.random() * 3) | 0) - 1;
                    e.shakeY = ((Math.random() * 3) | 0) - 1;
                    if (e.timer <= 0) { e.state = 'fallen'; e.timer = 2; e.solidOn = false; e.shakeX = e.shakeY = 0; }
                } else if (e.state === 'fallen') {
                    e.timer -= dt;
                    if (e.timer <= 0) { e.state = 'return'; e.t = 0; }
                } else if (e.state === 'return') {
                    e.t += dt;
                    if (e.t >= 0.35) { e.state = 'idle'; e.solidOn = true; }
                }
            } else if (e.type === 'lift') {
                /* 往返移动，记录本帧位移，站上面的人跟着走 */
                var span = e.dist;
                e.t += dt * e.speed * e.dir;
                if (e.t > span) { e.t = span; e.dir = -1; }
                else if (e.t < 0) { e.t = 0; e.dir = 1; }
                var nx = e.axis === 'h' ? e.base.x + e.t : e.base.x;
                var ny = e.axis === 'v' ? e.base.y - e.t : e.base.y;
                e.dx = nx - e.x; e.dy = ny - e.y;
                e.x = nx; e.y = ny;
                /* 站在上面（脚底贴着平台顶面 2px 内）就带走 */
                var feet = pr.y + pr.h - e.y;
                if (feet >= -1 && feet <= 3 && pr.x + pr.w > e.x + 1 && pr.x < e.x + e.w - 1) {
                    player.x += e.dx; player.y += e.dy;
                    player.liftSpeed.x = e.dx / dt;
                    player.liftSpeed.y = e.dy / dt;
                    player.onLift = e;
                }
            } else if (e.type === 'swap') {
                /* 每次起跳冲刺 → 在两端之间切换（原版 SwapBlock 由冲刺触发位移） */
                if (player.dashJustStarted) {
                    e.on = !e.on;
                    e.moving = 1;
                    ev.push('swap');
                }
                var target = e.on ? 8 : 0;
                if (e.offset !== target) {
                    e.offset = approach(e.offset, target, 320 * dt);
                    if (Math.abs(e.offset - target) < 0.2) e.offset = target;
                }
                e.x = e.axis === 'h' ? e.base.x + e.offset * e.sign : e.base.x;
                e.y = e.axis === 'v' ? e.base.y - e.offset * e.sign : e.base.y;
                e.moving = e.offset !== target ? 1 : 0;
            } else if (e.type === 'dream') {
                e.wiggle = Math.max(0, e.wiggle - dt * 3);
            } else if (e.type === 'feather') {
                if (e.cd > 0) e.cd -= dt;
                e.t += dt;
            } else if (e.type === 'box' && !e.held) {
                /* 被扔出去后做一段抛物线，落地停住 */
                e.vy = Math.min(e.vy + 900 * dt, 240);
                e.x += e.vx * dt; e.y += e.vy * dt;
                e.vx = approach(e.vx, 0, 500 * dt);
                if (player.map.overlaps(e.x, e.y + e.h, e.w, 1) || solidAt(list, e.x, e.y + e.h, e.w, 1, 'normal')) {
                    e.y = Math.floor((e.y + e.h) / 8) * 8 - e.h;
                    e.vy = 0; e.vx = approach(e.vx, 0, 900 * dt);
                    if (Math.abs(e.vx) < 4) { e.vx = 0; e.rest = true; }
                }
            }
        }

        /* 触发式交互：羽毛 / 箱子 */
        for (i = 0; i < list.length; i++) {
            e = list[i];
            if (e.type === 'booster') {
                /* WallBooster：贴着它（左右 2px 内）就持续被往上推 */
                var near = { x: pr.x - 2, y: pr.y, w: pr.w + 4, h: pr.h };
                if (overlap(near, e) && (player.State === 1 || player.State === 0)) {
                    player.wallBoost = e;
                    if (player.Speed.y > -130) player.Speed.y = approach(player.Speed.y, -130, 2200 * dt);
                }
            }
            if (e.type === 'feather' && e.cd <= 0 && overlap(pr, e)) {
                if (player.startStarFly()) {
                    e.cd = 6;
                    particles.burst(e.x + 5, e.y + 5, 14, 40, PAL.feather);
                    ev.push('feather');
                }
            }
            if (e.type === 'box' && !e.held && !player.holding && overlap(pr, e)) {
                if (player.input && player.input.grab && player.tryPickup(e)) {
                    particles.burst(e.x + 4, e.y + 5, 6, 20, PAL.box);
                    ev.push('pickup');
                }
            }
        }
        return ev;
    }
    Celeste.updateEntities = update;

    /* ---------------- 绘制 ---------------- */
    function draw(ctx, list, level, camX, camY, t) {
        var i, e;
        for (i = 0; i < list.length; i++) {
            e = list[i];
            if (e.type === 'wind') {
                ctx.fillStyle = PAL.wind;
                ctx.fillRect(Math.round(e.x - camX), Math.round(e.y - camY), e.w, e.h);
                /* 风向箭头 */
                ctx.strokeStyle = 'rgba(200,230,255,.35)';
                ctx.lineWidth = 1;
                for (var k = 0; k < e.h; k += 24) {
                    var ay = Math.round(e.y - camY + k + 8);
                    var ax = Math.round(e.x - camX + (e.w / 2 - 10) + ((t * 40 + k * 3) % 20));
                    ctx.beginPath();
                    ctx.moveTo(ax, ay);
                    ctx.lineTo(ax + 8 * (e.fx >= 0 ? 1 : -1), ay + 4 * (e.fy >= 0 ? 1 : -1));
                    ctx.stroke();
                }
            } else if (e.type === 'water') {
                ctx.fillStyle = PAL.water;
                ctx.fillRect(Math.round(e.x - camX), Math.round(e.y - camY), e.w, e.h);
                ctx.fillStyle = 'rgba(150,220,255,.5)';
                var wy = Math.round(e.y - camY);
                for (var wx = 0; wx < e.w; wx += 12) {
                    var off = Math.sin((t * 3 + wx * 0.2)) * 1.5;
                    ctx.fillRect(Math.round(e.x - camX + wx), Math.round(wy + off), 8, 1);
                }
            } else if (e.type === 'dream') {
                var g = ctx.createLinearGradient(0, e.y - camY, 0, e.y + e.h - camY);
                g.addColorStop(0, '#16233d'); g.addColorStop(1, '#243a63');
                ctx.fillStyle = g;
                ctx.fillRect(Math.round(e.x - camX), Math.round(e.y - camY), e.w, e.h);
                ctx.strokeStyle = 'rgba(90,210,255,' + (0.45 + 0.3 * Math.sin(t * 3 + e.x * 0.1)) + ')';
                ctx.lineWidth = 1;
                ctx.strokeRect(Math.round(e.x - camX) + 0.5, Math.round(e.y - camY) + 0.5, e.w - 1, e.h - 1);
            } else if (e.type === 'swap') {
                ctx.fillStyle = PAL.swap;
                ctx.fillRect(Math.round(e.x - camX), Math.round(e.y - camY), e.w, e.h);
                ctx.fillStyle = PAL.swapOn;
                ctx.fillRect(Math.round(e.x - camX), Math.round(e.y - camY), e.w, 2);
            } else if (e.type === 'lift') {
                ctx.fillStyle = PAL.lift;
                ctx.fillRect(Math.round(e.x - camX), Math.round(e.y - camY), e.w, e.h);
                ctx.fillStyle = PAL.liftEdge;
                ctx.fillRect(Math.round(e.x - camX), Math.round(e.y - camY), e.w, 2);
            } else if (e.type === 'booster') {
                ctx.fillStyle = 'rgba(77,224,192,.22)';
                ctx.fillRect(Math.round(e.x - camX), Math.round(e.y - camY), e.w, e.h);
                ctx.fillStyle = PAL.boost;
                for (var by = 0; by < e.h; by += 8) {
                    ctx.fillRect(Math.round(e.x - camX) + 3, Math.round(e.y - camY) + by + 2 + ((t * 30) % 8), 2, 3);
                }
            } else if (e.type === 'conveyor') {
                ctx.fillStyle = PAL.conv;
                ctx.fillRect(Math.round(e.x - camX), Math.round(e.y - camY), e.w, 4);
                ctx.fillStyle = 'rgba(255,230,180,.7)';
                for (var cx = 0; cx < e.w; cx += 8) {
                    var ph = (t * 40 * e.dir + cx) % 16;
                    ctx.fillRect(Math.round(e.x - camX + ((ph + 16) % 16)), Math.round(e.y - camY), 3, 1);
                }
            } else if (e.type === 'feather') {
                if (e.cd > 0) continue;
                ctx.save();
                ctx.translate(Math.round(e.x - camX) + 5, Math.round(e.y - camY) + 5 + Math.sin(t * 4) * 1.5);
                ctx.fillStyle = PAL.feather;
                ctx.beginPath();
                ctx.ellipse(0, 0, 3, 6, Math.sin(t * 2) * 0.3, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            } else if (e.type === 'bumper') {
                var bx0 = Math.round(e.cx - camX), by0 = Math.round(e.cy - camY);
                if (e.cool > 0) {
                    ctx.strokeStyle = 'rgba(255,255,255,.18)';
                    ctx.lineWidth = 1;
                    ctx.beginPath(); ctx.arc(bx0, by0, 6, 0, Math.PI * 2); ctx.stroke();
                } else {
                    var rr = 7 * e.squash;
                    ctx.fillStyle = PAL.bumper;
                    ctx.beginPath(); ctx.arc(bx0, by0, rr, 0, Math.PI * 2); ctx.fill();
                    ctx.fillStyle = PAL.bumperRim;
                    ctx.beginPath(); ctx.arc(bx0, by0, rr * 0.55, 0, Math.PI * 2); ctx.fill();
                    ctx.strokeStyle = 'rgba(255,255,255,.75)';
                    ctx.lineWidth = 1;
                    ctx.beginPath(); ctx.arc(bx0, by0, rr, 0, Math.PI * 2); ctx.stroke();
                }
            } else if (e.type === 'cloud') {
                var cy0 = Math.round(e.y - camY + e.off);
                var cx0 = Math.round(e.x - camX);
                ctx.globalAlpha = e.motion === 'gone' ? 0.25 : 1;
                ctx.fillStyle = e.fragile ? PAL.cloudPink : PAL.cloud;
                ctx.fillRect(cx0, cy0, e.w, e.h);
                ctx.fillStyle = e.fragile ? PAL.cloudPinkEdge : PAL.cloudEdge;
                ctx.fillRect(cx0, cy0 + e.h - 1, e.w, 1);
                ctx.fillRect(cx0, cy0, e.w, 1);
                ctx.globalAlpha = 1;
            } else if (e.type === 'crumble') {
                var kx0 = Math.round(e.x - camX + e.shakeX);
                var ky0 = Math.round(e.y - camY + e.shakeY);
                if (e.state === 'fallen') {
                    ctx.strokeStyle = PAL.crumbleEdge;
                    ctx.globalAlpha = 0.35;
                    ctx.strokeRect(kx0 + 0.5, ky0 + 0.5, e.w - 1, e.h - 1);
                    ctx.globalAlpha = 1;
                } else {
                    ctx.fillStyle = PAL.crumble;
                    ctx.fillRect(kx0, ky0, e.w, e.h);
                    ctx.fillStyle = PAL.crumbleEdge;
                    ctx.fillRect(kx0, ky0, e.w, 1);
                    ctx.fillStyle = 'rgba(0,0,0,.22)';
                    for (var kk = 8; kk < e.w; kk += 8) ctx.fillRect(kx0 + kk, ky0, 1, e.h);
                }
            } else if (e.type === 'box') {
                ctx.fillStyle = PAL.box;
                ctx.fillRect(Math.round(e.x - camX), Math.round(e.y - camY), e.w, e.h);
                ctx.fillStyle = 'rgba(255,220,180,.6)';
                ctx.fillRect(Math.round(e.x - camX) + 1, Math.round(e.y - camY) + 1, e.w - 2, 1);
            }
        }
    }
    Celeste.drawEntities = draw;
})();