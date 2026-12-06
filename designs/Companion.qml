import QtQuick
import qs.Commons
import qs.Commons as Commons

// Shown on monitors that are not the input monitor. Still takes keyboard
// input so typing works wherever focus lands.
DesignBase {
  id: lock
  inputItem: input
  shakeOnFail: true

  Wallpaper { anchors.fill: parent; lock: lock; blur: 1.0; dim: 0.45 }

  MouseArea {
    anchors.fill: parent
    hoverEnabled: true
    onClicked: { lock.wakeRequested(); lock.forcePasswordFocus() }
    onPositionChanged: lock.wakeRequested()
  }

  LockInput {
    id: input
    lock: lock
    width: 1; height: 1
    opacity: 0
  }

  Column {
    anchors.centerIn: parent
    spacing: 10

    Row {
      anchors.horizontalCenter: parent.horizontalCenter
      spacing: 2
      Text {
        id: hourText
        text: lock.clock("HH")
        textFormat: Text.PlainText
        color: Commons.Color.lock.text
        font.family: Style.font.family
        font.pixelSize: Math.round(Style.font.baseSize * 9)
        font.weight: Font.DemiBold
        font.letterSpacing: -2
      }
      Text {
        text: ":"
        textFormat: Text.PlainText
        color: Commons.Color.lock.borderActive
        font.family: Style.font.family
        font.pixelSize: Math.round(Style.font.baseSize * 9)
        font.weight: Font.DemiBold
      }
      Text {
        text: lock.clock("mm")
        textFormat: Text.PlainText
        color: Commons.Color.lock.text
        font.family: Style.font.family
        font.pixelSize: Math.round(Style.font.baseSize * 9)
        font.weight: Font.DemiBold
        font.letterSpacing: -2
      }
      Text {
        visible: lock.meridiem.length > 0
        anchors.baseline: hourText.baseline
        leftPadding: 10
        text: lock.meridiem
        textFormat: Text.PlainText
        color: Commons.Color.lock.borderActive
        font.family: Style.font.family
        font.pixelSize: Math.round(Style.font.baseSize * 2.4)
        font.weight: Font.DemiBold
        font.letterSpacing: 1
      }
    }

    Rectangle {
      anchors.horizontalCenter: parent.horizontalCenter
      width: 48
      height: 2
      radius: 1
      color: lock.withAlpha(Commons.Color.lock.borderActive, 0.8)
    }

    Text {
      anchors.horizontalCenter: parent.horizontalCenter
      text: lock.date("dddd, d MMMM")
      textFormat: Text.PlainText
      color: lock.withAlpha(Commons.Color.lock.text, 0.8)
      font.family: Style.font.family
      font.pixelSize: Style.font.display
    }

    Item { width: 1; height: 14 }

    Row {
      anchors.horizontalCenter: parent.horizontalCenter
      spacing: 8
      Text {
        anchors.verticalCenter: parent.verticalCenter
        text: lock.errorState ? lock.failureMessage
          : (lock.authenticatingPassword ? lock.tr("Checking…")
          : (lock.passwordText.length > 0 ? (lock.passwordVisible ? lock.passwordText : "●".repeat(Math.min(lock.passwordText.length, 24))) : "󰌾"))
        textFormat: Text.PlainText
        color: lock.errorState ? Commons.Color.lock.textError
          : (lock.passwordText.length > 0
            ? lock.withAlpha(Commons.Color.lock.text, lock.passwordVisible ? 0.92 : 0.75)
            : lock.withAlpha(Commons.Color.lock.borderActive, 0.85))
        font.family: Style.font.family
        font.pixelSize: Style.font.heading
        font.letterSpacing: lock.passwordVisible ? 1 : 4
      }
      EyeButton { lock: lock; anchors.verticalCenter: parent.verticalCenter; visible: lock.passwordText.length > 0 && lock.showPasswordToggle }
    }
  }
}
