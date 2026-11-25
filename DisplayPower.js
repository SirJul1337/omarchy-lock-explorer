// Opt-in workaround for HDMI drivers that fail after locked display sleep.
function keepDisplaysOn(config, pluginId, screens) {
  var entries = config && Array.isArray(config.plugins) ? config.plugins : []
  var enabled = false
  for (var i = 0; i < entries.length; i++) {
    var entry = entries[i]
    if (entry && entry.id === pluginId && entry.keepDisplaysOnWithHdmi === true) enabled = true
  }
  if (!enabled) return false
  for (var j = 0; screens && j < screens.length; j++) {
    var screen = screens[j]
    if (screen && /^HDMI-A-[0-9]+$/.test(String(screen.name || ""))) return true
  }
  return false
}

// Names of the outputs `hyprctl monitors -j` reports as enabled but powered
// off. Read after a wake, a name here is a panel the wake did not bring back.
function darkOutputs(text) {
  var monitors
  try {
    monitors = JSON.parse(String(text || ""))
  } catch (e) {
    return []
  }
  if (!Array.isArray(monitors)) return []
  var dark = []
  for (var i = 0; i < monitors.length; i++) {
    var monitor = monitors[i]
    if (!monitor || monitor.disabled === true || monitor.dpmsStatus !== false) continue
    var name = String(monitor.name || "")
    if (/^[A-Za-z0-9_.-]{1,64}$/.test(name)) dark.push(name)
  }
  return dark
}

if (typeof module !== "undefined") module.exports = { keepDisplaysOn: keepDisplaysOn, darkOutputs: darkOutputs }
