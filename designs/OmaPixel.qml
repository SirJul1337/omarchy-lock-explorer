// Adapted from OMX-LockScreen-LFS LockView.qml (https://github.com/linuxfruitsaladai/OMX-LockScreen-LFS)
// Copyright (c) 2026 LinuxFruitSalad-HAZK. MIT licensed; see OMX-LockScreen-LFS.LICENSE.
import QtQuick
import qs.Commons
import qs.Commons as Commons

DesignBase {
  id: lock
  inputItem: field.input

  // Matches omarchy.org hero: wordmark centered, field stacked below it.
  readonly property real heroGap: Math.round(field.height * 0.72)
  readonly property real heroWordmarkBottomY: Math.min(
    Math.round((height + pixelField.computedWordmarkHeight) / 2),
    height - heroGap - field.height - 36
  )

  Rectangle { anchors.fill: parent; color: pixelField.palette ? pixelField.palette.bgCss : Commons.Color.background }

  PixelField {
    id: pixelField
    anchors.fill: parent
    active: lock.animating
    wordmarkBottomY: heroWordmarkBottomY
    quietRects: [{ x: field.x, y: field.y, w: field.width, h: field.height }]
  }

  MouseArea {
    id: backdropMouse
    property bool hoverWordmark: false
    anchors.fill: parent
    hoverEnabled: true
    cursorShape: hoverWordmark ? Qt.PointingHandCursor : Qt.ArrowCursor
    onPressed: function(mouse) {
      lock.wakeRequested()
      lock.forcePasswordFocus()
      pixelField.pointerPressed(mouse.x, mouse.y)
    }
    onReleased: function(mouse) {
      pixelField.pointerReleased(mouse.x, mouse.y)
    }
    onPositionChanged: function(mouse) {
      lock.wakeRequested()
      hoverWordmark = pixelField.hitTestWordmark(mouse.x, mouse.y)
      pixelField.pointerMoved(mouse.x, mouse.y)
    }
    onExited: {
      hoverWordmark = false
      pixelField.pointerExited()
    }
    onCanceled: {
      hoverWordmark = false
      pixelField.pointerExited()
    }
  }

  PasswordField {
    id: field
    lock: lock
    width: 381
    height: 67
    anchors.horizontalCenter: parent.horizontalCenter
    y: pixelField.effectiveShowWordmark
      ? (heroWordmarkBottomY + heroGap)
      : Math.round((parent.height - height) / 2)
    radius: Style.cornerRadius
    outlineThickness: 3
    showLockGlyph: false
    shakeOnFail: true
    placeholder: lock.tr("Enter Password")
    fontScale: 1.125
    opacity: lock.loadBackground ? 1 : 0
    scale: lock.loadBackground ? 1 : 0.96
    Behavior on opacity { NumberAnimation { duration: Style.duration(220); easing.type: Easing.OutCubic } }
    Behavior on scale { NumberAnimation { duration: Style.duration(220); easing.type: Easing.Bezier; easing.bezierCurve: Style.easeOut } }
  }

  // Typing flash overlay around the field (subtle accent glow).
  Rectangle {
    id: typeFlashRect
    anchors.centerIn: field
    width: field.width + 10
    height: field.height + 10
    radius: field.radius + 4
    color: "transparent"
    border.width: 2
    border.color: Commons.Color.lock.borderActive
    opacity: 0
    z: 10
    visible: opacity > 0.01
    SequentialAnimation {
      id: typeFlashAnim
      running: false
      NumberAnimation { target: typeFlashRect; property: "opacity"; from: 0.0; to: 0.35; duration: 60; easing.type: Easing.OutQuad }
      NumberAnimation { target: typeFlashRect; property: "opacity"; from: 0.35; to: 0.0; duration: 260; easing.type: Easing.OutCubic }
    }
  }

  function fieldCenterX() { return field.x + field.width * 0.5 }
  function fieldCenterY() { return field.y + field.height * 0.5 }
  function pulseAtField(strong) {
    pixelField.pulsePrompt(fieldCenterX(), fieldCenterY(), !!strong)
  }
  function typingPulse() {
    pixelField.pulsePrompt(fieldCenterX(), fieldCenterY(), false)
    pixelField.pulseTyping(fieldCenterX(), fieldCenterY())
    typeFlashAnim.restart()
  }

  // Reveal on appear.
  Component.onCompleted: {
    Qt.callLater(function() {
      pixelField.triggerReveal()
      pulseAtField(false)
    })
  }
  onAnimatingChanged: if (animating) pixelField.triggerReveal()

  // Typing pulses: fire on actual text growth.
  property int lastPasswordLen: 0
  property string lastFailureSeen: ""
  Connections {
    target: lock
    function onPasswordTextChanged() {
      var len = (lock.passwordText || "").length
      if (len > lock.lastPasswordLen) {
        // A small staggered pulse feels more alive than a single ring.
        typingPulse()
      }
      lock.lastPasswordLen = len
      if (len === 0) lock.lastPasswordLen = 0
    }
    function onFailureMessageChanged() {
      var msg = lock.failureMessage || ""
      if (msg.length > 0 && msg !== lock.lastFailureSeen) {
        lock.lastFailureSeen = msg
        pixelField.burstShockwave(fieldCenterX(), fieldCenterY())
      }
      if (msg.length === 0) lock.lastFailureSeen = ""
    }
  }
}
