/* tool-page-i18n.js —— 三个内置工具页（数学工具 / CA 证书 / 反编译）的双语层
 * 与 js/tools/tool-i18n.js 同一套语义：中文原文 → 英文，靠原文快照还原，语言跟 localStorage.lzx.lang。
 * 这三页的大段 UI 文案直接写在 HTML 里、还有一部分是运行时生成的，
 * 所以这里用「字典 + TreeWalker 遍历 + MutationObserver 增量」而不是给每个节点挂 data-i18n。
 */
(function () {
    'use strict';

    var KEY = 'lzx.lang';
    var DICT = {
        math: {
            '数学工具': 'Math Lab',
            '计算器 · 函数图像 · 代数': 'Calculator · graphs · algebra',
            '计算器': 'Calculator',
            '函数图像': 'Graphs',
            '实验': 'Lab',
            '代数': 'Algebra',
            '变换': 'Transforms',
            '练习': 'Practice',
            '小数': 'Decimal',
            '精确': 'Exact',
            '实数': 'Real',
            '复数': 'Complex',
            '历史记录': 'History',
            '清空': 'Clear',
            '还没有计算记录': 'No calculations yet',
            '显函数 / 极坐标 / 隐函数 / 不等式区域，最多 6 条': 'Explicit / polar / implicit / inequality regions, up to 6',
            '撤销': 'Undo',
            '重做': 'Redo',
            '分享': 'Share',
            '导出 PNG': 'Export PNG',
            '导出 SVG': 'Export SVG',
            'A4 报告': 'A4 report',
            '区域': 'Region',
            '添加函数': 'Add function',
            '曲线': 'Curve',
            '滚轮缩放 · 拖拽平移 · 双击重置 · 双指捏合缩放。图像中三角函数固定按弧度计算。': 'Scroll to zoom · drag to pan · double-click to reset · pinch to zoom. Trig functions are always in radians.',
            '参数滑块': 'Parameter sliders',
            '添加参数': 'Add parameter',
            '参数 a / b / c / d 可直接写入表达式，例如': 'Parameters a / b / c / d can be used straight in expressions, e.g.',
            '。点 ▶ 让参数自动往复变化。': '. Hit ▶ to sweep the parameter.',
            '分析': 'Analyze',
            '目标函数': 'Target function',
            '特征点': 'Features',
            '零点 / 极值': 'Roots / extrema',
            '交点': 'Intersections',
            '尚未计算': 'Not computed yet',
            '定积分': 'Definite integral',
            '计算': 'Compute',
            '清除': 'Clear',
            '三种方法对比': 'Compare three methods',
            'Simpson 法，区间内曲线下方填色': "Simpson's rule, shading the area under the curve",
            '切线': 'Tangent',
            '求切线': 'Tangent line',
            '给出该点斜率与切线方程': 'Slope and tangent equation at that point',
            '参数曲线': 'Parametric curve',
            '弧长 / 曲率': 'Arc length / curvature',
            '▷ 动点': '▷ Moving point',
            '需要一条 (x(t), y(t)) 参数曲线': 'Needs an (x(t), y(t)) parametric curve',
            '逼近': 'Approximate',
            '泰勒展开': 'Taylor series',
            '傅里叶级数': 'Fourier series',
            '目标': 'Target',
            '叠加': 'Overlay',
            '移除': 'Remove',
            '阶数 n': 'Order n',
            '泰勒：在 x₀ 处的前 n 阶多项式；傅里叶：[-π, π] 上前 n 阶谐波叠加（虚线为逼近曲线）。': 'Taylor: degree-n polynomial at x₀; Fourier: first n harmonics on [-π, π] (dashed is the approximation).',
            '谐波频谱 · 点柱子只看该次谐波': 'Harmonic spectrum · click a bar to isolate that harmonic',
            '全谱': 'Full spectrum',
            '数值表': 'Value table',
            'x 与 f(x)': 'x and f(x)',
            '步长': 'Step',
            '生成': 'Generate',
            '导出 CSV': 'Export CSV',
            '三维曲面': '3D surface',
            'z = f(x, y) · 拖拽旋转 · 滚轮缩放': 'z = f(x, y) · drag to rotate · scroll to zoom',
            '等高线': 'Contours',
            '重置视角': 'Reset view',
            '类型': 'Type',
            '显式 z = f(x, y)': 'Explicit z = f(x, y)',
            '参数曲面 r(u, v)': 'Parametric r(u, v)',
            '旋转体 y = f(x)': 'Surface of revolution y = f(x)',
            '拖拽旋转 · 滚轮缩放': 'Drag to rotate · scroll to zoom',
            '范围 ±': 'Range ±',
            '网格': 'Grid',
            '配色': 'Palette',
            '冷色': 'Cool',
            '暖色': 'Warm',
            '地形': 'Terrain',
            '鼠标拖拽旋转，滚轮缩放；点「等高线」在曲面上叠加等值线。': 'Drag to rotate, scroll to zoom; hit Contours to overlay level curves.',
            '微分方程': 'ODE',
            '复平面': 'Complex plane',
            '数据拟合': 'Curve fitting',
            '概率统计': 'Probability',
            '微分方程方向场': 'ODE direction field',
            'y′ = f(x, y) · 点击画布设初值，RK4 双向积分': 'y′ = f(x, y) · click the canvas to set an initial value, RK4 both ways',
            '清除轨迹': 'Clear trails',
            '换个例子': 'Another example',
            '轨迹': 'Trail',
            '方向场按斜率画短线；点击任意位置得到过该点的解曲线（前后各积分 4000 步）。': 'The field draws slope ticks; click anywhere for the solution through that point (4000 steps each way).',
            '复平面域着色': 'Complex domain coloring',
            'w = f(z)：色相 = arg w，明度 = |w|': 'w = f(z): hue = arg w, lightness = |w|',
            '重新着色': 'Recolor',
            '拖拽平移、滚轮缩放。原点、极点、支割线都会在色相突变处显现。': 'Drag to pan, scroll to zoom. Zeros, poles and branch cuts show up as hue jumps.',
            '粘贴 (x, y) 数据，最小二乘拟合': 'Paste (x, y) data for a least-squares fit',
            '拟合': 'Fit',
            '导出系数 CSV': 'Export coefficients CSV',
            '模型': 'Model',
            '线性 y = a + b·x': 'Linear y = a + b·x',
            '二次 y = a + b·x + c·x²': 'Quadratic y = a + b·x + c·x²',
            '三次多项式': 'Cubic',
            '指数 y = a·e^(b·x)': 'Exponential y = a·e^(b·x)',
            '幂函数 y = a·x^b': 'Power y = a·x^b',
            '蒙特卡洛': 'Monte Carlo',
            '随机撒点估 π 与定积分 · 收敛靠点数堆': 'Estimate π and integrals by random sampling · convergence by brute force',
            '估 π（单位圆）': 'Estimate π (unit circle)',
            '估定积分': 'Estimate an integral',
            '撒 3000 点': 'Drop 3000 points',
            '点数': 'Points',
            '命中': 'Hits',
            '估计': 'Estimate',
            '误差': 'Error',
            '估 π：在 1×1 方块里撒点，落在四分之一圆内比例 × 4；估积分：矩形内撒点，落在曲线下比例 × 矩形面积。': 'π: sample a 1×1 square, the share inside the quarter circle × 4; integral: sample a rectangle, the share under the curve × rectangle area.',
            '概率分布': 'Distributions',
            '正态分布 / t 分布 · PDF、CDF 与分位数': 'Normal / t · PDF, CDF and quantiles',
            '正态分布': 'Normal',
            't 分布': 't distribution',
            '重绘': 'Redraw',
            '查 x₀': 'Query x₀',
            '分位 p': 'Quantile p',
            '分布': 'Distribution',
            '0.95 分位数': '0.95 quantile',
            '密度峰值': 'Peak density',
            '求根器：f(x) = 0': 'Root finder: f(x) = 0',
            '区间': 'Interval',
            '至': 'to',
            '求解': 'Solve',
            '扫描区间内符号变化，二分细化': 'Scan for sign changes, then bisect',
            '算法': 'Method',
            '牛顿迭代': 'Newton',
            '二分法': 'Bisection',
            '割线法': 'Secant',
            '单步': 'Step',
            '播放': 'Play',
            '重置': 'Reset',
            '矩阵': 'Matrix',
            '阶数': 'Size',
            '单位阵': 'Identity',
            '输出行列式、逆矩阵与特征值': 'Determinant, inverse and eigenvalues',
            '符号计算': 'Symbolic',
            '展开 / 积分 / 解方程组': 'Expand / integrate / solve systems',
            '展开与化简': 'Expand and simplify',
            '展开': 'Expand',
            '多项式展开并按降幂排列': 'Expand polynomials in descending powers',
            '不定积分': 'Indefinite integral',
            '求原函数': 'Antiderivative',
            '∫ f(x) dx，规则匹配，附常数 C': '∫ f(x) dx by rule matching, plus C',
            '线性方程组': 'Linear system',
            '每行一个方程，用 x / y / z，结果为精确分数': 'One equation per line with x / y / z; exact fractions',
            '符号求导': 'Symbolic derivative',
            '解析求导 · 高阶 · 偏导 · 可画到图上': 'Analytic derivatives · higher order · partial · plottable',
            '变量': 'Variable',
            '1 阶': '1st',
            '2 阶': '2nd',
            '3 阶': '3rd',
            '求导': 'Differentiate',
            '画到图上': 'Plot it',
            '复制 LaTeX': 'Copy LaTeX',
            '给出解析导数式，不依赖数值差分': 'Analytic derivative, no numerical differencing',
            '级数求和': 'Series sum',
            'Σ uₙ · 部分和': 'Σ uₙ · partial sums',
            '到': 'to',
            '求和': 'Sum',
            '逐项累加，画出部分和曲线': 'Accumulate term by term and plot partial sums',
            '圆锥曲线识别': 'Conic identification',
            '识别': 'Identify',
            '判别类型、中心、轴长与离心率': 'Type, center, axis lengths and eccentricity',
            '线性变换': 'Linear maps',
            '2×2 矩阵作用在平面上 · 网格变形 · 特征向量': 'A 2×2 matrix acting on the plane · grid warping · eigenvectors',
            '动画': 'Animate',
            '预设': 'Presets',
            '旋转 90°': 'Rotate 90°',
            '放大 2×': 'Scale 2×',
            '错切': 'Shear',
            '投影': 'Project',
            '镜像': 'Mirror',
            '旋转 30°': 'Rotate 30°',
            '练习模式': 'Practice mode',
            '随机出题 · 数值判分 · 错题本': 'Random problems · numeric grading · mistake log',
            '混合题型': 'Mixed',
            '化简求值': 'Simplify',
            '解方程': 'Solve',
            '下一题': 'Next',
            '点「下一题」开始': 'Hit Next to start',
            '提交': 'Submit',
            '看答案': 'Show answer',
            '判分用数值抽样，答案写成表达式也能对': 'Graded by numeric sampling, so expressions count too',
            '答对 0 · 答错 0': 'Right 0 · wrong 0',
            '清空错题本': 'Clear mistakes',
            '暂无错题': 'No mistakes yet',
            '工作区': 'Workspaces',
            '关闭': 'Close',
            '保存当前': 'Save current',
            'A4 报告预览': 'A4 report preview',
            '下载 PNG': 'Download PNG',
            '打印 / 存 PDF': 'Print / save PDF',
            '切换深色模式': 'Toggle dark mode',
            '命令面板 ⌘K': 'Command palette ⌘K',
            '命令面板': 'Command palette',
            '切换系统输入法': 'Toggle system IME',
            '把当前表达式转成 LaTeX 并复制': 'Turn the current expression into LaTeX and copy it',
            '输入表达式，例如 2^10 + sqrt(81)': 'Enter an expression, e.g. 2^10 + sqrt(81)',
            '虚数单位（仅复数模式可用）': 'Imaginary unit (complex mode only)',
            '撤销 ⌘Z': 'Undo ⌘Z',
            '重做 ⇧⌘Z': 'Redo ⇧⌘Z',
            '矢量图，可放进 Word / AI': 'Vector file for Word / Illustrator',
            '例如 sin(x)、x^2-4、1/x': 'e.g. sin(x), x^2-4, 1/x',
            '显示 / 隐藏': 'Show / hide',
            '删除': 'Delete',
            '放大': 'Zoom in',
            '缩小': 'Zoom out',
            '重置视图': 'Reset view',
            '例如 sin(x)*cos(y)': 'e.g. sin(x)*cos(y)',
            '输入答案：数值，或含 x 的表达式（如 2x*sin(x)+x^2*cos(x)）': 'Your answer: a number, or an expression in x (e.g. 2x*sin(x)+x^2*cos(x))',
            '搜索命令，例如 积分 / 导出 / 深色 …': 'Search commands, e.g. integral / export / dark …',
            '工作区名称': 'Workspace name'
        },
        ca: {
            'CA 证书生成器': 'CA Certificate Generator',
            '纯浏览器本地生成 X.509 证书。私钥不会上传到任何服务器。': 'Generate X.509 certificates locally in your browser. Private keys never reach a server.',
            '1. 生成 Root CA': '1. Create a Root CA',
            '有效期（天）': 'Validity (days)',
            '算法': 'Algorithm',
            '私钥密码（可选）': 'Key passphrase (optional)',
            '生成 Root CA': 'Create Root CA',
            '下载 Root 证书': 'Download root certificate',
            '下载 Root 私钥': 'Download root key',
            '尚未生成。': 'Not created yet.',
            '2. 生成 Intermediate CA': '2. Create an Intermediate CA',
            '签发者': 'Issuer',
            '生成 Intermediate CA': 'Create intermediate CA',
            '下载中间证书': 'Download intermediate certificate',
            '下载中间私钥': 'Download intermediate key',
            '需要先生成 Root CA。': 'Create a Root CA first.',
            '3. 签发终端证书': '3. Issue an end-entity certificate',
            '服务器证书': 'Server certificate',
            '客户端证书': 'Client certificate',
            '自定义': 'Custom',
            'SAN，多个域名或 IP 用逗号分隔': 'SANs: comma-separated domains or IPs',
            '服务器证书建议同时填写 DNS 和 IP。': 'Server certificates should list both DNS names and IPs.',
            '可填 clientAuth、serverAuth、codeSigning、emailProtection 等，多个用逗号分隔。': 'e.g. clientAuth, serverAuth, codeSigning, emailProtection — comma-separated.',
            '生成终端证书': 'Issue the certificate',
            '下载证书': 'Download certificate',
            '下载私钥': 'Download key',
            '下载证书链 PEM': 'Download PEM chain',
            '4. 证书内容': '4. Certificate contents',
            '证书 PEM': 'Certificate PEM',
            '私钥 PEM': 'Private key PEM',
            '5. 解析与校验': '5. Parse and verify',
            '粘贴证书 PEM 或选择文件': 'Paste a PEM certificate, or pick a file',
            '解析证书': 'Parse certificate',
            '验证当前证书链': 'Verify the current chain',
            '选择文件': 'Choose file',
            '等待解析。': 'Waiting for a certificate.',
            '安全提示：Root CA 私钥应离线保存；浏览器页面生成的私钥不会自动持久化，关闭页面后会丢失。请立即下载并妥善保管。不要把私钥提交到 Git、聊天记录或公开仓库。': 'Security note: keep the Root CA key offline. Keys generated in a browser page are not persisted — they are gone once the page closes, so download them right away. Never commit a private key to Git, a chat log or a public repo.',
            '留空则不加密': 'Leave blank for no encryption',
            '生成后显示证书 PEM': 'The certificate PEM appears after generation',
            '生成后显示私钥 PEM': 'The private key PEM appears after generation'
        },
        decompiler: {
            '反编译工作台': 'Decompiler Workbench',
            '未选择文件': 'No file selected',
            '自动识别': 'Auto-detect',
            '纯文本': 'Plain text',
            '分析': 'Analyze',
            '打开 sourcemap 文件': 'Open a sourcemap file',
            '从剪贴板粘贴': 'Paste from clipboard',
            '批量分析全部文件': 'Analyze every file',
            '导出全部报告': 'Export all reports',
            '语法高亮：开': 'Highlight: on',
            '删除当前文件': 'Remove current file',
            '清空全部文件': 'Clear all files',
            '还没有文件': 'No files yet',
            '拖入文件，或点击右上角 +': 'Drop files, or hit + in the top right',
            '拖拽文件到这里': 'Drag files here',
            '未粘贴代码': 'Nothing pasted',
            '美化': 'Beautify',
            '压缩': 'Minify',
            '还原': 'Unflatten',
            '复制': 'Copy',
            '替换': 'Replace',
            '全部': 'All',
            '表格': 'Table',
            '导出': 'Export',
            '源码文件 (.js)': 'Source file (.js)',
            '复制结果': 'Copy result',
            '还没有分析结果': 'No analysis yet',
            '粘贴代码后按 Ctrl / ⌘ + Enter': 'Paste code, then Ctrl / ⌘ + Enter',
            '文件': 'Files',
            '源码': 'Source',
            '结果': 'Result',
            '就绪': 'Ready',
            '保存': 'Save',
            '过滤': 'Filter',
            '导入': 'Import',
            '保存到本地': 'Save locally',
            '查找 / 替换（编辑器）': 'Find / replace (editor)',
            '过滤当前视图（结果区）': 'Filter the current view (results)',
            '语法高亮开关': 'Highlight toggle',
            '⋯ 菜单': '⋯ menu',
            '导入文件': 'Import file',
            '撤销 / 重做': 'Undo / redo',
            'CFG 图缩放': 'CFG zoom',
            'Ctrl / ⌘ + 滚轮': 'Ctrl / ⌘ + scroll',
            '复制表格行': 'Copy table row',
            '点击该行': 'Click the row',
            '切换视角': 'Switch view',
            '拖动分隔条 / 底部导航': 'Drag the splitter / bottom nav',
            '所有解析都在本机浏览器完成，代码不会上传。文件内容与分析结果保存在 localStorage，刷新后自动恢复。': 'Everything is parsed locally in your browser and nothing is uploaded. Files and results live in localStorage and come back after a reload.',
            '知道了': 'Got it',
            '分析模式': 'Analysis mode',
            '更多操作': 'More actions',
            '切换为浅色': 'Switch to light',
            '说明与快捷键': 'Help and shortcuts',
            '搜索文件名或内容': 'Search file names or contents',
            '撤销 (Ctrl/⌘ Z)': 'Undo (Ctrl/⌘ Z)',
            '重做 (Ctrl/⌘ Shift Z)': 'Redo (Ctrl/⌘ Shift Z)',
            '美化排版': 'Beautify',
            '压缩代码': 'Minify',
            '把 while+switch 状态机还原成顺序代码': 'Turn a while+switch state machine back into straight-line code',
            '复制源码': 'Copy source',
            '查找替换 (Ctrl/⌘ H)': 'Find and replace (Ctrl/⌘ H)',
            '查找': 'Find',
            '上一个 (Shift+Enter)': 'Previous (Shift+Enter)',
            '下一个 (Enter)': 'Next (Enter)',
            '关闭 (Esc)': 'Close (Esc)',
            '替换为（留空即删除）': 'Replace with (blank deletes)',
            '替换当前': 'Replace',
            '全部替换': 'Replace all',
            '区分大小写': 'Match case',
            '正则表达式': 'Regular expression',
            '粘贴混淆代码，或从左侧导入文件。\n\nCtrl/⌘ + Enter 分析\u3000·\u3000Ctrl/⌘ + F 查找\u3000·\u3000Ctrl/⌘ + H 替换': 'Paste obfuscated code, or import a file on the left.\n\nCtrl/⌘ + Enter analyze\u3000·\u3000Ctrl/⌘ + F find\u3000·\u3000Ctrl/⌘ + H replace',
            '过滤当前视图': 'Filter current view',
            '展示方式': 'View mode'
        }
    };

    var page = (location.pathname.split('/').pop() || '').replace(/\.html$/, '');
    var TABLE = DICT[page];
    if (!TABLE) return;

    var ATTRS = ['placeholder', 'title', 'aria-label'];
    var saved = new WeakMap();       /* 节点 → 原文，用来切回中文 */
    var attrSaved = new WeakMap();   /* 元素 → { attr: 原文 } */
    var lang = 'en';
    try { lang = localStorage.getItem(KEY) === 'zh' ? 'zh' : 'en'; } catch (e) { lang = 'en'; }

    /* 整串精确匹配（文本节点大多是纯文本，多出来的首尾空白原样保留） */
    function tr(s) {
        var t = s.trim();
        if (!t || TABLE[t] === undefined) return null;
        return { text: s.replace(t, function () { return TABLE[t]; }) };
    }

    function doText(node) {
        var v = node.nodeValue;
        if (!v) return;
        var hit = tr(v);
        if (lang === 'en') {
            if (hit) { if (!saved.has(node)) saved.set(node, v); node.nodeValue = hit.text; }
            return;
        }
        var orig = saved.get(node);
        if (orig !== undefined) { node.nodeValue = orig; saved.delete(node); }
    }

    function doAttrs(el) {
        var store = attrSaved.get(el) || {};
        ATTRS.forEach(function (a) {
            var v = el.getAttribute && el.getAttribute(a);
            if (v === null || v === undefined) return;
            var t = v.trim();
            if (lang === 'en') {
                if (TABLE[t] !== undefined) {
                    if (store[a] === undefined) store[a] = v;
                    if (v !== TABLE[t]) el.setAttribute(a, TABLE[t]);
                }
            } else if (store[a] !== undefined) {
                el.setAttribute(a, store[a]);
                delete store[a];
            }
        });
        attrSaved.set(el, store);
    }

    function walk(root) {
        if (!root) return;
        if (root.nodeType === 3) { doText(root); return; }
        if (root.nodeType !== 1) return;
        if (root.nodeName === 'SCRIPT' || root.nodeName === 'STYLE') return;
        doAttrs(root);
        var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
        var n;
        while ((n = w.nextNode())) {
            if (n.nodeType === 3) doText(n);
            else if (n.nodeName !== 'SCRIPT' && n.nodeName !== 'STYLE') doAttrs(n);
        }
    }

    function apply() { walk(document.body); }

    /* 运行时插入的节点（反编译结果、数学面板的即时提示）也要跟着切 */
    var mo = new MutationObserver(function (list) {
        if (lang !== 'en') return;
        list.forEach(function (m) {
            Array.prototype.forEach.call(m.addedNodes || [], function (n) {
                if (n.nodeType === 1 && n.closest && n.closest('#bl-lb, .no-i18n')) return;
                walk(n);
            });
            if (m.type === 'characterData') doText(m.target);
        });
    });

    function setLang(l) {
        l = l === 'en' ? 'en' : 'zh';
        if (l === lang) return;
        lang = l;
        document.documentElement.setAttribute('data-lang', lang);
        apply();
    }

    document.documentElement.setAttribute('data-lang', lang);
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { apply(); mo.observe(document.body, { childList: true, subtree: true, characterData: true }); });
    else { apply(); mo.observe(document.body, { childList: true, subtree: true, characterData: true }); }

    window.addEventListener('message', function (e) {
        var d = e.data || {};
        if (d.type === 'lzx-vpn-site-palette') document.documentElement.setAttribute('data-lzx-theme', d.theme || '');
        if (d.type === 'lzx-vpn-lang') setLang(d.lang);
        if (d.type === 'lzx-tool-lang') setLang(d.lang);
    });
    window.addEventListener('storage', function (e) { if (e.key === KEY) setLang(e.newValue); });
    window.addEventListener('lzx-language-change', function () { try { setLang(localStorage.getItem(KEY)); } catch (err) {} });


    /* ---------- 站点主题皮肤 ----------
       三个工具页各自带 light / dark 两套配色（由页内 bridge 按站点主题切），
       这里补上主题之间的差异：Swiss（纯白硬边）与 Brutal（米白 + 粗黑边 + 零圆角）。
       —— 只写各页已有的变量名，不碰结构，独立打开时不生效。 */
    var SKIN = [
        'html[data-lzx-theme="theme-paper"]{--bg:#fff;--panel:#fff;--card:#fff;--field:#f6f7f9;--bg2:#f6f7f9;--line:rgba(10,10,10,.14)}',
        'html[data-lzx-theme="theme-brutal"]{--bg:#f5f3ee;--panel:#fffdf7;--card:#fffdf7;--field:#f1eee6;--bg2:#efece4;--panel2:#fffdf7;--panel3:#ece8df;--sel:#ece8df;--line:#111}',
        'html[data-lzx-theme="theme-brutal"] :is(body,.card,.panel,[class*="card"],[class*="panel"],pre,code,button,input,select,textarea){border-radius:0!important}',
        'html[data-lzx-theme="theme-brutal"] :is(body,.card,.panel,[class*="card"],[class*="panel"],button,input,select,textarea){border-color:#111!important}'
    ].join('\n');
    (function injectSkin() {
        var st = document.createElement('style');
        st.id = 'lzx-tool-skin';
        st.textContent = SKIN;
        (document.head || document.documentElement).appendChild(st);
    })();

    window.ToolPageI18n = { apply: apply, setLang: setLang, dict: TABLE };
})();
