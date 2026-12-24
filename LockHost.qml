import QtQuick
import Quickshell.Io
import "designs"
import "Designs.js" as Designs

Item {
  id: host

  property string designId: Designs.DEFAULT_ID
  property int revision: 0
  // Service.userDesigns, the scanned ~/.config/omarchy/lock-designs.
  property var userDesigns: []
  property bool fadeIn: false

  property string backgroundPath: ""
  property int backgroundVersion: 0
  property string avatarPath: ""
  property int avatarVersion: 0
  property bool fingerprintConfigured: false
  property bool faceConfigured: false
  property bool faceAuthenticating: false
  property bool fido2Configured: false
  property bool fido2Active: false
  property bool fido2Authenticating: false
  property bool fido2NeedsPin: false
  property string fido2Status: ""
  property string fingerprintStatus: ""
  property bool fingerprintStatusIsError: false
  property bool authenticatingPassword: false
  property string failureMessage: ""
  property int failedAttempts: 0
  property bool inputEnabled: true
  property bool inputBlocked: false
  property string keyboardLayout: ""
  property int keyboardLayoutCount: 1
  property bool batteryLow: false
  property int batteryPercent: -1
  property string ownerMessage: ""
  signal layoutSwitchRequested()
  property bool capsLock: false
  signal capsProbeRequested()
  property bool powerActions: false
  property bool mediaControls: false
  signal powerActionRequested(string action)
  property bool loadBackground: true
  property string passwordText: ""
  property string videoPath: ""
  property bool videoPlaying: true
  // False while the display is blanked. Designs stop animating then: the
  // panel is off, and a laptop should not spend its battery on a picture
  // nobody can see.
  property bool screenAwake: true
  // True once a lit lock has gone untouched for a while (see `omarchy-shell
  // lock setAnimationPause`): the design holds still, the field keeps working.
  // Only the lock surface sets it; previews never pause.
  property bool animationsPaused: false
  property bool unlockPlayback: false
  property real clipSpeed: 1
  // 12-hour clocks with AM/PM, see `omarchy-shell lock setClockFormat`.
  property bool twelveHour: false
  // The wallpaper setting: a blur that replaces the design's (-1 keeps it)
  // and a shift on the design's own dim. Wallpaper reads both off the design.
  property real wallpaperBlur: -1
  property real wallpaperDim: 0
  // Size (see `omarchy-shell lock setSize`): the design is laid out on a
  // screen this many times smaller and drawn back up to fill this one, so
  // every text, field and picture in it grows and it still fits.
  property real uiScale: 1
  // Reduce motion (see `omarchy-shell lock setReduceMotion`): the design runs
  // as always underneath, keyboard and all, but what is shown is a still frame
  // of it, taken once it has settled and again whenever something it says
  // changes -- a typed character, a failed attempt, the minute on the clock.
  property bool holdStill: false
  // The design's language, see Strings.js.
  property string language: "en"
  // The account's full name, see DesignBase.displayName.
  property string fullName: ""
  // What the password field shows beside the text.
  property bool showLayoutBadge: true
  property bool showCapsBadge: true
  property bool allowPasswordToggle: true
  property bool showAuthIcons: true
  // Pixel size of that frame; the explorer's small previews ask for less.
  property size stillTextureSize: Qt.size(0, 0)
  property bool stillReady: false

  signal submitPassword(string password)
  signal passwordTextEdited(string password)
  signal clearFailureRequested()
  signal wakeRequested()
  signal faceRequested()
  signal fido2Requested()
  signal passwordRequested()
  signal submitFido2Pin(string pin)
  signal unlockFinished()

  readonly property var design: {
    var r = revision
    return Designs.resolve(designId, userDesigns)
  }
  readonly property bool isUserDesign: design && design.path ? true : false
  readonly property string userLocalPath: isUserDesign ? decodeURIComponent(String(design.path).replace(/^file:\/\//, "")) : ""
  // A design copied from a theme and not chosen yet: its code is not run,
  // here or in any preview. Classic stands in, with a note saying why.
  readonly property bool untrusted: isUserDesign && (design.untrusted === true || markedFile)
  // The open file starts with the theme mark (rebuildUser).
  property bool markedFile: false
  onUntrustedChanged: if (untrusted) { if (!markedFile) rebuildUser() } else if (isUserDesign && !userItem) { designFallback = false; userFile.reload() }
  property Item userItem: null
  readonly property Item item: userItem !== null ? userItem : loader.item
  readonly property bool ready: item !== null
  property string loadError: ""
  // A broken design must never leave a locked screen without a password
  // field: a failed user design or built-in falls back to Classic through the
  // Loader, and if even that fails the emergency field at the bottom of this
  // file still takes the password.
  property bool designFallback: false

  opacity: fadeIn ? 0 : 1
  Behavior on opacity { NumberAnimation { duration: 400; easing.type: Easing.OutCubic } }
  Component.onCompleted: if (fadeIn) opacity = 1

  function forcePasswordFocus() {
    if (item && typeof item.forcePasswordFocus === "function") { item.forcePasswordFocus(); return }
    if (!ready) emergencyInput.forceActiveFocus()
  }

  // A design reclaims the field's focus the moment it loses it, but a claim
  // made while the lock window itself is inactive (going into and out of
  // suspend) may not take, and nothing tried again once the window was active:
  // the screen came back ignoring the keyboard until something was clicked.
  // Claim it again whenever the window becomes active. Previews pass
  // inputEnabled: false, so this never pulls focus away from the explorer.
  readonly property bool windowActive: Window.active
  onWindowActiveChanged: if (windowActive && inputEnabled) Qt.callLater(forcePasswordFocus)
  // The window stays active through a blank and a resume, so the claim above
  // never fires there. The end of the wake grace is the other moment the
  // field comes back to life: claim it then as well (#85).
  onInputBlockedChanged: if (!inputBlocked && inputEnabled) Qt.callLater(forcePasswordFocus)
  // The field is disabled while PAM checks a password and drops focus; reclaim
  // it on the active lock surface as soon as the check finishes.
  onAuthenticatingPasswordChanged: if (!authenticatingPassword && inputEnabled && windowActive) Qt.callLater(forcePasswordFocus)

  onDesignIdChanged: designFallback = false

  function attach(it) {
    it.backgroundPath = Qt.binding(function() { return host.backgroundPath })
    it.backgroundVersion = Qt.binding(function() { return host.backgroundVersion })
    it.avatarPath = Qt.binding(function() { return host.avatarPath })
    it.avatarVersion = Qt.binding(function() { return host.avatarVersion })
    it.fingerprintConfigured = Qt.binding(function() { return host.fingerprintConfigured })
    it.faceConfigured = Qt.binding(function() { return host.faceConfigured })
    if (it.faceAuthenticating !== undefined) it.faceAuthenticating = Qt.binding(function() { return host.faceAuthenticating })
    if (it.holdStill !== undefined) it.holdStill = Qt.binding(function() { return host.holdStill })
    it.fido2Configured = Qt.binding(function() { return host.fido2Configured })
    it.fido2Active = Qt.binding(function() { return host.fido2Active })
    it.fido2Authenticating = Qt.binding(function() { return host.fido2Authenticating })
    it.fido2NeedsPin = Qt.binding(function() { return host.fido2NeedsPin })
    it.fido2Status = Qt.binding(function() { return host.fido2Status })
    if (it.fingerprintStatus !== undefined) it.fingerprintStatus = Qt.binding(function() { return host.fingerprintStatus })
    if (it.fingerprintStatusIsError !== undefined) it.fingerprintStatusIsError = Qt.binding(function() { return host.fingerprintStatusIsError })
    it.authenticatingPassword = Qt.binding(function() { return host.authenticatingPassword })
    it.failureMessage = Qt.binding(function() { return host.failureMessage })
    it.failedAttempts = Qt.binding(function() { return host.failedAttempts })
    it.inputEnabled = Qt.binding(function() { return host.inputEnabled })
    if (it.inputBlocked !== undefined) it.inputBlocked = Qt.binding(function() { return host.inputBlocked })
    if (it.keyboardLayout !== undefined) it.keyboardLayout = Qt.binding(function() { return host.keyboardLayout })
    if (it.keyboardLayoutCount !== undefined) it.keyboardLayoutCount = Qt.binding(function() { return host.keyboardLayoutCount })
    if (it.batteryLow !== undefined) it.batteryLow = Qt.binding(function() { return host.batteryLow })
    if (it.batteryPercent !== undefined) it.batteryPercent = Qt.binding(function() { return host.batteryPercent })
    if (it.ownerMessage !== undefined) it.ownerMessage = Qt.binding(function() { return host.ownerMessage })
    if (it.capsLock !== undefined) it.capsLock = Qt.binding(function() { return host.capsLock })
    if (it.powerActions !== undefined) it.powerActions = Qt.binding(function() { return host.powerActions })
    if (it.mediaControls !== undefined) it.mediaControls = Qt.binding(function() { return host.mediaControls })
    it.loadBackground = Qt.binding(function() { return host.loadBackground })
    it.passwordText = Qt.binding(function() { return host.passwordText })
    if (it.videoPath !== undefined) it.videoPath = Qt.binding(function() { return host.videoPath })
    if (it.videoPlaying !== undefined) it.videoPlaying = Qt.binding(function() { return host.videoPlaying })
    if (it.screenAwake !== undefined) it.screenAwake = Qt.binding(function() { return host.screenAwake })
    if (it.animationsPaused !== undefined) it.animationsPaused = Qt.binding(function() { return host.animationsPaused })
    if (it.unlockPlayback !== undefined) it.unlockPlayback = Qt.binding(function() { return host.unlockPlayback })
    if (it.clipSpeed !== undefined) it.clipSpeed = Qt.binding(function() { return host.clipSpeed })
    if (it.twelveHour !== undefined) it.twelveHour = Qt.binding(function() { return host.twelveHour })
    if (it.wallpaperBlur !== undefined) it.wallpaperBlur = Qt.binding(function() { return host.wallpaperBlur })
    if (it.wallpaperDim !== undefined) it.wallpaperDim = Qt.binding(function() { return host.wallpaperDim })
    if (it.language !== undefined) it.language = Qt.binding(function() { return host.language })
    if (it.fullName !== undefined) it.fullName = Qt.binding(function() { return host.fullName })
    if (it.showLayoutBadge !== undefined) it.showLayoutBadge = Qt.binding(function() { return host.showLayoutBadge })
    if (it.showCapsBadge !== undefined) it.showCapsBadge = Qt.binding(function() { return host.showCapsBadge })
    if (it.allowPasswordToggle !== undefined) it.allowPasswordToggle = Qt.binding(function() { return host.allowPasswordToggle })
    if (it.showAuthIcons !== undefined) it.showAuthIcons = Qt.binding(function() { return host.showAuthIcons })
  }

  Item {
    id: stage
    width: host.width / host.uiScale
    height: host.height / host.uiScale
    scale: host.uiScale
    transformOrigin: Item.TopLeft

  // Built-in designs come through the Loader; it also carries the Classic
  // fallback when the selected design (user or built-in) failed to load.
  Loader {
    id: loader
    anchors.fill: parent
    source: {
      if (host.designFallback) return Qt.resolvedUrl("designs/Classic.qml")
      if (host.design && !host.isUserDesign) return Qt.resolvedUrl("designs/" + host.design.file)
      return ""
    }
    onLoaded: {
      host.attach(item)
      if (host.inputEnabled && host.windowActive) Qt.callLater(host.forcePasswordFocus)
    }
    onStatusChanged: {
      if (status === Loader.Error) {
        host.loadError = sourceComponent ? sourceComponent.errorString() : "failed to load"
        console.warn("lock-explorer: failed to load design", host.designId, host.loadError)
        // One step down, never a loop: Classic failing too leaves the
        // emergency field.
        if (!host.designFallback) host.designFallback = true
      } else if (status === Loader.Ready && !host.designFallback) {
        host.loadError = ""
      }
    }
  }

  // User designs are compiled from their file contents so edits and new files
  // are picked up without a shell restart.
  Item {
    id: userContainer
    anchors.fill: parent
  }
  }

  ShaderEffectSource {
    id: stillFrame
    anchors.fill: parent
    sourceItem: stage
    live: false
    hideSource: host.holdStill && host.stillReady
    visible: host.holdStill && host.stillReady
    textureSize: host.stillTextureSize.width > 0 ? host.stillTextureSize
                 : Qt.size(Math.ceil(host.width * Screen.devicePixelRatio), Math.ceil(host.height * Screen.devicePixelRatio))
  }

  // A design animates in, and many animate what changed (dots popping in, a
  // shake on a wrong password): the first frame waits for that, and each
  // change is taken twice, once straight after and once when it has settled.
  // The ttfx designs draw their logo for a few seconds more, so the first
  // frame is taken again once that is done.
  function restill() {
    stillReady = false
    if (holdStill) { settleTimer.restart(); finishedTimer.restart() }
  }
  function regrab() {
    if (!holdStill || !stillReady) return
    quickGrab.restart()
    lateGrab.restart()
  }
  onHoldStillChanged: restill()
  onItemChanged: restill()
  onUiScaleChanged: regrab()
  Timer { id: settleTimer; interval: 2500; onTriggered: { stillFrame.scheduleUpdate(); host.stillReady = true } }
  Timer { id: finishedTimer; interval: 7000; onTriggered: if (host.holdStill) stillFrame.scheduleUpdate() }
  Timer { id: quickGrab; interval: 120; onTriggered: stillFrame.scheduleUpdate() }
  Timer { id: lateGrab; interval: 700; onTriggered: stillFrame.scheduleUpdate() }
  Timer {
    property int minute: -1
    running: host.holdStill
    repeat: true
    interval: 1000
    onTriggered: {
      var m = new Date().getMinutes()
      if (m !== minute) { minute = m; host.regrab() }
    }
  }
  Connections {
    target: host
    function onPasswordTextChanged() { host.regrab() }
    function onFailureMessageChanged() { host.regrab() }
    function onFailedAttemptsChanged() { host.regrab() }
    function onBatteryLowChanged() { host.regrab() }
    function onBatteryPercentChanged() { host.regrab() }
    function onOwnerMessageChanged() { host.regrab() }
    function onAuthenticatingPasswordChanged() { host.regrab() }
    function onFaceAuthenticatingChanged() { host.regrab() }
    function onFingerprintStatusChanged() { host.regrab() }
    function onFido2StatusChanged() { host.regrab() }
    function onFido2ActiveChanged() { host.regrab() }
    function onCapsLockChanged() { host.regrab() }
    function onKeyboardLayoutChanged() { host.regrab() }
    function onInputBlockedChanged() { host.regrab() }
    function onTwelveHourChanged() { host.regrab() }
    function onWallpaperBlurChanged() { host.regrab() }
    function onWallpaperDimChanged() { host.regrab() }
    function onBackgroundVersionChanged() { host.restill() }
    function onAvatarVersionChanged() { host.regrab() }
    function onLanguageChanged() { host.regrab() }
    function onShowLayoutBadgeChanged() { host.regrab() }
    function onShowCapsBadgeChanged() { host.regrab() }
    function onAllowPasswordToggleChanged() { host.regrab() }
    function onShowAuthIconsChanged() { host.regrab() }
  }

  // A design file of the user's own: read as a plain file (a link to one is
  // fine), at most 1 MiB.
  CappedFile {
    id: userFile
    path: host.userLocalPath
    allowLinks: true
    maxBytes: 1048576
    onLoaded: host.rebuildUser()
    onLoadFailed: { host.loadError = "Cannot read " + host.userLocalPath }
  }

  onRevisionChanged: if (isUserDesign && userLocalPath.length > 0) userFile.reload()

  function rebuildUser() {
    if (userItem) { userItem.destroy(); userItem = null }
    if (!isUserDesign) return
    // The list's flag, not markedFile: the text below is what clears that.
    if (design.untrusted === true) { loadError = ""; designFallback = true; return }
    try {
      // Checked on the text itself too, so a list that lost the flag still
      // cannot run a design copied from a theme that was never chosen.
      var source = userFile.text()
      if (source.split("\n", 1)[0].replace(/\r$/, "") === Designs.THEME_MARK) {
        loadError = ""
        designFallback = true
        markedFile = true
        return
      }
      var obj = Qt.createQmlObject(source, userContainer, design.path)
      obj.anchors.fill = userContainer
      attach(obj)
      userItem = obj
      markedFile = false
      loadError = ""
      designFallback = false
      if (inputEnabled) Qt.callLater(forcePasswordFocus)
    } catch (e) {
      var msg = String(e)
      if (e.qmlErrors && e.qmlErrors.length) {
        msg = e.qmlErrors.map(function(err) { return err.fileName.split("/").pop() + ":" + err.lineNumber + ": " + err.message }).join("\n")
      }
      loadError = msg
      designFallback = true
      console.warn("lock-explorer: failed to load design", designId, msg)
    }
  }

  onIsUserDesignChanged: if (!isUserDesign && userItem) { userItem.destroy(); userItem = null }
  onUserLocalPathChanged: markedFile = false

  Connections {
    target: host.item
    ignoreUnknownSignals: true
    function onSubmitPassword(password) { host.submitPassword(password) }
    function onPasswordTextEdited(password) { host.passwordTextEdited(password) }
    function onClearFailureRequested() { host.clearFailureRequested() }
    function onWakeRequested() { host.wakeRequested() }
    function onUnlockFinished() { host.unlockFinished() }
    function onFaceRequested() { host.faceRequested() }
    function onFido2Requested() { host.fido2Requested() }
    function onPasswordRequested() { host.passwordRequested() }
    function onSubmitFido2Pin(pin) { host.submitFido2Pin(pin) }
    function onPowerActionRequested(action) { host.powerActionRequested(action) }
    function onCapsProbeRequested() { host.capsProbeRequested() }
    function onLayoutSwitchRequested() { host.layoutSwitchRequested() }
    function onStillRequested() { if (host.holdStill) { stillFrame.scheduleUpdate(); host.stillReady = true } }
  }

  // Says why Classic is showing in place of a design copied from a theme.
  Rectangle {
    visible: host.untrusted && host.ready
    z: 10
    anchors.horizontalCenter: parent.horizontalCenter
    anchors.top: parent.top
    anchors.topMargin: Math.round(parent.height * 0.06)
    width: untrustedNote.implicitWidth + 32
    height: untrustedNote.implicitHeight + 16
    radius: 4
    color: Qt.rgba(0, 0, 0, 0.7)
    Text {
      id: untrustedNote
      anchors.centerIn: parent
      text: host.item && typeof host.item.tr === "function" ? host.item.tr("From your theme. Its code runs once you choose it.") : "From your theme. Its code runs once you choose it."
      textFormat: Text.PlainText
      color: "white"
      font.pixelSize: Math.max(12, Math.round(host.height * 0.022))
    }
  }

  // Last line of defense: if nothing rendered at all — the design AND the
  // Classic fallback both failed — this bare field with no dependencies
  // outside QtQuick still takes the password, so a locked screen can always
  // be unlocked.
  Rectangle {
    visible: !host.ready
    anchors.fill: parent
    color: "#16181c"
    onVisibleChanged: if (visible && host.inputEnabled) emergencyInput.forceActiveFocus()

    Column {
      anchors.centerIn: parent
      spacing: 16
      width: 420

      Text {
        width: parent.width
        horizontalAlignment: Text.AlignHCenter
        text: "The lock screen design failed to load"
        color: "#dddddd"
        font.pixelSize: 18
      }

      Rectangle {
        width: parent.width
        height: 52
        radius: 8
        color: "#24272c"
        border.width: 1
        border.color: host.failureMessage.length > 0 ? "#c96a6a" : "#565b63"

        TypedInput {
          id: emergencyInput
          anchors.fill: parent
          anchors.margins: 14
          verticalAlignment: TextInput.AlignVCenter
          echoMode: TextInput.Password
          passwordField: true
          passwordCharacter: "●"
          color: "#eeeeee"
          font.pixelSize: 18
          enabled: host.inputEnabled && !host.authenticatingPassword
          typing: !host.inputBlocked
          Keys.onPressed: host.wakeRequested()
          onTextChanged: host.passwordTextEdited(text)
          onAccepted: host.submitPassword(text)
        }
      }

      Text {
        width: parent.width
        horizontalAlignment: Text.AlignHCenter
        wrapMode: Text.Wrap
        text: host.failureMessage.length > 0 ? host.failureMessage
          : (host.authenticatingPassword ? "Checking…"
          : "Type your password and press Enter" + (host.loadError.length > 0 ? "\n\n" + host.loadError : ""))
        textFormat: Text.PlainText
        color: host.failureMessage.length > 0 ? "#c96a6a" : "#8a9099"
        font.pixelSize: 12
      }
    }

    Connections {
      target: host
      function onPasswordTextChanged() {
        if (emergencyInput.text !== host.passwordText) emergencyInput.text = host.passwordText
      }
    }
  }
}
