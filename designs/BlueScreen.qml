import QtQuick
import qs.Commons
import qs.Commons as Commons

// The blue screen everyone has met at least once, except that here the only
// thing wrong is that the screen is locked. The percentage climbs as you type,
// and a wrong password is the next stop code.
DesignBase {
  id: lock
  inputItem: field.input
  shakeOnFail: true

  // A blue screen is blue in every theme. Set this to Commons.Color.background for one
  // that follows yours.
  property color screenColor: "#0a5cad"
  property color ink: "#ffffff"

  readonly property real unit: Math.max(8, Math.min(width / 1920, height / 1080) * 16)
  readonly property real pad: Math.round(Math.min(width, height) * 0.11)

  // How far along it claims to be. It stops short of done: only PAM finishes it.
  property int percent: 0
  readonly property string stopCode: authenticatingPassword ? "CHECKING_PASSWORD"
    : (errorState || failedAttempts > 0 ? "WRONG_PASSWORD_" + failedAttempts : "SCREEN_LOCKED_BY_OWNER")

  Rectangle { anchors.fill: parent; color: lock.screenColor }

  MouseArea {
    anchors.fill: parent
    hoverEnabled: true
    onClicked: { lock.wakeRequested(); lock.forcePasswordFocus() }
    onPositionChanged: lock.wakeRequested()
  }

  Typing {
    lock: lock
    onTyped: lock.percent = Math.min(99, lock.percent + 4 + Math.floor(Math.random() * 12))
    onDeleted: lock.percent = Math.max(0, lock.percent - 7)
    onCleared: lock.percent = 0
  }

  component Line: Text {
    width: parent.width
    wrapMode: Text.WordWrap
    textFormat: Text.PlainText
    color: lock.ink
    font.family: Style.font.family
    font.pixelSize: Math.round(lock.unit * 1.7)
    lineHeight: 1.25
  }

  Column {
    id: message
    x: lock.pad
    width: Math.min(lock.width - lock.pad * 2, lock.unit * 72)
    anchors.verticalCenter: parent.verticalCenter
    anchors.verticalCenterOffset: -Math.round(lock.height * 0.03)
    spacing: Math.round(lock.unit * 1.6)
    opacity: lock.snapshotMode ? 0 : 1

    Line {
      text: lock.errorState ? ":((" : ":("
      font.pixelSize: Math.round(lock.unit * 9)
      lineHeight: 1
    }
    Line { text: "This computer ran into a lock screen and needs your password. Nothing is lost, everything is where you left it." }
    Line { text: lock.percent + "% complete" }

    PasswordField {
      id: field
      lock: lock
      width: Math.min(parent.width, 420)
      height: 54
      radius: 0
      showLockGlyph: false
      color: Qt.rgba(0, 0, 0, 0.22)
      textColor: lock.ink
      mutedColor: Qt.rgba(1, 1, 1, 0.7)
      accentColor: lock.ink
      errorColor: "#ffd0d0"
      placeholder: lock.tr("Enter password")
    }

    Line {
      text: "Stop code: " + lock.stopCode
      font.pixelSize: Math.round(lock.unit * 1.15)
    }
    Line {
      text: lock.failedAttempts > 0
        ? lock.tr(lock.failedAttempts === 1 ? "1 failed attempt" : "%1 failed attempts").arg(lock.failedAttempts)
        : (lock.fingerprintConfigured ? lock.fingerprintHint(lock.tr("Touch the sensor or press Enter")) : lock.tr("Press Enter to unlock"))
      font.pixelSize: Math.round(lock.unit * 1.15)
    }
  }

  Text {
    x: lock.pad
    anchors.bottom: parent.bottom
    anchors.bottomMargin: Math.round(lock.pad * 0.5)
    opacity: lock.snapshotMode ? 0 : 0.8
    text: lock.clock("HH:mm") + "  ·  " + lock.date("dddd, d MMMM")
    textFormat: Text.PlainText
    color: lock.ink
    font.family: Style.font.family
    font.pixelSize: Math.round(lock.unit * 1.3)
  }
}
