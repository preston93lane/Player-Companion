/** Draws the dice. Loaded on its own, so nobody who turned the animation off has to download it. */
import '@fontsource/libre-baskerville/latin-700.css'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { lookOf, type DiceSet, type Look, type Thrown } from './dice'
import { add, cross, dot, mul, pose, sizeOf, solid, STEP, tumble, unit, type Path, type Solid, type V } from './dice-shapes'

const TILT = .2, FOV = 26, HOLD = 750, FADE = 220, MOST = 24   // camera lean in radians, its angle, and how long dice lie still and then fade, in ms
let gl: THREE.WebGLRenderer | null = null, room: THREE.Texture
/** One renderer for the whole app: phones only allow a few at a time. */
function renderer() {
  if (gl) return gl
  const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' })
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.1
  const p = new THREE.PMREMGenerator(r); room = p.fromScene(new RoomEnvironment(), .03).texture; p.dispose()
  r.domElement.addEventListener('webglcontextlost', () => { wipe(); gl = null })
  return gl = r
}

// ---- Shapes: the flat sides, the cut edges between them, and one small square for each number.
type Parts = { side: THREE.BufferGeometry; edge: THREE.BufferGeometry; nums: THREE.BufferGeometry }
const parts = new Map<string, Parts>(), CUT = .075, COLS = 6
const mesh = (pos: number[], uv?: number[]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g }
/** Everything that gets a number on it: where, which way is up, how big, and what it says. */
function marks(s: Solid) {
  if (!s.corners) return s.faces.map((f, i) => ({ at: f.at, out: f.out, up: f.up, size: f.reach * (s.faces.length > 12 && s.faces.length < 25 && f.ring.length === 4 ? 1.35 : f.ring.length === 3 ? 1.28 : 1.2), n: s.labels[i] }))
  return s.faces.flatMap(f => f.ring.map(r => { const d = add(s.verts[r], f.at, -1); return { at: add(f.at, d, .43), out: f.out, up: unit(d), size: f.reach * .92, n: s.labels[r] } }))
}
function build(of: number): Parts {
  const key = String(of), had = parts.get(key); if (had) return had
  const s = solid(of)!, side: number[] = [], suv: number[] = [], edge: number[] = [], nums: number[] = [], nuv: number[] = []
  const cut = s.faces.map(f => new Map(f.ring.map(r => [r, add(s.verts[r], add(f.at, s.verts[r], -1), Math.min(.3, CUT / f.reach * .55))] as [number, V])))
  const tri = (to: number[], a: V, b: V, c: V) => { const o = dot(cross(add(b, a, -1), add(c, a, -1)), add(add(a, b), c)) < 0; to.push(...a, ...(o ? c : b), ...(o ? b : c)) }
  s.faces.forEach((f, i) => {
    const ring = f.ring.map(r => cut[i].get(r)!), x = cross(f.up, f.out), uv = (v: V) => { const d = add(v, f.at, -1); return [.5 + dot(d, x) * .32 + i * .37, .5 + dot(d, f.up) * .32 + i * .61] }
    ring.forEach((v, z) => { const w = ring[(z + 1) % ring.length], n = side.length; tri(side, f.at, v, w); for (let k = n; k < side.length; k += 3) suv.push(...uv([side[k], side[k + 1], side[k + 2]])) })
    f.ring.forEach((a, z) => { const b = f.ring[(z + 1) % f.ring.length]; s.faces.forEach((g, j) => { if (j > i && g.ring.includes(a) && g.ring.includes(b)) { const [p, q, r, t] = [cut[i].get(a)!, cut[i].get(b)!, cut[j].get(b)!, cut[j].get(a)!]; tri(edge, p, q, r); tri(edge, p, r, t) } }) })
  })
  s.verts.forEach((v, r) => {
    const o = unit(v), around = s.faces.flatMap((_, i) => cut[i].has(r) ? [cut[i].get(r)!] : []), mid = mul(around.reduce((a, b) => add(a, b), [0, 0, 0] as V), 1 / around.length), x = unit(add(around[0], mid, -1)), y = cross(o, x), angle = (p: V) => { const d = add(p, mid, -1); return Math.atan2(dot(d, y), dot(d, x)) }
    around.sort((a, b) => angle(a) - angle(b)).forEach((p, i) => tri(edge, mid, p, around[(i + 1) % around.length]))
  })
  const rows = Math.ceil(of / COLS)
  for (const m of marks(s)) {
    const x = mul(cross(m.up, m.out), m.size / 2), y = mul(m.up, m.size / 2), at = add(m.at, m.out, .004), c = (a: number, b: number) => add(add(at, x, a), y, b), u = (m.n - 1) % COLS, w = Math.floor((m.n - 1) / COLS)
    const q: [V, number, number][] = [[c(-1, -1), 0, 0], [c(1, -1), 1, 0], [c(1, 1), 1, 1], [c(-1, 1), 0, 1]]
    for (const k of [0, 1, 2, 0, 2, 3]) { nums.push(...q[k][0]); nuv.push((u + q[k][1]) / COLS, 1 - (w + 1 - q[k][2]) / rows) }
  }
  const out = { side: mesh(side, suv), edge: mesh(edge), nums: mesh(nums, nuv) }; parts.set(key, out); return out
}

