/*
 * SPDX-License-Identifier: GPL-3.0-only
 * MuseScore-CLA-applies
 *
 * MuseScore
 * Music Composition & Notation
 *
 * Copyright (C) 2021 MuseScore Limited and others
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License version 3 as
 * published by the Free Software Foundation.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <https://www.gnu.org/licenses/>.
 */
import QtQuick
// parity overlay (item 7a4 of docs/PARIDADE.md): the popup of the stepper below, qualified so no type of the tag changes
import QtQuick.Controls as WebControls

import Muse.UiComponents
import Muse.Ui

Item {
    id: root

    property int iconMode: !iconImage.isEmpty ? IncrementalPropertyControl.Left : IncrementalPropertyControl.Hidden
    property int iconBackgroundSize: 20
    property alias icon: iconImage.iconCode
    property alias prefixIcon: textInputField.hintIcon

    property alias isIndeterminate: textInputField.isIndeterminate
    property real currentValue: 0.0
    property alias currentText: textInputField.currentText

    property real step: 0.5
    property int decimals: 2
    property real maxValue: 999
    property real minValue: -999
    property alias validator: textInputField.validator
    property bool wrap: false

    property alias measureUnitsSymbol: textInputField.measureUnitsSymbol
    property alias hint: textInputField.hint

    property alias navigation: textInputField.navigation

    readonly property int spacing: 8

    property bool canIncrease: root.wrap || root.currentValue < root.maxValue
    property var onIncrement: null

    property bool canDecrease: root.wrap || root.currentValue > root.minValue
    property var onDecrement: null

    signal valueEdited(var newValue)
    signal valueEditingFinished(var newValue)
    signal accepted()
    signal escaped()

    implicitHeight: 30
    implicitWidth: parent.width

    navigation.name: Boolean(root.objectName) ? root.objectName : "IncrementalControl"

    function increment() {
        var newValue
        if (Boolean(onIncrement)) {
            newValue = onIncrement()
        } else {
            var value = root.isIndeterminate ? 0.0 : Number(currentValue)
            if (value + step >= root.maxValue) {
                newValue = wrap ? root.minValue + (value + step - root.maxValue) : root.maxValue
            } else {
                newValue = value + step
            }

            if (newValue === value) {
                return
            }
        }

        root.valueEdited(newValue)
        root.valueEditingFinished(newValue)
    }

    function decrement() {
        var newValue
        if (Boolean(onDecrement)) {
            newValue = onDecrement()
        } else {
            var value = root.isIndeterminate ? 0.0 : Number(currentValue)
            if (value - step < root.minValue) {
                newValue = wrap ? root.maxValue + (value - step + root.minValue) : root.minValue
            } else {
                newValue = value - step
            }

            if (newValue === value) {
                return
            }
        }

        root.valueEdited(newValue)
        root.valueEditingFinished(newValue)
    }

    enum IconMode {
        Hidden,
        Left,
        Right
    }

    QtObject {
        id: prv

        property bool isCustom: Boolean(onIncrement) && Boolean(onDecrement)
    }

    Rectangle {
        id: iconBackground

        anchors.verticalCenter: parent.verticalCenter

        height: root.iconBackgroundSize
        width: root.iconBackgroundSize

        color: ui.theme.buttonColor
        opacity: root.enabled ? ui.theme.buttonOpacityNormal : ui.theme.itemOpacityDisabled

        visible: !iconImage.isEmpty

        StyledIconLabel {
            id: iconImage
            anchors.fill: parent
        }
    }

    TextInputField {
        id: textInputField

        property int scrolled: 0

        anchors.top: parent.top
        anchors.bottom: parent.bottom

        currentText: ui.df.formatReal(root.currentValue ? root.currentValue : 0.0, decimals)

        navigation.accessible.role: MUAccessible.SpinBox
        navigation.accessible.value: currentValue + (measureUnitsSymbol !== "" ? " " + measureUnitsSymbol : "")
        navigation.onNavigationEvent: function(event) {
            if (!textInputField.activeFocus) {
                return
            }

            switch (event.type) {
            case NavigationEvent.Up:
                root.increment()
                selectAll()
                event.accepted = true
                break
            case NavigationEvent.Down:
                root.decrement()
                selectAll()
                event.accepted = true
                break
            }
        }

        DoubleInputValidator {
            id: doubleInputValidator
            top: root.maxValue
            bottom: root.minValue
            decimal: root.decimals
        }

        IntInputValidator {
            id: intInputValidator
            top: root.maxValue
            bottom: root.minValue
        }

        validator: !prv.isCustom ? (root.decimals > 0 ? doubleInputValidator : intInputValidator) : null

        containsMouse: mouseArea.containsMouse || valueAdjustControl.containsMouse

        ValueAdjustControl {
            id: valueAdjustControl

            anchors.margins: textInputField.background.border.width
            anchors.top: parent.top
            anchors.right: parent.right
            anchors.bottom: parent.bottom

            radius: textInputField.background.radius - anchors.margins

            canIncrease: root.canIncrease
            canDecrease: root.canDecrease

            onIncreaseButtonClicked: {
                root.increment()
                if (textInputField.activeFocus) {
                    textInputField.selectAll()
                }
            }
            onDecreaseButtonClicked: {
                root.decrement()
                if (textInputField.activeFocus) {
                    textInputField.selectAll()
                }
            }
        }

        mouseArea.onWheel: function(wheel) {
            if (!textInputField.activeFocus) {
                wheel.accepted = false
                return
            }

            let pixelY = wheel.pixelDelta.y
            let angleY = wheel.angleDelta.y

            // This is set below. For angleY, make sure it is <= 120,
            // because in many actual mouse wheels, one scroll sets
            // angleY to +/- 120.
            let oneScroll = 0

            if (pixelY !== 0) {
                scrolled += pixelY
                oneScroll = 60
            } else if (angleY !== 0) {
                scrolled += angleY
                oneScroll = 120
            }

            if (scrolled >= oneScroll) {
                root.increment()
                scrolled = 0
            } else if (scrolled <= -oneScroll) {
                root.decrement()
                scrolled = 0
            }
        }

        mouseArea.onExited: {
            scrolled = 0
        }

        onTextEdited: function(newTextValue) {
            if (prv.isCustom) {
                root.valueEdited(newTextValue)
                return
            }

            var newVal = Number.fromLocaleString(Qt.locale(), newTextValue)

            if (isNaN(newVal)) {
                newVal = 0
            }

            root.valueEdited(+newVal.toFixed(root.decimals))
        }

        onTextEditingFinished: function(newTextValue) {
            if (prv.isCustom) {
                root.valueEditingFinished(newTextValue)
                return
            }

            var newVal = Number.fromLocaleString(Qt.locale(), newTextValue)

            if (isNaN(newVal)) {
                newVal = 0
            }

            root.valueEditingFinished(+newVal.toFixed(root.decimals))
        }

        onAccepted: {
            root.accepted()
        }

        onEscaped: {
            root.escaped()
        }
    }

    //! parity overlay (item 7a4 of docs/PARIDADE.md, the dialogs on a tablet): on a touch screen, while a finger
    //! edits the field (pressed, it has the focus), two buttons at a finger's size (webTouchTarget: 44 CSS px, the criterion of
    //! item 4a, 30 logical px at the touch scale 1.5) beside it step its value down and up, as its arrows do (pressed
    //! and held, they step on). The arrows stay as in the tag (22 by 15 logical px, 33 by 22 CSS px): they can't be
    //! higher inside a field 30 high, nor wider without taking the room of the number in the many fields 50 to 100
    //! logical px wide that the dialogs and panels lay out. The buttons are in a popup (Qt Quick's overlay, over what
    //! lies beside the field, inside the window), made only while the field is being edited. The context property is
    //! set by the web app shell (appshellmodule.cpp): 0 on a desktop screen, where nothing of this is made.
    readonly property real webFingerTarget: typeof (webTouchTarget) !== "undefined" ? webTouchTarget : 0
    property bool webStepperHeld: false
    //! pressed by a finger and focused: the field being edited (the first focus a dialog gives a field shows nothing)
    property bool webFingerEditing: false

    onWebStepperHeldChanged: {
        if (!webStepperHeld && !textInputField.activeFocus) {
            webFingerEditing = false
        }
    }

    Connections {
        target: textInputField.mouseArea
        enabled: root.webFingerTarget > 0

        function onPressed(mouse) {
            root.webFingerEditing = true
        }
    }

    Connections {
        target: textInputField
        enabled: root.webFingerTarget > 0

        function onActiveFocusChanged() {
            if (!textInputField.activeFocus && !root.webStepperHeld) {
                root.webFingerEditing = false
            }
        }
    }

    component WebStepperButton: Rectangle {
        id: stepperButton

        property bool up: false
        property bool canStep: true
        property real size: 0
        readonly property alias pressed: stepperMouseArea.pressed

        signal step()

        width: size
        height: size
        radius: 3

        color: Utils.colorWithAlpha(ui.theme.buttonColor, stepperMouseArea.pressed ? ui.theme.buttonOpacityHit : ui.theme.buttonOpacityNormal)

        StyledIconLabel {
            anchors.centerIn: parent
            iconCode: stepperButton.up ? IconCode.SMALL_ARROW_UP : IconCode.SMALL_ARROW_DOWN
            opacity: stepperButton.canStep ? 1.0 : ui.theme.itemOpacityDisabled
        }

        MouseArea {
            id: stepperMouseArea

            objectName: stepperButton.up ? "webTouchStepperUp" : "webTouchStepperDown"
            anchors.fill: parent

            enabled: stepperButton.canStep
            preventStealing: true

            onClicked: { stepperButton.step() }
            onPressAndHold: { stepperRepeat.running = true }
            onReleased: { stepperRepeat.running = false }
            onCanceled: { stepperRepeat.running = false }

            Timer {
                id: stepperRepeat

                interval: 100
                repeat: true

                onTriggered: { stepperButton.step() }
            }
        }
    }

    Loader {
        anchors.fill: parent

        active: root.webFingerTarget > 0 && root.enabled && root.webFingerEditing
                && (textInputField.activeFocus || root.webStepperHeld)

        sourceComponent: Item {
            WebControls.Popup {
                objectName: "webTouchStepper"

                //! at the right of the field; a popup stays inside its window (margins 0), over the field where the
                //! right has no room
                x: root.width + 4
                y: (root.height - height) / 2
                margins: 0
                padding: 2

                focus: false
                modal: false
                closePolicy: WebControls.Popup.NoAutoClose
                visible: true

                background: Rectangle {
                    color: ui.theme.popupBackgroundColor
                    border.color: ui.theme.strokeColor
                    border.width: ui.theme.borderWidth
                    radius: 4
                }

                contentItem: Row {
                    spacing: 2

                    WebStepperButton {
                        up: false
                        canStep: root.canDecrease
                        size: root.webFingerTarget

                        onPressedChanged: { root.webStepperHeld = pressed }

                        onStep: {
                            root.decrement()
                            if (textInputField.activeFocus) {
                                textInputField.selectAll()
                            }
                        }
                    }

                    WebStepperButton {
                        up: true
                        canStep: root.canIncrease
                        size: root.webFingerTarget

                        onPressedChanged: { root.webStepperHeld = pressed }

                        onStep: {
                            root.increment()
                            if (textInputField.activeFocus) {
                                textInputField.selectAll()
                            }
                        }
                    }
                }
            }
        }
    }

    states: [
        State {
            name: "ICON_MODE_HIDDEN"
            when: root.iconMode === IncrementalPropertyControl.Hidden

            AnchorChanges {
                target: textInputField
                anchors.left: root.left
                anchors.right: root.right
            }

            PropertyChanges {
                target: iconBackground
                visible: false
            }
        },

        State {
            name: "ICON_ALIGN_LEFT"
            when: root.iconMode === IncrementalPropertyControl.Left

            PropertyChanges {
                target: textInputField
                anchors.leftMargin: root.spacing
            }

            AnchorChanges {
                target: textInputField
                anchors.left: iconBackground.right
                anchors.right: root.right
            }

            PropertyChanges {
                target: iconBackground
                visible: true
            }

            AnchorChanges {
                target: iconBackground
                anchors.left: root.left
            }
        },

        State {
            name: "ICON_ALIGN_RIGHT"
            when: root.iconMode === IncrementalPropertyControl.Right

            PropertyChanges {
                target: textInputField
                anchors.rightMargin: root.spacing
            }

            AnchorChanges {
                target: textInputField
                anchors.left: root.left
                anchors.right: iconBackground.left
            }

            PropertyChanges {
                target: iconBackground
                visible: true
            }

            AnchorChanges {
                target: iconBackground
                anchors.right: root.right
            }
        }
    ]
}
