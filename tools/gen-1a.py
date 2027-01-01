#!/usr/bin/env python3
"""把 B 站 Toy 版蔚蓝的原始房间（content/original-maps/*.json，raw deflate 压缩）
转换成本站的关卡数据（JS），输出 archive/celeste-1a/js/celeste-level-1a.js。

用法：
  python3 tools/gen-1a.py <原图 .dat> <房间名,逗号分隔> <输出 .js>

原始文件是 Celeste 的 BinaryPacker JSON：levels -> 每个房间 -> solids（字符网格）。
字符 '0' 是空，其它字符都是实心瓦片（不同贴图变体）。8px 一格，房间坐标是像素坐标。
多个房间会按原始坐标拼成一张图（房间之间的接缝在原始数据里本来就是开口的）。
"""
import sys, zlib, json

SRC = "/home/user/Doubao/chats/38459939397843970/蔚蓝镜像/toy/celeste-bilibili/assets/1-ForsakenCity-JZF7iSSz.dat"


def load(path):
    return json.loads(zlib.decompress(open(path, 'rb').read(), -15).decode('utf-8'))


def rooms_of(pkg):
    out = {}
    for part in pkg['root']['children']:
        if part['name'] != 'levels':
            continue
        for lv in part['children']:
            a = lv['attrs']
            L = {c['name']: c for c in lv.get('children', [])}
            rows = L['solids']['attrs']['innerText'].split('\n')
            while rows and not rows[-1].strip():
                rows.pop()
            ent = L.get('entities', {}).get('children', [])
            out[a['name']] = dict(name=a['name'], x=a['x'], y=a['y'], w=a['width'], h=a['height'], rows=rows, ents=ent)
    return out


def merge(grid, W, H):
    used = [[False] * W for _ in range(H)]
    rects = []
    for y in range(H):
        for x in range(W):
            if not grid[y][x] or used[y][x]:
                continue
            w = 0
            while x + w < W and grid[y][x + w] and not used[y][x + w]:
                w += 1
            h = 1
            while y + h < H and all(grid[y + h][x + i] and not used[y + h][x + i] for i in range(w)):
                h += 1
            for yy in range(y, y + h):
                for xx in range(x, x + w):
                    used[yy][xx] = True
            rects.append([x, y, w, h])
    return rects