// ---- Paint
/** say turns a side's number into what is written on it, for the two dice of a d100. */
type Say = 'plain' | 'tens' | 'ones'
const write = (n: number, say: Say) => say === 'tens' ? String(n % 10 * 10).padStart(2, '0') : say === 'ones' ? String(n % 10) : String(n)
function numbers(of: number, say: Say, ink: string) {
  const C = 192, rows = Math.ceil(of / COLS), c = document.createElement('canvas'); c.width = C * COLS; c.height = C * rows
  const g = c.getContext('2d')!; g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'alphabetic'
  for (let i = 0; i < of; i++) {
    const t = write(i + 1, say), x = (i % COLS + .5) * C, y = (Math.floor(i / COLS) + .5) * C, px = t.length > 1 ? 112 : 150; g.font = `700 ${px}px "Libre Baskerville", Georgia, serif`
    const b = g.measureText(t), base = y + (b.actualBoundingBoxAscent - b.actualBoundingBoxDescent) / 2; g.fillText(t, x, base)
    if (of > 8 && /^[69]+$/.test(t)) g.fillRect(x - b.width / 2, base + 13, b.width, 11)   // so a 6 is never taken for a 9
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t
}
const rgb = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
const blend = (a: string, b: string, k: number) => { const x = rgb(a), y = rgb(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0')).join('') }
/** Cloudy stone with thin veins, drawn from the die's own color. */
function marble(l: Look) {
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d')!, img = g.createImageData(N, N), w = 2 * Math.PI / N
  const dark = rgb(blend(l.die, '#000000', .42)), base = rgb(l.die), vein = rgb(blend(l.die, l.edge, .72))
  // Whole waves only, so the pattern meets itself at the borders.
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const a = x * w, b = y * w, bend = Math.sin(a * 2 + b) * 1.1 + Math.sin(b * 3 - a * 2 + 1.3) * .7 + Math.sin(a * 5 + b * 4 + 4) * .35, cloud = .5 + .5 * Math.sin(a + bend * 1.4 + 2 * b), line = Math.pow(1 - Math.abs(Math.sin((a + b * 2 + bend * 1.6) / 1)), 9) * (.45 + .55 * Math.sin(b * 2 + bend) ** 2)
    for (let k = 0; k < 3; k++) { const m = dark[k] + (base[k] - dark[k]) * (.25 + .75 * cloud); img.data[(y * N + x) * 4 + k] = m + (vein[k] - m) * Math.min(1, line) } img.data[(y * N + x) * 4 + 3] = 255
  }
  g.putImageData(img, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t
}
type Coat = { side: THREE.MeshPhysicalMaterial; back?: THREE.MeshPhysicalMaterial; edge: THREE.MeshStandardMaterial; num: THREE.MeshStandardMaterial }
const coats = new Map<string, Coat>()
/** dim is the coat of a die that does not count. */
function coat(of: number, say: Say, l: Look, dim: boolean): Coat {
  const key = [of, say, l.die, l.num, l.edge, l.finish, dim].join(), had = coats.get(key); if (had) return had
  if (coats.size > 60) wipe()
  const k = (h: string) => new THREE.Color(dim ? blend(h, '#000000', .62) : h), gem = l.finish === 'gem', metal = l.finish === 'metal'
  const side = new THREE.MeshPhysicalMaterial({ envMap: room, ...(l.finish === 'marble' ? { map: marble(l), color: dim ? 0x555555 : 0xffffff, roughness: .3, envMapIntensity: .3, clearcoat: .6, clearcoatRoughness: .12 }
    : metal ? { color: k(l.die), metalness: 1, roughness: .26, envMapIntensity: .85 }
    : gem ? { color: k(l.die), roughness: .04, transparent: true, opacity: .5, envMapIntensity: .5, clearcoat: 1, clearcoatRoughness: .03, emissive: k(l.die), emissiveIntensity: .12, depthWrite: false }
    : { color: k(l.die), roughness: .38, envMapIntensity: .28, clearcoat: .6, clearcoatRoughness: .16 }) })
  const back = gem ? side.clone() : undefined; if (back) { back.side = THREE.BackSide; back.opacity = .8; back.emissiveIntensity = .2 }
  const out: Coat = { side, back, edge: new THREE.MeshStandardMaterial({ envMap: room, color: k(l.edge), metalness: gem ? 0 : .75, roughness: gem ? .15 : .32, envMapIntensity: gem ? .4 : .7, ...(gem ? { transparent: true, opacity: .75 } : {}) }),
    // Numbers carry some light of their own, so they read at any angle and on any finish.
    num: new THREE.MeshStandardMaterial({ map: numbers(of, say, '#ffffff'), color: k(l.num), emissive: k(l.num), emissiveMap: null, emissiveIntensity: 0, roughness: .6, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false }) }
  out.num.emissiveMap = out.num.map; out.num.emissiveIntensity = .4; coats.set(key, out); return out
}
function wipe() { for (const c of coats.values()) for (const m of Object.values(c) as THREE.MeshStandardMaterial[]) { m?.map?.dispose(); m?.dispose() } coats.clear() }

type Die = { of: number; say: Say; look: Look; group: THREE.Group; dress: (dim: boolean) => void }
function make(of: number, say: Say, look: Look): Die {
  const g = build(of), group = new THREE.Group(), side = new THREE.Mesh(g.side), back = look.finish === 'gem' ? [new THREE.Mesh(g.side), new THREE.Mesh(g.edge)] : [], edge = new THREE.Mesh(g.edge), num = new THREE.Mesh(g.nums)
  side.castShadow = edge.castShadow = true; for (const b of back) { b.renderOrder = 1; group.add(b) } side.renderOrder = 2; edge.renderOrder = 3; num.renderOrder = 4; group.add(side, edge, num)
  const dress = (dim: boolean) => { const c = coat(of, say, look, dim); side.material = c.side; edge.material = c.edge; num.material = c.num; for (const b of back) b.material = c.back! }
  dress(false); group.scale.setScalar(sizeOf(of)); return { of, say, look, group, dress }
}
/** A d100 is thrown as two d10s, one for tens. */
const split = (d: Thrown): { of: number; v: number; say: Say; out?: boolean; as: number }[] => d.of === 100 ? [{ of: 10, v: Math.floor(d.v % 100 / 10) || 10, say: 'tens', out: d.out, as: 100 }, { of: 10, v: d.v % 10 || 10, say: 'ones', out: d.out, as: 100 }] : solid(d.of) ? [{ ...d, say: 'plain', as: d.of }] : []

function stage() {
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(FOV, 1, .1, 200), sun = new THREE.DirectionalLight(0xfff2dc, 2.3)
  sun.position.set(-7, 18, -6); scene.add(sun, sun.target, new THREE.AmbientLight(0xffffff, .5)); scene.environment = null
  return { scene, cam, sun }
}
/** Stand the camera so that one unit on the table is this many pixels. */
function frameIt(cam: THREE.PerspectiveCamera, w: number, h: number, unitPx: number) {
  const high = h / unitPx, far = high / 2 / Math.tan(FOV * Math.PI / 360); cam.aspect = w / h; cam.position.set(0, Math.cos(TILT) * far, Math.sin(TILT) * far); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0); cam.updateProjectionMatrix()
}
const font = () => Promise.race([document.fonts.load('700 40px "Libre Baskerville"', '0123456789').catch(() => undefined), new Promise(r => setTimeout(r, 600))])

let glowMap: THREE.Texture | null = null
const halo = () => { if (glowMap) return glowMap; const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!, r = g.createRadialGradient(64, 64, 6, 64, 64, 64); r.addColorStop(0, 'rgba(255,236,170,1)'); r.addColorStop(.35, 'rgba(255,200,80,.55)'); r.addColorStop(1, 'rgba(255,170,40,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return glowMap = new THREE.CanvasTexture(c) }
/** Light bursting from a natural 20. Returns what to do each frame, given seconds since it landed. */
function burst(scene: THREE.Scene, at: V) {
  const mat = new THREE.SpriteMaterial({ map: halo(), blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true }), s = new THREE.Sprite(mat); s.position.set(at[0], .02, at[2]); s.renderOrder = -1
  const N = 46, pos = new Float32Array(N * 3), go = Array.from({ length: N }, (_, i) => { const a = i / N * 2 * Math.PI + Math.random() * .2, v = 2.6 + Math.random() * 4.4; return [Math.cos(a) * v, 1 + Math.random() * 5, Math.sin(a) * v] })
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); const pm = new THREE.PointsMaterial({ map: halo(), color: 0xffd873, size: .42, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }), p = new THREE.Points(g, pm); p.frustumCulled = false; p.renderOrder = 6; scene.add(s, p)
  return { step: (t: number) => { const k = Math.min(1, t / .16), fade = Math.max(0, 1 - Math.max(0, t - .5) / .9); s.scale.setScalar((3.2 + 2.6 * k) * (1 + .06 * Math.sin(t * 14))); mat.opacity = k * (.5 + .5 * fade); go.forEach((v, i) => { const e = 1 - Math.exp(-3 * t); pos[i * 3] = at[0] + v[0] * e / 1.6; pos[i * 3 + 1] = at[1] + v[1] * e / 3; pos[i * 3 + 2] = at[2] + v[2] * e / 1.6 }); g.attributes.position.needsUpdate = true; pm.opacity = Math.max(0, 1 - t / 1.1) }, end: () => { mat.dispose(); pm.dispose(); g.dispose() } }
}

/** Throw them over whatever is on screen. done runs once they have landed and been seen, or straight after a tap. */
export async function throwDice(list: Thrown[], as: DiceSet, done: () => void): Promise<() => void> {
  await font()
  const r = renderer(), all = list.flatMap(split).slice(0, MOST); if (!all.length) { done(); return done }
  const box = document.createElement('div'); box.className = 'dice-toss'; box.setAttribute('aria-hidden', 'true')
  // An open pop-up sits above the page, so the dice go inside it to be seen.
  const home = [...document.querySelectorAll('dialog[open]')].at(-1) ?? document.body; home.append(box)
  const w = innerWidth, h = innerHeight, px = Math.min(w < 600 ? 47 : 58, Math.sqrt(w * h / (all.length * 9))), { scene, cam, sun } = stage()
  r.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); r.setSize(w, h); r.domElement.removeAttribute('class'); box.append(r.domElement); frameIt(cam, w, h, px)
  const W = Math.min(w / px / 2 - .3, 9), H = Math.min(h / px / 2 - .9, 7.5), reach = Math.max(W, H) + 3
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.radius = 5; sun.shadow.bias = -.002; Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 50 })
  const mat = new THREE.ShadowMaterial({ opacity: .55, depthWrite: false }), table = new THREE.PlaneGeometry(80, 80), floor = new THREE.Mesh(table, mat); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; floor.renderOrder = -2; scene.add(floor)
  const paths = tumble(all, W, H), dice = all.map(d => { const x = make(d.of, d.say, lookOf(as, d.as)); scene.add(x.group); return x }), frames = Math.max(...paths.map(p => p.p.length)), rolling = frames * STEP * 1000
  let start = 0, landed = 0, raf = 0, over = false; const lit: ReturnType<typeof burst>[] = []
  const place = (at: number) => dice.forEach((d, i) => set(d.group, paths[i], at))
  const land = (now: number) => { landed = now; place(1e9); all.forEach((d, i) => { if (d.out) { dice[i].dress(true) } else if (as.glow && d.as === 20 && d.v === 20) lit.push(burst(scene, paths[i].p.at(-1)!)) }) }
  const finish = () => { if (over) return; over = true; cancelAnimationFrame(raf); clearTimeout(stuck); removeEventListener('keydown', key, true); lit.forEach(b => b.end()); mat.dispose(); table.dispose(); sun.dispose(); r.domElement.remove(); box.remove(); done() }
  const key = (e: KeyboardEvent) => { if (['Enter', ' ', 'Escape'].includes(e.key)) { e.preventDefault(); e.stopPropagation(); finish() } }
  const tick = (now: number) => {
    if (!start) start = now
    if (!landed) { if (now - start >= rolling) land(now); else place((now - start) / 1000 / STEP) }
    if (landed) {
      const t = now - landed, hold = HOLD + (lit.length ? 650 : 0); lit.forEach(b => b.step(t / 1000))
      dice.forEach((d, i) => { if (all[i].out) d.group.scale.setScalar(paths[i].size * (1 - .2 * Math.min(1, t / 160))) })
      if (t > hold) box.style.opacity = String(Math.max(0, 1 - (t - hold) / FADE)); if (t > hold + FADE) return finish()
    }
    try { r.render(scene, cam) } catch { return finish() }
    raf = requestAnimationFrame(tick)
  }
  // A tap skips ahead. The timer is for a phone that was locked in the middle of a throw.
  const stuck = setTimeout(finish, rolling + HOLD + 3000); box.addEventListener('click', e => { e.stopPropagation(); finish() }); addEventListener('keydown', key, true)
  raf = requestAnimationFrame(tick); return finish
}
function set(g: THREE.Group, path: Path, at: number) { const { p, q } = pose(path, at); g.position.set(...p); g.quaternion.set(...q) }

