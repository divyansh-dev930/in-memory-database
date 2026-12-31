import { Cache, replay, atomicBatch } from "./engine.js";
import { $, item, show, save, read, download } from "./ui.js";
$("app").innerHTML =
  `<div class="grid"><div><article><h2>Command console</h2><div class="row"><input id="size" aria-label="Capacity" type="number" min="1" max="100" value="3"><select id="policy" aria-label="Policy"><option>LRU</option><option>LFU</option><option>FIFO</option></select><button id="reset" class="alt">Reset cache</button></div>
<p>SET key value [TTL in seconds] · GET key · DEL key</p>
<textarea id="input" rows="6" aria-label="Commands">SET api 42
SET user Divyansh 60
GET api
GET unknown</textarea>
<div class="row"><button id="run">Run batch</button><button id="atomic">Run atomically</button><button id="save" class="alt">Save snapshot</button><button id="load" class="alt">Restore</button></div><pre id="log">Ready for commands.</pre></article></div>
<div><article><h2>Memory · oldest first</h2><progress id="bar"></progress><p id="stats"></p><div id="keys"></div><button id="export" class="alt">Export state</button></article>
<article><h2>Policy replay</h2><p>Space-separated requests, using the capacity above. Misses populate the cache.</p><input id="trace" aria-label="Trace" value="a a a b c d a a b e a"><button id="compare">Compare policies</button><pre id="result"></pre></article></div></div>`;
let db = new Cache(3);
function paint() {
  db.purge();
  $("keys").replaceChildren();
  $("bar").max = db.capacity;
  $("bar").value = db.map.size;
  $("stats").textContent =
    db.policy +
    " · " +
    db.map.size +
    "/" +
    db.capacity +
    " keys · " +
    db.hits +
    " hits · " +
    db.misses +
    " misses · " +
    db.evictions +
    " evictions";
  for (const [k, v] of db.map)
    item(
      "keys",
      k +
        " → " +
        v.value +
        " · freq " +
        v.freq +
        (v.until ? " · " + Math.ceil((v.until - Date.now()) / 1000) + "s" : ""),
    );
}
$("reset").onclick = async () => {
  db = new Cache(+$("size").value, $("policy").value);
  paint();
  $("log").textContent = "Cleared";
};
$("run").onclick = () => {
  $("log").textContent = $("input")
    .value.trim()
    .split("\n")
    .map((line) => {
      try {
        return line + " → " + db.run(line);
      } catch (e) {
        return e.message;
      }
    })
    .join("\n");
  paint();
};
const snapshot = () => ({ ...db, map: [...db.map] });
$("save").onclick = () => {
  save("snap", snapshot());
  show("Snapshot saved · TTL keeps running");
};
$("load").onclick = () => {
  const s = read("snap");
  if (!s) return show("Save a snapshot first");
  db = Object.assign(new Cache(s.capacity, s.policy), s, {
    map: new Map(s.map),
  });
  $("size").value = db.capacity;
  $("policy").value = db.policy;
  paint();
  show("Restored");
};
$("export").onclick = () => download("cache.json", snapshot());
$("compare").onclick = async () => {
  const keys = $("trace").value.trim().split(/\s+/);
  if (!keys[0] || keys.length > 10000) throw Error("Enter 1–10,000 keys");
  $("result").textContent = ["LRU", "LFU", "FIFO"]
    .map((p) => {
      const c = replay(keys, +$("size").value, p);
      return (
        p +
        " · " +
        ((100 * c.hits) / keys.length).toFixed(1) +
        "% hits · " +
        c.evictions +
        " evictions"
      );
    })
    .join("\n");
};
show("In memory · save a snapshot before refreshing");
$("run").click();
$("compare").click();
setInterval(paint, 1000);
$("atomic").onclick = () => {
  try {
    $("log").textContent = atomicBatch(
      db,
      $("input").value.trim().split("\n"),
    ).join("\n");
    paint();
    show("Batch committed");
  } catch (e) {
    show("Rolled back · " + e.message);
  }
};
