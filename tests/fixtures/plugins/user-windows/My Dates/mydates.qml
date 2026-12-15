// A user's plugin written for the light version's tests (items L10q14 and L10q15 of docs/LEVE.md): the texts of dates as QML's
// JavaScript writes them (toString, a date put in a text, toDateString, toTimeString, toUTCString, Date() called as a
// function), in the script and in the window's bindings, also of a date kept in a ListModel for a later run, a date
// given to a control's text by the script and to an element's text. Apply writes what the script read as two staff texts at the selection's start.
import QtQuick 2.15
import QtQuick.Controls 2.15
import QtQuick.Layouts 1.15
import MuseScore 3.0

MuseScore {
    id: plugin
    title: "My Dates"
    description: "Writes the texts of its dates as a staff text."
    version: "1.0"
    categoryCode: "composing-arranging-tools"
    pluginType: "dialog"
    width: 360
    height: 600

    property string seen: ""
    property string later: ""
    property string info: ""
    property string typed: ""

    ListModel {
        id: stamps
    }

    ColumnLayout {
        anchors.fill: parent
        anchors.margins: 10
        spacing: 4

        Label {
            id: made
            text: "Made: " + new Date(2026, 11, 5, 9, 30, 7)
        }
        Label {
            id: summer
            text: "" + new Date(1990, 0, 15, 12, 0, 0)
        }
        Label {
            id: keptLabel
            text: stamps.count ? "Kept: " + stamps.get(0).when : "Kept: none"
        }
        Label {
            id: direct
            text: stamps.count ? stamps.get(0).when : ""
        }

        Button {
            text: "Run"
            onClicked: {
                var d = new Date(2026, 11, 15, 9, 30, 0)
                var e = new Date(2026, 11, 5, 23, 4, 5)
                var s = new Date(1990, 0, 15, 12, 0, 0)
                var y = new Date(2026, 0, 1, 0, 0, 0)
                y.setFullYear(5)
                // (before the year 1 in UTC, Qt takes the offset of a year from 1970 to 1996 with the same calendar, and
                // not the browser's local mean time: -0200 in a January like 1996's in São Paulo; item L10q15)
                var z = new Date(Date.UTC(2026, 0, 1, 12, 0, 0))
                z.setUTCFullYear(0)
                var n = new Date(Date.UTC(2026, 0, 1, 12, 0, 0))
                n.setUTCFullYear(-44)
                var big = new Date(2026, 0, 1, 0, 0, 0)
                big.setFullYear(12345)
                var bad = new Date(NaN)
                var u = new Date(Date.UTC(2026, 11, 15, 12, 30))
                typed = d
                seen = [String(d), "" + d, d.toString(), `${d}`, d + 1, [d, e].join("/"), d.toDateString(), d.toTimeString(), d.toUTCString(), d.toGMTString(),
                        String(e), String(s), String(y), z.toUTCString(), n.toUTCString(), String(big), String(bad), bad.toDateString(), bad.toTimeString(), bad.toUTCString(), String(u),
                        typeof Date(), /^[A-Z][a-z]{2} [A-Z][a-z]{2} \d{1,2} \d\d:\d\d:\d\d \d{4} GMT[+-]\d{4}$/.test(Date()), Object.prototype.toString.call(d),
                        JSON.stringify(d), typed, Date.prototype.toString.call(e)].join(";")
                var old = new Date(2026, 0, 15, 12, 0, 0)
                old.setFullYear(-4)
                var edge = new Date(2026, 11, 31, 23, 0, 0)
                edge.setFullYear(0)
                info = [s.toUTCString(), y.toDateString(), z.toDateString(), n.toDateString(), u.toTimeString(), e.toDateString(),
                        String(z), String(n), String(old), old.getTime(), old.getHours(), old.getTimezoneOffset(), String(edge), edge.getTime(),
                        String(new Date("0000-06-01T12:00:00")), new Date(-4, 6, 15, 12).getTime(), y.getTimezoneOffset()].join(";")
                stamps.append({ when: d, title: "A" })
            }
        }

        Button {
            text: "Later"
            onClicked: {
                var w = stamps.get(0).when
                later = [String(w), "" + w, w.toDateString(), keptLabel.text, direct.text, made.text, summer.text].join(";")
                summer.text = w
            }
        }

        Button {
            text: "Apply"
            onClicked: {
                curScore.startCmd()
                var cursor = curScore.newCursor()
                cursor.rewind(Cursor.SELECTION_START)
                var t = newElement(Element.STAFF_TEXT)
                t.text = seen + " | " + later + " | " + info + " | " + summer.text
                cursor.add(t)
                var t2 = newElement(Element.STAFF_TEXT)
                t2.text = new Date(2026, 11, 15, 9, 30, 0)
                cursor.next()
                cursor.add(t2)
                curScore.endCmd()
                quit()
            }
        }
    }
}
