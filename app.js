
"use strict";

/*
 * LIVE MEDIA ACOUSTIC LAB
 * Application Controller
 * Copyright (c) 2026 Live Media 48
 */

const AcousticApp = (() => {
    const state = {
        frequency: 65,
        speed: 343,
        range: 30,
        subs: [
            { x: 0, y: 0, gain: 0, delay: 0, polarity: 1 }
        ]
    };

    const $ = id => document.getElementById(id);

    function readSettings() {
        const f = Number($("frequency").value);
        const c = Number($("speed").value);
        const r = Number($("range").value);

        if (!Number.isFinite(f) || f < 20 || f > 200 ||
            !Number.isFinite(c) || c < 300 || c > 360 ||
            !Number.isFinite(r) || r < 5 || r > 100) {
            throw new Error("Enter valid simulation settings.");
        }

        state.frequency = f;
        state.speed = c;
        state.range = r;
    }

    function render() {
        const list = $("subList");
        list.replaceChildren();

        state.subs.forEach((s, i) => {
            const item = document.createElement("div");
            item.className = "sub-item";

            const info = document.createElement("span");
            info.textContent =
                `SUB ${i + 1} | X:${s.x} Y:${s.y} | ${s.delay}ms`;

            const button = document.createElement("button");
            button.className = "danger";
            button.textContent = "REMOVE";
            button.onclick = () => removeSubwoofer(i);

            item.append(info, button);
            list.appendChild(item);
        });

        $("count").textContent = state.subs.length;
    }

    function calculate() {
        try {
            readSettings();

            const canvas = $("heatmap");
            const ctx = canvas.getContext("2d");
            const width = canvas.width;
            const height = canvas.height;

            const grid = AcousticEngine.createGrid({
                width,
                height,
                rangeX: state.range,
                rangeY: 30,
                frequency: state.frequency,
                speed: state.speed,
                subs: state.subs
            });

            let maximum = 0;
            for (const value of grid) {
                maximum = Math.max(maximum, value);
            }

            const image = ctx.createImageData(width, height);
            const reference = Math.max(maximum, 1e-12);

            for (let i = 0; i < grid.length; i++) {
                const level = Math.max(0, Math.min(1,
                    (20 * Math.log10(
                        Math.max(grid[i] / reference, 1e-6)
                    ) + 40) / 40
                ));

                const p = i * 4;
                image.data[p] = Math.round(25 + 220 * level);
                image.data[p + 1] = Math.round(15 + 80 * level);
                image.data[p + 2] = Math.round(60 + 195 * (1 - level));
                image.data[p + 3] = 255;
            }

            ctx.putImageData(image, 0, 0);

            const scale = width / state.range;

            state.subs.forEach((sub, index) => {
                const x = sub.x * scale;
                const y = height / 2 - sub.y * scale;

                ctx.beginPath();
                ctx.arc(x, y, 9, 0, Math.PI * 2);
                ctx.fillStyle = "#ffffff";
                ctx.fill();

                ctx.fillStyle = "#ffffff";
                ctx.font = "bold 14px Arial";
                ctx.fillText("S" + (index + 1), x + 12, y - 10);
            });

            $("freqStat").textContent = state.frequency + " Hz";
            $("waveStat").textContent =
                AcousticEngine.wavelength(
                    state.frequency, state.speed
                ).toFixed(2) + " m";

        } catch (error) {
            alert(error.message);
        }
    }

    function addSubwoofer(sub) {
        if (state.subs.length >= 16) {
            alert("Maximum 16 subwoofers allowed.");
            return;
        }

        const item = {
            x: Number(sub.x),
            y: Number(sub.y),
            gain: Number(sub.gain),
            delay: Number(sub.delay),
            polarity: Number(sub.polarity)
        };

        if (!Object.values(item).every(Number.isFinite) ||
            Math.abs(item.x) > 100 ||
            Math.abs(item.y) > 100 ||
            item.gain < -24 || item.gain > 12 ||
            item.delay < 0 || item.delay > 100 ||
            ![1, -1].includes(item.polarity)) {
            alert("Invalid subwoofer settings.");
            return;
        }

        state.subs.push(item);
        render();
        calculate();
    }

    function removeSubwoofer(index) {
        if (index < 0 || index >= state.subs.length) return;

        state.subs.splice(index, 1);
        render();
        calculate();
    }

    function applyPreset() {
        const type = $("arrayType").value;
        const f = Number($("frequency").value);
        const c = Number($("speed").value);

        try {
            readSettings();

            if (type === "endfire") {
                const spacing = 1;
                const delay = AcousticEngine.phaseDelay(
                    spacing, f, c
                );

                state.subs = [0, 1, 2].map(i => ({
                    x: i * spacing,
                    y: 0,
                    gain: 0,
                    delay: i * delay,
                    polarity: 1
                }));

            } else if (type === "cardioid") {
                state.subs = [
                    { x: 0, y: 0, gain: 0, delay: 0, polarity: 1 },
                    {
                        x: -0.1,
                        y: 0,
                        gain: 0,
                        delay: 1000 / (2 * f),
                        polarity: -1
                    }
                ];
            } else {
                state.subs = [
                    { x: 0, y: 0, gain: 0, delay: 0, polarity: 1 }
                ];
            }

            render();
            calculate();

        } catch (error) {
            alert(error.message);
        }
    }

    function resetAll() {
        state.frequency = 65;
        state.speed = 343;
        state.range = 30;
        state.subs = [
            { x: 0, y: 0, gain: 0, delay: 0, polarity: 1 }
        ];

        $("frequency").value = 65;
        $("speed").value = 343;
        $("range").value = 30;
        $("arrayType").value = "custom";

        render();
        calculate();
    }

    function exportData() {
        const data = {
            application: "Live Media Acoustic Lab",
            version: "0.1",
            frequency: state.frequency,
            soundSpeed: state.speed,
            range: state.range,
            subwoofers: state.subs
        };

        const blob = new Blob(
            [JSON.stringify(data, null, 2)],
            { type: "application/json" }
        );

        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "live-media-acoustic-project.json";
        a.click();
        URL.revokeObjectURL(url);
    }

    function saveProject() {
        try {
            readSettings();
            localStorage.setItem(
                "lmAcousticProject",
                JSON.stringify(state)
            );
            alert("Project saved in this browser.");
        } catch (error) {
            alert(error.message);
        }
    }

    function loadProject() {
        try {
            const data = JSON.parse(
                localStorage.getItem("lmAcousticProject")
            );

            if (!data || !Array.isArray(data.subs) ||
                data.subs.length < 1 || data.subs.length > 16) {
                throw new Error("Invalid project.");
            }

            state.frequency = Number(data.frequency);
            state.speed = Number(data.speed);
            state.range = Number(data.range);
            state.subs = data.subs;

            $("frequency").value = state.frequency;
            $("speed").value = state.speed;
            $("range").value = state.range;

            render();
            calculate();

        } catch (error) {
            alert("No valid saved project found.");
        }
    }

    return Object.freeze({
        calculate,
        addSubwoofer,
        removeSubwoofer,
        applyPreset,
        resetAll,
        exportData,
        saveProject,
        loadProject,
        render
    });
})();

function calculate() { AcousticApp.calculate(); }
function addSub() {
    AcousticApp.addSubwoofer({
        x: $("posX").value,
        y: $("posY").value,
        gain: $("gain").value,
        delay: $("delay").value,
        polarity: $("polarity").value
    });
}
function applyPreset() { AcousticApp.applyPreset(); }
function resetAll() { AcousticApp.resetAll(); }
function exportData() { AcousticApp.exportData(); }
function saveProject() { AcousticApp.saveProject(); }
function loadProject() { AcousticApp.loadProject(); }

function $(id) { return document.getElementById(id); }

document.addEventListener("DOMContentLoaded", () => {
    AcousticApp.render();
    AcousticApp.calculate();

    ["frequency", "speed", "range"].forEach(id => {
        $(id).addEventListener("change", () => {
            AcousticApp.calculate();
        });
    });
});
