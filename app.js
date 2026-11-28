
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
        state.frequency = Number($("frequency").value);
        state.speed = Number($("speed").value);
        state.range = Number($("range").value);

        if (
            !Number.isFinite(state.frequency) ||
            state.frequency < 20 || state.frequency > 200 ||
            !Number.isFinite(state.speed) ||
            state.speed < 300 || state.speed > 360 ||
            !Number.isFinite(state.range) ||
            state.range < 5 || state.range > 100
        ) {
            throw new Error("Invalid simulation settings");
        }
    }

    function draw() {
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
            const level = Math.max(
                0,
                Math.min(
                    1,
                    (20 * Math.log10(
                        Math.max(grid[i] / reference, 1e-6)
                    ) + 40) / 40
                )
            );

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

        $("count").textContent = state.subs.length;
        $("freqStat").textContent = state.frequency + " Hz";

        $("waveStat").textContent =
            AcousticEngine.wavelength(
                state.frequency,
                state.speed
            ).toFixed(2) + " m";
    }

    function addSubwoofer(sub) {
        if (state.subs.length >= 16) {
            throw new Error("Maximum 16 subwoofers allowed");
        }

        state.subs.push({
            x: Number(sub.x),
            y: Number(sub.y),
            gain: Number(sub.gain),
            delay: Number(sub.delay),
            polarity: Number(sub.polarity)
        });

        draw();
    }

    function removeSubwoofer(index) {
        if (index < 0 || index >= state.subs.length) {
            return;
        }

        state.subs.splice(index, 1);
        draw();
    }

    function save() {
        localStorage.setItem(
            "lmAcousticProject",
            JSON.stringify(state)
        );
    }

    function load() {
        const saved = localStorage.getItem("lmAcousticProject");

        if (!saved) {
            throw new Error("No saved project found");
        }

        const data = JSON.parse(saved);

        if (!Array.isArray(data.subs) || data.subs.length > 16) {
            throw new Error("Invalid project file");
        }

        state.frequency = Number(data.frequency);
        state.speed = Number(data.speed);
        state.range = Number(data.range);
        state.subs = data.subs;

        $("frequency").value = state.frequency;
        $("speed").value = state.speed;
        $("range").value = state.range;

        draw();
    }

    function getState() {
        return JSON.parse(JSON.stringify(state));
    }

    return Object.freeze({
        draw,
        addSubwoofer,
        removeSubwoofer,
        save,
        load,
        getState
    });

})();
