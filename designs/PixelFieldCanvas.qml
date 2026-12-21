// From OMX-LockScreen-LFS (https://github.com/linuxfruitsaladai/OMX-LockScreen-LFS)
// Copyright (c) 2026 LinuxFruitSalad-HAZK. MIT licensed; see OMX-LockScreen-LFS.LICENSE.
//
// The pixel field and the OMARCHY wordmark of the Pixel Field design
// (PixelField.qml), drawn on two canvases. The field is one canvas pixel per
// cell, scaled up, and every cell is worked out in JavaScript per frame: the
// frame rate drops while nothing happens, and large screens get larger cells.
import QtQuick
import qs.Commons
import qs.Commons as Commons
import "PixelFieldModel.js" as Model

Item {
  id: root

  property bool active: true
  // Omarchy's own reduce-motion setting (4.5 and later); false before that.
  readonly property bool reduce: Style.reduceMotion === true
  property bool showWordmark: true
  property real minCellSize: 4
  property var quietRects: []
  property real wordmarkBottomY: Math.round(height * 0.42)
  // The Omarchy theme's name, which picks the colors from omarchy.org.
  property string themeName: ""

  readonly property var valueNoise: Model.buildValueNoise(Model.VALUE_SEED)
  readonly property var hashNoise: Model.buildHashNoise(Model.HASH_SEED)
  readonly property var sinLut: Model.buildSinLut()
  readonly property var rippleBitmap: Model.buildRippleBitmap()

  readonly property int wmCols: Model.WORDMARK_WIDTH
  readonly property int wmRows: Model.WORDMARK_HEIGHT
  readonly property var wordmarkMask: Model.buildWordmarkMask()
  readonly property var wordmarkPixels: Model.buildWordmarkPixels(hashNoise)

  // Exposed wordmark dimensions (matching omarchy.org: 88% width, max 896px).
  readonly property real computedWordmarkWidth: Math.max(
    1,
    Math.min(Model.WORDMARK_WIDTH_RATIO * (width - Model.WORDMARK_WIDTH_MARGIN), Model.WORDMARK_MAX_WIDTH)
  )
  // Past about 1080p the cells grow so the field keeps its cell count, as
  // long as the wordmark still fits the width.
  readonly property real computedCellSize: Math.max(
    minCellSize,
    Math.min(18, computedWordmarkWidth / Math.max(1, wmCols)),
    Math.min(Math.sqrt(width * height / Model.MAX_FIELD_CELLS),
      Model.WORDMARK_WIDTH_RATIO * (width - Model.WORDMARK_WIDTH_MARGIN) / Math.max(1, wmCols))
  )
  readonly property real computedWordmarkActualWidth: computedCellSize * wmCols
  readonly property real computedWordmarkHeight: computedCellSize * wmRows

  property var fieldPalette: Model.resolvePalette(
    themeName,
    Commons.Color.background,
    Commons.Color.accent,
    Commons.Color.foreground,
    Commons.Color.lock.borderError
  )

  // Grid geometry and precomputed per-cell buffers (allocated only on resize).
  property real cellSize: 10
  property real wordmarkX: 0
  property real wordmarkY: 0
  property real wordmarkW: 896
  property real wordmarkH: 210
  property int startCol: 0
  property int startRow: 0
  property int gridCols: 1
  property int gridRows: 1

  property var cellFade: null
  property var cellThreshold: null
  property var cellSparklePhase: null
  property var cellWmMask: null
  property var cellIntroDelay: null
  property var cellCx: null
  property var cellCy: null
  property var cellU1: null
  property var cellU2: null
  property var cellV1: null
  property var cellV2: null
  property var rowPaletteRow: null
  // Per-frame scratch: the noise's column terms, and which lights and
  // ripples reach the row being drawn.
  property var noiseC01: null
  property var noiseC11: null
  property var noiseSx1: null
  property var noiseC02: null
  property var noiseC12: null
  property var noiseSx2: null
  readonly property var rowLights: new Int32Array(3)
  readonly property var rowRipples: new Int32Array(8)
  readonly property var rowRippleBase: new Int32Array(8)

  // Pointer, the two wandering orbs and the ripples. Plain JavaScript, not
  // properties: it changes every frame and nothing binds to it.
  readonly property var sim: ({
    pointerX: -10000, pointerY: -10000, pointerTargetStrength: 0, pointerStrength: 0, pointerMovedMs: 0,
    orbX: -10000, orbY: -10000, orbStrength: 0, orbCharging: null, orbNextSpawnMs: Infinity,
    orb2X: -10000, orb2Y: -10000, orb2Strength: 0,
    activeHoldRipple: null, ripples: [], lastSimMs: 0,
    lightCount: 0, rippleCount: 0, tSec: 0
  })

  // Wordmark etch animation state (inspired by omarchy.org's etch effects).
  property int etchModeIndex: 0
  property string etchMode: "laseretch"
  property double etchStartMs: 0
  property double lastAutoEtchMs: 0

  // Preallocated scratch structures for zero-GC paint loop.
  readonly property var lightX: new Float32Array(3)
  readonly property var lightY: new Float32Array(3)
  readonly property var lightStrength: new Float32Array(3)
  readonly property var lightReach: new Float32Array(3)
  readonly property var lightReachSq: new Float32Array(3)

  readonly property var rplX: new Float32Array(8)
  readonly property var rplY: new Float32Array(8)
  readonly property var rplCellPx: new Float32Array(8)
  readonly property var rplAmp: new Float32Array(8)
  readonly property var rplError: new Uint8Array(8)

  property double startTimeMs: Date.now()
  property double lastPaintMs: 0
  property double renderElapsedMs: 0
  property bool hasPaintedOnce: false

  clip: true

  Rectangle {
    anchors.fill: parent
    color: root.fieldPalette.bgCss
  }

  function triggerEtch(forcedMode) {
    let modes = Model.ETCH_MODES
    if (forcedMode && modes.indexOf(forcedMode) !== -1) {
      etchModeIndex = modes.indexOf(forcedMode)
      etchMode = forcedMode
    } else {
      etchModeIndex = (etchModeIndex + 1) % modes.length
      etchMode = modes[etchModeIndex]
    }
    let now = Date.now()
    etchStartMs = now
    lastAutoEtchMs = now
  }

  function hitTestWordmark(px, py) {
    return showWordmark
      && px >= wordmarkX && px < wordmarkX + wordmarkW
      && py >= wordmarkY && py < wordmarkY + wordmarkH
  }

  function requestRender(elapsedMs) {
    renderElapsedMs = elapsedMs
    if (fieldCanvas.available && root.cellFade && root.gridCols > 0 && root.gridRows > 0) {
      fieldCanvas.requestPaint()
    }
    if (root.showWordmark && wordmarkCanvas.available && root.wordmarkW > 1 && root.wordmarkH > 1) {
      wordmarkCanvas.requestPaint()
    }
  }

  function refreshPalette() {
    root.fieldPalette = Model.resolvePalette(
      root.themeName,
      Commons.Color.background,
      Commons.Color.accent,
      Commons.Color.foreground,
      Commons.Color.lock.borderError
    )
    if (hasPaintedOnce) requestRender(root.reduce ? 0 : (Date.now() - startTimeMs))
  }

  onThemeNameChanged: refreshPalette()

  Connections {
    target: Commons.Color
    function onBackgroundChanged() { root.refreshPalette() }
    function onAccentChanged() { root.refreshPalette() }
    function onForegroundChanged() { root.refreshPalette() }
    function onLockChanged() { root.refreshPalette() }
  }

  function pointerQuietStrength(px, py) {
    let rects = root.quietRects || []
    if (rects.length === 0) return 1
    let minDist = Infinity
    for (let i = 0; i < rects.length; i++) {
      let r = rects[i]
      if (!r || r.w <= 0 || r.h <= 0) continue
      let dx = Math.max(r.x - px, 0, px - (r.x + r.w))
      let dy = Math.max(r.y - py, 0, py - (r.y + r.h))
      let d = Math.sqrt(dx * dx + dy * dy)
      if (d < minDist) minDist = d
    }
    let radius = Model.QUIET_RADIUS
    return minDist >= radius ? 1 : Math.pow(minDist / radius, Model.QUIET_POWER)
  }

  function rebuildGrid() {
    if (width < 2 || height < 2) return

    let L = root.computedCellSize
    if (!isFinite(L) || L <= 0) return
    let wmColsNow = Math.max(1, root.wmCols)
    let wmRowsNow = Math.max(1, root.wmRows)
    let wmWidth = L * wmColsNow
    let wmHeight = L * wmRowsNow
    let fx = (width - wmWidth) / 2
    let fy = root.showWordmark
      ? Math.max(24, root.wordmarkBottomY - wmHeight)
      : (height - wmHeight) / 2

    let z = -Math.ceil(fx / L) - 1
    let b = -Math.ceil(fy / L) - 1
    let cols = Math.max(1, Math.ceil((width - fx) / L) - z + 1)
    let rows = Math.max(1, Math.ceil((height - fy) / L) - b + 1)
    let total = cols * rows
    if (!isFinite(total) || total < 1 || total > 2000000) return

    root.cellSize = L
    root.wordmarkX = fx
    root.wordmarkY = fy
    root.wordmarkW = wmWidth
    root.wordmarkH = wmHeight
    root.startCol = z
    root.startRow = b
    root.gridCols = cols
    root.gridRows = rows

    let fade = new Float32Array(total)
    let thresh = new Float32Array(total)
    let sparklePhase = new Uint8Array(total)
    let wmCellMask = new Uint8Array(total)
    let introDelay = new Float32Array(total)
    let cxArr = new Float32Array(cols)
    let cyArr = new Float32Array(rows)
    let u1Arr = new Float32Array(cols)
    let u2Arr = new Float32Array(cols)
    let v1Arr = new Float32Array(rows)
    let v2Arr = new Float32Array(rows)

    let invScale = 1 / Model.NOISE_SCALE
    for (let ci = 0; ci < cols; ci++) {
      let gc = z + ci
      cxArr[ci] = fx + (gc + 0.5) * L
      let u = gc * invScale
      u1Arr[ci] = u
      u2Arr[ci] = u * 0.55
    }
    for (let ri = 0; ri < rows; ri++) {
      let gr = b + ri
      cyArr[ri] = fy + (gr + 0.5) * L
      let v = gr * invScale
      v1Arr[ri] = v
      v2Arr[ri] = v * 0.55
    }

    let bayer = Model.BAYER_8X8
    let hNoise = root.hashNoise
    let wmMask = root.wordmarkMask
    let showWm = root.showWordmark
    let rects = root.quietRects || []
    let quietR = Model.QUIET_RADIUS
    let halfW = width * 0.5
    let halfH = height * 0.5
    let maxDiag = Math.sqrt(halfW * halfW + halfH * halfH) || 1

    for (let rowIdx = 0; rowIdx < rows; rowIdx++) {
      let gridR = b + rowIdx
      let cy = cyArr[rowIdx]
      let ny = (cy / height) * 2 - 1
      let bayerRow = (gridR & 7) << 3
      let hashRow = (gridR & 63) << 6
      let isWmRow = showWm && gridR >= 0 && gridR < wmRowsNow

      for (let colIdx = 0; colIdx < cols; colIdx++) {
        let gridC = z + colIdx
        let idx = rowIdx * cols + colIdx
        let cx = cxArr[colIdx]
        let nx = (cx / width) * 2 - 1

        let radial = Math.sqrt(nx * nx + ny * ny * 0.82)
        let vig = Math.min(1, Math.max(0, (radial - 0.42) / 0.85))
        let vigSq = vig * vig

        let quiet = 1
        if (rects.length > 0) {
          let minDist = Infinity
          for (let qri = 0; qri < rects.length; qri++) {
            let q = rects[qri]
            if (!q || q.w <= 0 || q.h <= 0) continue
            let dx = Math.max(q.x - cx, 0, cx - (q.x + q.w))
            let dy = Math.max(q.y - cy, 0, cy - (q.y + q.h))
            let dist = Math.sqrt(dx * dx + dy * dy)
            if (dist < minDist) minDist = dist
          }
          if (minDist < quietR) quiet = Math.pow(minDist / quietR, Model.QUIET_POWER)
        }
        fade[idx] = vigSq * quiet

        let hIdx = hashRow + (gridC & 63)
        let hv = hNoise[hIdx]
        thresh[idx] = 0.78 * ((bayer[bayerRow + (gridC & 7)] + 0.5) / 64) + 0.22 * hv
        sparklePhase[idx] = Math.floor(hNoise[(gridR * 37 + gridC * 11) & 4095] * Model.SIN_LUT_SIZE) & (Model.SIN_LUT_SIZE - 1)

        if (isWmRow && gridC >= 0 && gridC < wmColsNow && wmMask[gridR * wmColsNow + gridC] === 1) {
          wmCellMask[idx] = 1
          introDelay[idx] = 0
        } else {
          wmCellMask[idx] = 0
          let cdx = cx - halfW
          let cdy = cy - halfH
          let distNorm = Math.sqrt(cdx * cdx + cdy * cdy) / maxDiag
          introDelay[idx] = distNorm * 0.6 + hv * 0.35
        }
      }
    }

    root.cellFade = fade
    root.cellThreshold = thresh
    root.cellSparklePhase = sparklePhase
    root.cellWmMask = wmCellMask
    root.cellIntroDelay = introDelay
    root.cellCx = cxArr
    root.cellCy = cyArr
    root.cellU1 = u1Arr
    root.cellU2 = u2Arr
    root.cellV1 = v1Arr
    root.cellV2 = v2Arr
    root.rowPaletteRow = new Uint8Array(cols)
    root.noiseC01 = new Int32Array(cols)
    root.noiseC11 = new Int32Array(cols)
    root.noiseSx1 = new Float64Array(cols)
    root.noiseC02 = new Int32Array(cols)
    root.noiseC12 = new Int32Array(cols)
    root.noiseSx2 = new Float64Array(cols)

    if (root.active) {
      requestRender(root.reduce ? 0 : (Date.now() - startTimeMs))
    }
  }

  onWidthChanged: rebuildGrid()
  onHeightChanged: rebuildGrid()
  onQuietRectsChanged: rebuildGrid()
  onWordmarkBottomYChanged: rebuildGrid()
  onShowWordmarkChanged: rebuildGrid()
  onActiveChanged: {
    if (active) {
      let now = Date.now()
      startTimeMs = now
      etchStartMs = now
      lastAutoEtchMs = now
      etchMode = Model.ETCH_MODES[etchModeIndex]
      lastPaintMs = 0
      sim.lastSimMs = 0
      sim.orbNextSpawnMs = Infinity
      sim.orbCharging = null
      sim.ripples = []
      sim.activeHoldRipple = null
      if (!cellFade) rebuildGrid()
      else requestRender(0)
    }
  }

  function pointerMoved(px, py) {
    sim.pointerX = px
    sim.pointerY = py
    sim.pointerMovedMs = Date.now()
    sim.pointerTargetStrength = pointerQuietStrength(px, py)
    if (root.reduce && active) requestRender(0)
  }

  function pointerPressed(px, py) {
    sim.pointerX = px
    sim.pointerY = py
    sim.pointerMovedMs = Date.now()
    if (hitTestWordmark(px, py)) {
      if (!root.reduce) triggerEtch()
      return
    }
    if (root.reduce) return
    sim.pointerTargetStrength = 0
    sim.activeHoldRipple = { x: px, y: py, startMs: Date.now() }
  }

  function pointerReleased(px, py) {
    if (!sim.activeHoldRipple) return
    let nowMs = Date.now()
    let charge = Math.min((nowMs - sim.activeHoldRipple.startMs) / 1000 / Model.RIPPLE_CHARGE_DURATION, 1)
    spawnRipple(sim.activeHoldRipple.x, sim.activeHoldRipple.y, charge, nowMs, false, { user: true })
    sim.activeHoldRipple = null
    sim.pointerTargetStrength = pointerQuietStrength(px, py)
  }

  function pointerExited() {
    sim.pointerTargetStrength = 0
    sim.activeHoldRipple = null
  }

  function pulsePrompt(px, py, isError) {
    if (!active || root.reduce) return
    let nowMs = Date.now()
    spawnRipple(px, py, isError ? 0.95 : 0.2, nowMs, !!isError, { user: true })
  }

  // opts.user: set off by the user (typing, a click, a wrong password), which
  // gets the smooth frame rate; the orbs' own ripples run at the idle one.
  function spawnRipple(x, y, charge, nowMs, isError, opts) {
    let o = opts || {}
    let fromSize = (o.fromSize !== undefined ? o.fromSize : (Model.RIPPLE_FROM_BASE + Model.RIPPLE_FROM_CHARGE * charge))
    let next = sim.ripples.slice(-11)
    next.push({
      x: x,
      y: y,
      bornMs: nowMs,
      from: fromSize,
      to: (o.to !== undefined ? o.to : ((fromSize + (isError ? 3.5 : 1.0) + 3.2 * charge) * (0.92 + Math.random() * 0.16))),
      life: (o.life !== undefined ? o.life : ((isError ? 0.85 : (0.55 + 0.55 * charge)) * (0.92 + Math.random() * 0.16))),
      err: !!isError,
      user: !!o.user
    })
    sim.ripples = next
  }

  function triggerReveal() {
    if (!active || root.reduce) return
    let nowMs = Date.now()
    // Restart etch so the wordmark visibly "re-reveals" as part of the effect.
    triggerEtch("")
    startTimeMs = nowMs
    lastAutoEtchMs = nowMs
    // Center burst + a couple of soft side rings for a richer reveal.
    let cx = width * 0.5
    let cy = Math.max(height * 0.35, wordmarkBottomY - computedWordmarkHeight * 0.35)
    spawnRipple(cx, cy, 0.45, nowMs, false, { fromSize: 0.2, to: 7.5, life: 1.2, user: true })
    spawnRipple(cx - computedWordmarkWidth * 0.18, cy, 0.18, nowMs + 40, false, { fromSize: 0.3, to: 4.8, life: 0.9, user: true })
    spawnRipple(cx + computedWordmarkWidth * 0.18, cy, 0.18, nowMs + 80, false, { fromSize: 0.3, to: 4.8, life: 0.9, user: true })
  }

  function pulseTyping(px, py) {
    if (!active || root.reduce) return
    let nowMs = Date.now()
    // A tighter, brighter follow-up ring so typing feels responsive.
    spawnRipple(px + (Math.random() - 0.5) * 18, py + (Math.random() - 0.5) * 6, 0.28, nowMs, false,
      { fromSize: 0.25, to: 2.4 + Math.random() * 0.8, life: 0.42, user: true })
  }

  function burstShockwave(px, py) {
    if (!active || root.reduce) return
    let nowMs = Date.now()
    // Strong error ripples + a forced error-tinted etch replay.
    spawnRipple(px, py, 1.0, nowMs, true, { fromSize: 0.35, to: 8.5, life: 1.0, user: true })
    spawnRipple(px, py, 0.7, nowMs + 70, true, { fromSize: 0.8, to: 6.2, life: 0.85, user: true })
    spawnRipple(px, py, 0.35, nowMs + 140, true, { fromSize: 1.4, to: 4.6, life: 0.7, user: true })
    triggerEtch("decrypt")
  }

  // Whether something the user did is still playing out: the frame loop runs
  // at the smooth rate while it is, and at the idle rate otherwise.
  function busy(now) {
    if (now - etchStartMs < (Model.ETCH_DURATION_SEC + Model.ETCH_SETTLE_SEC) * 1000 + 80) return true
    if (now - startTimeMs < 750 || sim.activeHoldRipple !== null) return true
    if (sim.pointerTargetStrength > 0.01 && now - sim.pointerMovedMs < Model.POINTER_ACTIVE_MS) return true
    let rp = sim.ripples
    for (let i = 0; i < rp.length; i++) if (rp[i].user) return true
    return false
  }

  // Updates shared lights + active ripples once per tick before Canvas paints.
  function updateSimulation(nowMs) {
    let reduce = root.reduce
    let s = root.sim
    let tSec = reduce ? 0 : root.renderElapsedMs / 1000
    let L = root.cellSize
    // The easing below was tuned per ~30 fps frame; scale it to the time that
    // has passed so it moves at the same speed at the idle frame rate.
    let frames = s.lastSimMs > 0 ? Math.min(10, Math.max(0, (nowMs - s.lastSimMs) / 34)) : 1
    s.lastSimMs = nowMs

    if (!reduce && root.showWordmark && (nowMs - root.lastAutoEtchMs) >= Model.AUTO_ETCH_MS) {
      root.triggerEtch("")
    }

    let orbTarget = 0
    let orb2Target = 0
    if (!reduce) {
      let rx1 = 0.44 * (1 + 0.1 * Math.sin(tSec * 0.11))
      let ry1 = 0.38 * (1 + 0.1 * Math.sin(tSec * 0.09 + 2))
      s.orbX = root.width * (0.5 + rx1 * Math.sin(tSec * 0.65))
      s.orbY = root.height * (0.48 + ry1 * Math.sin(tSec * 0.39 + 1.1))
      orbTarget = root.pointerQuietStrength(s.orbX, s.orbY) * Model.ORB_BASE_STRENGTH

      let rx2 = 0.42 * (1 + 0.08 * Math.cos(tSec * 0.13))
      let ry2 = 0.36 * (1 + 0.08 * Math.sin(tSec * 0.07 + 0.6))
      s.orb2X = root.width * (0.5 - rx2 * Math.sin(tSec * 0.47 + 2.4))
      s.orb2Y = root.height * (0.52 - ry2 * Math.cos(tSec * 0.31 + 0.7))
      orb2Target = root.pointerQuietStrength(s.orb2X, s.orb2Y) * Model.ORB_SECOND_STRENGTH

      if (s.orbNextSpawnMs === Infinity) {
        s.orbNextSpawnMs = nowMs + Model.randInRange(Model.ORB_WAIT_MIN, Model.ORB_WAIT_MAX) * 1000
      }
      if (!s.orbCharging && nowMs >= s.orbNextSpawnMs) {
        s.orbCharging = {
          x: s.orbX,
          y: s.orbY,
          startMs: nowMs,
          charge: Model.randInRange(Model.ORB_CHARGE_MIN, Model.ORB_CHARGE_MAX)
        }
      }
      if (s.orbCharging) {
        s.orbCharging.x = s.orbX
        s.orbCharging.y = s.orbY
        orbTarget *= Model.ORB_RIPPLE_STRENGTH
        let chargeProg = Math.min((nowMs - s.orbCharging.startMs) / 1000 / Model.RIPPLE_CHARGE_DURATION, 1)
        if (chargeProg >= s.orbCharging.charge) {
          root.spawnRipple(s.orbCharging.x, s.orbCharging.y, s.orbCharging.charge, nowMs, false)
          s.orbCharging = null
          s.orbNextSpawnMs = nowMs + Model.randInRange(Model.ORB_COOLDOWN_MIN, Model.ORB_COOLDOWN_MAX) * 1000
        }
      }
    }

    s.orbStrength += (orbTarget - s.orbStrength) * (1 - Math.pow(1 - 0.08, frames))
    s.orb2Strength += (orb2Target - s.orb2Strength) * (1 - Math.pow(1 - 0.06, frames))
    s.pointerStrength += (s.pointerTargetStrength - s.pointerStrength) * (1 - Math.pow(1 - 0.3, frames))

    let lightCount = 0
    let lx = root.lightX
    let ly = root.lightY
    let ls = root.lightStrength
    let lr = root.lightReach
    let lrs = root.lightReachSq

    if (s.pointerStrength > 0.01) {
      let pReach = Model.ORB_REACH_CELLS * L * (0.45 + 0.55 * s.pointerStrength)
      lx[lightCount] = s.pointerX
      ly[lightCount] = s.pointerY
      ls[lightCount] = s.pointerStrength
      lr[lightCount] = pReach
      lrs[lightCount] = pReach * pReach
      lightCount++
    }
    if (s.orbStrength > 0.01) {
      let o1Reach = Model.ORB_REACH_CELLS * L * (0.45 + 0.55 * s.orbStrength)
      lx[lightCount] = s.orbX
      ly[lightCount] = s.orbY
      ls[lightCount] = s.orbStrength
      lr[lightCount] = o1Reach
      lrs[lightCount] = o1Reach * o1Reach
      lightCount++
    }
    if (s.orb2Strength > 0.01) {
      let o2Reach = Model.ORB_REACH_CELLS * L * (0.45 + 0.55 * s.orb2Strength)
      lx[lightCount] = s.orb2X
      ly[lightCount] = s.orb2Y
      ls[lightCount] = s.orb2Strength
      lr[lightCount] = o2Reach
      lrs[lightCount] = o2Reach * o2Reach
      lightCount++
    }

    let rCount = 0
    let rX = root.rplX
    let rY = root.rplY
    let rPx = root.rplCellPx
    let rAmp = root.rplAmp
    let rErr = root.rplError

    if (s.ripples.length > 0) {
      let anyExpired = false
      for (let ri = 0; ri < s.ripples.length; ri++) {
        let rp = s.ripples[ri]
        let ageSec = (nowMs - rp.bornMs) / 1000
        if (ageSec < rp.life) {
          if (rCount < 8) {
            let p = Math.max(0, ageSec) / rp.life
            let ease = 1 - Math.pow(1 - p, 3)
            rX[rCount] = rp.x
            rY[rCount] = rp.y
            rPx[rCount] = L * (rp.from + (rp.to - rp.from) * ease)
            rAmp[rCount] = Math.pow(1 - p, 1.7)
            rErr[rCount] = rp.err ? 1 : 0
            rCount++
          }
        } else {
          anyExpired = true
        }
      }
      if (anyExpired) {
        s.ripples = s.ripples.filter(function(r) { return (nowMs - r.bornMs) / 1000 < r.life })
      }
    }
    if (s.activeHoldRipple && rCount < 8) {
      let holdCharge = Math.min((nowMs - s.activeHoldRipple.startMs) / 1000 / Model.RIPPLE_CHARGE_DURATION, 1)
      rX[rCount] = s.activeHoldRipple.x
      rY[rCount] = s.activeHoldRipple.y
      rPx[rCount] = L * (Model.RIPPLE_FROM_BASE + Model.RIPPLE_FROM_CHARGE * holdCharge)
      rAmp[rCount] = 0.9
      rErr[rCount] = 0
      rCount++
    }
    if (s.orbCharging && rCount < 8) {
      let orbCharge = Math.min((nowMs - s.orbCharging.startMs) / 1000 / Model.RIPPLE_CHARGE_DURATION, 1)
      rX[rCount] = s.orbCharging.x
      rY[rCount] = s.orbCharging.y
      rPx[rCount] = L * (Model.RIPPLE_FROM_BASE + Model.RIPPLE_FROM_CHARGE * orbCharge)
      rAmp[rCount] = 0.9
      rErr[rCount] = 0
      rCount++
    }
    // Pointer glow follows the cursor live; give it a subtle pulsing halo so the
    // "glow" reads even when the cursor is still (the field already reacts).
    if (s.pointerStrength > 0.02 && rCount < 8 && !reduce) {
      let pulse = 0.72 + 0.28 * Math.sin(tSec * 3.2)
      rX[rCount] = s.pointerX
      rY[rCount] = s.pointerY
      rPx[rCount] = L * (0.8 + 0.9 * s.pointerStrength) * pulse
      rAmp[rCount] = 0.28 * s.pointerStrength
      rErr[rCount] = 0
      rCount++
    }

    s.lightCount = lightCount
    s.rippleCount = rCount
    s.tSec = tSec
  }

  // Low-memory 1px-per-cell Canvas for the background Bayer-dithered noise field.
  Canvas {
    id: fieldCanvas
    x: root.wordmarkX + root.startCol * root.cellSize
    y: root.wordmarkY + root.startRow * root.cellSize
    width: root.gridCols
    height: root.gridRows
    smooth: false
    antialiasing: false
    renderStrategy: Canvas.Cooperative
    transform: Scale {
      origin.x: 0
      origin.y: 0
      xScale: root.cellSize
      yScale: root.cellSize
    }

    onAvailableChanged: {
      if (available && root.active) {
        if (!root.cellFade) root.rebuildGrid()
        else root.requestRender(root.reduce ? 0 : (Date.now() - root.startTimeMs))
      }
    }

    onPaint: {
      if (!root.cellFade || root.gridCols < 1 || root.gridRows < 1) return
      let ctx = getContext("2d")
      if (!ctx) return

      root.updateSimulation(Date.now())
      let s = root.sim

      let cols = root.gridCols
      let rows = root.gridRows
      let tSec = s.tSec
      let lightCount = s.lightCount
      let rCount = s.rippleCount
      let introNorm = root.reduce ? 1.0 : Math.min(1.0, tSec / Model.INTRO_DURATION_SEC)

      let cssTable = root.fieldPalette.css
      let errRole = root.fieldPalette.errorRole

      ctx.fillStyle = cssTable[0]
      ctx.fillRect(0, 0, cols, rows)

      let vNoise = root.valueNoise
      let sLut = root.sinLut
      let sLutMask = Model.SIN_LUT_SIZE - 1
      let rBitmap = root.rippleBitmap
      let rSize = Model.RIPPLE_SIZE
      let rHalf = rSize * 0.5

      let lx = root.lightX
      let ly = root.lightY
      let ls = root.lightStrength
      let lr = root.lightReach
      let lrs = root.lightReachSq

      let rX = root.rplX
      let rY = root.rplY
      let rPx = root.rplCellPx
      let rAmp = root.rplAmp
      let rErr = root.rplError

      let fade = root.cellFade
      let thresh = root.cellThreshold
      let spPhase = root.cellSparklePhase
      let wmMask = root.cellWmMask
      let introD = root.cellIntroDelay
      let cxArr = root.cellCx
      let cyArr = root.cellCy
      let u1Arr = root.cellU1
      let u2Arr = root.cellU2
      let v1Arr = root.cellV1
      let v2Arr = root.cellV2
      let rowOut = root.rowPaletteRow

      let offX1 = tSec * 0.14
      let offY1 = -tSec * 0.055
      let offX2 = -tSec * 0.08
      let offY2 = tSec * 0.06
      let timePhase = Math.floor((tSec * 1.1 / (Math.PI * 2)) * Model.SIN_LUT_SIZE) & sLutMask
      let lastFill = cssTable[0]
      let showIntro = introNorm < 1.0

      // The value noise is sampled at (column term, row term): the column
      // terms are worked out once per frame, the row terms once per row.
      let nc01 = root.noiseC01, nc11 = root.noiseC11, nsx1 = root.noiseSx1
      let nc02 = root.noiseC02, nc12 = root.noiseC12, nsx2 = root.noiseSx2
      for (let ci = 0; ci < cols; ci++) {
        let x1 = u1Arr[ci] + offX1
        let ix1 = Math.floor(x1)
        let fx1 = x1 - ix1
        nc01[ci] = ix1 & 127
        nc11[ci] = (ix1 + 1) & 127
        nsx1[ci] = fx1 * fx1 * (3 - 2 * fx1)
        let x2 = u2Arr[ci] + offX2
        let ix2 = Math.floor(x2)
        let fx2 = x2 - ix2
        nc02[ci] = ix2 & 127
        nc12[ci] = (ix2 + 1) & 127
        nsx2[ci] = fx2 * fx2 * (3 - 2 * fx2)
      }

      // Per row, only the lights and ripples that reach it are looked at.
      let rowLights = root.rowLights
      let rowRipples = root.rowRipples
      let rowRippleBase = root.rowRippleBase

      for (let rowIdx = 0; rowIdx < rows; rowIdx++) {
        let cy = cyArr[rowIdx]
        let rowBase = rowIdx * cols

        let y1 = v1Arr[rowIdx] + offY1
        let iy1 = Math.floor(y1)
        let fy1 = y1 - iy1
        let sy1 = fy1 * fy1 * (3 - 2 * fy1)
        let r01 = (iy1 & 127) << 7
        let r11 = ((iy1 + 1) & 127) << 7
        let y2 = v2Arr[rowIdx] + offY2
        let iy2 = Math.floor(y2)
        let fy2 = y2 - iy2
        let sy2 = fy2 * fy2 * (3 - 2 * fy2)
        let r02 = (iy2 & 127) << 7
        let r12 = ((iy2 + 1) & 127) << 7

        let nLights = 0
        for (let li = 0; li < lightCount; li++) {
          let ldy = cy - ly[li]
          if (ldy * ldy < lrs[li]) rowLights[nLights++] = li
        }
        let nRipples = 0
        for (let rpi = 0; rpi < rCount; rpi++) {
          let ry = Math.floor((cy - rY[rpi]) / rPx[rpi] + rHalf)
          if (ry >= 0 && ry < rSize) {
            rowRipples[nRipples] = rpi
            rowRippleBase[nRipples] = ry * rSize
            nRipples++
          }
        }

        for (let colIdx = 0; colIdx < cols; colIdx++) {
          let idx = rowBase + colIdx
          if (wmMask[idx] === 1 || (showIntro && introNorm < introD[idx])) {
            rowOut[colIdx] = 0
            continue
          }

          let cx = cxArr[colIdx]
          let rippleBoost = 0
          let rippleIsErr = false
          for (let k = 0; k < nRipples; k++) {
            let rpi = rowRipples[k]
            let rx = Math.floor((cx - rX[rpi]) / rPx[rpi] + rHalf)
            if (rx >= 0 && rx < rSize && rBitmap[rowRippleBase[k] + rx] === 1 && rAmp[rpi] > rippleBoost) {
              rippleBoost = rAmp[rpi]
              rippleIsErr = rErr[rpi] === 1
            }
          }

          let lightBoost = 0
          for (let k = 0; k < nLights; k++) {
            let li = rowLights[k]
            let ldx = cx - lx[li]
            let ldy = cy - ly[li]
            let dSq = ldx * ldx + ldy * ldy
            if (dSq < lrs[li]) {
              let lf = 1 - Math.sqrt(dSq) / lr[li]
              let lstr = lf * lf * ls[li]
              if (lstr > lightBoost) lightBoost = lstr
            }
          }

          let cf = fade[idx]
          let h = 0
          if (cf > 0.002) {
            let c01 = nc01[colIdx], c11 = nc11[colIdx], sx1 = nsx1[colIdx]
            let a1 = vNoise[r01 + c01]
            let b1 = vNoise[r11 + c01]
            let n1 = (a1 + (vNoise[r01 + c11] - a1) * sx1) * (1 - sy1) + (b1 + (vNoise[r11 + c11] - b1) * sx1) * sy1
            let c02 = nc02[colIdx], c12 = nc12[colIdx], sx2 = nsx2[colIdx]
            let a2 = vNoise[r02 + c02]
            let b2 = vNoise[r12 + c02]
            let n2 = (a2 + (vNoise[r02 + c12] - a2) * sx2) * (1 - sy2) + (b2 + (vNoise[r12 + c12] - b2) * sx2) * sy2
            let nVal = 0.6 * n1 + 0.4 * n2
            let sparkle = sLut[(timePhase + spPhase[idx]) & sLutMask]
            h = cf * (0.3 + 0.52 * nVal * nVal + 0.18 * sparkle) * 0.62
          }

          h += lightBoost * 0.6 + rippleBoost * 1.15
          if (h <= thresh[idx]) {
            rowOut[colIdx] = 0
          } else if (rippleIsErr && rippleBoost > 0.2) {
            rowOut[colIdx] = errRole
          } else {
            let level = lightBoost > rippleBoost ? lightBoost : rippleBoost
            rowOut[colIdx] = level > 0.34 ? 3 : (level > 0.1 ? 2 : 1)
          }
        }

        let c = 0
        while (c < cols) {
          let palId = rowOut[c]
          if (palId === 0) {
            c++
            continue
          }
          let runEnd = c + 1
          while (runEnd < cols && rowOut[runEnd] === palId) runEnd++
          let css = cssTable[palId]
          if (css !== lastFill) {
            ctx.fillStyle = css
            lastFill = css
          }
          ctx.fillRect(c, rowIdx, runEnd - c, 1)
          c = runEnd
        }
      }

      root.hasPaintedOnce = true
    }
  }

  // Dedicated lightweight canvas for the animated wordmark (sub-cell etch + glow).
  Canvas {
    id: wordmarkCanvas
    visible: root.showWordmark
    x: root.wordmarkX
    y: root.wordmarkY
    width: Math.max(1, Math.round(root.wordmarkW))
    height: Math.max(1, Math.round(root.wordmarkH))
    smooth: false
    antialiasing: false
    renderStrategy: Canvas.Cooperative

    onAvailableChanged: {
      if (available && root.active && root.showWordmark) {
        wordmarkCanvas.requestPaint()
      }
    }

    onPaint: {
      if (!root.showWordmark || width < 2 || height < 2) return
      let ctx = getContext("2d")
      if (!ctx) return

      ctx.clearRect(0, 0, width, height)

      let s = root.sim
      let L = root.cellSize
      let pixels = root.wordmarkPixels
      let count = pixels.length
      let cssTable = root.fieldPalette.css
      let errRole = root.fieldPalette.errorRole
      let sLut = root.sinLut
      let sLutMask = Model.SIN_LUT_SIZE - 1

      let nowMs = Date.now()
      let reduce = root.reduce
      let tSec = reduce ? 0 : s.tSec

      // Etch animation progress: 0..1 during etch, then 0..1 settle fade (220ms).
      let etchElapsed = reduce ? 10 : Math.max(0, (nowMs - root.etchStartMs) / 1000)
      let etchProg = Math.min(1, etchElapsed / Model.ETCH_DURATION_SEC)
      let settleProg = etchElapsed > Model.ETCH_DURATION_SEC
        ? Math.min(1, (etchElapsed - Model.ETCH_DURATION_SEC) / Model.ETCH_SETTLE_SEC)
        : 0
      let etching = !reduce && settleProg < 1

      let mode = root.etchMode
      let wmW = Math.max(1, root.wmCols)
      let wmH = Math.max(1, root.wmRows)
      let fx = root.wordmarkX
      let fy = root.wordmarkY

      let lightCount = s.lightCount
      let rCount = s.rippleCount
      let lx = root.lightX
      let ly = root.lightY
      let ls = root.lightStrength
      let lr = root.lightReach
      let lrs = root.lightReachSq

      let rX = root.rplX
      let rY = root.rplY
      let rPx = root.rplCellPx
      let rAmp = root.rplAmp
      let rErr = root.rplError
      let rBitmap = root.rippleBitmap
      let rSize = Model.RIPPLE_SIZE
      let rHalf = rSize * 0.5

      let shimmerPhase = (tSec % Model.SHIMMER_PERIOD_SEC) / Model.SHIMMER_PERIOD_SEC
      let shimmerActive = !reduce && !etching && shimmerPhase < 0.24
      let shimmerPos = shimmerActive ? (shimmerPhase / 0.24) * 1.4 - 0.2 : -10

      let lineThick = Math.max(1, Math.round(L / 5))
      let lastFill = ""

      for (let i = 0; i < count; i++) {
        let pt = pixels[i]
        let col = pt.col
        let row = pt.row
        let px = col * L
        let py = row * L
        let x0 = Math.round(px)
        let y0 = Math.round(py)
        let cw = Math.round(px + L) - x0
        let ch = Math.round(py + L) - y0
        let cx = fx + px + L * 0.5
        let cy = fy + py + L * 0.5

        // Interactive pointer, orb, and ripple boost.
        let boost = 0
        let errHit = false
        for (let rpi = 0; rpi < rCount; rpi++) {
          let rx = Math.floor((cx - rX[rpi]) / rPx[rpi] + rHalf)
          let ry = Math.floor((cy - rY[rpi]) / rPx[rpi] + rHalf)
          if (rx >= 0 && ry >= 0 && rx < rSize && ry < rSize) {
            if (rBitmap[ry * rSize + rx] === 1 && rAmp[rpi] > boost) {
              boost = rAmp[rpi]
              errHit = rErr[rpi] === 1
            }
          }
        }
        for (let li = 0; li < lightCount; li++) {
          let ldx = cx - lx[li]
          let ldy = cy - ly[li]
          let dSq = ldx * ldx + ldy * ldy
          if (dSq < lrs[li]) {
            let lf = 1 - Math.sqrt(dSq) / lr[li]
            let lstr = lf * lf * ls[li]
            if (lstr > boost) boost = lstr
          }
        }

        if (shimmerActive) {
          let diag = (col / wmW) * 0.78 + (row / wmH) * 0.22
          let dShim = Math.abs(diag - shimmerPos)
          if (dShim < 0.14) {
            let sVal = (1 - dShim / 0.14) * 0.52
            if (sVal > boost) boost = sVal
          }
        }

        // Ongoing subtle living twinkle along wordmark crest/lit edge.
        if (!reduce && !etching && boost < 0.12) {
          let twIdx = (Math.floor(tSec * 22 + pt.hash * 256)) & sLutMask
          if (sLut[twIdx] > 0.965) boost = 0.16
        }

        let finalRole = (errHit && boost > 0.22) ? errRole : (boost > 0.45 ? 5 : (boost > 0.12 ? 4 : pt.role))

        if (!etching) {
          let baseCss = cssTable[finalRole]
          if (baseCss !== lastFill) {
            ctx.fillStyle = baseCss
            lastFill = baseCss
          }
          ctx.fillRect(x0, y0, cw, ch)
          continue
        }

        // Compute per-cell local progress in [0..1+] according to active etch mode.
        let cellTrigger = 0
        if (mode === "laseretch") {
          cellTrigger = (col / wmW) * 0.72 + (row / wmH) * 0.14 + pt.hash * 0.08
        } else if (mode === "beams") {
          let wave = 0.5 + 0.5 * Math.sin((row / wmH) * Math.PI * 2)
          cellTrigger = (col / wmW) * 0.55 + wave * 0.25 + pt.hash * 0.12
        } else if (mode === "decrypt") {
          cellTrigger = pt.hash * 0.65 + (col / wmW) * 0.2
        } else if (mode === "middleout") {
          cellTrigger = Math.abs(col / wmW - 0.5) * 1.45 + pt.hash * 0.18
        } else {
          cellTrigger = ((col / wmW) * 0.6 + (row / wmH) * 0.4) * 0.85 + pt.hash * 0.08
        }

        let localT = (etchProg - cellTrigger * 0.78) / 0.28
        if (localT <= 0) {
          if (mode === "decrypt" && etchProg > 0.05) {
            let dotSz = Math.max(1, Math.round(cw * 0.28))
            let dCss = cssTable[1]
            if (dCss !== lastFill) { ctx.fillStyle = dCss; lastFill = dCss }
            ctx.fillRect(x0 + Math.round((cw - dotSz) * 0.5), y0 + Math.round((ch - dotSz) * 0.5), dotSz, dotSz)
          }
          continue
        }

        if (localT >= 1.0) {
          let sRole = (localT < 1.35 && settleProg < 0.7) ? 5 : finalRole
          let sCss = cssTable[sRole]
          if (sCss !== lastFill) { ctx.fillStyle = sCss; lastFill = sCss }
          ctx.fillRect(x0, y0, cw, ch)
          continue
        }

        let headPhase = Math.max(0, Math.min(1, localT))
        let headRole = headPhase > 0.65 ? 5 : (headPhase > 0.3 ? 4 : 3)
        let hCss = cssTable[headRole]
        if (hCss !== lastFill) { ctx.fillStyle = hCss; lastFill = hCss }

        let glyphPick = Math.floor((pt.hash * 17 + etchProg * 23) * 10) % 5
        if (glyphPick === 0) {
          ctx.fillRect(x0, y0 + Math.round((ch - lineThick) * 0.5), cw, lineThick)
        } else if (glyphPick === 1) {
          ctx.fillRect(x0 + Math.round((cw - lineThick) * 0.5), y0, lineThick, ch)
        } else if (glyphPick === 2) {
          ctx.fillRect(x0, y0, cw, Math.max(1, Math.round(ch * 0.55)))
        } else {
          let wSide = Math.max(1, Math.round(cw * (0.35 + 0.55 * headPhase)))
          ctx.fillRect(x0 + Math.round((cw - wSide) * 0.5), y0 + Math.round((ch - wSide) * 0.5), wSide, wSide)
        }
      }
    }
  }

  FrameAnimation {
    id: animLoop
    running: root.active && !root.reduce
    onTriggered: {
      let now = Date.now()
      let interval = root.busy(now) ? Model.FRAME_INTERVAL_ACTIVE_MS : Model.FRAME_INTERVAL_IDLE_MS
      if (now - root.lastPaintMs < interval) return
      root.lastPaintMs = now
      root.requestRender(now - root.startTimeMs)
    }
  }
}
