const fs = require("fs"),
  vm = require("vm"),
  a = require("node:assert").strict;
const html = fs.readFileSync(require("path").join(__dirname, "03-reference.html"), "utf8");
const els = {};
let media = {
    matches: false,
    addEventListener(m, f) {
      this.run = f;
    },
  },
  timer = null;
function newEl() {
  return {
    children: [],
    textContent: "",
    style: {
      setProperty(k, v) {
        this[k] = v;
      },
    },
    appendChild(x) {
      this.children.push(x);
    },
    setAttribute(k, v) {
      this[k] = v;
    },
    querySelector(s) {
      return (this[s] ??= newEl());
    },
    getTotalLength() {
      return 100;
    },
    getPointAtLength(t) {
      return { x: t, y: t };
    },
  };
}
const el = (k) => (els[k] ??= newEl());
const ctx = {
  document: { getElementById: el, addEventListener() {}, createElement: newEl },
  matchMedia: () => media,
  cancelAnimationFrame: () => (timer = null),
  requestAnimationFrame: (f) => (timer = f),
  performance: { now: () => 0 },
};
vm.runInNewContext(html.match(/<script>([\s\S]*?)<\/script>/)[1], ctx);
// 独立读 CSV，校验自包含页面的数据没有和输入清单分叉。
const manifest = fs
  .readFileSync(require("path").join(__dirname, "02-manifest.csv"), "utf8")
  .trim()
  .split(/\r?\n/)
  .slice(1)
  .map((line) => {
    const [id, kg, readable] = line.split(",");
    return [id, Number(kg), readable === "1"];
  });
a.equal(manifest.length, 8);
const sums = () => [0, 1, 2].map((i) => +el("sum" + i).textContent);
const to = (t) => el("seek").oninput({ target: { value: t } });
const list = [
  [0, 0, 0],
  [1, 0, 0],
  [1, 1, 0],
  [1, 1, 1],
  [2, 1, 1],
  [2, 2, 1],
  [2, 2, 2],
  [3, 2, 2],
  [4, 2, 2],
];
function track(d) {
  const q = d.match(/[A-Z]|[-.\d]+/g);
  let pts = [],
    dist = [0];
  function point(x, y) {
    if (pts.length) dist.push(dist.at(-1) + Math.hypot(x - pts.at(-1).x, y - pts.at(-1).y));
    pts.push({ x, y });
  }
  while (q.length) {
    const cmd = q.shift(),
      p = pts.at(-1);
    if (cmd === "M") point(+q.shift(), +q.shift());
    else if (cmd === "H") point(+q.shift(), p.y);
    else if (cmd === "V") point(p.x, +q.shift());
    else if (cmd === "Q") {
      const [u, v, x, y] = q.splice(0, 4).map(Number);
      for (let i = 1; i <= 160; i++) {
        const t = i / 160,
          s = 1 - t;
        point(p.x * s * s + 2 * t * s * u + x * t * t, p.y * s * s + 2 * t * s * v + y * t * t);
      }
    } else throw new Error(cmd);
  }
  return {
    getTotalLength() {
      return dist.at(-1);
    },
    getPointAtLength(t) {
      const j = dist.findIndex((x) => x >= t);
      if (j < 1) return j < 0 ? pts.at(-1) : pts[0];
      const f = (t - dist[j - 1]) / (dist[j] - dist[j - 1]),
        p = pts[j - 1],
        r = pts[j];
      return { x: p.x + f * (r.x - p.x), y: p.y + f * (r.y - p.y) };
    },
  };
}
function setTracks() {
  for (const [, name, d] of el("diagram").innerHTML.matchAll(/id="(rail\d)" d="([^"]+)"/g))
    Object.assign(el(name), track(d));
}
function checkBag(m) {
  if (el("bag").style.display === "none") return false;
  const [x, y, k] = el("bag")
    .transform.match(/[-.\d]+/g)
    .map(Number);
  const nodes = m
    ? [
        [47, 54],
        [179, 54],
        [179, 207],
      ]
    : [
        [93, 191],
        [357, 191],
        [671, 111],
      ];
  for (const [xx, yy] of nodes)
    a.ok(Math.abs(xx - x) > (m ? 41 : 81.5) + 21 * k || Math.abs(yy - y) > (m ? 37 : 49) + 21 * k);
  if (m) a.ok(y + 21 * k < 296);
  else a.ok(x + 21 * k < 887.5);
  return true;
}

for (let m of [true, false]) {
  media.matches = m;
  media.run();
  setTracks();
  vm.runInNewContext("rails.forEach(r=>{r.length=r.element.getTotalLength()})", ctx);
  manifest.forEach(([name, weight, readable], i) => {
    el("list").children[i].onclick();
    a.equal(el("ticket").textContent, name);
    a.equal(el("weight").textContent, weight.toFixed(1) + " kg");
    a.equal(el("status").textContent, readable ? "条码可读" : "条码不可读");
  });
  to(0);
  a.equal(el("bag").style.display, "none");
  let visible = 0;
  a.deepEqual(sums(), list[0]);
  for (let i = 1; i <= 8; i++) {
    el("next").onclick();
    a.deepEqual(sums(), list[i]);
    a.equal(el("seek").value, 4 * i);
  }
  el("play").onclick();
  timer(500);
  a.equal(el("seek").value, 0.5);
  el("play").onclick();
  a.equal(timer, null);
  el("list").children[2].onclick();
  a.equal(el("seek").value, 8);
  to(10.4);
  a.ok(el("note").textContent.includes("跳过"));
  a.equal(el("rail1").stroke, "none");
  to(14.7);
  a.ok(el("note").textContent.includes("等于"));
  to(18.7);
  a.ok(el("note").textContent.includes("超过"));
  el("speed").onclick();
  el("play").onclick();
  timer(500);
  a.equal(el("seek").value, 19.7);
  const tLast = timer;
  timer = null;
  tLast(100000);
  a.deepEqual(sums(), list[8]);
  a.equal(timer, null);
  for (let i = 0; i <= 3200; i++) {
    to(i / 100);
    if (checkBag(m)) visible++;
    a.deepEqual(sums(), list[Math.floor(i / 400)]);
  }
  el("reset").onclick();
  a.deepEqual(sums(), list[0]);
  a.equal(el("speed").textContent, "1×");
  console.log(visible, "visible frames, 0 overlaps");
  console.log(
    m ? "Mobile layout" : "Desktop layout",
    "passed 3201 timeline positions and interaction controls",
  );
}