def convert(rooms, names, title, goal_room=None):
    """拼房间：Celeste 的房间坐标 y 向上、房间左下角为原点，
       地形网格行序则是「从上到下」，所以要按 (topPx - (roomY + roomH)) 定位房间顶行。"""
    picked = [rooms[n] for n in names]
    minx = min(r['x'] for r in picked)
    miny = min(r['y'] for r in picked)
    topPx = max(r['y'] + r['h'] for r in picked)
    W = (max(r['x'] + r['w'] for r in picked) - minx) // 8
    H = (topPx - miny) // 8
    grid = [[False] * W for _ in range(H)]
    boxes = {}
    for r in picked:
        ox = (r['x'] - minx) // 8
        oy = (topPx - (r['y'] + r['h'])) // 8
        boxes.setdefault(r['name'], [ox, oy, ox + r['w'] // 8, oy + r['h'] // 8])
        for j, row in enumerate(r['rows']):
            for i, ch in enumerate(row):
                if ch != '0' and i + ox < W and j + oy < H and 0 <= i + ox and 0 <= j + oy:
                    grid[j + oy][i + ox] = True

    rects = merge(grid, W, H)
    spikes, springs, crystals, berries, oneway, objects, checkpoints, lifts = [], [], [], [], [], [], [], []
    spawn = None
    for r in picked:
        for e in r['ents']:
            a, n = e['attrs'], e['name']
            gx = (r['x'] - minx) + a.get('x', 0)
            gz = topPx - (r['y'] + a.get('y', 0))
            tx, ty = gx // 8, gz // 8
            w8 = max(1, a.get('width', 8) // 8)
            h8 = max(1, a.get('height', 8) // 8)
            if n == 'player' and spawn is None:
                spawn = [gx, gz - 11]
            elif n == 'spikesUp':
                spikes.append([tx, ty - 1, w8, 'up'])
            elif n == 'spikesDown':
                spikes.append([tx, ty - 1, w8, 'down'])
            elif n == 'spikesLeft':
                spikes.append([tx, ty, h8, 'left'])
            elif n == 'spikesRight':
                spikes.append([tx - 1, ty, h8, 'right'])
            elif n == 'spring':
                springs.append([tx, ty - 1])
            elif n == 'refill':
                crystals.append([tx, ty])
            elif n in ('strawberry', 'goldenBerry'):
                berries.append([tx, ty])
            elif n == 'jumpThru':
                oneway.append([tx, ty, w8])
            elif n == 'crumbleBlock':
                objects.append(['crumble', tx, ty, w8])
            elif n == 'checkpoint' or n == 'bonfire':
                checkpoints.append([tx, ty])
            elif n == 'zipMover':
                # 拉链平台：B 站版没带节点路径，先当原地不动的平台（有实体总比虚空强） 
                lifts.append([tx, ty - h8 + 1, w8, h8, 'h', 0, 0])
    return dict(title=title, w=W, h=H, spawn=spawn or [16, (H - 3) * 8], rects=rects,
                spikes=spikes, springs=springs, crystals=crystals, berries=berries,
                oneway=oneway, objects=objects, checkpoints=checkpoints, lifts=lifts,
                grid=grid, boxes=boxes)


def pick_goal(d, prefer_row=None, box=None):
    """终点：找一块右侧的平地放门（要求上方 4 格空、左右各有地面、附近没尖刺）。"""
    g, W, H = d['grid'], d['w'], d['h']
    spike = {(x + i, y) for x, y, w, _ in d['spikes'] for i in range(w)}
    if box:
        x0, x1, y0, y1 = box[0], box[1], box[2], box[3]
    else:
        x0, x1, y0, y1 = 1, W - 3, 3, H - 2
    rows = [prefer_row] if prefer_row is not None else range(max(1, y0), min(H - 2, y1))
    for y in rows:
        for x in range(x1, x0 - 1, -1):
            if not g[y][x] or not (g[y][x - 1] and g[y][x + 1]):
                continue
            if any(g[k][x] for k in range(max(0, y - 4), y)) or g[y - 1][x]:
                continue
            if any((x + dx, y - 1) in spike for dx in range(-2, 3)):
                continue
            return [x - 1, max(0, y - 4)]
    return [W - 4, H - 6]



def build_multi(rooms, names, title):
    """逐房间版本：原版 1A 是「一次只加载一个房间」，房间之间在 .dat 里本来就互相重叠。
       拼成一张大图会让重叠区的地形叠在一起（走不通、凭空多出墙），所以这里每个房间单独出一份，
       再记下它在全局坐标里的位置（ox/oy，像素，y 向下），切换房间时用世界坐标换算，和原版一致。"""
    picked = [rooms[n] for n in names]
    minx = min(r['x'] for r in picked)
    topPx = max(r['y'] + r['h'] for r in picked)
    W = (max(r['x'] + r['w'] for r in picked) - minx) // 8
    H = (topPx - min(r['y'] for r in picked)) // 8

    out, total_berries = [], 0
    for r in picked:
        w8, h8 = r['w'] // 8, r['h'] // 8
        rows = [row.ljust(w8, '0')[:w8] for row in r['rows']]
        rows += ['0' * w8] * (h8 - len(rows))
        grid = [[c != '0' for c in row] for row in rows]
        rects = merge(grid, w8, h8)

        spikes, springs, crystals, berries, oneway = [], [], [], [], []
        objects, cps, lifts = [], [], []
        spawn = None
        for e in r['ents']:
            a, n = e['attrs'], e['name']
            tx = a.get('x', 0) // 8
            ty = (r['h'] - a.get('y', 0)) // 8
            ew = max(1, a.get('width', 8) // 8)
            eh = max(1, a.get('height', 8) // 8)
            if n == 'player':
                if spawn is None:
                    spawn = [a.get('x', 0), r['h'] - a.get('y', 0) - 11]
            elif n == 'spikesUp':
                spikes.append([tx, ty - 1, ew, 'up'])
            elif n == 'spikesDown':
                spikes.append([tx, ty - 1, ew, 'down'])
            elif n == 'spikesLeft':
                spikes.append([tx, ty, eh, 'left'])
            elif n == 'spikesRight':
                spikes.append([tx - 1, ty, eh, 'right'])
            elif n == 'spring':
                springs.append([tx, ty - 1])
            elif n == 'refill':
                crystals.append([tx, ty])
            elif n in ('strawberry', 'goldenBerry'):
                berries.append([tx, ty])
            elif n == 'jumpThru':
                oneway.append([tx, ty, ew])
            elif n == 'crumbleBlock':
                objects.append(['crumble', tx, ty, ew])
            elif n in ('checkpoint', 'bonfire'):
                cps.append([tx, ty])
            elif n == 'zipMover':
                lifts.append([tx, ty - eh + 1, ew, eh, 'h', 0, 0])

        d = dict(id=r['name'], ox=r['x'] - minx, oy=topPx - (r['y'] + r['h']),
                 w=w8, h=h8, spawn=spawn or [4 * 8, h8 * 8 - 11],
                 rects=rects, spikes=spikes, springs=springs, crystals=crystals,
                 berries=berries, oneway=oneway, objects=objects,
                 checkpoints=cps, lifts=lifts)
        if r['name'] == 'lvl_end':
            d['goal'] = pick_goal(dict(grid=grid, w=w8, h=h8, spikes=spikes), None,
                                  (2, w8 - 3, 2, h8 - 2))
        total_berries += len(berries)
        out.append(d)
    return dict(name=title, multi=True, totalBerries=total_berries, w=W, h=H, rooms=out)


JS = """/* celeste-level-1a.js —— 1A 原版地图（自动生成，勿手改；要改地图请改 tools/gen-1a.py）
   数据来源：Celeste 原版第一章 Forsaken City（B 站 Toy 版内置的 content/original-maps/1-ForsakenCity）
   逐格 1:1 还原：solids 网格里非 '0' 的格子都是实心，坐标就是原版像素坐标。
   本次拼入房间：%s */
(function () {
    'use strict';
    var Celeste = window.Celeste;

    var LEVEL = %s;

    (Celeste.ORIGINAL_ROOMS = Celeste.ORIGINAL_ROOMS || []).push({ id: '1a-orig', name: LEVEL.name, data: LEVEL });
    if (Celeste.LEVELS) {
        Celeste.LEVELS.push({ id: '1a-orig', name: LEVEL.name, data: LEVEL });
    }
})();
"""


def main():
    args = [a for a in sys.argv[1:] if a not in ('--multi', '--json')]
    multi = '--multi' in sys.argv[1:]
    rooms = rooms_of(load(args[0] if args else SRC))
    names = (args[1] if len(args) > 1 else 'lvl_1,lvl_2,lvl_3').split(',')
    out = args[2] if len(args) > 2 else 'archive/celeste-1a/js/celeste-level-1a.js'
    if multi:
        d = build_multi(rooms, names, '1A 完整 · %d 房间' % len(names))
        d['id'] = '1a-orig'
        open(out, 'w').write(JS % (', '.join(names), json.dumps(d, ensure_ascii=False, separators=(',', ':'))))
        tot = sum(len(r['spikes']) for r in d['rooms'])
        print(f"逐房间 {len(d['rooms'])} 间，世界 {d['w']}×{d['h']} 格，草莓 {d['totalBerries']}，尖刺 {tot}")
        print('已写', out)
        if '--json' in sys.argv[1:]:
            # 给 MADELINE 页（原版物理移植）用的精简房间数据：只保留它需要的地形 / 刺 / 出生点
            keep = ('id', 'ox', 'oy', 'w', 'h', 'spawn', 'rects', 'spikes', 'oneway', 'berries', 'goal')
            slim = {k: d[k] for k in ('name', 'w', 'h', 'totalBerries')}
            slim['rooms'] = [{k: r[k] for k in keep if k in r} for r in d['rooms']]
            p = 'data/celeste-1a-rooms.json'
            open(p, 'w').write(json.dumps(slim, ensure_ascii=False, separators=(',', ':')))
            print('已写', p)
        return
    d = convert(rooms, names, '1A 完整 · %d 房间' % len(names))
    d['id'] = '1a-orig'
    d['name'] = d['title']
    # 1A 不再使用烘焙贴图：地形按程序化瓦片绘制（2026-12-19 按用户要求移除）
    boxes = d.pop('boxes', {})
    end = boxes.get('lvl_end')
    if end:
        d['goal'] = pick_goal(d, None, (end[0] + 1, end[2] - 1, end[1], end[3] - 1))
    else:
        d['goal'] = pick_goal(d, 20)
    d.pop('grid', None)
    print(f"{'+'.join(names)}: {d['w']}×{d['h']} 格 = {d['w']*8}×{d['h']*8}px  "
          f"矩形{len(d['rects'])} 尖刺{len(d['spikes'])} 弹簧{len(d['springs'])} "
          f"草莓{len(d['berries'])} 单向板{len(d['oneway'])}  出生{d['spawn']}  终点{d['goal']}")
    open(out, 'w').write(JS % (', '.join(names), json.dumps(d, ensure_ascii=False, separators=(',', ':'))))
    print('已写', out)


if __name__ == '__main__':
    main()