/** The turning dice in the picker. Each is drawn with the shared renderer, then copied onto the picker's own canvas. */
export async function showcase(canvas: HTMLCanvasElement, sizes: number[], get: () => { set: DiceSet; picked: string }, still = false) {
  await font()
  const r = renderer(), { scene, cam } = stage(), rows = sizes.length > 4 ? 2 : 1, cols = Math.ceil(sizes.length / rows), out = canvas.getContext('2d')!; let raf = 0, on = true, seen = '', dice: Die[] = []
  const draw = (now: number) => {
    if (!on) return
    // While dice are being thrown the renderer is busy with them.
    if (!r.domElement.parentElement) {
      const { set: s, picked } = get(), w = canvas.clientWidth, h = canvas.clientHeight, k = Math.min(devicePixelRatio || 1, 2), sig = JSON.stringify(s)
      if (w && h) {
        if (sig !== seen) { seen = sig; dice.forEach(d => scene.remove(d.group)); dice = sizes.map(of => { const d = make(of, 'plain', lookOf(s, of)); scene.add(d.group); return d }) }
        const unitPx = Math.min(w / (cols * 2.6), h / (rows * 2.5)); frameIt(cam, w, h, unitPx); cam.position.applyAxisAngle(new THREE.Vector3(1, 0, 0), .25); cam.lookAt(0, 0, 0)
        dice.forEach((d, i) => {
          const c = i % cols, y = Math.floor(i / cols), t = still ? 0 : now / 1000, mine = picked === 'all' || picked === String(d.of), sol = solid(d.of)!, face = sol.corners ? sol.faces[0].out : sol.faces[sol.labels.indexOf(d.of)].out, up = sol.corners ? sol.faces[0].up : sol.faces[sol.labels.indexOf(d.of)].up
          const right = cross(up, face), m = new THREE.Matrix4().makeBasis(new THREE.Vector3(...right), new THREE.Vector3(...up), new THREE.Vector3(...face)).invert()
          d.group.position.set((c - (cols - 1) / 2) * 2.6, 0, (y - (rows - 1) / 2) * 2.6)
          d.group.quaternion.setFromEuler(new THREE.Euler(-Math.PI / 2 + .3 + Math.sin(t * .7 + i) * .22, 0, Math.sin(t * .5 + i * 1.7) * .3)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.sin(t * .6 + i * 2) * .5 + (still ? .3 : 0))).multiply(new THREE.Quaternion().setFromRotationMatrix(m))
          d.group.scale.setScalar(sizeOf(d.of) * (mine ? 1 : .72))
        })
        r.setPixelRatio(k); r.setSize(w, h, false); r.render(scene, cam); if (canvas.width !== Math.round(w * k)) canvas.width = Math.round(w * k); if (canvas.height !== Math.round(h * k)) canvas.height = Math.round(h * k)
        out.clearRect(0, 0, canvas.width, canvas.height); out.drawImage(r.domElement, 0, 0, canvas.width, canvas.height); if (still) return
      }
    }
    raf = requestAnimationFrame(draw)
  }
  draw(performance.now()); return () => { on = false; cancelAnimationFrame(raf) }
}
