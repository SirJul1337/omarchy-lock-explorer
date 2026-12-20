// From OMX-LockScreen-LFS (https://github.com/linuxfruitsaladai/OMX-LockScreen-LFS)
// Copyright (c) 2026 LinuxFruitSalad-HAZK. MIT licensed; see OMX-LockScreen-LFS.LICENSE.
import QtQuick
import Quickshell
import Quickshell.Io
import qs.Commons
import qs.Commons as Commons
import "PixelFieldModel.js" as Model

Item {
  id: root

  property bool active: true
  property bool showWordmark: true
  property bool omxShowWordmark: true
  readonly property bool effectiveShowWordmark: showWordmark && omxShowWordmark
  property string wordmarkText: "OMARCHY"
  property real minCellSize: 4
  property var overridePaletteSpec: null
  property string overrideEtchMode: ""
  property var quietRects: []
  property real wordmarkBottomY: Math.round(height * 0.42)

  readonly property string normalizedWordmarkText: Model.safeWordmarkText(wordmarkText)

  readonly property var valueNoise: Model.buildValueNoise(Model.VALUE_SEED)
  readonly property var hashNoise: Model.buildHashNoise(Model.HASH_SEED)
  readonly property var sinLut: Model.buildSinLut()
  readonly property var rippleBitmap: Model.buildRippleBitmap()

  property var wordmarkData: Model.buildWordmarkData(normalizedWordmarkText, hashNoise)
  readonly property int wmCols: wordmarkData ? wordmarkData.width : Model.WORDMARK_WIDTH
  readonly property int wmRows: wordmarkData ? wordmarkData.height : Model.WORDMARK_HEIGHT
  readonly property var wordmarkMask: wordmarkData ? wordmarkData.mask : Model.buildWordmarkMask()
  readonly property var wordmarkPixels: wordmarkData ? wordmarkData.pixels : Model.buildWordmarkPixels(hashNoise)

  // Exposed wordmark dimensions (matching omarchy.org: 88% width, max 896px).
  readonly property real computedWordmarkWidth: Math.max(
    1,
    Math.min(Model.WORDMARK_WIDTH_RATIO * (width - Model.WORDMARK_WIDTH_MARGIN), Model.WORDMARK_MAX_WIDTH)
  )
  readonly property real computedCellSize: Math.max(
    minCellSize,
    Math.min(18, computedWordmarkWidth / Math.max(1, wmCols))
  )
  readonly property real computedWordmarkActualWidth: computedCellSize * wmCols
  readonly property real computedWordmarkHeight: computedCellSize * wmRows

  readonly property string stateHome: Quickshell.env("HOME") + "/.local/state"
  readonly property string omxStatePath: stateHome + "/omarchy/omx-base/state.json"
  property string themeName: ""
  property var palette: Model.resolvePalette(
    themeName,
    Commons.Color.background,
    Commons.Color.accent,
    Commons.Color.foreground,
    Commons.Color.lock.borderError,
    overridePaletteSpec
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
  property var cellHashVal: null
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

  // Interactive pointer, dual wandering orbs, and fixed-size ripple pool.
  property real pointerX: -10000
  property real pointerY: -10000
  property real pointerTargetStrength: 0
  property real pointerStrength: 0

  property real orbX: -10000
  property real orbY: -10000
  property real orbStrength: 0
  property var orbCharging: null
  property double orbNextSpawnMs: Infinity

  property real orb2X: -10000
  property real orb2Y: -10000
  property real orb2Strength: 0

  property var activeHoldRipple: null
  property var ripples: []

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
    color: root.palette.bgCss
  }

  FileView {
    path: root.stateHome + "/omarchy/current/theme.name"
    watchChanges: true
    printErrors: false
    onLoaded: root.themeName = String(text() || "").trim()
    onFileChanged: reload()
    onLoadFailed: root.themeName = ""
  }

  FileView {
    id: omxStateFile
    path: root.omxStatePath
    watchChanges: true
    printErrors: false
    onLoaded: root.loadOmxState(text())
    onFileChanged: reload()
    onLoadFailed: root.clearOmxState()
  }

  function clearOmxState() {
    overridePaletteSpec = null
    omxShowWordmark = true
    wordmarkText = "OMARCHY"
    overrideEtchMode = ""
  }

  function loadOmxState(raw) {
    let txt = String(raw || "").trim()
    if (!txt) {
      clearOmxState()
      return
    }
    try {
      let parsed = JSON.parse(txt)
      if (!parsed || typeof parsed !== "object") {
        clearOmxState()
        return
      }
      let targets = parsed.targets
      if (targets && typeof targets === "object" && targets.lockscreen === false) {
        clearOmxState()
        return
      }
      let syncTogether = parsed.syncTogether !== false
      if (!syncTogether) {
        let targetSpecs = parsed.targetSpecs
        let ls = (targetSpecs && typeof targetSpecs === "object"
            && targetSpecs.lockscreen && typeof targetSpecs.lockscreen === "object")
          ? targetSpecs.lockscreen
          : null
        if (!ls) {
          clearOmxState()
          return
        }
        let lsPal = ls.paletteSpec
        overridePaletteSpec = (lsPal && typeof lsPal === "object"
            && (lsPal.lit || lsPal.accentHex || Array.isArray(lsPal.stops)))
          ? Model.buildPaletteObject(lsPal, Commons.Color.lock.borderError).spec
          : null
        omxShowWordmark = (ls.showWordmark !== undefined && ls.showWordmark !== null)
          ? !!ls.showWordmark
          : true
        wordmarkText = ls.wordmarkText ? Model.safeWordmarkText(ls.wordmarkText) : "OMARCHY"
        let lsEtch = String(ls.etchMode || "")
        overrideEtchMode = Model.ETCH_MODES.indexOf(lsEtch) !== -1 ? lsEtch : ""
        return
      }

      let live = parsed.liveOverrideSpec
      overridePaletteSpec = (live && typeof live === "object"
          && (live.lit || live.accentHex || Array.isArray(live.stops)))
        ? Model.buildPaletteObject(live, Commons.Color.lock.borderError).spec
        : null
      let wm = String(parsed.wordmarkOverride || "")
      omxShowWordmark = wm !== "off"
      let wmt = String(parsed.wordmarkTextOverride || "")
      wordmarkText = wmt ? Model.safeWordmarkText(wmt) : "OMARCHY"
      let em = String(parsed.preferredEtchMode || "")
      overrideEtchMode = Model.ETCH_MODES.indexOf(em) !== -1 ? em : ""
    } catch (e) {
      clearOmxState()
    }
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
    return effectiveShowWordmark
      && px >= wordmarkX && px < wordmarkX + wordmarkW
      && py >= wordmarkY && py < wordmarkY + wordmarkH
  }

  function requestRender(elapsedMs) {
    renderElapsedMs = elapsedMs
    if (fieldCanvas.available && root.cellFade && root.gridCols > 0 && root.gridRows > 0) {
      fieldCanvas.requestPaint()
    }
    if (root.effectiveShowWordmark && wordmarkCanvas.available && root.wordmarkW > 1 && root.wordmarkH > 1) {
      wordmarkCanvas.requestPaint()
    }
  }

  function refreshPalette() {
    root.palette = Model.resolvePalette(
      root.themeName,
      Commons.Color.background,
      Commons.Color.accent,
      Commons.Color.foreground,
      Commons.Color.lock.borderError,
      root.overridePaletteSpec
    )
    if (hasPaintedOnce) requestRender(Style.reduceMotion ? 0 : (Date.now() - startTimeMs))
  }

  onThemeNameChanged: refreshPalette()
  onOverridePaletteSpecChanged: refreshPalette()
  onOverrideEtchModeChanged: {
    if (overrideEtchMode && Model.ETCH_MODES.indexOf(overrideEtchMode) !== -1) {
      triggerEtch(overrideEtchMode)
    }
  }
  onNormalizedWordmarkTextChanged: {
    wordmarkData = Model.buildWordmarkData(normalizedWordmarkText, hashNoise)
    rebuildGrid()
    if (effectiveShowWordmark && wordmarkCanvas.available) {
      wordmarkCanvas.requestPaint()
    }
  }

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
    let wmColsNow = Math.max(1, root.wmCols || Model.WORDMARK_WIDTH)
    let wmRowsNow = Math.max(1, root.wmRows || Model.WORDMARK_HEIGHT)
    let wmWidth = L * wmColsNow
    let wmHeight = L * wmRowsNow
    let fx = (width - wmWidth) / 2
    let fy = root.effectiveShowWordmark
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
    let hashVals = new Float32Array(total)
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
    let showWm = root.effectiveShowWordmark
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
        hashVals[idx] = hv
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
    root.cellHashVal = hashVals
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

    if (root.active) {
      requestRender(Style.reduceMotion ? 0 : (Date.now() - startTimeMs))
    }
  }

  onWidthChanged: rebuildGrid()
  onHeightChanged: rebuildGrid()
  onQuietRectsChanged: rebuildGrid()
  onWordmarkBottomYChanged: rebuildGrid()
  onEffectiveShowWordmarkChanged: rebuildGrid()
  onActiveChanged: {
    if (active) {
      let now = Date.now()
      startTimeMs = now
      etchStartMs = now
      lastAutoEtchMs = now
      if (overrideEtchMode && Model.ETCH_MODES.indexOf(overrideEtchMode) !== -1) {
        etchModeIndex = Model.ETCH_MODES.indexOf(overrideEtchMode)
      }
      etchMode = Model.ETCH_MODES[etchModeIndex]
      lastPaintMs = 0
      orbNextSpawnMs = Infinity
      orbCharging = null
      ripples = []
      activeHoldRipple = null
      if (!cellFade) rebuildGrid()
      else requestRender(0)
    }
  }

  function pointerMoved(px, py) {
    pointerX = px
    pointerY = py
    pointerTargetStrength = pointerQuietStrength(px, py)
    if (Style.reduceMotion && active) requestRender(0)
  }

  function pointerPressed(px, py) {
    pointerX = px
    pointerY = py
    if (hitTestWordmark(px, py)) {
      if (!Style.reduceMotion) triggerEtch()
      return
    }
    if (Style.reduceMotion) return
    pointerTargetStrength = 0
    activeHoldRipple = { x: px, y: py, startMs: Date.now() }
  }

  function pointerReleased(px, py) {
    if (!activeHoldRipple) return
    let nowMs = Date.now()
    let charge = Math.min((nowMs - activeHoldRipple.startMs) / 1000 / Model.RIPPLE_CHARGE_DURATION, 1)
    spawnRipple(activeHoldRipple.x, activeHoldRipple.y, charge, nowMs, false)
    activeHoldRipple = null
    pointerTargetStrength = pointerQuietStrength(px, py)
  }

  function pointerExited() {
    pointerTargetStrength = 0
    activeHoldRipple = null
  }

  function pulsePrompt(px, py, isError) {
    if (!active || Style.reduceMotion) return
    let nowMs = Date.now()
    spawnRipple(px, py, isError ? 0.95 : 0.2, nowMs, !!isError)
  }

  function spawnRipple(x, y, charge, nowMs, isError, opts) {
    let o = opts || {}
    let fromSize = (o.fromSize !== undefined ? o.fromSize : (Model.RIPPLE_FROM_BASE + Model.RIPPLE_FROM_CHARGE * charge))
    let next = ripples.slice(-11)
    next.push({
      x: x,
      y: y,
      bornMs: nowMs,
      from: fromSize,
      to: (o.to !== undefined ? o.to : ((fromSize + (isError ? 3.5 : 1.0) + 3.2 * charge) * (0.92 + Math.random() * 0.16))),
      life: (o.life !== undefined ? o.life : ((isError ? 0.85 : (0.55 + 0.55 * charge)) * (0.92 + Math.random() * 0.16))),
      err: !!isError
    })
    ripples = next
  }

  function triggerReveal() {
    if (!active || Style.reduceMotion) return
    let nowMs = Date.now()
    // Restart etch so the wordmark visibly "re-reveals" as part of the effect.
    triggerEtch(overrideEtchMode || "")
    startTimeMs = nowMs
    lastAutoEtchMs = nowMs
    // Center burst + a couple of soft side rings for a richer reveal.
    let cx = width * 0.5
    let cy = Math.max(height * 0.35, wordmarkBottomY - computedWordmarkHeight * 0.35)
    spawnRipple(cx, cy, 0.45, nowMs, false, { fromSize: 0.2, to: 7.5, life: 1.2 })
    spawnRipple(cx - computedWordmarkWidth * 0.18, cy, 0.18, nowMs + 40, false, { fromSize: 0.3, to: 4.8, life: 0.9 })
    spawnRipple(cx + computedWordmarkWidth * 0.18, cy, 0.18, nowMs + 80, false, { fromSize: 0.3, to: 4.8, life: 0.9 })
  }

  function pulseTyping(px, py) {
    if (!active || Style.reduceMotion) return
    let nowMs = Date.now()
    // A tighter, brighter follow-up ring so typing feels responsive.
    spawnRipple(px + (Math.random() - 0.5) * 18, py + (Math.random() - 0.5) * 6, 0.28, nowMs, false,
      { fromSize: 0.25, to: 2.4 + Math.random() * 0.8, life: 0.42 })
  }

  function burstShockwave(px, py) {
    if (!active || Style.reduceMotion) return
    let nowMs = Date.now()
    // Strong error ripples + a forced error-tinted etch replay.
    spawnRipple(px, py, 1.0, nowMs, true, { fromSize: 0.35, to: 8.5, life: 1.0 })
    spawnRipple(px, py, 0.7, nowMs + 70, true, { fromSize: 0.8, to: 6.2, life: 0.85 })
    spawnRipple(px, py, 0.35, nowMs + 140, true, { fromSize: 1.4, to: 4.6, life: 0.7 })
    triggerEtch("decrypt")
  }

  // Updates shared lights + active ripples once per tick before Canvas paints.
  function updateSimulation(nowMs) {
    let reduce = Style.reduceMotion
    let tSec = reduce ? 0 : root.renderElapsedMs / 1000
    let L = root.cellSize

    if (!reduce && root.effectiveShowWordmark && (nowMs - root.lastAutoEtchMs) >= 16000) {
      root.triggerEtch(root.overrideEtchMode || "")
    }

    let orbTarget = 0
    let orb2Target = 0
    if (!reduce) {
      let rx1 = 0.44 * (1 + 0.1 * Math.sin(tSec * 0.11))
      let ry1 = 0.38 * (1 + 0.1 * Math.sin(tSec * 0.09 + 2))
      root.orbX = root.width * (0.5 + rx1 * Math.sin(tSec * 0.65))
      root.orbY = root.height * (0.48 + ry1 * Math.sin(tSec * 0.39 + 1.1))
      orbTarget = root.pointerQuietStrength(root.orbX, root.orbY) * Model.ORB_BASE_STRENGTH

      let rx2 = 0.42 * (1 + 0.08 * Math.cos(tSec * 0.13))
      let ry2 = 0.36 * (1 + 0.08 * Math.sin(tSec * 0.07 + 0.6))
      root.orb2X = root.width * (0.5 - rx2 * Math.sin(tSec * 0.47 + 2.4))
      root.orb2Y = root.height * (0.52 - ry2 * Math.cos(tSec * 0.31 + 0.7))
      orb2Target = root.pointerQuietStrength(root.orb2X, root.orb2Y) * Model.ORB_SECOND_STRENGTH

      if (root.orbNextSpawnMs === Infinity) {
        root.orbNextSpawnMs = nowMs + Model.randInRange(Model.ORB_WAIT_MIN, Model.ORB_WAIT_MAX) * 1000
      }
      if (!root.orbCharging && nowMs >= root.orbNextSpawnMs) {
        root.orbCharging = {
          x: root.orbX,
          y: root.orbY,
          startMs: nowMs,
          charge: Model.randInRange(Model.ORB_CHARGE_MIN, Model.ORB_CHARGE_MAX)
        }
      }
      if (root.orbCharging) {
        root.orbCharging.x = root.orbX
        root.orbCharging.y = root.orbY
        orbTarget *= Model.ORB_RIPPLE_STRENGTH
        let chargeProg = Math.min((nowMs - root.orbCharging.startMs) / 1000 / Model.RIPPLE_CHARGE_DURATION, 1)
        if (chargeProg >= root.orbCharging.charge) {
          root.spawnRipple(root.orbCharging.x, root.orbCharging.y, root.orbCharging.charge, nowMs, false)
          root.orbCharging = null
          root.orbNextSpawnMs = nowMs + Model.randInRange(Model.ORB_COOLDOWN_MIN, Model.ORB_COOLDOWN_MAX) * 1000
        }
      }
    }

    root.orbStrength += (orbTarget - root.orbStrength) * 0.08
    root.orb2Strength += (orb2Target - root.orb2Strength) * 0.06
    root.pointerStrength += (root.pointerTargetStrength - root.pointerStrength) * 0.3

    let lightCount = 0
    let lx = root.lightX
    let ly = root.lightY
    let ls = root.lightStrength
    let lr = root.lightReach
    let lrs = root.lightReachSq

    if (root.pointerStrength > 0.01) {
      let pReach = Model.ORB_REACH_CELLS * L * (0.45 + 0.55 * root.pointerStrength)
      lx[lightCount] = root.pointerX
      ly[lightCount] = root.pointerY
      ls[lightCount] = root.pointerStrength
      lr[lightCount] = pReach
      lrs[lightCount] = pReach * pReach
      lightCount++
    }
    if (root.orbStrength > 0.01) {
      let o1Reach = Model.ORB_REACH_CELLS * L * (0.45 + 0.55 * root.orbStrength)
      lx[lightCount] = root.orbX
      ly[lightCount] = root.orbY
      ls[lightCount] = root.orbStrength
      lr[lightCount] = o1Reach
      lrs[lightCount] = o1Reach * o1Reach
      lightCount++
    }
    if (root.orb2Strength > 0.01) {
      let o2Reach = Model.ORB_REACH_CELLS * L * (0.45 + 0.55 * root.orb2Strength)
      lx[lightCount] = root.orb2X
      ly[lightCount] = root.orb2Y
      ls[lightCount] = root.orb2Strength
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

    if (root.ripples.length > 0) {
      let anyExpired = false
      for (let ri = 0; ri < root.ripples.length; ri++) {
        let rp = root.ripples[ri]
        let ageSec = (nowMs - rp.bornMs) / 1000
        if (ageSec < rp.life) {
          if (rCount < 8) {
            let p = ageSec / rp.life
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
        let kept = []
        for (let ki = 0; ki < root.ripples.length; ki++) {
          if ((nowMs - root.ripples[ki].bornMs) / 1000 < root.ripples[ki].life) kept.push(root.ripples[ki])
        }
        root.ripples = kept
      }
    }
    if (root.activeHoldRipple && rCount < 8) {
      let holdCharge = Math.min((nowMs - root.activeHoldRipple.startMs) / 1000 / Model.RIPPLE_CHARGE_DURATION, 1)
      rX[rCount] = root.activeHoldRipple.x
      rY[rCount] = root.activeHoldRipple.y
      rPx[rCount] = L * (Model.RIPPLE_FROM_BASE + Model.RIPPLE_FROM_CHARGE * holdCharge)
      rAmp[rCount] = 0.9
      rErr[rCount] = 0
      rCount++
    }
    if (root.orbCharging && rCount < 8) {
      let orbCharge = Math.min((nowMs - root.orbCharging.startMs) / 1000 / Model.RIPPLE_CHARGE_DURATION, 1)
      rX[rCount] = root.orbCharging.x
      rY[rCount] = root.orbCharging.y
      rPx[rCount] = L * (Model.RIPPLE_FROM_BASE + Model.RIPPLE_FROM_CHARGE * orbCharge)
      rAmp[rCount] = 0.9
      rErr[rCount] = 0
      rCount++
    }
    // Pointer glow follows the cursor live; give it a subtle pulsing halo so the
    // "glow" reads even when the cursor is still (the field already reacts).
    if (root.pointerStrength > 0.02 && rCount < 8 && !reduce) {
      let pulse = 0.72 + 0.28 * Math.sin(tSec * 3.2)
      rX[rCount] = root.pointerX
      rY[rCount] = root.pointerY
      rPx[rCount] = L * (0.8 + 0.9 * root.pointerStrength) * pulse
      rAmp[rCount] = 0.28 * root.pointerStrength
      rErr[rCount] = 0
      rCount++
    }

    return { lightCount: lightCount, rCount: rCount, tSec: tSec, reduce: reduce }
  }

  property int frameLightCount: 0
  property int frameRippleCount: 0
  property real frameTSec: 0
  property bool frameReduce: false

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
        else root.requestRender(Style.reduceMotion ? 0 : (Date.now() - root.startTimeMs))
      }
    }

    onPaint: {
      if (!root.cellFade || root.gridCols < 1 || root.gridRows < 1) return
      let ctx = getContext("2d")
      if (!ctx) return

      let sim = root.updateSimulation(Date.now())
      root.frameLightCount = sim.lightCount
      root.frameRippleCount = sim.rCount
      root.frameTSec = sim.tSec
      root.frameReduce = sim.reduce

      let cols = root.gridCols
      let rows = root.gridRows
      let tSec = sim.tSec
      let lightCount = sim.lightCount
      let rCount = sim.rCount
      let introNorm = sim.reduce ? 1.0 : Math.min(1.0, tSec / Model.INTRO_DURATION_SEC)

      let cssTable = root.palette.css
      let nStops = root.palette.colorCount || 5
      let errRole = root.palette.errorRole || (nStops + 1)
      let harm = (root.palette.spec && root.palette.spec.harmony) || "classic"
      let multiColor = nStops !== 5 || Model.isMultiStopHarmony(harm)
      let maxStopIdx = nStops - 1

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
      let hVals = root.cellHashVal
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

      for (let rowIdx = 0; rowIdx < rows; rowIdx++) {
        let cy = cyArr[rowIdx]
        let v1 = v1Arr[rowIdx] + offY1
        let v2 = v2Arr[rowIdx] + offY2
        let rowBase = rowIdx * cols

        for (let colIdx = 0; colIdx < cols; colIdx++) {
          let idx = rowBase + colIdx
          if (wmMask[idx] === 1 || (showIntro && introNorm < introD[idx])) {
            rowOut[colIdx] = 0
            continue
          }

          let cx = cxArr[colIdx]
          let rippleBoost = 0
          let rippleIsErr = false
          if (rCount > 0) {
            for (let rpi = 0; rpi < rCount; rpi++) {
              let rx = Math.floor((cx - rX[rpi]) / rPx[rpi] + rHalf)
              let ry = Math.floor((cy - rY[rpi]) / rPx[rpi] + rHalf)
              if (rx >= 0 && ry >= 0 && rx < rSize && ry < rSize) {
                if (rBitmap[ry * rSize + rx] === 1 && rAmp[rpi] > rippleBoost) {
                  rippleBoost = rAmp[rpi]
                  rippleIsErr = rErr[rpi] === 1
                }
              }
            }
          }

          let lightBoost = 0
          for (let li = 0; li < lightCount; li++) {
            let ldx = cx - lx[li]
            let ldy = cy - ly[li]
            let dSq = ldx * ldx + ldy * ldy
            if (dSq < lrs[li]) {
              let ld = Math.sqrt(dSq)
              let lf = 1 - ld / lr[li]
              let lstr = lf * lf * ls[li]
              if (lstr > lightBoost) lightBoost = lstr
            }
          }

          let cf = fade[idx]
          let h = 0
          let nVal = 0.5
          if (cf > 0.002) {
            nVal = 0.6 * Model.sampleValueNoise(vNoise, u1Arr[colIdx] + offX1, v1)
                 + 0.4 * Model.sampleValueNoise(vNoise, u2Arr[colIdx] + offX2, v2)
            let sparkle = sLut[(timePhase + spPhase[idx]) & sLutMask]
            h = cf * (0.3 + 0.52 * nVal * nVal + 0.18 * sparkle) * 0.62
          }

          h += lightBoost * 0.6 + rippleBoost * 1.15
          if (h <= thresh[idx]) {
            rowOut[colIdx] = 0
          } else if (rippleIsErr && rippleBoost > 0.2) {
            rowOut[colIdx] = errRole
          } else if (!multiColor) {
            let level = lightBoost > rippleBoost ? lightBoost : rippleBoost
            rowOut[colIdx] = level > 0.34 ? 3 : (level > 0.1 ? 2 : 1)
          } else {
            let levelM = lightBoost > rippleBoost ? lightBoost : rippleBoost
            let vNorm = Math.min(1, Math.max(0, 0.55 * nVal + 0.45 * hVals[idx]))
            let uStop = levelM > 0.05 ? Math.min(1, vNorm * 0.45 + 0.2 + levelM * 1.1) : vNorm
            rowOut[colIdx] = 1 + Math.round(uStop * maxStopIdx)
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
          let css = cssTable[palId] || cssTable[1]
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
    visible: root.effectiveShowWordmark
    x: root.wordmarkX
    y: root.wordmarkY
    width: Math.max(1, Math.round(root.wordmarkW))
    height: Math.max(1, Math.round(root.wordmarkH))
    smooth: false
    antialiasing: false
    renderStrategy: Canvas.Cooperative

    onAvailableChanged: {
      if (available && root.active && root.effectiveShowWordmark) {
        wordmarkCanvas.requestPaint()
      }
    }

    onPaint: {
      if (!root.effectiveShowWordmark || width < 2 || height < 2) return
      let ctx = getContext("2d")
      if (!ctx) return

      ctx.clearRect(0, 0, width, height)

      let L = root.cellSize
      let pixels = root.wordmarkPixels
      let count = pixels.length
      let cssTable = root.palette.css
      let nStops = root.palette.colorCount || 5
      let errRole = root.palette.errorRole || (nStops + 1)
      let harm = (root.palette.spec && root.palette.spec.harmony) || "classic"
      let multiColor = nStops !== 5 || Model.isMultiStopHarmony(harm)
      let maxStopIdx = nStops - 1
      let sLut = root.sinLut
      let sLutMask = Model.SIN_LUT_SIZE - 1

      let nowMs = Date.now()
      let reduce = root.frameReduce || Style.reduceMotion
      let tSec = reduce ? 0 : root.frameTSec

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

      let lightCount = root.frameLightCount
      let rCount = root.frameRippleCount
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
        if (rCount > 0) {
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
        }
        for (let li = 0; li < lightCount; li++) {
          let ldx = cx - lx[li]
          let ldy = cy - ly[li]
          let dSq = ldx * ldx + ldy * ldy
          if (dSq < lrs[li]) {
            let ld = Math.sqrt(dSq)
            let lf = 1 - ld / lr[li]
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

        let finalRole
        if (errHit && boost > 0.22) {
          finalRole = errRole
        } else if (!multiColor) {
          finalRole = boost > 0.45 ? 5 : (boost > 0.12 ? 4 : pt.role)
        } else {
          let baseU = Math.min(1, Math.max(0, pt.colNorm * 0.62 + pt.rowNorm * 0.38))
          let boostedU = (harm === "mixture" || harm === "prism" || harm === "spectrum")
            ? ((baseU + boost * 0.32) % 1.0)
            : Math.min(1, baseU + boost * 0.45)
          finalRole = 1 + Math.round(boostedU * maxStopIdx)
        }

        if (!etching) {
          let baseCss = cssTable[finalRole] || cssTable[1]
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

        if (localT >= 1.0 && settleProg >= 0) {
          let sRole = (localT < 1.35 && settleProg < 0.7) ? (multiColor ? nStops : 5) : finalRole
          let sCss = cssTable[sRole] || cssTable[1]
          if (sCss !== lastFill) { ctx.fillStyle = sCss; lastFill = sCss }
          ctx.fillRect(x0, y0, cw, ch)
          continue
        }

        let headPhase = Math.max(0, Math.min(1, localT))
        let headRole = !multiColor
          ? (headPhase > 0.65 ? 5 : (headPhase > 0.3 ? 4 : 3))
          : (1 + Math.round(Math.min(1, 0.45 + headPhase * 0.55) * maxStopIdx))
        let hCss = cssTable[headRole] || cssTable[1]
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
    running: root.active && !Style.reduceMotion
    onTriggered: {
      let now = Date.now()
      let etching = (now - root.etchStartMs) < ((Model.ETCH_DURATION_SEC + Model.ETCH_SETTLE_SEC) * 1000 + 80)
      let busy = etching || root.ripples.length > 0 || root.activeHoldRipple !== null
              || root.pointerTargetStrength > 0.01 || (now - root.startTimeMs) < 750
      let interval = busy ? Model.FRAME_INTERVAL_ACTIVE_MS : Model.FRAME_INTERVAL_IDLE_MS
      if (now - root.lastPaintMs < interval) return
      root.lastPaintMs = now
      root.requestRender(now - root.startTimeMs)
    }
  }
}
