// A user's plugin written for the light version's tests (item L10q19 of docs/LEVE.md): the window's bindings while the
// script runs. What a binding gives right after the script changes what it reads (of the root object, between controls,
// in a chain, through a function, in a delegate, of a ListModel and a list), the order of the on…Changed handlers and the
// bindings, a binding undone by an assignment and one made by Qt.binding, binding loops, what a value changed inside
// (push, splice, an index, setFullYear) tells the bindings, and an object that two properties hold in the next runs.
// Apply writes what the script read as a staff text at the selection's start.
import QtQuick 2.15
import QtQuick.Controls 2.15
import QtQuick.Layouts 1.15
import MuseScore 3.0

MuseScore {
    id: plugin
    title: "My Live Bindings"
    description: "Reads its bindings while its script runs."
    version: "1.0"
    categoryCode: "composing-arranging-tools"
    pluginType: "dialog"
    width: 420
    height: 640

    property int n: 0
    property int m: 100
    property int doubled: n * 2
    property string chained: "c" + (doubled + 1)
    property var early: late + "!"
    property string late: "late" + m
    property bool flag: false
    property bool looping: false
    property int loopA: looping ? loopB + 1 : 0
    property int loopB: looping ? loopA + 1 : 0
    property int selfish: looping ? selfish + 1 : 0
    property int step: 0
    property int follow: step
    property int picky: flag ? n : m
    property string risky: n === 3 ? nothing.here : "r" + n
    property var list: [1, 2]
    property var when: new Date(2020, 0, 2, 3, 4, 5)
    property date day: new Date(2021, 1, 3, 4, 5, 6)
    property var odd: 1
    property real amount: 0
    property int whole: 0
    property bool truth: false
    property var one
    property var two
    property var ring
    property var logs: ({ text: "", evals: "" })
    property string seen: ""
    property string again: ""
    property string last: ""

    onNChanged: { log("onN " + n + " " + doubled + " " + plain.text); if (n === 7) n = 8 }
    onDoubledChanged: log("onDoubled " + doubled + " " + chained)
    onChainedChanged: log("onChained " + chained)
    onStepChanged: if (step < 3) step = step + 1
    onFollowChanged: log("onFollow " + follow + " " + step)
    onListChanged: log("onList " + list.length)
    onWhenChanged: log("onWhen " + when.getFullYear())
    onDayChanged: log("onDay " + day.getFullYear())
    onOddChanged: log("onOdd " + odd)
    onAmountChanged: log("onAmount " + amount)
    onWholeChanged: log("onWhole " + whole)
    onTruthChanged: log("onTruth " + truth)
    onLoopAChanged: log("onLoopA " + loopA + " " + loopB)
    onLoopBChanged: log("onLoopB " + loopA + " " + loopB)
    onSelfishChanged: log("onSelfish " + selfish)

    function log(text) { logs.text += text + "," }
    function taken() {
        var text = logs.text
        logs.text = ""
        return "[" + text + "]"
    }
    function note(name, value) {
        logs.evals += name
        return name + value
    }
    function notes() {
        var text = logs.evals
        logs.evals = ""
        return "[" + text + "]"
    }
    function described() { return "D " + n + " " + list.length }
    function kind(v) {
        return v === undefined || v === null ? String(v) : typeof v + " " + v
    }
    function tried(f) {
        try {
            return kind(f())
        } catch (e) {
            return "error " + e
        }
    }
    function shared() {
        one.a.push("x")
        ring.name += "+"
        holder.kept.day.setFullYear(holder.kept.day.getFullYear() + 1)
        return [one === two, one.a === two.a, one.a.length, two.b.a === one.a, two.b.a.length, ring.self === ring, ring.self.self.name, holder.kept === one,
                holder.kept.day.getFullYear(), one.days[0] === one.day, one.days[0].getFullYear()].join(" ")
    }

    ListModel {
        id: people
        ListElement { name: "Ana" }
    }

    ColumnLayout {
        anchors.fill: parent
        anchors.margins: 10
        spacing: 4

        Button {
            text: "Run"
            onClicked: {
                var out = []
                out.push("start", doubled, chained, early, plain.text, fromLabel.text, field.text, func.text, taken(), notes())
                n = 1
                out.push("set", doubled, chained, plugin.doubled, plain.text, fromLabel.text, field.text, func.text, box.checked, shownBy.visible, taken(), notes())
                n = 1
                out.push("same", taken(), notes())
                m = 5
                out.push("early", early, late, picky, notes())
                flag = true
                m = 6
                out.push("picky", picky, notes())
                n = 2
                out.push("picky", picky, notes(), taken())
                // a binding undone by an assignment, also of the same value
                undone.text = "set"
                kept.text = kept.text
                chained = "mine"
                n = 4
                out.push("undone", undone.text, kept.text, chained, undone2.text, taken(), notes())
                // made again
                undone.text = Qt.binding(function () { return "again " + n + " " + m })
                chained = Qt.binding(function () { return "new" + doubled })
                n = 5
                out.push("binding", undone.text, chained, undone2.text, taken(), notes())
                // a handler that changes its own property, a chain of them
                n = 7
                out.push("handler", n, doubled, plain.text, taken(), notes())
                step = 1
                out.push("step", step, follow, taken())
                looping = true
                out.push("loop", loopA, loopB, selfish, taken())
                looping = false
                out.push("loop", loopA, loopB, selfish, taken())
                n = 3
                out.push("risky", risky)
                n = 9
                out.push("risky", risky)
                seen = out.join(";")
            }
        }

        Button {
            text: "Inside"
            onClicked: {
                var out = []
                notes()
                taken()
                // what changes inside a value tells nobody, and what tells is another value
                list.push(3)
                out.push("push", list.length, listLabel.text, func.text, taken())
                list = list
                out.push("itself", listLabel.text, taken())
                n = 10
                out.push("other", func.text, listLabel.text, taken())
                list[0] = "i"
                list.splice(1, 1)
                out.push("splice", list.join(), listLabel.text)
                list = list.slice()
                out.push("slice", listLabel.text, taken())
                list.length = 1
                when.setFullYear(1999)
                out.push("date", when.getFullYear(), whenLabel.text, taken())
                when = when
                out.push("itself", whenLabel.text, taken())
                when = new Date(when.getTime())
                out.push("equal", whenLabel.text, taken())
                day.setFullYear(1998)
                out.push("typed", day.getFullYear(), dayLabel.text, taken())
                day = new Date(day.getTime())
                out.push("equal", taken())
                var d = day
                d.setFullYear(1997)
                out.push("read", day.getFullYear(), dayLabel.text, taken())
                odd = NaN
                odd = NaN
                odd = "2"
                odd = "2"
                odd = 2
                odd = 2.0
                odd = undefined
                odd = null
                amount = NaN
                amount = NaN
                amount = 1.5
                amount = 1.5
                out.push("compared", taken())
                out.push(tried(function () { whole = 7.9; return whole }), tried(function () { whole = -7.9; return whole }), tried(function () { whole = "12"; return whole }),
                         tried(function () { whole = "x"; return whole }), tried(function () { whole = true; return whole }), tried(function () { whole = null; return whole }),
                         tried(function () { whole = undefined; return whole }), tried(function () { whole = "3.7"; return whole }), tried(function () { whole = NaN; return whole }))
                out.push(tried(function () { amount = "1.25"; return amount }), tried(function () { amount = true; return amount }), tried(function () { amount = "x"; return amount }),
                         tried(function () { amount = null; return amount }), tried(function () { amount = undefined; return amount }))
                out.push(tried(function () { truth = "x"; return truth }), tried(function () { truth = ""; return truth }), tried(function () { truth = 2; return truth }),
                         tried(function () { truth = "false"; return truth }), tried(function () { truth = 1; truth = null; return truth }), tried(function () { truth = undefined; return truth }),
                         tried(function () { truth = {}; return truth }), tried(function () { truth = NaN; return truth }))
                out.push("typed", taken())
                out.push(tried(function () { undone2.text = 12.5; return undone2.text }), tried(function () { undone2.text = true; return undone2.text }), tried(function () { undone2.text = null; return undone2.text }),
                         tried(function () { undone2.text = undefined; return undone2.text }), tried(function () { undone2.visible = 0; return undone2.visible }),
                         tried(function () { undone2.visible = "x"; return undone2.visible }), tried(function () { undone2.text = function () {}; return undone2.text }), unsure.text)
                // the controls' own properties
                combo.currentIndex = 1
                out.push("combo", comboLabel.text, combo.currentText)
                combo.model = ["p", "q", "r"]
                out.push("model", comboLabel.text, combo.count)
                second.checked = true
                out.push("radio", first.checked, second.checked, radioLabel.text)
                people.append({ name: "Bia" })
                people.setProperty(0, "name", "Eva")
                out.push("people", people.count, peopleLabel.text)
                m = 50
                out.push("items", rep.count, rep.itemAt(0).text, rep.itemAt(1).text)
                var a = [1]
                one = { a: a, day: new Date(2000, 1, 1) }
                one.b = { a: a }
                one.days = [one.day]
                two = one
                ring = { name: "ring" }
                ring.self = ring
                holder.kept = one
                out.push("shared", shared())
                again = out.join(";")
            }
        }

        Button {
            text: "Apply"
            onClicked: {
                var out = []
                // (what the user's clicks ran)
                out.push("clicks", taken(), notes())
                out.push("shared", shared())
                // the same objects and values as in the run before, and the bindings as they were
                list = list
                out.push("inside", list.length, listLabel.text, whenLabel.text, func.text, undone.text, chained, kept.text)
                n = 11
                m = 12
                out.push("bindings", undone.text, chained, kept.text, func.text, plain.text, taken(), notes())
                list.push("z")
                list = list.concat([])
                out.push("list", listLabel.text)
                out.push("clicked", ticked.checked, bound.checked, flag)
                flag = false
                flag = true
                out.push("after", bound.checked, box.checked)
                last = out.join(";")
                curScore.startCmd()
                var cursor = curScore.newCursor()
                cursor.rewind(Cursor.SELECTION_START)
                var t = newElement(Element.STAFF_TEXT)
                t.text = seen + " | " + again + " | " + last
                cursor.add(t)
                curScore.endCmd()
                quit()
            }
        }

        CheckBox {
            id: ticked
            text: "Ticked"
            onCheckedChanged: log("ticked " + checked + " " + tickedLabel.text)
        }
        Label {
            id: tickedLabel
            text: "Ticked: " + ticked.checked
        }
        CheckBox {
            id: bound
            text: "Bound"
            checked: flag
        }
        CheckBox {
            id: box
            text: "Box"
            checked: n > 0
        }
        Item {
            id: holder
            property var kept
            Layout.preferredHeight: 2
        }
        Label {
            id: plain
            text: note("p", n)
        }
        Label {
            id: undone2
            text: note("u", undone.text)
        }
        Label {
            id: undone
            text: note("w", n)
        }
        Label {
            id: kept
            text: note("k", n)
        }
        Label {
            id: fromLabel
            text: note("f", plain.text + doubled)
        }
        Label {
            id: pickyLabel
            text: note("q", picky)
        }
        TextField {
            id: field
            text: fromLabel.text + "."
        }
        Label {
            id: shownBy
            text: "Shown"
            visible: box.checked
        }
        Label {
            id: func
            text: described()
        }
        Label {
            id: listLabel
            text: "List: " + list.length + " " + list.join()
        }
        Label {
            id: whenLabel
            text: "When: " + when.getFullYear()
        }
        Label {
            id: dayLabel
            text: "Day: " + day.getFullYear()
        }
        Label {
            id: unsure
            text: n > 9 ? undefined : "sure " + n
        }
        RowLayout {
            ComboBox {
                id: combo
                model: ["x", "y"]
            }
            Label {
                id: comboLabel
                text: combo.currentText + " " + combo.currentIndex + " " + combo.count
            }
        }
        RowLayout {
            RadioButton {
                id: first
                text: "First"
                checked: true
            }
            RadioButton {
                id: second
                text: "Second"
            }
            Label {
                id: radioLabel
                text: first.checked + " " + second.checked
            }
        }
        Label {
            id: peopleLabel
            text: people.count + " " + people.get(0).name
        }
        Repeater {
            id: rep
            model: ["a", "b"]
            Label {
                text: modelData + " " + m + " " + index
            }
        }
    }
}
