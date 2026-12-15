// A user's plugin written for the light version's tests (item L10q17 of docs/LEVE.md): dates given to the properties of the
// root object and of an item of the window (var, string and date; also an invalid date, and dates in an object and in a
// list), read in the same run and in the next ones, in the script, in the window's bindings, in a handler of a property's
// change and in a delegate. Apply writes what the script read as a staff text at the selection's start.
import QtQuick 2.15
import QtQuick.Controls 2.15
import QtQuick.Layouts 1.15
import MuseScore 3.0

MuseScore {
    id: plugin
    title: "My Root Dates"
    description: "Keeps dates in its properties."
    version: "1.0"
    categoryCode: "composing-arranging-tools"
    pluginType: "dialog"
    width: 420
    height: 640

    property var made: new Date(2020, 0, 2, 3, 4, 5)
    property date madeDay: new Date(2021, 1, 3, 4, 5, 6)
    property date isoDay: "2026-12-15"
    property string madeText: new Date(2022, 2, 4, 5, 6, 7)
    property var when: "none"
    property var bad
    property var box: ({})
    property var list: []
    property var picked
    property string label: "none"
    property string badLabel: "none"
    property string count: ""
    property date day
    property date badDay: new Date(2021, 1, 3)
    property date textDay
    property date lateDay
    property var copy
    property var gone: new Date(2008, 1, 1)
    property var odd: 1
    property int whole
    property int cut: 1
    property real amount
    property bool flag
    property string changes: ""

    property string seen: ""
    property string later: ""
    property string last: ""

    onWhenChanged: changes += "when " + kind(when) + ","
    onLabelChanged: changes += "label " + kind(label) + ","
    onDayChanged: changes += "day " + kind(day) + ","

    function kind(v) {
        if (v === undefined || v === null)
            return String(v)
        return typeof v + (v instanceof Date ? " Date " + v.getTime() : "") + " " + v
    }
    function tried(f) {
        try {
            return kind(f())
        } catch (e) {
            return "error " + e
        }
    }
    function told(labels) {
        var all = [kind(made), kind(madeDay), kind(isoDay), kind(madeText), kind(when), kind(bad), kind(box.at), kind(box.deep && box.deep[1].at), JSON.stringify(box),
                kind(list.length), kind(list[0]), kind(list[1]), kind(list[2]), kind(picked), kind(label), kind(label.length), kind(badLabel), kind(count),
                kind(day), kind(badDay), kind(textDay), kind(lateDay), kind(copy), kind(gone), kind(odd), kind(whole), kind(cut), kind(amount), kind(flag), kind(plugin.when), kind(plugin.label), kind(plugin["day"]),
                kind(holder.stamp), kind(holder.mark), kind(holder.at), kind(holder.bag), kind(holder.bag && holder.bag.at), kind(holder.follow)]
        // (what the bindings give, read in the next run)
        if (labels)
            all.push(kind(holder.mirror), whenLabel.text, directLabel.text, dayLabel.text, yearLabel.text, holderLabel.text)
        return all.join(";")
    }

    ColumnLayout {
        anchors.fill: parent
        anchors.margins: 10
        spacing: 4

        Item {
            id: holder
            property var stamp
            property string mark: "none"
            property date at
            property var bag
            property var follow: plugin.when
            property string mirror: plugin.when
            Layout.preferredHeight: 2
        }
        Label {
            id: whenLabel
            text: "When: " + when
        }
        Label {
            id: directLabel
            text: when
        }
        Label {
            id: dayLabel
            text: "Day: " + day
        }
        Label {
            id: yearLabel
            text: list.length ? "Year: " + list[0].getFullYear() + " " + box.at.toDateString() : "Year: none"
        }
        Label {
            id: holderLabel
            text: "Holder: " + holder.stamp + ", " + holder.mark
        }

        Repeater {
            model: list
            Button {
                text: "Pick " + modelData
                onClicked: picked = modelData
            }
        }

        Button {
            text: "Run"
            onClicked: {
                var d = new Date(2026, 11, 15, 9, 30, 0, 123)
                when = d
                bad = new Date(NaN)
                label = d
                badLabel = new Date(NaN)
                count = 12.5
                day = d
                badDay = new Date(NaN)
                textDay = "2026-12-15T09:30:00"
                copy = day
                // (what changes in a date read from a property changes the property's, and not what changes in the date given)
                lateDay = new Date(2026, 5, 6, 7, 8, 9)
                lateDay.setFullYear(1999)
                var w = made
                w.setFullYear(1985)
                holder.follow = null
                var g = new Date(2030, 1, 1)
                holder.follow = g
                g.setFullYear(1970)
                box = { at: d, name: "A", deep: [1, { at: new Date(2025, 1, 2) }] }
                list = [new Date(2024, 1, 29, 12), "x", new Date(NaN)]
                holder.stamp = d
                holder.mark = d
                holder.at = d
                holder.bag = { at: new Date(2031, 1, 1) }
                gone = undefined
                odd = NaN
                cut = 7.9
                seen = told(false)
            }
        }

        Button {
            text: "Later"
            onClicked: {
                later = told(true)
                made.setFullYear(2001)
                box.deep[1].at.setFullYear(2002)
                box.deep.push(new Date(2003, 3, 3))
                holder.bag.at.setFullYear(2004)
                holder.at.setFullYear(2005)
                odd = -Infinity
                copy = tried(function () { day = "not a date"; return day }) + "/" + tried(function () { day = 86400000; return day }) + "/"
                     + tried(function () { day = undefined; return day }) + "/" + tried(function () { day = null; return day }) + "/"
                     + tried(function () { label = undefined; return label }) + "/" + tried(function () { label = null; return label }) + "/"
                     + tried(function () { label = { a: 1 }; return label }) + "/" + tried(function () { label = true; return label }) + "/"
                     + tried(function () { badLabel = 1.5; return badLabel }) + "/" + tried(function () { holder.mark = undefined; return holder.mark }) + "/"
                     + tried(function () { holder.at = "2027-01-02T03:04:05Z"; return holder.at })
                day = new Date(2006, 5, 6)
                label = new Date(2007, 6, 7)
            }
        }

        Button {
            text: "Apply"
            onClicked: {
                last = told(false)
                curScore.startCmd()
                var cursor = curScore.newCursor()
                cursor.rewind(Cursor.SELECTION_START)
                var t = newElement(Element.STAFF_TEXT)
                t.text = seen + " | " + later + " | " + last + " | " + changes
                cursor.add(t)
                curScore.endCmd()
                quit()
            }
        }
    }
}
